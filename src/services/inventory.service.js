const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const inventoryRepository = require("../repositories/inventory.repository");
const supplierRepository = require("../repositories/supplier.repository");
const notificationRepository = require("../repositories/notification.repository");
const auditService = require("./audit.service");

function emitLowStockAlertIfNeeded(product) {
  if (!product) return;
  if (product.stock_quantity === 0) {
    notificationRepository.createForRoles(["admin", "manager"], {
      title: "Out of Stock Alert",
      message: `Product "${product.name}" (SKU: ${product.sku || "N/A"}) is now out of stock.`,
      type: "warning",
      referenceType: "product",
      referenceId: product.product_id,
    });
  } else if (product.min_stock > 0 && product.stock_quantity <= product.min_stock) {
    notificationRepository.createForRoles(["admin", "manager"], {
      title: "Low Stock Alert",
      message: `Product "${product.name}" (SKU: ${product.sku || "N/A"}) has low stock (${product.stock_quantity} remaining, min ${product.min_stock}).`,
      type: "warning",
      referenceType: "product",
      referenceId: product.product_id,
    });
  }
}

function listInventory(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "p.id",
      name: "p.name",
      sku: "p.sku",
      stock_quantity: "p.stock_quantity",
      min_stock: "p.min_stock",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = inventoryRepository.listInventory({
    search: query.search,
    productId: query.product_id,
    lowStock: query.low_stock,
    outOfStock: query.out_of_stock,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    inventory: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getInventoryByProductId(productId) {
  const item = inventoryRepository.getProductInventory(productId);
  if (!item) {
    throw ApiError.notFound("Product inventory not found", "PRODUCT_NOT_FOUND");
  }
  return item;
}

function updateInventorySettings(productId, payload, actorId = null) {
  const result = inventoryRepository.updateSettings(productId, {
    minStock: payload.min_stock,
    stockQuantity: payload.stock_quantity,
    reason: payload.reason,
    reference: payload.reference,
    createdBy: actorId,
  });

  emitLowStockAlertIfNeeded(result.inventory);

  auditService.recordAudit({
    userId: actorId,
    action: "INVENTORY_UPDATE",
    tableName: "products",
    recordId: productId,
    details: payload,
  });

  return result;
}

function stockIn(payload, actorId = null) {
  if (payload.supplier_id) {
    const supplier = supplierRepository.findById(payload.supplier_id);
    if (!supplier) {
      throw ApiError.notFound("Supplier not found", "SUPPLIER_NOT_FOUND");
    }
  }

  const result = inventoryRepository.mutateStock({
    productId: payload.product_id,
    transactionType: "stock_in",
    delta: payload.quantity,
    reason: payload.reason || "Stock replenishment",
    reference: payload.reference ?? null,
    supplierId: payload.supplier_id ?? null,
    unitCost: payload.unit_cost ?? null,
    notes: payload.notes ?? null,
    createdBy: actorId,
  });

  auditService.recordAudit({
    userId: actorId,
    action: "INVENTORY_STOCK_IN",
    tableName: "inventory_transactions",
    recordId: result.transaction.id,
    details: { product_id: payload.product_id, quantity: payload.quantity },
  });

  return result;
}

function stockOut(payload, actorId = null) {
  const result = inventoryRepository.mutateStock({
    productId: payload.product_id,
    transactionType: "stock_out",
    delta: -payload.quantity,
    reason: payload.reason || "Stock dispatch",
    reference: payload.reference ?? null,
    notes: payload.notes ?? null,
    createdBy: actorId,
  });

  emitLowStockAlertIfNeeded(result.product);

  auditService.recordAudit({
    userId: actorId,
    action: "INVENTORY_STOCK_OUT",
    tableName: "inventory_transactions",
    recordId: result.transaction.id,
    details: { product_id: payload.product_id, quantity: payload.quantity },
  });

  return result;
}

function adjustStock(payload, actorId = null) {
  const current = getInventoryByProductId(payload.product_id);
  let delta;
  if (payload.new_stock !== undefined) {
    delta = payload.new_stock - current.stock_quantity;
    if (delta === 0) {
      throw ApiError.badRequest(
        "New stock equals current stock; no adjustment needed",
        "NO_STOCK_CHANGE"
      );
    }
  } else {
    delta = payload.quantity_change;
  }

  const result = inventoryRepository.mutateStock({
    productId: payload.product_id,
    transactionType: "adjustment",
    delta,
    reason: payload.reason,
    reference: payload.reference ?? null,
    notes: payload.notes ?? null,
    createdBy: actorId,
  });

  emitLowStockAlertIfNeeded(result.product);

  auditService.recordAudit({
    userId: actorId,
    action: "INVENTORY_ADJUSTMENT",
    tableName: "inventory_transactions",
    recordId: result.transaction.id,
    details: { product_id: payload.product_id, delta },
  });

  return result;
}

function listTransactions(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "it.id",
      created_at: "it.created_at",
      quantity: "it.quantity",
      transaction_type: "it.transaction_type",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = inventoryRepository.listTransactions({
    productId: query.product_id,
    supplierId: query.supplier_id,
    transactionType: query.transaction_type,
    startDate: query.start_date,
    endDate: query.end_date,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    transactions: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getTransactionById(id) {
  const tx = inventoryRepository.findTransactionById(id);
  if (!tx) {
    throw ApiError.notFound("Inventory transaction not found", "TRANSACTION_NOT_FOUND");
  }
  return tx;
}

function getLowStockProducts(query) {
  return listInventory({ ...query, low_stock: true });
}

function getOutOfStockProducts(query) {
  return listInventory({ ...query, out_of_stock: true });
}

function getInventorySummary() {
  return inventoryRepository.getSummary();
}

function getProductTransactions(productId, query) {
  getInventoryByProductId(productId);
  return listTransactions({ ...query, product_id: productId });
}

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
  emitLowStockAlertIfNeeded,
};
