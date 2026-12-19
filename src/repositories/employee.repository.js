const { getDb } = require("../config/database");

function getWorkingHours(employeeId) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, employee_id, day_of_week, start_time, end_time, is_available
       FROM working_hours
       WHERE employee_id = ?
       ORDER BY CASE day_of_week
         WHEN 'monday' THEN 1
         WHEN 'tuesday' THEN 2
         WHEN 'wednesday' THEN 3
         WHEN 'thursday' THEN 4
         WHEN 'friday' THEN 5
         WHEN 'saturday' THEN 6
         WHEN 'sunday' THEN 7
       END ASC`
    )
    .all(employeeId)
    .map((wh) => ({
      ...wh,
      is_available: Boolean(wh.is_available),
    }));
}

function findById(id) {
  const db = getDb();
  const employee = db
    .prepare(
      `SELECT e.*, u.email AS user_email
       FROM employees e
       LEFT JOIN users u ON u.id = e.user_id
       WHERE e.id = ?`
    )
    .get(id);
  if (!employee) return null;

  return {
    ...employee,
    working_hours: getWorkingHours(employee.id),
  };
}

function findByUserId(userId) {
  const db = getDb();
  return db.prepare("SELECT * FROM employees WHERE user_id = ?").get(userId);
}

function list({ search, status, designation, limit = 20, offset = 0, sortBy = "e.id", order = "DESC" }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(
      "(LOWER(e.name) LIKE LOWER(?) OR LOWER(COALESCE(e.email, '')) LIKE LOWER(?) OR LOWER(COALESCE(e.designation, '')) LIKE LOWER(?))"
    );
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (status) {
    conditions.push("e.status = ?");
    params.push(status);
  }
  if (designation) {
    conditions.push("LOWER(COALESCE(e.designation, '')) LIKE LOWER(?)");
    params.push(`%${designation}%`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM employees e ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT e.*
       FROM employees e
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
        `INSERT INTO employees (user_id, name, email, phone, designation, status, bio, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.user_id ?? null,
        data.name,
        data.email ? data.email.toLowerCase() : null,
        data.phone ?? null,
        data.designation ?? null,
        data.status || "active",
        data.bio ?? null,
        now,
        now
      );

    const employeeId = Number(info.lastInsertRowid);
    if (Array.isArray(data.working_hours) && data.working_hours.length > 0) {
      upsertWorkingHoursInTx(db, employeeId, data.working_hours);
    }

    return employeeId;
  });

  return findById(tx());
}

function update(id, data) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE employees
     SET user_id = ?, name = ?, email = ?, phone = ?, designation = ?, status = ?, bio = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    data.user_id ?? null,
    data.name,
    data.email ? data.email.toLowerCase() : null,
    data.phone ?? null,
    data.designation ?? null,
    data.status || "active",
    data.bio ?? null,
    now,
    id
  );
  return findById(id);
}

function upsertWorkingHoursInTx(db, employeeId, entries) {
  const stmt = db.prepare(`
    INSERT INTO working_hours (employee_id, day_of_week, start_time, end_time, is_available)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, day_of_week) DO UPDATE SET
      start_time = excluded.start_time,
      end_time = excluded.end_time,
      is_available = excluded.is_available
  `);

  for (const entry of entries) {
    stmt.run(
      employeeId,
      entry.day_of_week,
      entry.is_available ? entry.start_time : null,
      entry.is_available ? entry.end_time : null,
      entry.is_available ? 1 : 0
    );
  }
}

function setWorkingHours(employeeId, entries) {
  const db = getDb();
  db.transaction(() => {
    upsertWorkingHoursInTx(db, employeeId, entries);
  })();
  return getWorkingHours(employeeId);
}

function hasAppointments(employeeId) {
  const db = getDb();
  return Boolean(
    db.prepare("SELECT 1 FROM appointments WHERE employee_id = ? LIMIT 1").get(employeeId)
  );
}

function deactivate(id) {
  const db = getDb();
  db.prepare("UPDATE employees SET status = 'inactive', updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    id
  );
  return findById(id);
}

function remove(id) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM working_hours WHERE employee_id = ?").run(id);
    return db.prepare("DELETE FROM employees WHERE id = ?").run(id).changes;
  });
  return tx();
}

module.exports = {
  getWorkingHours,
  findById,
  findByUserId,
  list,
  create,
  update,
  setWorkingHours,
  hasAppointments,
  deactivate,
  remove,
};
