const ApiError = require("../utils/ApiError");
const roleRepository = require("../repositories/role.repository");
const auditService = require("./audit.service");

function listRoles() {
  return roleRepository.findAll();
}

function getRoleById(id) {
  const role = roleRepository.findById(id);
  if (!role) {
    throw ApiError.notFound("Role not found", "ROLE_NOT_FOUND");
  }
  return role;
}

function createRole(payload, actorId = null) {
  const existing = roleRepository.findByName(payload.name);
  if (existing) {
    throw ApiError.conflict("A role with this name already exists", "ROLE_ALREADY_EXISTS");
  }

  let permissionIds = [];
  if (payload.permission_ids || payload.permissions) {
    const resolved = roleRepository.resolvePermissionIds({
      permissionIds: payload.permission_ids,
      permissionNames: payload.permissions,
    });
    if (resolved === null) {
      throw ApiError.badRequest("One or more specified permissions are invalid", "INVALID_PERMISSION");
    }
    permissionIds = resolved;
  }

  const role = roleRepository.create({
    name: payload.name,
    description: payload.description,
    permissionIds,
  });

  auditService.recordAudit({
    userId: actorId,
    action: "ROLE_CREATE",
    tableName: "roles",
    recordId: role.id,
  });

  return role;
}

function updateRole(id, payload, actorId = null) {
  const existing = roleRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Role not found", "ROLE_NOT_FOUND");
  }

  if (existing.is_system === 1 && payload.name && payload.name.toLowerCase() !== existing.name.toLowerCase()) {
    throw ApiError.forbidden("System roles cannot be renamed", "SYSTEM_ROLE_LOCKED");
  }

  if (payload.name && payload.name.toLowerCase() !== existing.name.toLowerCase()) {
    const nameTaken = roleRepository.findByName(payload.name);
    if (nameTaken && nameTaken.id !== id) {
      throw ApiError.conflict("A role with this name already exists", "ROLE_ALREADY_EXISTS");
    }
  }

  let permissionIds;
  if (payload.permission_ids !== undefined || payload.permissions !== undefined) {
    const resolved = roleRepository.resolvePermissionIds({
      permissionIds: payload.permission_ids,
      permissionNames: payload.permissions,
    });
    if (resolved === null) {
      throw ApiError.badRequest("One or more specified permissions are invalid", "INVALID_PERMISSION");
    }
    permissionIds = resolved;
  }

  const updated = roleRepository.update(id, {
    name: payload.name,
    description: payload.description,
    permissionIds,
  });

  auditService.recordAudit({
    userId: actorId,
    action: "ROLE_UPDATE",
    tableName: "roles",
    recordId: id,
  });

  return updated;
}

function deleteRole(id, actorId = null) {
  const existing = roleRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Role not found", "ROLE_NOT_FOUND");
  }

  if (existing.is_system === 1) {
    throw ApiError.forbidden("Default system roles cannot be deleted", "SYSTEM_ROLE_LOCKED");
  }

  const assignedCount = roleRepository.countUsersAssigned(id);
  if (assignedCount > 0) {
    throw ApiError.conflict(
      "Cannot delete role while it is still assigned to users",
      "ROLE_IN_USE"
    );
  }

  roleRepository.remove(id);

  auditService.recordAudit({
    userId: actorId,
    action: "ROLE_DELETE",
    tableName: "roles",
    recordId: id,
  });

  return { deleted: true };
}

module.exports = {
  listRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
