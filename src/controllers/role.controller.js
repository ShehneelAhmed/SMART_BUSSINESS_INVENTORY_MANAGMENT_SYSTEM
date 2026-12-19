const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const roleService = require("../services/role.service");

const listRoles = asyncHandler(async (_req, res) => {
  const roles = roleService.listRoles();
  return ApiResponse.success(res, {
    message: "Roles retrieved successfully",
    data: { roles },
  });
});

const getRoleById = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const role = roleService.getRoleById(Number(id));
  return ApiResponse.success(res, {
    message: "Role retrieved successfully",
    data: { role },
  });
});

const createRole = asyncHandler(async (req, res) => {
  const role = roleService.createRole(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Role created successfully",
    data: { role },
  });
});

const updateRole = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const role = roleService.updateRole(Number(id), req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Role updated successfully",
    data: { role },
  });
});

const deleteRole = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const result = roleService.deleteRole(Number(id), req.user?.id);
  return ApiResponse.success(res, {
    message: "Role deleted successfully",
    data: result,
  });
});

module.exports = {
  listRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
