const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const supplierRepository = require("../repositories/supplier.repository");
const inventoryRepository = require("../repositories/inventory.repository");
const auditService = require("./audit.service");

function validateProductIds(productIds) {
  if (!Array.isArray(productIds) || productIds.length === 0) return;
  const db = getDb();
  const placeholders = productIds.map(() => "?").join(",");
  const rows = db.prepare(`SELECT id FROM products WHERE id IN (${placeholders})`).all(...productIds);
  if (rows.length !== new Set(productIds).size) {
    throw ApiError.badRequest("One or more specified products do not exist", "PRODUCT_NOT_FOUND");
  }
}

function listSuppliers(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "s.id",
      name: "s.name",
      email: "s.email",
      status: "s.status",
      created_at: "s.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = supplierRepository.list({
    search: query.search,
    status: query.status,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    suppliers: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getSupplierById(id) {
  const supplier = supplierRepository.findById(id);
  if (!supplier) {
    throw ApiError.notFound("Supplier not found", "SUPPLIER_NOT_FOUND");
  }
  return supplier;
}

function createSupplier(payload, actorId = null) {
  validateProductIds(payload.product_ids);
  const supplier = supplierRepository.create(payload);

  auditService.recordAudit({
    userId: actorId,
    action: "SUPPLIER_CREATE",
    tableName: "suppliers",
    recordId: supplier.id,
  });

  return supplier;
}

function updateSupplier(id, payload, actorId = null) {
  const existing = supplierRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Supplier not found", "SUPPLIER_NOT_FOUND");
  }
  validateProductIds(payload.product_ids);

  const updated = supplierRepository.update(id, payload);

  auditService.recordAudit({
    userId: actorId,
    action: "SUPPLIER_UPDATE",
    tableName: "suppliers",
    recordId: id,
  });

  return updated;
}

function deleteSupplier(id, actorId = null) {
  const existing = supplierRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Supplier not found", "SUPPLIER_NOT_FOUND");
  }

  if (supplierRepository.hasTransactions(id)) {
    const deactivated = supplierRepository.deactivate(id);
    auditService.recordAudit({
      userId: actorId,
      action: "SUPPLIER_DEACTIVATE",
      tableName: "suppliers",
      recordId: id,
    });
    return { deleted: false, deactivated: true, supplier: deactivated };
  }

  supplierRepository.remove(id);
  auditService.recordAudit({
    userId: actorId,
    action: "SUPPLIER_DELETE",
    tableName: "suppliers",
    recordId: id,
  });
  return { deleted: true, deactivated: false };
}

function getSupplierProducts(id, query) {
  const supplier = supplierRepository.findById(id);
  if (!supplier) {
    throw ApiError.notFound("Supplier not found", "SUPPLIER_NOT_FOUND");
  }

  const { page, limit, offset } = parsePagination(query, {
    defaultSortBy: "id",
    defaultOrder: "ASC",
  });

  const { items, total } = supplierRepository.getProducts(id, { limit, offset });

  return {
    supplier: { id: supplier.id, name: supplier.name },
    products: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getSupplierTransactions(id, query) {
  const supplier = supplierRepository.findById(id);
  if (!supplier) {
    throw ApiError.notFound("Supplier not found", "SUPPLIER_NOT_FOUND");
  }

  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "it.id",
      created_at: "it.created_at",
      quantity: "it.quantity",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = inventoryRepository.listTransactions({
    supplierId: id,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    supplier: { id: supplier.id, name: supplier.name },
    transactions: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

module.exports = {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierProducts,
  getSupplierTransactions,
};
