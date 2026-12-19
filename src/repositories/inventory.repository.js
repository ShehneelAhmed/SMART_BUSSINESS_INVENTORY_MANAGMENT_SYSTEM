const { getDb } = require("../config/database");
const { toCents } = require("../utils/money");
const ApiError = require("../utils/ApiError");

function listInventory({
  search,
  productId,
  lowStock,
  outOfStock,
  limit = 20,
  offset = 0,
  sortBy = "p.id",
  order = "DESC",
}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push("(LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.sku, '')) LIKE LOWER(?))");
    params.push(`%${search}%`, `%${search}%`);
  }
  if (productId !== undefined) {
    conditions.push("p.id = ?");
    params.push(productId);
  }
  if (lowStock) {
    conditions.push("(p.min_stock > 0 AND p.stock_quantity <= p.min_stock)");
  }
  if (outOfStock) {
    conditions.push("p.stock_quantity = 0");
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM products p ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT p.id AS product_id, p.name, p.sku, p.category_id, c.name AS category_name,
              p.stock_quantity, p.min_stock, p.unit, p.price, p.cost_price, p.status, p.updated_at
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset)
    .map((row) => ({
      ...row,
      is_low_stock: row.min_stock > 0 && row.stock_quantity <= row.min_stock,
      is_out_of_stock: row.stock_quantity === 0,
    }));

  return { items, total };
}

function getProductInventory(productId) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT p.id AS product_id, p.name, p.sku, p.category_id, c.name AS category_name,
              p.stock_quantity, p.min_stock, p.unit, p.price, p.cost_price, p.status, p.updated_at
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?`
    )
    .get(productId);

  if (!row) return null;
  return {
    ...row,
    is_low_stock: row.min_stock > 0 && row.stock_quantity <= row.min_stock,
    is_out_of_stock: row.stock_quantity === 0,
  };
}

function getSummary() {
  const db = getDb();
  const stats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_products,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_products,
        COALESCE(SUM(stock_quantity), 0) AS total_units,
        COALESCE(SUM(stock_quantity * price), 0) AS total_retail_value,
        COALESCE(SUM(stock_quantity * COALESCE(cost_price, 0)), 0) AS total_cost_value,
        SUM(CASE WHEN min_stock > 0 AND stock_quantity <= min_stock THEN 1 ELSE 0 END) AS low_stock_count,
        SUM(CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_count
       FROM products`
    )
    .get();

  const txCount = db.prepare("SELECT COUNT(*) AS total_transactions FROM inventory_transactions").get();

  return {
    total_products: stats.total_products || 0,
    active_products: stats.active_products || 0,
    total_units: stats.total_units || 0,
    total_retail_value: Math.round((stats.total_retail_value || 0) * 100) / 100,
    total_cost_value: Math.round((stats.total_cost_value || 0) * 100) / 100,
    low_stock_count: stats.low_stock_count || 0,
    out_of_stock_count: stats.out_of_stock_count || 0,
    total_transactions: txCount.total_transactions || 0,
  };
}

function listTransactions({
  productId,
  supplierId,
  transactionType,
  startDate,
  endDate,
  limit = 20,
  offset = 0,
  sortBy = "it.id",
  order = "DESC",
}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (productId !== undefined) {
    conditions.push("it.product_id = ?");
    params.push(productId);
  }
  if (supplierId !== undefined) {
    conditions.push("it.supplier_id = ?");
    params.push(supplierId);
  }
  if (transactionType) {
    conditions.push("it.transaction_type = ?");
    params.push(transactionType);
  }
  if (startDate) {
    conditions.push("DATE(it.created_at) >= DATE(?)");
    params.push(startDate);
  }
  if (endDate) {
    conditions.push("DATE(it.created_at) <= DATE(?)");
    params.push(endDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db
    .prepare(`SELECT COUNT(*) AS cnt FROM inventory_transactions it ${whereClause}`)
    .get(...params).cnt;

  const items = db
    .prepare(
      `SELECT it.*, p.name AS product_name, p.sku AS product_sku,
              s.name AS supplier_name, u.name AS created_by_name
       FROM inventory_transactions it
       LEFT JOIN products p ON p.id = it.product_id
       LEFT JOIN suppliers s ON s.id = it.supplier_id
       LEFT JOIN users u ON u.id = it.created_by
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return { items, total };
}

function findTransactionById(id) {
  const db = getDb();
  return db
    .prepare(
      `SELECT it.*, p.name AS product_name, p.sku AS product_sku,
              s.name AS supplier_name, u.name AS created_by_name
       FROM inventory_transactions it
       LEFT JOIN products p ON p.id = it.product_id
       LEFT JOIN suppliers s ON s.id = it.supplier_id
       LEFT JOIN users u ON u.id = it.created_by
       WHERE it.id = ?`
    )
    .get(id);
}

function mutateStock({
  productId,
  transactionType,
  delta,
  reason,
  reference = null,
  supplierId = null,
  unitCost = null,
  notes = null,
  createdBy = null,
}) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(productId);
    if (!product) {
      throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
    }

    const previousStock = product.stock_quantity;
    const newStock = previousStock + delta;

    if (newStock < 0) {
      throw ApiError.conflict(
        `Insufficient stock for product "${product.name}". Available: ${previousStock}, requested reduction: ${Math.abs(delta)}`,
        "INSUFFICIENT_STOCK"
      );
    }

    db.prepare("UPDATE products SET stock_quantity = ?, updated_at = ? WHERE id = ?").run(
      newStock,
      now,
      productId
    );

    const unitCostCents = unitCost !== null && unitCost !== undefined ? toCents(unitCost) : null;
    const txInfo = db
      .prepare(
        `INSERT INTO inventory_transactions (
          product_id, transaction_type, quantity, previous_stock, new_stock,
          reason, reference, supplier_id, created_by, unit_cost, unit_cost_cents, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        productId,
        transactionType,
        Math.abs(delta),
        previousStock,
        newStock,
        reason,
        reference,
        supplierId,
        createdBy,
        unitCost,
        unitCostCents,
        notes,
        now
      );

    return {
      product: getProductInventory(productId),
      transaction: findTransactionById(Number(txInfo.lastInsertRowid)),
    };
  });

  return tx();
}

function updateSettings(productId, { minStock, stockQuantity, reason = "Inventory settings update", reference = null, createdBy = null }) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(productId);
    if (!product) {
      throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
    }

    if (minStock !== undefined) {
      db.prepare("UPDATE products SET min_stock = ?, updated_at = ? WHERE id = ?").run(
        minStock,
        now,
        productId
      );
    }

    let transaction = null;
    if (stockQuantity !== undefined && stockQuantity !== product.stock_quantity) {
      const previousStock = product.stock_quantity;
      const delta = stockQuantity - previousStock;

      db.prepare("UPDATE products SET stock_quantity = ?, updated_at = ? WHERE id = ?").run(
        stockQuantity,
        now,
        productId
      );

      const txInfo = db
        .prepare(
          `INSERT INTO inventory_transactions (
            product_id, transaction_type, quantity, previous_stock, new_stock,
            reason, reference, created_by, created_at
          ) VALUES (?, 'adjustment', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(productId, Math.abs(delta), previousStock, stockQuantity, reason, reference, createdBy, now);

      transaction = findTransactionById(Number(txInfo.lastInsertRowid));
    }

    return {
      inventory: getProductInventory(productId),
      transaction,
    };
  });

  return tx();
}

module.exports = {
  listInventory,
  getProductInventory,
  getSummary,
  listTransactions,
  findTransactionById,
  mutateStock,
  updateSettings,
};
