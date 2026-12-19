const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const productService = require("../services/product.service");

const listProducts = asyncHandler(async (req, res) => {
  const result = productService.listProducts(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Products retrieved successfully",
    data: result,
  });
});

const searchProducts = asyncHandler(async (req, res) => {
  const result = productService.listProducts(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Product search completed successfully",
    data: result,
  });
});

const getProductBySku = asyncHandler(async (req, res) => {
  const { sku } = req.validatedParams || req.params;
  const product = productService.getProductBySku(sku);
  return ApiResponse.success(res, {
    message: "Product retrieved successfully",
    data: { product },
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const product = productService.getProductById(id);
  return ApiResponse.success(res, {
    message: "Product retrieved successfully",
    data: { product },
  });
});

const createProduct = asyncHandler(async (req, res) => {
  const product = productService.createProduct(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Product created successfully",
    data: { product },
  });
});

const updateProduct = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const product = productService.updateProduct(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Product updated successfully",
    data: { product },
  });
});

const updateProductStatus = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const product = productService.updateProductStatus(id, req.body.status, req.user?.id);
  return ApiResponse.success(res, {
    message: "Product status updated successfully",
    data: { product },
  });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = productService.deleteProduct(id, req.user?.id);
  return ApiResponse.success(res, {
    message: result.deactivated
      ? "Product deactivated because order or inventory history exists"
      : "Product deleted successfully",
    data: result,
  });
});

const getProductHistory = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = productService.getProductHistory(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Product history retrieved successfully",
    data: result,
  });
});

module.exports = {
  listProducts,
  searchProducts,
  getProductBySku,
  getProductById,
  createProduct,
  updateProduct,
  updateProductStatus,
  deleteProduct,
  getProductHistory,
};
