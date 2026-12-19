const bcrypt = require("bcrypt");
const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const userRepository = require("../repositories/user.repository");
const roleRepository = require("../repositories/role.repository");
const auditService = require("./audit.service");

const BCRYPT_ROUNDS = 12;

function resolveRoleIds({ role_ids, roles }) {
  const ids = new Set();

  if (Array.isArray(role_ids) && role_ids.length > 0) {
    const found = roleRepository.findByIds(role_ids);
    if (found.length !== new Set(role_ids).size) {
      throw ApiError.badRequest("One or more specified role IDs do not exist", "INVALID_ROLE");
    }
    found.forEach((r) => ids.add(r.id));
  }

  if (Array.isArray(roles) && roles.length > 0) {
    const found = roleRepository.findByNames(roles);
    if (found.length !== new Set(roles.map((r) => r.toLowerCase())).size) {
      throw ApiError.badRequest("One or more specified role names do not exist", "INVALID_ROLE");
    }
    found.forEach((r) => ids.add(r.id));
  }

  return Array.from(ids);
}

function listUsers(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "u.id",
      name: "u.name",
      email: "u.email",
      status: "u.status",
      created_at: "u.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = userRepository.listUsers({
    search: query.search,
    status: query.status,
    role: query.role,
    page,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    users: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getUserById(id, actor) {
  if (actor && !actor.roles.includes("admin") && !actor.roles.includes("manager") && actor.id !== id) {
    throw ApiError.forbidden("You can only view your own user profile", "FORBIDDEN");
  }

  const user = userRepository.findById(id);
  if (!user) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }
  return user;
}

async function createUser(payload, actorId = null) {
  const existing = userRepository.findByEmail(payload.email);
  if (existing) {
    throw ApiError.conflict("Email address already exists", "EMAIL_ALREADY_EXISTS");
  }

  let roleIds = resolveRoleIds(payload);
  if (roleIds.length === 0) {
    const defaultRole = roleRepository.findByName("employee");
    if (defaultRole) {
      roleIds = [defaultRole.id];
    }
  }

  const passwordHash = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);
  const user = userRepository.createUser({
    name: payload.name,
    email: payload.email,
    passwordHash,
    status: payload.status || "active",
    roleIds,
  });

  auditService.recordAudit({
    userId: actorId,
    action: "USER_CREATE",
    tableName: "users",
    recordId: user.id,
    details: { roles: user.roles },
  });

  return user;
}

async function updateUser(id, payload, actorId = null) {
  const existing = userRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }

  if (payload.email && payload.email.toLowerCase() !== existing.email.toLowerCase()) {
    const emailTaken = userRepository.findByEmail(payload.email);
    if (emailTaken && emailTaken.id !== id) {
      throw ApiError.conflict("Email address already exists", "EMAIL_ALREADY_EXISTS");
    }
  }

  if (payload.status === "inactive" && existing.roles.includes("admin")) {
    const otherAdmins = userRepository.countActiveAdminsExcluding(id);
    if (otherAdmins === 0) {
      throw ApiError.conflict(
        "Cannot deactivate the last active administrator",
        "LAST_ADMIN_PROTECTED"
      );
    }
  }

  const fields = {
    name: payload.name,
    email: payload.email,
    status: payload.status,
  };

  if (payload.password) {
    fields.password = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);
  }

  const updated = userRepository.updateUser(id, fields);

  auditService.recordAudit({
    userId: actorId,
    action: "USER_UPDATE",
    tableName: "users",
    recordId: id,
  });

  return updated;
}

function updateUserStatus(id, status, actorId = null) {
  const existing = userRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }

  if (status === "inactive" && existing.roles.includes("admin")) {
    const otherAdmins = userRepository.countActiveAdminsExcluding(id);
    if (otherAdmins === 0) {
      throw ApiError.conflict(
        "Cannot deactivate the last active administrator",
        "LAST_ADMIN_PROTECTED"
      );
    }
  }

  const updated = userRepository.updateUser(id, { status });

  if (status === "inactive") {
    const db = getDb();
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
      new Date().toISOString(),
      id
    );
  }

  auditService.recordAudit({
    userId: actorId,
    action: "USER_STATUS_CHANGE",
    tableName: "users",
    recordId: id,
    details: { status },
  });

  return updated;
}

function assignUserRoles(id, payload, actorId = null) {
  const existing = userRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }

  const newRoleIds = resolveRoleIds(payload);
  if (newRoleIds.length === 0) {
    throw ApiError.badRequest("At least one valid role is required", "INVALID_ROLE");
  }

  const adminRole = roleRepository.findByName("admin");
  const retainsAdmin = adminRole ? newRoleIds.includes(adminRole.id) : false;

  if (existing.roles.includes("admin") && !retainsAdmin) {
    const otherAdmins = userRepository.countActiveAdminsExcluding(id);
    if (otherAdmins === 0) {
      throw ApiError.conflict(
        "Cannot remove the admin role from the last active administrator",
        "LAST_ADMIN_PROTECTED"
      );
    }
  }

  const updated = userRepository.replaceUserRoles(id, newRoleIds);

  auditService.recordAudit({
    userId: actorId,
    action: "USER_ROLES_UPDATE",
    tableName: "user_roles",
    recordId: id,
    details: { roles: updated.roles },
  });

  return updated;
}

function deleteUser(id, actorId = null) {
  const existing = userRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }

  if (actorId && actorId === id) {
    throw ApiError.conflict("You cannot delete your own account", "SELF_DELETE_FORBIDDEN");
  }

  if (existing.roles.includes("admin")) {
    const otherAdmins = userRepository.countActiveAdminsExcluding(id);
    if (otherAdmins === 0) {
      throw ApiError.conflict(
        "Cannot delete the last active administrator",
        "LAST_ADMIN_PROTECTED"
      );
    }
  }

  const db = getDb();
  const hasReferences = Boolean(
    db.prepare("SELECT 1 FROM employees WHERE user_id = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM orders WHERE created_by = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM inventory_transactions WHERE created_by = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM appointments WHERE created_by = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM notifications WHERE user_id = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM ai_conversations WHERE user_id = ? LIMIT 1").get(id) ||
      db.prepare("SELECT 1 FROM audit_logs WHERE user_id = ? LIMIT 1").get(id)
  );

  if (hasReferences) {
    const updated = updateUserStatus(id, "inactive", actorId);
    return { deleted: false, deactivated: true, user: updated };
  }

  userRepository.deleteUser(id);

  auditService.recordAudit({
    userId: actorId,
    action: "USER_DELETE",
    tableName: "users",
    recordId: id,
  });

  return { deleted: true, deactivated: false };
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
  assignUserRoles,
  deleteUser,
};
