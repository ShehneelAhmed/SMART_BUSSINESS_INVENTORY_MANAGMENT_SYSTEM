const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const orderService = require("../services/order.service");

const listOrders = asyncHandler(async (req, res) => {
  const result = orderService.listOrders(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Orders retrieved successfully",
    data: result,
  });
});

const getOrderStatistics = asyncHandler(async (req, res) => {
  const statistics = orderService.getOrderStatistics(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Order statistics retrieved successfully",
    data: { statistics },
  });
});

const getOrderById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const order = orderService.getOrderById(id);
  return ApiResponse.success(res, {
    message: "Order retrieved successfully",
    data: { order },
  });
});

const createOrder = asyncHandler(async (req, res) => {
  const order = orderService.createOrder(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Order created successfully",
    data: { order },
  });
});

const updateOrder = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const order = orderService.updateOrder(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Order updated successfully",
    data: { order },
  });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const order = orderService.updateOrderStatus(
    id,
    req.body.status,
    req.body.reason ?? null,
    req.user?.id
  );
  return ApiResponse.success(res, {
    message: "Order status updated successfully",
    data: { order },
  });
});

const deleteOrder = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const order = orderService.cancelOrDeleteOrder(id, "Order cancelled via DELETE", req.user?.id);
  return ApiResponse.success(res, {
    message: "Order cancelled successfully",
    data: { order },
  });
});

const getOrderItems = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const items = orderService.getOrderItems(id);
  return ApiResponse.success(res, {
    message: "Order items retrieved successfully",
    data: { items },
  });
});

const addOrderItem = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const order = orderService.addOrderItem(id, req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Order item added successfully",
    data: { order },
  });
});

const updateOrderItem = asyncHandler(async (req, res) => {
  const params = req.validatedParams || req.params;
  const order = orderService.updateOrderItem(
    Number(params.id),
    Number(params.item_id),
    req.body.quantity,
    req.user?.id
  );
  return ApiResponse.success(res, {
    message: "Order item updated successfully",
    data: { order },
  });
});

const removeOrderItem = asyncHandler(async (req, res) => {
  const params = req.validatedParams || req.params;
  const order = orderService.removeOrderItem(
    Number(params.id),
    Number(params.item_id),
    req.user?.id
  );
  return ApiResponse.success(res, {
    message: "Order item removed successfully",
    data: { order },
  });
});

const getOrderInvoice = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const invoice = orderService.getOrderInvoice(id);
  return ApiResponse.success(res, {
    message: "Order invoice generated successfully",
    data: { invoice },
  });
});

module.exports = {
  listOrders,
  getOrderStatistics,
  getOrderById,
  createOrder,
  updateOrder,
  updateOrderStatus,
  deleteOrder,
  getOrderItems,
  addOrderItem,
  updateOrderItem,
  removeOrderItem,
  getOrderInvoice,
};
