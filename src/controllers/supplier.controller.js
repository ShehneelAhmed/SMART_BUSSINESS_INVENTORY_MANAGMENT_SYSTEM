const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const supplierService = require("../services/supplier.service");

const listSuppliers = asyncHandler(async (req, res) => {
  const result = supplierService.listSuppliers(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Suppliers retrieved successfully",
    data: result,
  });
});

const getSupplierById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const supplier = supplierService.getSupplierById(id);
  return ApiResponse.success(res, {
    message: "Supplier retrieved successfully",
    data: { supplier },
  });
});

const createSupplier = asyncHandler(async (req, res) => {
  const supplier = supplierService.createSupplier(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Supplier created successfully",
    data: { supplier },
  });
});

const updateSupplier = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const supplier = supplierService.updateSupplier(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Supplier updated successfully",
    data: { supplier },
  });
});

const deleteSupplier = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = supplierService.deleteSupplier(id, req.user?.id);
  return ApiResponse.success(res, {
    message: result.deactivated
      ? "Supplier deactivated because transaction history exists"
      : "Supplier deleted successfully",
    data: result,
  });
});

const getSupplierProducts = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = supplierService.getSupplierProducts(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Supplier products retrieved successfully",
    data: result,
  });
});

const getSupplierTransactions = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = supplierService.getSupplierTransactions(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Supplier transactions retrieved successfully",
    data: result,
  });
});

module.exports = {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierProducts,
  getSupplierTransactions,
};
