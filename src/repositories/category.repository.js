const { getDb } = require("../config/database");

function findById(id) {
  const db = getDb();
  const cat = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
  if (!cat) return null;

  const parent = cat.parent_id
    ? db.prepare("SELECT id, name FROM categories WHERE id = ?").get(cat.parent_id)
    : null;
  const children = db
    .prepare("SELECT id, name, status FROM categories WHERE parent_id = ? ORDER BY name ASC")
    .all(cat.id);
  const productCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?")
    .get(cat.id).cnt;

  return {
    ...cat,
    parent,
    children,
    product_count: productCount,
  };
}

function list({ search, parentId, status, limit = 20, offset = 0, sortBy = "c.id", order = "DESC" }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push("(LOWER(c.name) LIKE LOWER(?) OR LOWER(COALESCE(c.description, '')) LIKE LOWER(?))");
    params.push(`%${search}%`, `%${search}%`);
  }
  if (parentId !== undefined) {
    conditions.push("c.parent_id = ?");
    params.push(parentId);
  }
  if (status) {
    conditions.push("c.status = ?");
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM categories c ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT c.*, p.name AS parent_name,
        (SELECT COUNT(*) FROM categories ch WHERE ch.parent_id = c.id) AS children_count,
        (SELECT COUNT(*) FROM products pr WHERE pr.category_id = c.id) AS product_count
       FROM categories c
       LEFT JOIN categories p ON p.id = c.parent_id
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return { items, total };
}

function create({ name, description = null, parentId = null, status = "active" }) {
  const db = getDb();
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO categories (name, description, parent_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name, description, parentId, status, now, now);
  return findById(Number(info.lastInsertRowid));
}

function update(id, { name, description, parentId, status }) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE categories
     SET name = ?, description = ?, parent_id = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(name, description ?? null, parentId ?? null, status || "active", now, id);
  return findById(id);
}

function countChildren(id) {
  const db = getDb();
  return db.prepare("SELECT COUNT(*) AS cnt FROM categories WHERE parent_id = ?").get(id).cnt;
}

function countProducts(id) {
  const db = getDb();
  return db.prepare("SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?").get(id).cnt;
}

function remove(id) {
  const db = getDb();
  return db.prepare("DELETE FROM categories WHERE id = ?").run(id).changes;
}

module.exports = {
  findById,
  list,
  create,
  update,
  countChildren,
  countProducts,
  remove,
};
