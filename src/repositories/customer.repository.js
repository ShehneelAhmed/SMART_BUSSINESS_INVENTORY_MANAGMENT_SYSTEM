const { getDb } = require("../config/database");

function findById(id) {
  const db = getDb();
  const customer = db.prepare("SELECT * FROM customers WHERE id = ?").get(id);
  if (!customer) return null;

  const orderStats = db
    .prepare(
      `SELECT COUNT(*) AS order_count,
              COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS total_spent
       FROM orders WHERE customer_id = ?`
    )
    .get(id);

  const apptStats = db
    .prepare("SELECT COUNT(*) AS appointment_count FROM appointments WHERE customer_id = ?")
    .get(id);

  return {
    ...customer,
    order_count: orderStats.order_count || 0,
    appointment_count: apptStats.appointment_count || 0,
    total_spent: Math.round((orderStats.total_spent || 0) * 100) / 100,
  };
}

function findByEmail(email) {
  if (!email) return null;
  const db = getDb();
  return db
    .prepare("SELECT * FROM customers WHERE LOWER(email) = LOWER(?)")
    .get(email);
}

function list({ search, email, phone, status, limit = 20, offset = 0, sortBy = "c.id", order = "DESC" }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(
      "(LOWER(c.name) LIKE LOWER(?) OR LOWER(COALESCE(c.email, '')) LIKE LOWER(?) OR COALESCE(c.phone, '') LIKE ?)"
    );
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (email) {
    conditions.push("LOWER(COALESCE(c.email, '')) LIKE LOWER(?)");
    params.push(`%${email}%`);
  }
  if (phone) {
    conditions.push("COALESCE(c.phone, '') LIKE ?");
    params.push(`%${phone}%`);
  }
  if (status) {
    conditions.push("c.status = ?");
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM customers c ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS order_count,
        (SELECT COUNT(*) FROM appointments a WHERE a.customer_id = c.id) AS appointment_count
       FROM customers c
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
  const info = db
    .prepare(
      `INSERT INTO customers (name, email, phone, address, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      data.name,
      data.email ? data.email.toLowerCase() : null,
      data.phone ?? null,
      data.address ?? null,
      data.notes ?? null,
      data.status || "active",
      now,
      now
    );

  return findById(Number(info.lastInsertRowid));
}

function update(id, fields) {
  const db = getDb();
  const allowed = ["name", "email", "phone", "address", "notes", "status"];
  const sets = [];
  const params = [];

  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) {
      sets.push(`${key} = ?`);
      params.push(key === "email" && fields[key] ? String(fields[key]).toLowerCase() : fields[key]);
    }
  }

  if (sets.length > 0) {
    sets.push("updated_at = ?");
    params.push(new Date().toISOString(), id);
    db.prepare(`UPDATE customers SET ${sets.join(", ")} WHERE id = ?`).run(...params);
  }

  return findById(id);
}

function hasActivity(id) {
  const db = getDb();
  return Boolean(
    db.prepare("SELECT 1 FROM orders WHERE customer_id = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM appointments WHERE customer_id = ? LIMIT 1").get(id)
  );
}

function remove(id) {
  const db = getDb();
  return db.prepare("DELETE FROM customers WHERE id = ?").run(id).changes;
}

module.exports = {
  findById,
  findByEmail,
  list,
  create,
  update,
  hasActivity,
  remove,
};
