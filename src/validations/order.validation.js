const { z } = require("zod");

const ORDER_STATUSES = ["pending", "confirmed", "processing", "completed", "cancelled"];

const orderIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Order ID must be a positive integer"),
});

const orderItemParamSchema = z.object({
  id: z.coerce.number().int().positive("Order ID must be a positive integer"),
  item_id: z.coerce.number().int().positive("Order Item ID must be a positive integer"),
});

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  customer_id: z.coerce.number().int().positive().optional(),
  start_date: z.string().trim().optional(),
  end_date: z.string().trim().optional(),
  search: z.string().trim().max(100).optional(),
  sort_by: z.enum(["id", "order_number", "total", "status", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const orderItemInputSchema = z.object({
  product_id: z.coerce.number().int().positive("Valid product_id is required"),
  quantity: z.coerce.number().int().positive("Quantity must be a positive integer"),
});

const createOrderSchema = z.object({
  customer_id: z.coerce.number().int().positive("Valid customer_id is required"),
  items: z.array(orderItemInputSchema).min(1, "Order must contain at least one item"),
  discount: z.coerce.number().min(0, "Discount cannot be negative").optional().default(0),
  status: z.enum(["pending", "confirmed"]).optional().default("pending"),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const patchOrderSchema = z
  .object({
    discount: z.coerce.number().min(0, "Discount cannot be negative").optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  reason: z.string().trim().max(500).optional().nullable(),
});

const addOrderItemSchema = orderItemInputSchema;

const updateOrderItemSchema = z.object({
  quantity: z.coerce.number().int().positive("Quantity must be a positive integer"),
});

const orderStatisticsQuerySchema = z.object({
  start_date: z.string().trim().optional(),
  end_date: z.string().trim().optional(),
});

module.exports = {
  ORDER_STATUSES,
  orderIdParamSchema,
  orderItemParamSchema,
  listOrdersQuerySchema,
  createOrderSchema,
  patchOrderSchema,
  updateOrderStatusSchema,
  addOrderItemSchema,
  updateOrderItemSchema,
  orderStatisticsQuerySchema,
};
