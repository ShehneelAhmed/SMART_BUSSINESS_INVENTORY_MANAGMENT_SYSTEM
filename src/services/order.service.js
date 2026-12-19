const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const orderRepository = require("../repositories/order.repository");
const inventoryRepository = require("../repositories/inventory.repository");
const notificationRepository = require("../repositories/notification.repository");
const inventoryService = require("./inventory.service");
const auditService = require("./audit.service");

function checkAlertsForOrderItems(items) {
  for (const item of items) {
    const inv = inventoryRepository.getProductInventory(item.product_id);
    inventoryService.emitLowStockAlertIfNeeded(inv);
  }
}

function listOrders(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "o.id",
      order_number: "o.order_number",
      total: "o.total",
      status: "o.status",
      created_at: "o.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = orderRepository.list({
    status: query.status,
    customerId: query.customer_id,
    startDate: query.start_date,
    endDate: query.end_date,
    search: query.search,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    orders: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getOrderById(id) {
  const order = orderRepository.findById(id);
  if (!order) {
    throw ApiError.notFound("Order not found", "ORDER_NOT_FOUND");
  }
  return order;
}

function createOrder(payload, actorId = null) {
  const order = orderRepository.createOrder({
    customerId: payload.customer_id,
    items: payload.items,
    discount: payload.discount || 0,
    status: payload.status || "pending",
    notes: payload.notes ?? null,
    createdBy: actorId,
  });

  notificationRepository.createForRoles(["admin", "manager"], {
    title: "New Order Created",
    message: `Order ${order.order_number} (${order.status}) created for total ${order.total}.`,
    type: "info",
    referenceType: "order",
    referenceId: order.id,
  });

  if (order.stock_deducted === 1) {
    checkAlertsForOrderItems(order.items);
  }

  auditService.recordAudit({
    userId: actorId,
    action: "ORDER_CREATE",
    tableName: "orders",
    recordId: order.id,
    details: { order_number: order.order_number, status: order.status },
  });

  return order;
}

function updateOrder(id, payload, actorId = null) {
  const updated = orderRepository.updateOrderMeta(id, payload);
  auditService.recordAudit({
    userId: actorId,
    action: "ORDER_UPDATE",
    tableName: "orders",
    recordId: id,
  });
  return updated;
}

function updateOrderStatus(id, status, reason = null, actorId = null) {
  const updated = orderRepository.transitionOrderStatus(id, status, {
    reason,
    actorId,
  });

  if (status === "confirmed" || status === "processing") {
    checkAlertsForOrderItems(updated.items);
  }

  notificationRepository.createForRoles(["admin", "manager"], {
    title: `Order ${updated.order_number} ${status}`,
    message: `Order ${updated.order_number} status updated to ${status}.`,
    type: status === "cancelled" ? "warning" : "info",
    referenceType: "order",
    referenceId: updated.id,
  });

  auditService.recordAudit({
    userId: actorId,
    action: "ORDER_STATUS_UPDATE",
    tableName: "orders",
    recordId: id,
    details: { status, reason },
  });

  return updated;
}

function cancelOrDeleteOrder(id, reason = "Cancelled by user", actorId = null) {
  const existing = getOrderById(id);
  if (existing.status === "cancelled") {
    return existing;
  }
  if (existing.status === "completed") {
    throw ApiError.conflict(
      "Completed orders cannot be deleted or cancelled",
      "ORDER_COMPLETED"
    );
  }
  return updateOrderStatus(id, "cancelled", reason, actorId);
}

function getOrderItems(orderId) {
  const order = getOrderById(orderId);
  return order.items;
}

function addOrderItem(orderId, payload, actorId = null) {
  const updated = orderRepository.addOrderItem(
    orderId,
    { productId: payload.product_id, quantity: payload.quantity },
    actorId
  );

  if (updated.stock_deducted === 1) {
    checkAlertsForOrderItems(updated.items);
  }

  auditService.recordAudit({
    userId: actorId,
    action: "ORDER_ITEM_ADD",
    tableName: "order_items",
    recordId: orderId,
    details: payload,
  });

  return updated;
}

function updateOrderItem(orderId, itemId, quantity, actorId = null) {
  const updated = orderRepository.updateOrderItem(orderId, itemId, quantity, actorId);

  if (updated.stock_deducted === 1) {
    checkAlertsForOrderItems(updated.items);
  }

  auditService.recordAudit({
    userId: actorId,
    action: "ORDER_ITEM_UPDATE",
    tableName: "order_items",
    recordId: itemId,
    details: { order_id: orderId, quantity },
  });

  return updated;
}

function removeOrderItem(orderId, itemId, actorId = null) {
  const updated = orderRepository.removeOrderItem(orderId, itemId, actorId);

  auditService.recordAudit({
    userId: actorId,
    action: "ORDER_ITEM_DELETE",
    tableName: "order_items",
    recordId: itemId,
    details: { order_id: orderId },
  });

  return updated;
}

function getOrderInvoice(orderId) {
  const order = getOrderById(orderId);
  const db = getDb();
  const settings = db.prepare("SELECT * FROM business_settings LIMIT 1").get() || {
    business_name: "SIBMS Business",
    email: "",
    phone: "",
    address: "",
    currency: "USD",
    tax_rate: 0,
  };

  return {
    invoice_number: `INV-${order.order_number}`,
    issued_at: order.created_at,
    order_id: order.id,
    order_number: order.order_number,
    status: order.status,
    seller: {
      business_name: settings.business_name,
      email: settings.email,
      phone: settings.phone,
      address: settings.address,
      currency: settings.currency || "USD",
    },
    customer: {
      id: order.customer_id,
      name: order.customer_name,
      email: order.customer_email,
      phone: order.customer_phone,
    },
    line_items: order.items.map((item) => ({
      id: item.id,
      product_id: item.product_id,
      product_name: item.product_name || item.current_or_snapshot_name,
      product_sku: item.product_sku || item.current_sku,
      quantity: item.quantity,
      unit_price: item.unit_price,
      subtotal: item.subtotal,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    notes: order.notes,
  };
}

function getOrderStatistics(query) {
  return orderRepository.getStatistics({
    startDate: query.start_date,
    endDate: query.end_date,
  });
}

module.exports = {
  listOrders,
  getOrderById,
  createOrder,
  updateOrder,
  updateOrderStatus,
  cancelOrDeleteOrder,
  getOrderItems,
  addOrderItem,
  updateOrderItem,
  removeOrderItem,
  getOrderInvoice,
  getOrderStatistics,
};
