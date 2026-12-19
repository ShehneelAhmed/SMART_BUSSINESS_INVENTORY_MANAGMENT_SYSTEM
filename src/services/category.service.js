const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const categoryRepository = require("../repositories/category.repository");
const productRepository = require("../repositories/product.repository");
const auditService = require("./audit.service");

function checkCircularParent(categoryId, targetParentId) {
  if (!targetParentId) return;
  if (categoryId === targetParentId) {
    throw ApiError.badRequest("A category cannot be its own parent", "CIRCULAR_CATEGORY_PARENT");
  }

  const db = getDb();
  const visited = new Set([categoryId]);
  let currentId = targetParentId;

  while (currentId) {
    if (visited.has(currentId)) {
      throw ApiError.badRequest(
        "Circular parent category relationship detected",
        "CIRCULAR_CATEGORY_PARENT"
      );
    }
    visited.add(currentId);
    const row = db.prepare("SELECT parent_id FROM categories WHERE id = ?").get(currentId);
    if (!row) break;
    currentId = row.parent_id;
  }
}

function listCategories(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "c.id",
      name: "c.name",
      created_at: "c.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = categoryRepository.list({
    search: query.search,
    parentId: query.parent_id,
    status: query.status,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    categories: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getCategoryById(id) {
  const category = categoryRepository.findById(id);
  if (!category) {
    throw ApiError.notFound("Category not found", "CATEGORY_NOT_FOUND");
  }
  return category;
}

function createCategory(payload, actorId = null) {
  if (payload.parent_id) {
    const parent = categoryRepository.findById(payload.parent_id);
    if (!parent) {
      throw ApiError.notFound("Parent category not found", "PARENT_CATEGORY_NOT_FOUND");
    }
  }

  const category = categoryRepository.create({
    name: payload.name,
    description: payload.description,
    parentId: payload.parent_id ?? null,
    status: payload.status || "active",
  });

  auditService.recordAudit({
    userId: actorId,
    action: "CATEGORY_CREATE",
    tableName: "categories",
    recordId: category.id,
  });

  return category;
}

function updateCategory(id, payload, actorId = null) {
  const existing = categoryRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Category not found", "CATEGORY_NOT_FOUND");
  }

  if (payload.parent_id) {
    const parent = categoryRepository.findById(payload.parent_id);
    if (!parent) {
      throw ApiError.notFound("Parent category not found", "PARENT_CATEGORY_NOT_FOUND");
    }
    checkCircularParent(id, payload.parent_id);
  }

  const updated = categoryRepository.update(id, {
    name: payload.name,
    description: payload.description,
    parentId: payload.parent_id ?? null,
    status: payload.status || "active",
  });

  auditService.recordAudit({
    userId: actorId,
    action: "CATEGORY_UPDATE",
    tableName: "categories",
    recordId: id,
  });

  return updated;
}

function deleteCategory(id, actorId = null) {
  const existing = categoryRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Category not found", "CATEGORY_NOT_FOUND");
  }

  if (categoryRepository.countChildren(id) > 0) {
    throw ApiError.conflict(
      "Cannot delete category while it still has child categories",
      "CATEGORY_HAS_CHILDREN"
    );
  }

  if (categoryRepository.countProducts(id) > 0) {
    throw ApiError.conflict(
      "Cannot delete category while products are assigned to it",
      "CATEGORY_IN_USE"
    );
  }

  categoryRepository.remove(id);

  auditService.recordAudit({
    userId: actorId,
    action: "CATEGORY_DELETE",
    tableName: "categories",
    recordId: id,
  });

  return { deleted: true };
}

function getCategoryProducts(categoryId, query) {
  const category = categoryRepository.findById(categoryId);
  if (!category) {
    throw ApiError.notFound("Category not found", "CATEGORY_NOT_FOUND");
  }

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
    categoryId,
    status: query.status,
    minPrice: query.min_price,
    maxPrice: query.max_price,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    category: { id: category.id, name: category.name },
    products: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

module.exports = {
  listCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getCategoryProducts,
};
