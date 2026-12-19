const { getDb } = require("../config/database");
const { toCents, fromCents } = require("../utils/money");
const ApiError = require("../utils/ApiError");
const generateOrderNumber = require("../utils/generateOrderNumber");

function findById(id) {
  const db = getDb();
  const order = db
    .prepare(
      `SELECT o.*, c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ?`
    )
    .get(id);

  if (!order) return null;

  const items = db
    .prepare(
      `SELECT oi.*, COALESCE(oi.product_name, p.name) AS current_or_snapshot_name, p.sku AS current_sku
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?
       ORDER BY oi.id ASC`
    )
    .all(order.id);

  return {
    ...order,
    items,
  };
}

function list({
  status,
  customerId,
  startDate,
  endDate,
  search,
  limit = 20,
  offset = 0,
  sortBy = "o.id",
  order = "DESC",
}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push("o.status = ?");
    params.push(status);
  }
  if (customerId !== undefined) {
    conditions.push("o.customer_id = ?");
    params.push(customerId);
  }
  if (startDate) {
    conditions.push("DATE(o.created_at) >= DATE(?)");
    params.push(startDate);
  }
  if (endDate) {
    conditions.push("DATE(o.created_at) <= DATE(?)");
    params.push(endDate);
  }
  if (search) {
    conditions.push(
      "(LOWER(o.order_number) LIKE LOWER(?) OR LOWER(COALESCE(c.name, '')) LIKE LOWER(?))"
    );
    params.push(`%${search}%`, `%${search}%`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       ${whereClause}`
    )
    .get(...params).cnt;

  const items = db
    .prepare(
      `SELECT o.*, c.name AS customer_name, c.email AS customer_email,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS items_count
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return { items, total };
}

function getStatistics({ startDate, endDate } = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (startDate) {
    conditions.push("DATE(created_at) >= DATE(?)");
    params.push(startDate);
  }
  if (endDate) {
    conditions.push("DATE(created_at) <= DATE(?)");
    params.push(endDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const stats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_orders,
        SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_orders,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) AS processing_orders,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS total_revenue_cents,
        COALESCE(AVG(CASE WHEN status != 'cancelled' THEN total_cents END), 0) AS avg_order_cents
       FROM orders
       ${whereClause}`
    )
    .get(...params);

  return {
    total_orders: stats.total_orders || 0,
    by_status: {
      pending: stats.pending_orders || 0,
      confirmed: stats.confirmed_orders || 0,
      processing: stats.processing_orders || 0,
      completed: stats.completed_orders || 0,
      cancelled: stats.cancelled_orders || 0,
    },
    total_revenue: fromCents(stats.total_revenue_cents || 0),
    average_order_value: fromCents(Math.round(stats.avg_order_cents || 0)),
  };
}

function aggregateItems(items) {
  const map = new Map();
  for (const item of items) {
    const existing = map.get(item.product_id) || 0;
    map.set(item.product_id, existing + item.quantity);
  }
  return Array.from(map.entries()).map(([product_id, quantity]) => ({ product_id, quantity }));
}

function createOrder({ customerId, items, discount = 0, status = "pending", notes = null, createdBy = null }) {
  const db = getDb();
  const now = new Date().toISOString();
  const normalizedItems = aggregateItems(items);

  const tx = db.transaction(() => {
    const customer = db.prepare("SELECT * FROM customers WHERE id = ?").get(customerId);
    if (!customer) {
      throw ApiError.notFound("Customer not found", "CUSTOMER_NOT_FOUND");
    }
    if (customer.status === "inactive") {
      throw ApiError.badRequest("Cannot create an order for an inactive customer", "CUSTOMER_INACTIVE");
    }

    let subtotalCents = 0;
    const preparedItems = [];

    for (const reqItem of normalizedItems) {
      const product = db.prepare("SELECT * FROM products WHERE id = ?").get(reqItem.product_id);
      if (!product) {
        throw ApiError.notFound(`Product ${reqItem.product_id} not found`, "PRODUCT_NOT_FOUND");
      }
      if (product.status !== "active") {
        throw ApiError.badRequest(
          `Product "${product.name}" is inactive and cannot be ordered`,
          "PRODUCT_INACTIVE"
        );
      }
      if (product.stock_quantity < reqItem.quantity) {
        throw ApiError.conflict(
          `Insufficient stock for product "${product.name}". Available: ${product.stock_quantity}, requested: ${reqItem.quantity}`,
          "INSUFFICIENT_STOCK"
        );
      }

      const unitPriceCents = product.price_cents ?? toCents(product.price);
      const itemSubtotalCents = unitPriceCents * reqItem.quantity;
      subtotalCents += itemSubtotalCents;

      preparedItems.push({
        product,
        quantity: reqItem.quantity,
        unitPrice: fromCents(unitPriceCents),
        unitPriceCents,
        subtotal: fromCents(itemSubtotalCents),
        subtotalCents: itemSubtotalCents,
      });
    }

    const discountCents = toCents(discount || 0);
    if (discountCents > subtotalCents) {
      throw ApiError.badRequest(
        "Discount cannot exceed order subtotal",
        "INVALID_DISCOUNT"
      );
    }

    const totalCents = subtotalCents - discountCents;
    const shouldDeduct = status === "confirmed";
    const orderNumber = generateOrderNumber();

    const orderInfo = db
      .prepare(
        `INSERT INTO orders (
          order_number, customer_id, subtotal, subtotal_cents, discount, discount_cents,
          total, total_cents, status, notes, created_by, stock_deducted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        orderNumber,
        customerId,
        fromCents(subtotalCents),
        subtotalCents,
        fromCents(discountCents),
        discountCents,
        fromCents(totalCents),
        totalCents,
        status,
        notes,
        createdBy,
        shouldDeduct ? 1 : 0,
        now,
        now
      );

    const orderId = Number(orderInfo.lastInsertRowid);

    const insertItemStmt = db.prepare(
      `INSERT INTO order_items (
        order_id, product_id, quantity, unit_price, unit_price_cents,
        subtotal, subtotal_cents, product_name, product_sku
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const deductStockStmt = db.prepare(
      "UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = ? WHERE id = ? AND stock_quantity >= ?"
    );
    const insertInvTxStmt = db.prepare(
      `INSERT INTO inventory_transactions (
        product_id, transaction_type, quantity, previous_stock, new_stock,
        reason, reference, created_by, created_at
      ) VALUES (?, 'order_deduction', ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const item of preparedItems) {
      insertItemStmt.run(
        orderId,
        item.product.id,
        item.quantity,
        item.unitPrice,
        item.unitPriceCents,
        item.subtotal,
        item.subtotalCents,
        item.product.name,
        item.product.sku ?? null
      );

      if (shouldDeduct) {
        const res = deductStockStmt.run(item.quantity, now, item.product.id, item.quantity);
        if (res.changes === 0) {
          throw ApiError.conflict(
            `Insufficient stock for product "${item.product.name}"`,
            "INSUFFICIENT_STOCK"
          );
        }
        insertInvTxStmt.run(
          item.product.id,
          item.quantity,
          item.product.stock_quantity,
          item.product.stock_quantity - item.quantity,
          `Order ${orderNumber} confirmed`,
          orderNumber,
          createdBy,
          now
        );
      }
    }

    return orderId;
  });

  return findById(tx());
}

function recalculateTotals(db, orderId, discountOverrideCents = null) {
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(orderId);

  const subtotalCents = items.reduce(
    (sum, it) => sum + (it.subtotal_cents ?? toCents(it.subtotal)),
    0
  );
  const discountCents =
    discountOverrideCents !== null
      ? discountOverrideCents
      : order.discount_cents ?? toCents(order.discount || 0);

  if (discountCents > subtotalCents) {
    throw ApiError.badRequest("Discount cannot exceed order subtotal", "INVALID_DISCOUNT");
  }

  const totalCents = subtotalCents - discountCents;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE orders
     SET subtotal = ?, subtotal_cents = ?, discount = ?, discount_cents = ?, total = ?, total_cents = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    fromCents(subtotalCents),
    subtotalCents,
    fromCents(discountCents),
    discountCents,
    fromCents(totalCents),
    totalCents,
    now,
    orderId
  );
}

function updateOrderMeta(orderId, { discount, notes }) {
  const db = getDb();
  const tx = db.transaction(() => {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!order) {
      throw ApiError.notFound("Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status === "completed" || order.status === "cancelled") {
      throw ApiError.conflict(
        `Cannot modify an order with status "${order.status}"`,
        "ORDER_LOCKED"
      );
    }

    if (notes !== undefined) {
      db.prepare("UPDATE orders SET notes = ?, updated_at = ? WHERE id = ?").run(
        notes,
        new Date().toISOString(),
        orderId
      );
    }

    if (discount !== undefined) {
      recalculateTotals(db, orderId, toCents(discount));
    }
  });

  tx();
  return findById(orderId);
}

function transitionOrderStatus(orderId, newStatus, { reason = null, actorId = null } = {}) {
  const db = getDb();
  const now = new Date().toISOString();

  const ALLOWED_TRANSITIONS = {
    pending: new Set(["confirmed", "processing", "cancelled"]),
    confirmed: new Set(["processing", "completed", "cancelled"]),
    processing: new Set(["completed", "cancelled"]),
    completed: new Set([]),
    cancelled: new Set([]),
  };

  const tx = db.transaction(() => {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!order) {
      throw ApiError.notFound("Order not found", "ORDER_NOT_FOUND");
    }

    if (order.status === newStatus) {
      throw ApiError.conflict(`Order is already "${newStatus}"`, "DUPLICATE_STATUS_TRANSITION");
    }

    const allowed = ALLOWED_TRANSITIONS[order.status];
    if (!allowed || !allowed.has(newStatus)) {
      throw ApiError.conflict(
        `Invalid order status transition from "${order.status}" to "${newStatus}"`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    const items = db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(orderId);

    // Deduct stock when moving into confirmed/processing if not yet deducted
    if ((newStatus === "confirmed" || newStatus === "processing") && order.stock_deducted === 0) {
      if (items.length === 0) {
        throw ApiError.badRequest("Cannot confirm an order with no items", "EMPTY_ORDER");
      }

      for (const item of items) {
        const product = db.prepare("SELECT * FROM products WHERE id = ?").get(item.product_id);
        if (!product) {
          throw ApiError.notFound(`Product ${item.product_id} no longer exists`, "PRODUCT_NOT_FOUND");
        }
        if (product.stock_quantity < item.quantity) {
          throw ApiError.conflict(
            `Insufficient stock for product "${product.name}". Available: ${product.stock_quantity}, required: ${item.quantity}`,
            "INSUFFICIENT_STOCK"
          );
        }

        const res = db
          .prepare(
            "UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = ? WHERE id = ? AND stock_quantity >= ?"
          )
          .run(item.quantity, now, product.id, item.quantity);

        if (res.changes === 0) {
          throw ApiError.conflict(
            `Insufficient stock for product "${product.name}"`,
            "INSUFFICIENT_STOCK"
          );
        }

        db.prepare(
          `INSERT INTO inventory_transactions (
            product_id, transaction_type, quantity, previous_stock, new_stock,
            reason, reference, created_by, created_at
          ) VALUES (?, 'order_deduction', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          product.id,
          item.quantity,
          product.stock_quantity,
          product.stock_quantity - item.quantity,
          `Order ${order.order_number} ${newStatus}`,
          order.order_number,
          actorId,
          now
        );
      }

      db.prepare("UPDATE orders SET stock_deducted = 1 WHERE id = ?").run(orderId);
    }

    // Reverse stock deduction if cancelling an order that already deducted stock
    if (newStatus === "cancelled" && order.stock_deducted === 1) {
      for (const item of items) {
        const product = db.prepare("SELECT * FROM products WHERE id = ?").get(item.product_id);
        if (!product) continue;

        const prevStock = product.stock_quantity;
        const nextStock = prevStock + item.quantity;

        db.prepare("UPDATE products SET stock_quantity = ?, updated_at = ? WHERE id = ?").run(
          nextStock,
          now,
          product.id
        );

        db.prepare(
          `INSERT INTO inventory_transactions (
            product_id, transaction_type, quantity, previous_stock, new_stock,
            reason, reference, created_by, notes, created_at
          ) VALUES (?, 'order_reversal', ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          product.id,
          item.quantity,
          prevStock,
          nextStock,
          `Order ${order.order_number} cancelled`,
          order.order_number,
          actorId,
          reason,
          now
        );
      }

      db.prepare("UPDATE orders SET stock_deducted = 0 WHERE id = ?").run(orderId);
    }

    const cancelledAt = newStatus === "cancelled" ? now : order.cancelled_at;
    const completedAt = newStatus === "completed" ? now : order.completed_at;
    const updatedNotes =
      newStatus === "cancelled" && reason
        ? order.notes
          ? `${order.notes}\nCancellation reason: ${reason}`
          : `Cancellation reason: ${reason}`
        : order.notes;

    db.prepare(
      `UPDATE orders
       SET status = ?, notes = ?, cancelled_at = ?, completed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(newStatus, updatedNotes, cancelledAt, completedAt, now, orderId);
  });

  tx();
  return findById(orderId);
}

function addOrderItem(orderId, { productId, quantity }, actorId = null) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!order) {
      throw ApiError.notFound("Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status !== "pending" && order.status !== "confirmed") {
      throw ApiError.conflict(
        `Cannot add items to an order in "${order.status}" status`,
        "ORDER_LOCKED"
      );
    }

    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(productId);
    if (!product) {
      throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
    }
    if (product.status !== "active") {
      throw ApiError.badRequest("Product is inactive", "PRODUCT_INACTIVE");
    }

    const existingItem = db
      .prepare("SELECT * FROM order_items WHERE order_id = ? AND product_id = ?")
      .get(orderId, productId);

    if (product.stock_quantity < quantity) {
      throw ApiError.conflict(
        `Insufficient stock for product "${product.name}". Available: ${product.stock_quantity}`,
        "INSUFFICIENT_STOCK"
      );
    }

    const unitPriceCents = existingItem
      ? existingItem.unit_price_cents ?? toCents(existingItem.unit_price)
      : product.price_cents ?? toCents(product.price);

    if (existingItem) {
      const newQty = existingItem.quantity + quantity;
      if (order.stock_deducted === 0 && product.stock_quantity < newQty) {
        throw ApiError.conflict(
          `Insufficient stock for product "${product.name}". Available: ${product.stock_quantity}`,
          "INSUFFICIENT_STOCK"
        );
      }
      const newSubCents = unitPriceCents * newQty;
      db.prepare(
        "UPDATE order_items SET quantity = ?, subtotal = ?, subtotal_cents = ? WHERE id = ?"
      ).run(newQty, fromCents(newSubCents), newSubCents, existingItem.id);
    } else {
      const subCents = unitPriceCents * quantity;
      db.prepare(
        `INSERT INTO order_items (
          order_id, product_id, quantity, unit_price, unit_price_cents,
          subtotal, subtotal_cents, product_name, product_sku
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        productId,
        quantity,
        fromCents(unitPriceCents),
        unitPriceCents,
        fromCents(subCents),
        subCents,
        product.name,
        product.sku ?? null
      );
    }

    if (order.stock_deducted === 1) {
      db.prepare("UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = ? WHERE id = ?").run(
        quantity,
        now,
        productId
      );
      db.prepare(
        `INSERT INTO inventory_transactions (
          product_id, transaction_type, quantity, previous_stock, new_stock,
          reason, reference, created_by, created_at
        ) VALUES (?, 'order_deduction', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        productId,
        quantity,
        product.stock_quantity,
        product.stock_quantity - quantity,
        `Added item to order ${order.order_number}`,
        order.order_number,
        actorId,
        now
      );
    }

    recalculateTotals(db, orderId);
  });

  tx();
  return findById(orderId);
}

function updateOrderItem(orderId, itemId, quantity, actorId = null) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!order) {
      throw ApiError.notFound("Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status !== "pending" && order.status !== "confirmed") {
      throw ApiError.conflict(
        `Cannot modify items on an order in "${order.status}" status`,
        "ORDER_LOCKED"
      );
    }

    const item = db
      .prepare("SELECT * FROM order_items WHERE id = ? AND order_id = ?")
      .get(itemId, orderId);
    if (!item) {
      throw ApiError.notFound("Order item not found", "ORDER_ITEM_NOT_FOUND");
    }

    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(item.product_id);
    if (!product) {
      throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
    }

    const delta = quantity - item.quantity;
    if (order.stock_deducted === 1 && delta !== 0) {
      if (delta > 0 && product.stock_quantity < delta) {
        throw ApiError.conflict(
          `Insufficient stock for product "${product.name}". Available: ${product.stock_quantity}`,
          "INSUFFICIENT_STOCK"
        );
      }
      const prevStock = product.stock_quantity;
      const nextStock = prevStock - delta;
      db.prepare("UPDATE products SET stock_quantity = ?, updated_at = ? WHERE id = ?").run(
        nextStock,
        now,
        product.id
      );
      db.prepare(
        `INSERT INTO inventory_transactions (
          product_id, transaction_type, quantity, previous_stock, new_stock,
          reason, reference, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        product.id,
        delta > 0 ? "order_deduction" : "order_reversal",
        Math.abs(delta),
        prevStock,
        nextStock,
        `Updated item quantity on order ${order.order_number}`,
        order.order_number,
        actorId,
        now
      );
    } else if (order.stock_deducted === 0 && product.stock_quantity < quantity) {
      throw ApiError.conflict(
        `Insufficient stock for product "${product.name}". Available: ${product.stock_quantity}`,
        "INSUFFICIENT_STOCK"
      );
    }

    const unitPriceCents = item.unit_price_cents ?? toCents(item.unit_price);
    const subCents = unitPriceCents * quantity;
    db.prepare(
      "UPDATE order_items SET quantity = ?, subtotal = ?, subtotal_cents = ? WHERE id = ?"
    ).run(quantity, fromCents(subCents), subCents, itemId);

    recalculateTotals(db, orderId);
  });

  tx();
  return findById(orderId);
}

function removeOrderItem(orderId, itemId, actorId = null) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!order) {
      throw ApiError.notFound("Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status !== "pending" && order.status !== "confirmed") {
      throw ApiError.conflict(
        `Cannot remove items from an order in "${order.status}" status`,
        "ORDER_LOCKED"
      );
    }

    const allItems = db.prepare("SELECT id FROM order_items WHERE order_id = ?").all(orderId);
    if (allItems.length <= 1) {
      throw ApiError.badRequest(
        "Order must retain at least one item; cancel the order instead",
        "CANNOT_REMOVE_LAST_ITEM"
      );
    }

    const item = db
      .prepare("SELECT * FROM order_items WHERE id = ? AND order_id = ?")
      .get(itemId, orderId);
    if (!item) {
      throw ApiError.notFound("Order item not found", "ORDER_ITEM_NOT_FOUND");
    }

    if (order.stock_deducted === 1) {
      const product = db.prepare("SELECT * FROM products WHERE id = ?").get(item.product_id);
      if (product) {
        const prevStock = product.stock_quantity;
        const nextStock = prevStock + item.quantity;
        db.prepare("UPDATE products SET stock_quantity = ?, updated_at = ? WHERE id = ?").run(
          nextStock,
          now,
          product.id
        );
        db.prepare(
          `INSERT INTO inventory_transactions (
            product_id, transaction_type, quantity, previous_stock, new_stock,
            reason, reference, created_by, created_at
          ) VALUES (?, 'order_reversal', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          product.id,
          item.quantity,
          prevStock,
          nextStock,
          `Removed item from order ${order.order_number}`,
          order.order_number,
          actorId,
          now
        );
      }
    }

    db.prepare("DELETE FROM order_items WHERE id = ?").run(itemId);
    recalculateTotals(db, orderId);
  });

  tx();
  return findById(orderId);
}

module.exports = {
  findById,
  list,
  getStatistics,
  createOrder,
  updateOrderMeta,
  transitionOrderStatus,
  addOrderItem,
  updateOrderItem,
  removeOrderItem,
};
