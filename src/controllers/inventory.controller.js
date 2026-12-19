const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const inventoryService = require("../services/inventory.service");

const listInventory = asyncHandler(async (req, res) => {
  const result = inventoryService.listInventory(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Inventory retrieved successfully",
    data: result,
  });
});

const getInventoryByProductId = asyncHandler(async (req, res) => {
  const productId = Number((req.validatedParams || req.params).product_id);
  const item = inventoryService.getInventoryByProductId(productId);
  return ApiResponse.success(res, {
    message: "Product inventory retrieved successfully",
    data: { inventory: item },
  });
});

const updateInventorySettings = asyncHandler(async (req, res) => {
  const productId = Number((req.validatedParams || req.params).product_id);
  const result = inventoryService.updateInventorySettings(productId, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Inventory updated successfully",
    data: result,
  });
});

const stockIn = asyncHandler(async (req, res) => {
  const result = inventoryService.stockIn(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Stock added successfully",
    data: result,
  });
});

const stockOut = asyncHandler(async (req, res) => {
  const result = inventoryService.stockOut(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Stock deducted successfully",
    data: result,
  });
});

const adjustStock = asyncHandler(async (req, res) => {
  const result = inventoryService.adjustStock(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Inventory adjusted successfully",
    data: result,
  });
});

const listTransactions = asyncHandler(async (req, res) => {
  const result = inventoryService.listTransactions(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Inventory transactions retrieved successfully",
    data: result,
  });
});

const getTransactionById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const transaction = inventoryService.getTransactionById(id);
  return ApiResponse.success(res, {
    message: "Inventory transaction retrieved successfully",
    data: { transaction },
  });
});

const getLowStockProducts = asyncHandler(async (req, res) => {
  const result = inventoryService.getLowStockProducts(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Low-stock products retrieved successfully",
    data: result,
  });
});

const getOutOfStockProducts = asyncHandler(async (req, res) => {
  const result = inventoryService.getOutOfStockProducts(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Out-of-stock products retrieved successfully",
    data: result,
  });
});

const getInventorySummary = asyncHandler(async (_req, res) => {
  const summary = inventoryService.getInventorySummary();
  return ApiResponse.success(res, {
    message: "Inventory summary retrieved successfully",
    data: { summary },
  });
});

const getProductTransactions = asyncHandler(async (req, res) => {
  const productId = Number((req.validatedParams || req.params).product_id);
  const result = inventoryService.getProductTransactions(
    productId,
    req.validatedQuery || req.query
  );
  return ApiResponse.success(res, {
    message: "Product inventory transactions retrieved successfully",
    data: result,
  });
});

module.exports = {
  listInventory,
  getInventoryByProductId,
  updateInventorySettings,
  stockIn,
  stockOut,
  adjustStock,
  listTransactions,
  getTransactionById,
  getLowStockProducts,
  getOutOfStockProducts,
  getInventorySummary,
  getProductTransactions,
};
