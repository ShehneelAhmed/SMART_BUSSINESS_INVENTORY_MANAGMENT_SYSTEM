const { getDb } = require("../config/database");
const { toCents } = require("../utils/money");

function findById(id) {
  const db = getDb();
  const product = db
    .prepare(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?`
    )
    .get(id);
  if (!product) return null;

  const suppliers = db
    .prepare(
      `SELECT s.id, s.name, s.email, s.phone, s.status
       FROM suppliers s
       INNER JOIN product_suppliers ps ON ps.supplier_id = s.id
       WHERE ps.product_id = ?
       ORDER BY s.name ASC`
    )
    .all(product.id);

  return {
    ...product,
    is_low_stock: product.min_stock > 0 && product.stock_quantity <= product.min_stock,
    is_out_of_stock: product.stock_quantity === 0,
    suppliers,
  };
}

function findBySku(sku) {
  const db = getDb();
  const product = db
    .prepare(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE LOWER(p.sku) = LOWER(?)`
    )
    .get(sku);
  if (!product) return null;
  return findById(product.id);
}

function list({
  search,
  categoryId,
  status,
  minPrice,
  maxPrice,
  limit = 20,
  offset = 0,
  sortBy = "p.id",
  order = "DESC",
}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(
      "(LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.sku, '')) LIKE LOWER(?) OR LOWER(COALESCE(p.description, '')) LIKE LOWER(?))"
    );
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (categoryId !== undefined) {
    conditions.push("p.category_id = ?");
    params.push(categoryId);
  }
  if (status) {
    conditions.push("p.status = ?");
    params.push(status);
  }
  if (minPrice !== undefined) {
    conditions.push("p.price >= ?");
    params.push(minPrice);
  }
  if (maxPrice !== undefined) {
    conditions.push("p.price <= ?");
    params.push(maxPrice);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM products p ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset)
    .map((p) => ({
      ...p,
      is_low_stock: p.min_stock > 0 && p.stock_quantity <= p.min_stock,
      is_out_of_stock: p.stock_quantity === 0,
    }));

  return { items, total };
}

function create(data, actorId = null) {
  const db = getDb();
  const now = new Date().toISOString();
  const priceCents = toCents(data.price);
  const costPriceCents = data.cost_price !== null && data.cost_price !== undefined ? toCents(data.cost_price) : null;
  const initialStock = data.stock_quantity || 0;

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO products (
          name, sku, description, category_id, price, price_cents, cost_price, cost_price_cents,
          stock_quantity, min_stock, unit, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.name,
        data.sku ?? null,
        data.description ?? null,
        data.category_id ?? null,
        data.price,
        priceCents,
        data.cost_price ?? null,
        costPriceCents,
        initialStock,
        data.min_stock ?? 0,
        data.unit ?? null,
        data.status || "active",
        now,
        now
      );

    const productId = Number(info.lastInsertRowid);

    if (Array.isArray(data.supplier_ids) && data.supplier_ids.length > 0) {
      const linkStmt = db.prepare(
        "INSERT OR IGNORE INTO product_suppliers (product_id, supplier_id, created_at) VALUES (?, ?, ?)"
      );
      for (const sid of data.supplier_ids) {
        linkStmt.run(productId, sid, now);
      }
    }

    if (initialStock > 0) {
      db.prepare(
        `INSERT INTO inventory_transactions (
          product_id, transaction_type, quantity, previous_stock, new_stock,
          reason, reference, created_by, unit_cost, unit_cost_cents, created_at
        ) VALUES (?, 'stock_in', ?, 0, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        productId,
        initialStock,
        initialStock,
        "Initial stock on product creation",
        "PRODUCT_INIT",
        actorId,
        data.cost_price ?? null,
        costPriceCents,
        now
      );
    }

    return productId;
  });

  return findById(tx());
}

function update(id, fields) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const sets = [];
    const params = [];

    const directCols = ["name", "sku", "description", "category_id", "min_stock", "unit", "status"];
    for (const col of directCols) {
      if (Object.prototype.hasOwnProperty.call(fields, col) && fields[col] !== undefined) {
        sets.push(`${col} = ?`);
        params.push(fields[col]);
      }
    }

    if (fields.price !== undefined) {
      sets.push("price = ?", "price_cents = ?");
      params.push(fields.price, toCents(fields.price));
    }

    if (Object.prototype.hasOwnProperty.call(fields, "cost_price") && fields.cost_price !== undefined) {
      sets.push("cost_price = ?", "cost_price_cents = ?");
      params.push(
        fields.cost_price,
        fields.cost_price === null ? null : toCents(fields.cost_price)
      );
    }

    if (sets.length > 0) {
      sets.push("updated_at = ?");
      params.push(now, id);
      db.prepare(`UPDATE products SET ${sets.join(", ")} WHERE id = ?`).run(...params);
    }

    if (Array.isArray(fields.supplier_ids)) {
      db.prepare("DELETE FROM product_suppliers WHERE product_id = ?").run(id);
      const linkStmt = db.prepare(
        "INSERT OR IGNORE INTO product_suppliers (product_id, supplier_id, created_at) VALUES (?, ?, ?)"
      );
      for (const sid of fields.supplier_ids) {
        linkStmt.run(id, sid, now);
      }
    }
  });

  tx();
  return findById(id);
}

function hasOperationalReferences(id) {
  const db = getDb();
  return Boolean(
    db.prepare("SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM inventory_transactions WHERE product_id = ? LIMIT 1").get(id)
  );
}

function remove(id) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM product_suppliers WHERE product_id = ?").run(id);
    return db.prepare("DELETE FROM products WHERE id = ?").run(id).changes;
  });
  return tx();
}

module.exports = {
  findById,
  findBySku,
  list,
  create,
  update,
  hasOperationalReferences,
  remove,
};
