const { z } = require("zod");

const inventoryProductParamSchema = z.object({
  product_id: z.coerce.number().int().positive("Product ID must be a positive integer"),
});

const transactionIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Transaction ID must be a positive integer"),
});

const listInventoryQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  product_id: z.coerce.number().int().positive().optional(),
  low_stock: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  out_of_stock: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  sort_by: z.enum(["id", "name", "sku", "stock_quantity", "min_stock"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const listTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  product_id: z.coerce.number().int().positive().optional(),
  supplier_id: z.coerce.number().int().positive().optional(),
  transaction_type: z
    .enum(["stock_in", "stock_out", "adjustment", "order_deduction", "order_reversal"])
    .optional(),
  start_date: z.string().trim().optional(),
  end_date: z.string().trim().optional(),
  sort_by: z.enum(["id", "created_at", "quantity", "transaction_type"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const stockInSchema = z.object({
  product_id: z.coerce.number().int().positive("Valid product_id is required"),
  quantity: z.coerce.number().int().positive("Quantity must be a positive integer"),
  supplier_id: z.coerce.number().int().positive().optional().nullable(),
  unit_cost: z.coerce.number().nonnegative().optional().nullable(),
  reason: z.string().trim().min(2, "Reason is required").max(255).optional().default("Stock replenishment"),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const stockOutSchema = z.object({
  product_id: z.coerce.number().int().positive("Valid product_id is required"),
  quantity: z.coerce.number().int().positive("Quantity must be a positive integer"),
  reason: z.string().trim().min(2, "Reason is required").max(255).optional().default("Stock dispatch"),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const adjustmentSchema = z
  .object({
    product_id: z.coerce.number().int().positive("Valid product_id is required"),
    new_stock: z.coerce.number().int().min(0, "New stock cannot be negative").optional(),
    quantity_change: z.coerce.number().int().refine((v) => v !== 0, "Quantity change cannot be zero").optional(),
    reason: z.string().trim().min(2, "Reason is required for stock adjustment").max(255),
    reference: z.string().trim().max(100).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .refine((data) => data.new_stock !== undefined || data.quantity_change !== undefined, {
    message: "Either new_stock or quantity_change must be provided",
  });

const updateInventorySettingsSchema = z
  .object({
    min_stock: z.coerce.number().int().min(0, "Minimum stock cannot be negative").optional(),
    stock_quantity: z.coerce.number().int().min(0, "Stock quantity cannot be negative").optional(),
    reason: z.string().trim().min(2).max(255).optional(),
    reference: z.string().trim().max(100).optional().nullable(),
  })
  .refine((data) => data.min_stock !== undefined || data.stock_quantity !== undefined, {
    message: "Provide min_stock or stock_quantity to update",
  });

module.exports = {
  inventoryProductParamSchema,
  transactionIdParamSchema,
  listInventoryQuerySchema,
  listTransactionsQuerySchema,
  stockInSchema,
  stockOutSchema,
  adjustmentSchema,
  updateInventorySettingsSchema,
};
