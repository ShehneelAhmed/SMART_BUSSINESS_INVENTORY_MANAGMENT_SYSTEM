const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const userService = require("../services/user.service");

const listUsers = asyncHandler(async (req, res) => {
  const result = userService.listUsers(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Users retrieved successfully",
    data: result,
  });
});

const getUserById = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const user = userService.getUserById(Number(id), req.user);
  return ApiResponse.success(res, {
    message: "User retrieved successfully",
    data: { user },
  });
});

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "User created successfully",
    data: { user },
  });
});

const updateUser = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const user = await userService.updateUser(Number(id), req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "User updated successfully",
    data: { user },
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const user = userService.updateUserStatus(Number(id), req.body.status, req.user?.id);
  return ApiResponse.success(res, {
    message: "User status updated successfully",
    data: { user },
  });
});

const assignUserRoles = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const user = userService.assignUserRoles(Number(id), req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "User roles updated successfully",
    data: { user },
  });
});

const deleteUser = asyncHandler(async (req, res) => {
  const id = (req.validatedParams || req.params).id;
  const result = userService.deleteUser(Number(id), req.user?.id);
  return ApiResponse.success(res, {
    message: result.deactivated ? "User deactivated because operational records exist" : "User deleted successfully",
    data: result,
  });
});

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
  assignUserRoles,
  deleteUser,
};
