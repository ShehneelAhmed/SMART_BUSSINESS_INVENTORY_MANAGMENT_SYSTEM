const express = require("express");
const orderController = require("../controllers/order.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  orderIdParamSchema,
  orderItemParamSchema,
  listOrdersQuerySchema,
  createOrderSchema,
  patchOrderSchema,
  updateOrderStatusSchema,
  addOrderItemSchema,
  updateOrderItemSchema,
  orderStatisticsQuerySchema,
} = require("../validations/order.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/statistics",
  authorizePermissions("orders:read"),
  validate({ query: orderStatisticsQuerySchema }),
  orderController.getOrderStatistics
);

router.get(
  "/",
  authorizePermissions("orders:read"),
  validate({ query: listOrdersQuerySchema }),
  orderController.listOrders
);

router.post(
  "/",
  authorizePermissions("orders:write"),
  validate({ body: createOrderSchema }),
  orderController.createOrder
);

router.get(
  "/:id/invoice",
  authorizePermissions("orders:read"),
  validate({ params: orderIdParamSchema }),
  orderController.getOrderInvoice
);

router.patch(
  "/:id/status",
  authorizePermissions("orders:write"),
  validate({ params: orderIdParamSchema, body: updateOrderStatusSchema }),
  orderController.updateOrderStatus
);

router.get(
  "/:id/items",
  authorizePermissions("orders:read"),
  validate({ params: orderIdParamSchema }),
  orderController.getOrderItems
);

router.post(
  "/:id/items",
  authorizePermissions("orders:write"),
  validate({ params: orderIdParamSchema, body: addOrderItemSchema }),
  orderController.addOrderItem
);

router.patch(
  "/:id/items/:item_id",
  authorizePermissions("orders:write"),
  validate({ params: orderItemParamSchema, body: updateOrderItemSchema }),
  orderController.updateOrderItem
);

router.delete(
  "/:id/items/:item_id",
  authorizePermissions("orders:write"),
  validate({ params: orderItemParamSchema }),
  orderController.removeOrderItem
);

router.get(
  "/:id",
  authorizePermissions("orders:read"),
  validate({ params: orderIdParamSchema }),
  orderController.getOrderById
);

router.patch(
  "/:id",
  authorizePermissions("orders:write"),
  validate({ params: orderIdParamSchema, body: patchOrderSchema }),
  orderController.updateOrder
);

router.delete(
  "/:id",
  authorizePermissions("orders:write"),
  validate({ params: orderIdParamSchema }),
  orderController.deleteOrder
);

module.exports = router;
