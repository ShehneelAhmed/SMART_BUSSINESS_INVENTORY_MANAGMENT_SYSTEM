const { getDb } = require("../config/database");

function findById(id) {
  const db = getDb();
  const supplier = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(id);
  if (!supplier) return null;

  const productCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM product_suppliers WHERE supplier_id = ?")
    .get(id).cnt;

  return {
    ...supplier,
    product_count: productCount,
  };
}

function list({ search, status, limit = 20, offset = 0, sortBy = "s.id", order = "DESC" }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(
      "(LOWER(s.name) LIKE LOWER(?) OR LOWER(COALESCE(s.email, '')) LIKE LOWER(?) OR LOWER(COALESCE(s.contact_person, '')) LIKE LOWER(?))"
    );
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (status) {
    conditions.push("s.status = ?");
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM suppliers s ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM product_suppliers ps WHERE ps.supplier_id = s.id) AS product_count
       FROM suppliers s
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return { items, total };
}

function create(data) {
  const db = getDb();
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO suppliers (name, email, phone, address, contact_person, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.name,
        data.email ?? null,
        data.phone ?? null,
        data.address ?? null,
        data.contact_person ?? null,
        data.status || "active",
        data.notes ?? null,
        now,
        now
      );
    const supplierId = Number(info.lastInsertRowid);
    if (Array.isArray(data.product_ids) && data.product_ids.length > 0) {
      const stmt = db.prepare(
        "INSERT OR IGNORE INTO product_suppliers (product_id, supplier_id, created_at) VALUES (?, ?, ?)"
      );
      for (const pid of data.product_ids) {
        stmt.run(pid, supplierId, now);
      }
    }
    return supplierId;
  });
  return findById(tx());
}

function update(id, data) {
  const db = getDb();
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE suppliers
       SET name = ?, email = ?, phone = ?, address = ?, contact_person = ?, status = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      data.name,
      data.email ?? null,
      data.phone ?? null,
      data.address ?? null,
      data.contact_person ?? null,
      data.status || "active",
      data.notes ?? null,
      now,
      id
    );

    if (Array.isArray(data.product_ids)) {
      db.prepare("DELETE FROM product_suppliers WHERE supplier_id = ?").run(id);
      const stmt = db.prepare(
        "INSERT OR IGNORE INTO product_suppliers (product_id, supplier_id, created_at) VALUES (?, ?, ?)"
      );
      for (const pid of data.product_ids) {
        stmt.run(pid, id, now);
      }
    }
  });
  tx();
  return findById(id);
}

function getProducts(supplierId, { limit = 20, offset = 0 } = {}) {
  const db = getDb();
  const total = db
    .prepare("SELECT COUNT(*) AS cnt FROM product_suppliers WHERE supplier_id = ?")
    .get(supplierId).cnt;

  const items = db
    .prepare(
      `SELECT p.*, c.name AS category_name, ps.supplier_sku, ps.cost_price AS supplier_cost_price
       FROM products p
       INNER JOIN product_suppliers ps ON ps.product_id = p.id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ps.supplier_id = ?
       ORDER BY p.name ASC
       LIMIT ? OFFSET ?`
    )
    .all(supplierId, limit, offset);

  return { items, total };
}

function hasTransactions(supplierId) {
  const db = getDb();
  return Boolean(
    db.prepare("SELECT 1 FROM inventory_transactions WHERE supplier_id = ? LIMIT 1").get(supplierId)
  );
}

function deactivate(id) {
  const db = getDb();
  db.prepare("UPDATE suppliers SET status = 'inactive', updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    id
  );
  return findById(id);
}

function remove(id) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM product_suppliers WHERE supplier_id = ?").run(id);
    return db.prepare("DELETE FROM suppliers WHERE id = ?").run(id).changes;
  });
  return tx();
}

module.exports = {
  findById,
  list,
  create,
  update,
  getProducts,
  hasTransactions,
  deactivate,
  remove,
};
