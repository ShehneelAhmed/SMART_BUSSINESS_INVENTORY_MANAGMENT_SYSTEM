const express = require("express");
const inventoryController = require("../controllers/inventory.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  inventoryProductParamSchema,
  transactionIdParamSchema,
  listInventoryQuerySchema,
  listTransactionsQuerySchema,
  stockInSchema,
  stockOutSchema,
  adjustmentSchema,
  updateInventorySettingsSchema,
} = require("../validations/inventory.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/summary",
  authorizePermissions("inventory:read"),
  inventoryController.getInventorySummary
);

router.get(
  "/low-stock",
  authorizePermissions("inventory:read"),
  validate({ query: listInventoryQuerySchema }),
  inventoryController.getLowStockProducts
);

router.get(
  "/out-of-stock",
  authorizePermissions("inventory:read"),
  validate({ query: listInventoryQuerySchema }),
  inventoryController.getOutOfStockProducts
);

router.get(
  "/transactions",
  authorizePermissions("inventory:read"),
  validate({ query: listTransactionsQuerySchema }),
  inventoryController.listTransactions
);

router.get(
  "/transactions/:id",
  authorizePermissions("inventory:read"),
  validate({ params: transactionIdParamSchema }),
  inventoryController.getTransactionById
);

router.post(
  "/stock-in",
  authorizePermissions("inventory:write"),
  validate({ body: stockInSchema }),
  inventoryController.stockIn
);

router.post(
  "/stock-out",
  authorizePermissions("inventory:write"),
  validate({ body: stockOutSchema }),
  inventoryController.stockOut
);

router.post(
  "/adjustments",
  authorizePermissions("inventory:write"),
  validate({ body: adjustmentSchema }),
  inventoryController.adjustStock
);

router.get(
  "/",
  authorizePermissions("inventory:read"),
  validate({ query: listInventoryQuerySchema }),
  inventoryController.listInventory
);

router.get(
  "/:product_id/transactions",
  authorizePermissions("inventory:read"),
  validate({ params: inventoryProductParamSchema, query: listTransactionsQuerySchema }),
  inventoryController.getProductTransactions
);

router.get(
  "/:product_id",
  authorizePermissions("inventory:read"),
  validate({ params: inventoryProductParamSchema }),
  inventoryController.getInventoryByProductId
);

router.patch(
  "/:product_id",
  authorizePermissions("inventory:write"),
  validate({ params: inventoryProductParamSchema, body: updateInventorySettingsSchema }),
  inventoryController.updateInventorySettings
);

module.exports = router;
