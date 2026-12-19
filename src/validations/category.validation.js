const { z } = require("zod");

const categoryIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Category ID must be a positive integer"),
});

const listCategoriesQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  parent_id: z.coerce.number().int().positive().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  sort_by: z.enum(["id", "name", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(100),
  description: z.string().trim().max(500).optional().nullable(),
  parent_id: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(100),
  description: z.string().trim().max(500).optional().nullable(),
  parent_id: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
});

module.exports = {
  categoryIdParamSchema,
  listCategoriesQuerySchema,
  createCategorySchema,
  updateCategorySchema,
};
