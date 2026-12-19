const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const customerService = require("../services/customer.service");

const listCustomers = asyncHandler(async (req, res) => {
  const result = customerService.listCustomers(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Customers retrieved successfully",
    data: result,
  });
});

const searchCustomers = asyncHandler(async (req, res) => {
  const result = customerService.listCustomers(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Customer search completed successfully",
    data: result,
  });
});

const getCustomerById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const customer = customerService.getCustomerById(id);
  return ApiResponse.success(res, {
    message: "Customer retrieved successfully",
    data: { customer },
  });
});

const createCustomer = asyncHandler(async (req, res) => {
  const customer = customerService.createCustomer(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Customer created successfully",
    data: { customer },
  });
});

const updateCustomer = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const customer = customerService.updateCustomer(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Customer updated successfully",
    data: { customer },
  });
});

const deleteCustomer = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = customerService.deleteCustomer(id, req.user?.id);
  return ApiResponse.success(res, {
    message: result.deactivated
      ? "Customer deactivated because order or appointment history exists"
      : "Customer deleted successfully",
    data: result,
  });
});

const getCustomerOrders = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = customerService.getCustomerOrders(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Customer orders retrieved successfully",
    data: result,
  });
});

const getCustomerAppointments = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = customerService.getCustomerAppointments(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Customer appointments retrieved successfully",
    data: result,
  });
});

const getCustomerHistory = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = customerService.getCustomerHistory(id);
  return ApiResponse.success(res, {
    message: "Customer history retrieved successfully",
    data: result,
  });
});

module.exports = {
  listCustomers,
  searchCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerOrders,
  getCustomerAppointments,
  getCustomerHistory,
};
