const { z } = require("zod");

const customerIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Customer ID must be a positive integer"),
});

const listCustomersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  email: z.string().trim().max(255).optional(),
  phone: z.string().trim().max(30).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  sort_by: z.enum(["id", "name", "email", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const phoneSchema = z
  .string()
  .trim()
  .min(7, "Phone number must be at least 7 characters")
  .max(25, "Phone number must not exceed 25 characters")
  .regex(/^[+0-9()\-\s]+$/, "Phone number contains invalid characters");

const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "Customer name must be at least 2 characters").max(150),
  email: z.string().trim().email("Valid email address is required").max(255).optional().nullable(),
  phone: phoneSchema.optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
});

const putCustomerSchema = createCustomerSchema;

const patchCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email().max(255).optional().nullable(),
    phone: phoneSchema.optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

module.exports = {
  customerIdParamSchema,
  listCustomersQuerySchema,
  createCustomerSchema,
  putCustomerSchema,
  patchCustomerSchema,
};
