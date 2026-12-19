const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const categoryService = require("../services/category.service");

const listCategories = asyncHandler(async (req, res) => {
  const result = categoryService.listCategories(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Categories retrieved successfully",
    data: result,
  });
});

const getCategoryById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const category = categoryService.getCategoryById(id);
  return ApiResponse.success(res, {
    message: "Category retrieved successfully",
    data: { category },
  });
});

const createCategory = asyncHandler(async (req, res) => {
  const category = categoryService.createCategory(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Category created successfully",
    data: { category },
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const category = categoryService.updateCategory(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Category updated successfully",
    data: { category },
  });
});

const deleteCategory = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = categoryService.deleteCategory(id, req.user?.id);
  return ApiResponse.success(res, {
    message: "Category deleted successfully",
    data: result,
  });
});

const getCategoryProducts = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = categoryService.getCategoryProducts(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Category products retrieved successfully",
    data: result,
  });
});

module.exports = {
  listCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getCategoryProducts,
};
