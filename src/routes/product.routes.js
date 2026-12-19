const express = require("express");
const productController = require("../controllers/product.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  productIdParamSchema,
  productSkuParamSchema,
  listProductsQuerySchema,
  createProductSchema,
  putProductSchema,
  patchProductSchema,
  updateProductStatusSchema,
} = require("../validations/product.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/search",
  authorizePermissions("products:read"),
  validate({ query: listProductsQuerySchema }),
  productController.searchProducts
);

router.get(
  "/sku/:sku",
  authorizePermissions("products:read"),
  validate({ params: productSkuParamSchema }),
  productController.getProductBySku
);

router.get(
  "/",
  authorizePermissions("products:read"),
  validate({ query: listProductsQuerySchema }),
  productController.listProducts
);

router.post(
  "/",
  authorizePermissions("products:write"),
  validate({ body: createProductSchema }),
  productController.createProduct
);

router.get(
  "/:id/history",
  authorizePermissions("products:read"),
  validate({ params: productIdParamSchema }),
  productController.getProductHistory
);

router.patch(
  "/:id/status",
  authorizePermissions("products:write"),
  validate({ params: productIdParamSchema, body: updateProductStatusSchema }),
  productController.updateProductStatus
);

router.get(
  "/:id",
  authorizePermissions("products:read"),
  validate({ params: productIdParamSchema }),
  productController.getProductById
);

router.put(
  "/:id",
  authorizePermissions("products:write"),
  validate({ params: productIdParamSchema, body: putProductSchema }),
  productController.updateProduct
);

router.patch(
  "/:id",
  authorizePermissions("products:write"),
  validate({ params: productIdParamSchema, body: patchProductSchema }),
  productController.updateProduct
);

router.delete(
  "/:id",
  authorizePermissions("products:write"),
  validate({ params: productIdParamSchema }),
  productController.deleteProduct
);

module.exports = router;
