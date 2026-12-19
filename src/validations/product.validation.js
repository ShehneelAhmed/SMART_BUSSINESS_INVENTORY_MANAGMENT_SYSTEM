const { z } = require("zod");

const productIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Product ID must be a positive integer"),
});

const productSkuParamSchema = z.object({
  sku: z.string().trim().min(1, "SKU is required").max(100),
});

const listProductsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  min_price: z.coerce.number().nonnegative().optional(),
  max_price: z.coerce.number().nonnegative().optional(),
  sort_by: z.enum(["id", "name", "sku", "price", "stock_quantity", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const createProductSchema = z.object({
  name: z.string().trim().min(2, "Product name must be at least 2 characters").max(150),
  sku: z.string().trim().min(2, "SKU must be at least 2 characters").max(64).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  category_id: z.coerce.number().int().positive().optional().nullable(),
  price: z.coerce.number().nonnegative("Price must be zero or positive"),
  cost_price: z.coerce.number().nonnegative("Cost price must be zero or positive").optional().nullable(),
  stock_quantity: z.coerce.number().int().min(0, "Initial stock cannot be negative").optional().default(0),
  min_stock: z.coerce.number().int().min(0, "Minimum stock cannot be negative").optional().default(0),
  unit: z.string().trim().max(32).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
  supplier_ids: z.array(z.coerce.number().int().positive()).optional(),
});

const putProductSchema = z.object({
  name: z.string().trim().min(2).max(150),
  sku: z.string().trim().min(2).max(64).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  category_id: z.coerce.number().int().positive().optional().nullable(),
  price: z.coerce.number().nonnegative(),
  cost_price: z.coerce.number().nonnegative().optional().nullable(),
  min_stock: z.coerce.number().int().min(0).optional().default(0),
  unit: z.string().trim().max(32).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
  supplier_ids: z.array(z.coerce.number().int().positive()).optional(),
});

const patchProductSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    sku: z.string().trim().min(2).max(64).optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    category_id: z.coerce.number().int().positive().optional().nullable(),
    price: z.coerce.number().nonnegative().optional(),
    cost_price: z.coerce.number().nonnegative().optional().nullable(),
    min_stock: z.coerce.number().int().min(0).optional(),
    unit: z.string().trim().max(32).optional().nullable(),
    status: z.enum(["active", "inactive"]).optional(),
    supplier_ids: z.array(z.coerce.number().int().positive()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

const updateProductStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

module.exports = {
  productIdParamSchema,
  productSkuParamSchema,
  listProductsQuerySchema,
  createProductSchema,
  putProductSchema,
  patchProductSchema,
  updateProductStatusSchema,
};
