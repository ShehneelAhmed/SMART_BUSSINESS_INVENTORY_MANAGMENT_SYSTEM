const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const productRepository = require("../repositories/product.repository");
const categoryRepository = require("../repositories/category.repository");
const inventoryRepository = require("../repositories/inventory.repository");
const auditService = require("./audit.service");

function validateForeignReferences({ category_id, supplier_ids }) {
  if (category_id !== undefined && category_id !== null) {
    const category = categoryRepository.findById(category_id);
    if (!category) {
      throw ApiError.notFound("Category not found", "CATEGORY_NOT_FOUND");
    }
  }

  if (Array.isArray(supplier_ids) && supplier_ids.length > 0) {
    const db = getDb();
    const placeholders = supplier_ids.map(() => "?").join(",");
    const found = db
      .prepare(`SELECT id FROM suppliers WHERE id IN (${placeholders})`)
      .all(...supplier_ids);
    if (found.length !== new Set(supplier_ids).size) {
      throw ApiError.badRequest("One or more specified suppliers do not exist", "SUPPLIER_NOT_FOUND");
    }
  }
}

function listProducts(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "p.id",
      name: "p.name",
      sku: "p.sku",
      price: "p.price",
      stock_quantity: "p.stock_quantity",
      created_at: "p.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = productRepository.list({
    search: query.search || query.q,
    categoryId: query.category_id,
    status: query.status,
    minPrice: query.min_price,
    maxPrice: query.max_price,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    products: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getProductById(id) {
  const product = productRepository.findById(id);
  if (!product) {
    throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
  }
  return product;
}

function getProductBySku(sku) {
  const product = productRepository.findBySku(sku);
  if (!product) {
    throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
  }
  return product;
}

function createProduct(payload, actorId = null) {
  if (payload.sku) {
    const existingSku = productRepository.findBySku(payload.sku);
    if (existingSku) {
      throw ApiError.conflict("Product SKU already exists", "SKU_ALREADY_EXISTS");
    }
  }

  validateForeignReferences(payload);

  const product = productRepository.create(payload, actorId);

  auditService.recordAudit({
    userId: actorId,
    action: "PRODUCT_CREATE",
    tableName: "products",
    recordId: product.id,
  });

  return product;
}

function updateProduct(id, payload, actorId = null) {
  const existing = productRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
  }

  if (payload.sku && payload.sku.toLowerCase() !== (existing.sku || "").toLowerCase()) {
    const skuTaken = productRepository.findBySku(payload.sku);
    if (skuTaken && skuTaken.id !== id) {
      throw ApiError.conflict("Product SKU already exists", "SKU_ALREADY_EXISTS");
    }
  }

  validateForeignReferences(payload);

  const updated = productRepository.update(id, payload);

  auditService.recordAudit({
    userId: actorId,
    action: "PRODUCT_UPDATE",
    tableName: "products",
    recordId: id,
  });

  return updated;
}

function updateProductStatus(id, status, actorId = null) {
  const existing = productRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
  }

  const updated = productRepository.update(id, { status });

  auditService.recordAudit({
    userId: actorId,
    action: "PRODUCT_STATUS_UPDATE",
    tableName: "products",
    recordId: id,
    details: { status },
  });

  return updated;
}

function deleteProduct(id, actorId = null) {
  const existing = productRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
  }

  if (productRepository.hasOperationalReferences(id)) {
    const deactivated = productRepository.update(id, { status: "inactive" });
    auditService.recordAudit({
      userId: actorId,
      action: "PRODUCT_DEACTIVATE",
      tableName: "products",
      recordId: id,
    });
    return { deleted: false, deactivated: true, product: deactivated };
  }

  productRepository.remove(id);
  auditService.recordAudit({
    userId: actorId,
    action: "PRODUCT_DELETE",
    tableName: "products",
    recordId: id,
  });
  return { deleted: true, deactivated: false };
}

function getProductHistory(id, query = {}) {
  const product = productRepository.findById(id);
  if (!product) {
    throw ApiError.notFound("Product not found", "PRODUCT_NOT_FOUND");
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
    productId: id,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    product: {
      id: product.id,
      name: product.name,
      sku: product.sku,
      stock_quantity: product.stock_quantity,
      min_stock: product.min_stock,
    },
    transactions: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

module.exports = {
  listProducts,
  getProductById,
  getProductBySku,
  createProduct,
  updateProduct,
  updateProductStatus,
  deleteProduct,
  getProductHistory,
};
