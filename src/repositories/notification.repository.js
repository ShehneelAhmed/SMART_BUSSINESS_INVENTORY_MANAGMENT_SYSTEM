const { getDb } = require("../config/database");

function createForUser({ userId, title, message, type = "info", referenceType = null, referenceId = null }) {
  const db = getDb();
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(userId, title, message, type, referenceType, referenceId, now);

  return db.prepare("SELECT * FROM notifications WHERE id = ?").get(info.lastInsertRowid);
}

function createForRoles(roleNames, { title, message, type = "info", referenceType = null, referenceId = null }) {
  const db = getDb();
  if (!roleNames || roleNames.length === 0) return [];
  const placeholders = roleNames.map(() => "?").join(",");
  const users = db
    .prepare(
      `SELECT DISTINCT u.id
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE u.status = 'active' AND r.name IN (${placeholders})`
    )
    .all(...roleNames);

  const now = new Date().toISOString();
  const insertStmt = db.prepare(
    `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  );

  const createdIds = [];
  const tx = db.transaction(() => {
    for (const u of users) {
      const info = insertStmt.run(u.id, title, message, type, referenceType, referenceId, now);
      createdIds.push(Number(info.lastInsertRowid));
    }
  });
  tx();
  return createdIds;
}

function listForUser(userId, { isRead, limit = 20, offset = 0 } = {}) {
  const db = getDb();
  const conditions = ["user_id = ?"];
  const params = [userId];

  if (isRead !== undefined) {
    conditions.push("is_read = ?");
    params.push(isRead ? 1 : 0);
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM notifications ${whereClause}`).get(...params).cnt;
  const unreadCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0")
    .get(userId).cnt;

  const items = db
    .prepare(
      `SELECT * FROM notifications ${whereClause} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return { items, total, unread_count: unreadCount };
}

function findById(id) {
  const db = getDb();
  return db.prepare("SELECT * FROM notifications WHERE id = ?").get(id);
}

function markAsRead(id, userId) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    "UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ? AND user_id = ?"
  ).run(now, id, userId);
  return findById(id);
}

function markAllAsRead(userId) {
  const db = getDb();
  const now = new Date().toISOString();
  const info = db
    .prepare("UPDATE notifications SET is_read = 1, read_at = ? WHERE user_id = ? AND is_read = 0")
    .run(now, userId);
  return info.changes;
}

function remove(id, userId) {
  const db = getDb();
  const info = db.prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?").run(id, userId);
  return info.changes;
}

module.exports = {
  createForUser,
  createForRoles,
  listForUser,
  findById,
  markAsRead,
  markAllAsRead,
  remove,
};
