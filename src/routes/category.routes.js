const express = require("express");
const categoryController = require("../controllers/category.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  categoryIdParamSchema,
  listCategoriesQuerySchema,
  createCategorySchema,
  updateCategorySchema,
} = require("../validations/category.validation");
const { listProductsQuerySchema } = require("../validations/product.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  authorizePermissions("products:read"),
  validate({ query: listCategoriesQuerySchema }),
  categoryController.listCategories
);

router.post(
  "/",
  authorizePermissions("products:write"),
  validate({ body: createCategorySchema }),
  categoryController.createCategory
);

router.get(
  "/:id/products",
  authorizePermissions("products:read"),
  validate({ params: categoryIdParamSchema, query: listProductsQuerySchema }),
  categoryController.getCategoryProducts
);

router.get(
  "/:id",
  authorizePermissions("products:read"),
  validate({ params: categoryIdParamSchema }),
  categoryController.getCategoryById
);

router.put(
  "/:id",
  authorizePermissions("products:write"),
  validate({ params: categoryIdParamSchema, body: updateCategorySchema }),
  categoryController.updateCategory
);

router.delete(
  "/:id",
  authorizePermissions("products:write"),
  validate({ params: categoryIdParamSchema }),
  categoryController.deleteCategory
);

module.exports = router;
