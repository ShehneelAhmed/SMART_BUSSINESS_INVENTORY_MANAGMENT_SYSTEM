const { getDb } = require("../config/database");

function getUserRoles(userId) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.id, r.name, r.description
       FROM roles r
       INNER JOIN user_roles ur ON ur.role_id = r.id
       WHERE ur.user_id = ?
       ORDER BY r.id ASC`
    )
    .all(userId);
  return rows;
}

function getUserPermissions(userId) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT p.name
       FROM permissions p
       INNER JOIN role_permissions rp ON rp.permission_id = p.id
       INNER JOIN user_roles ur ON ur.role_id = rp.role_id
       WHERE ur.user_id = ?
       ORDER BY p.name ASC`
    )
    .all(userId);
  return rows.map((r) => r.name);
}

function findById(id, { includePassword = false } = {}) {
  const db = getDb();
  const cols = includePassword
    ? "id, name, email, password, status, created_at, updated_at, last_login_at"
    : "id, name, email, status, created_at, updated_at, last_login_at";
  const user = db.prepare(`SELECT ${cols} FROM users WHERE id = ?`).get(id);
  if (!user) return null;

  const roles = getUserRoles(user.id);
  const permissions = getUserPermissions(user.id);
  return {
    ...user,
    roles: roles.map((r) => r.name),
    role_details: roles,
    permissions,
  };
}

function findByEmail(email, { includePassword = false } = {}) {
  const db = getDb();
  const cols = includePassword
    ? "id, name, email, password, status, created_at, updated_at, last_login_at"
    : "id, name, email, status, created_at, updated_at, last_login_at";
  const user = db
    .prepare(`SELECT ${cols} FROM users WHERE LOWER(email) = LOWER(?)`)
    .get(email);
  if (!user) return null;

  const roles = getUserRoles(user.id);
  const permissions = getUserPermissions(user.id);
  return {
    ...user,
    roles: roles.map((r) => r.name),
    role_details: roles,
    permissions,
  };
}

function listUsers({ search, status, role, page = 1, limit = 20, offset = 0, sortBy = "u.id", order = "DESC" }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push("(LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))");
    params.push(`%${search}%`, `%${search}%`);
  }

  if (status) {
    conditions.push("u.status = ?");
    params.push(status);
  }

  if (role) {
    conditions.push(
      "EXISTS (SELECT 1 FROM user_roles ur2 INNER JOIN roles r2 ON r2.id = ur2.role_id WHERE ur2.user_id = u.id AND r2.name = ?)"
    );
    params.push(role);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM users u ${whereClause}`)
    .get(...params);

  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.status, u.created_at, u.updated_at, u.last_login_at
       FROM users u
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const enriched = users.map((u) => {
    const roles = getUserRoles(u.id);
    return {
      ...u,
      roles: roles.map((r) => r.name),
      role_details: roles,
    };
  });

  return {
    items: enriched,
    total: totalRow.total,
  };
}

function createUser({ name, email, passwordHash, status = "active", roleIds = [] }) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (name, email, password, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(name, email.toLowerCase(), passwordHash, status, now, now);

    const userId = Number(info.lastInsertRowid);
    if (roleIds.length > 0) {
      const insertUr = db.prepare("INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)");
      for (const roleId of roleIds) {
        insertUr.run(userId, roleId);
      }
    }
    return userId;
  });

  const userId = tx();
  return findById(userId);
}

function updateUser(id, fields) {
  const db = getDb();
  const allowed = ["name", "email", "password", "status", "last_login_at"];
  const sets = [];
  const params = [];

  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined) {
      sets.push(`${key} = ?`);
      params.push(key === "email" ? String(fields[key]).toLowerCase() : fields[key]);
    }
  }

  if (sets.length === 0) {
    return findById(id);
  }

  sets.push("updated_at = ?");
  params.push(new Date().toISOString());
  params.push(id);

  db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).run(...params);
  return findById(id);
}

function replaceUserRoles(userId, roleIds) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM user_roles WHERE user_id = ?").run(userId);
    const insertStmt = db.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
    for (const roleId of roleIds) {
      insertStmt.run(userId, roleId);
    }
  });
  tx();
  return findById(userId);
}

function countActiveAdminsExcluding(excludeUserId = null) {
  const db = getDb();
  const sql = excludeUserId
    ? `SELECT COUNT(DISTINCT u.id) AS cnt
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE r.name = 'admin' AND u.status = 'active' AND u.id != ?`
    : `SELECT COUNT(DISTINCT u.id) AS cnt
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE r.name = 'admin' AND u.status = 'active'`;
  const row = excludeUserId ? db.prepare(sql).get(excludeUserId) : db.prepare(sql).get();
  return row.cnt;
}

function deleteUser(id) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM user_roles WHERE user_id = ?").run(id);
    db.prepare("DELETE FROM refresh_tokens WHERE user_id = ?").run(id);
    db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(id);
    const info = db.prepare("DELETE FROM users WHERE id = ?").run(id);
    return info.changes;
  });
  return tx();
}

module.exports = {
  getUserRoles,
  getUserPermissions,
  findById,
  findByEmail,
  listUsers,
  createUser,
  updateUser,
  replaceUserRoles,
  countActiveAdminsExcluding,
  deleteUser,
};
