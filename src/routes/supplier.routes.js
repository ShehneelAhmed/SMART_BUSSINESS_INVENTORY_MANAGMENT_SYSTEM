const express = require("express");
const supplierController = require("../controllers/supplier.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  supplierIdParamSchema,
  listSuppliersQuerySchema,
  createSupplierSchema,
  updateSupplierSchema,
} = require("../validations/supplier.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  authorizePermissions("suppliers:read"),
  validate({ query: listSuppliersQuerySchema }),
  supplierController.listSuppliers
);

router.post(
  "/",
  authorizePermissions("suppliers:write"),
  validate({ body: createSupplierSchema }),
  supplierController.createSupplier
);

router.get(
  "/:id/products",
  authorizePermissions("suppliers:read"),
  validate({ params: supplierIdParamSchema }),
  supplierController.getSupplierProducts
);

router.get(
  "/:id/transactions",
  authorizePermissions("suppliers:read"),
  validate({ params: supplierIdParamSchema }),
  supplierController.getSupplierTransactions
);

router.get(
  "/:id",
  authorizePermissions("suppliers:read"),
  validate({ params: supplierIdParamSchema }),
  supplierController.getSupplierById
);

router.put(
  "/:id",
  authorizePermissions("suppliers:write"),
  validate({ params: supplierIdParamSchema, body: updateSupplierSchema }),
  supplierController.updateSupplier
);

router.delete(
  "/:id",
  authorizePermissions("suppliers:write"),
  validate({ params: supplierIdParamSchema }),
  supplierController.deleteSupplier
);

module.exports = router;
