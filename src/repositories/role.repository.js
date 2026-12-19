const { getDb } = require("../config/database");

function getRolePermissions(roleId) {
  const db = getDb();
  return db
    .prepare(
      `SELECT p.id, p.name, p.description
       FROM permissions p
       INNER JOIN role_permissions rp ON rp.permission_id = p.id
       WHERE rp.role_id = ?
       ORDER BY p.name ASC`
    )
    .all(roleId);
}

function findAll() {
  const db = getDb();
  const roles = db.prepare("SELECT id, name, description, is_system, created_at FROM roles ORDER BY id ASC").all();
  return roles.map((r) => ({
    ...r,
    permissions: getRolePermissions(r.id).map((p) => p.name),
  }));
}

function findById(id) {
  const db = getDb();
  const role = db
    .prepare("SELECT id, name, description, is_system, created_at FROM roles WHERE id = ?")
    .get(id);
  if (!role) return null;
  const perms = getRolePermissions(role.id);
  return {
    ...role,
    permissions: perms.map((p) => p.name),
    permission_details: perms,
  };
}

function findByName(name) {
  const db = getDb();
  return db
    .prepare("SELECT id, name, description, is_system, created_at FROM roles WHERE LOWER(name) = LOWER(?)")
    .get(name);
}

function findByIds(ids) {
  if (!ids || ids.length === 0) return [];
  const db = getDb();
  const placeholders = ids.map(() => "?").join(",");
  return db
    .prepare(`SELECT id, name, description, is_system FROM roles WHERE id IN (${placeholders})`)
    .all(...ids);
}

function findByNames(names) {
  if (!names || names.length === 0) return [];
  const db = getDb();
  const placeholders = names.map(() => "?").join(",");
  return db
    .prepare(`SELECT id, name, description, is_system FROM roles WHERE LOWER(name) IN (${placeholders})`)
    .all(...names.map((n) => n.toLowerCase()));
}

function resolvePermissionIds({ permissionIds, permissionNames }) {
  const db = getDb();
  const ids = new Set();

  if (Array.isArray(permissionIds) && permissionIds.length > 0) {
    const placeholders = permissionIds.map(() => "?").join(",");
    const rows = db.prepare(`SELECT id FROM permissions WHERE id IN (${placeholders})`).all(...permissionIds);
    if (rows.length !== new Set(permissionIds).size) {
      return null;
    }
    rows.forEach((r) => ids.add(r.id));
  }

  if (Array.isArray(permissionNames) && permissionNames.length > 0) {
    const placeholders = permissionNames.map(() => "?").join(",");
    const rows = db
      .prepare(`SELECT id, name FROM permissions WHERE name IN (${placeholders})`)
      .all(...permissionNames);
    if (rows.length !== new Set(permissionNames).size) {
      return null;
    }
    rows.forEach((r) => ids.add(r.id));
  }

  return Array.from(ids);
}

function create({ name, description, permissionIds = [] }) {
  const db = getDb();
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    const info = db
      .prepare("INSERT INTO roles (name, description, is_system, created_at) VALUES (?, ?, 0, ?)")
      .run(name.toLowerCase(), description, now);
    const roleId = Number(info.lastInsertRowid);
    if (permissionIds.length > 0) {
      const stmt = db.prepare("INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)");
      for (const pid of permissionIds) {
        stmt.run(roleId, pid);
      }
    }
    return roleId;
  });
  return findById(tx());
}

function update(id, { name, description, permissionIds }) {
  const db = getDb();
  const tx = db.transaction(() => {
    if (name !== undefined || description !== undefined) {
      const sets = [];
      const params = [];
      if (name !== undefined) {
        sets.push("name = ?");
        params.push(name.toLowerCase());
      }
      if (description !== undefined) {
        sets.push("description = ?");
        params.push(description);
      }
      params.push(id);
      db.prepare(`UPDATE roles SET ${sets.join(", ")} WHERE id = ?`).run(...params);
    }

    if (permissionIds !== undefined) {
      db.prepare("DELETE FROM role_permissions WHERE role_id = ?").run(id);
      const stmt = db.prepare("INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)");
      for (const pid of permissionIds) {
        stmt.run(id, pid);
      }
    }
  });
  tx();
  return findById(id);
}

function countUsersAssigned(roleId) {
  const db = getDb();
  return db.prepare("SELECT COUNT(*) AS cnt FROM user_roles WHERE role_id = ?").get(roleId).cnt;
}

function remove(id) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM role_permissions WHERE role_id = ?").run(id);
    const info = db.prepare("DELETE FROM roles WHERE id = ?").run(id);
    return info.changes;
  });
  return tx();
}

module.exports = {
  getRolePermissions,
  findAll,
  findById,
  findByName,
  findByIds,
  findByNames,
  resolvePermissionIds,
  create,
  update,
  countUsersAssigned,
  remove,
};
