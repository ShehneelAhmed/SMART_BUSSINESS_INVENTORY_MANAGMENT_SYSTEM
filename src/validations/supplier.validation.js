const { z } = require("zod");

const supplierIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Supplier ID must be a positive integer"),
});

const listSuppliersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  sort_by: z.enum(["id", "name", "email", "status", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const createSupplierSchema = z.object({
  name: z.string().trim().min(2, "Supplier name must be at least 2 characters").max(150),
  email: z.string().trim().email("Valid email is required").max(255).optional().nullable(),
  phone: z.string().trim().min(5).max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  contact_person: z.string().trim().max(100).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
  notes: z.string().trim().max(1000).optional().nullable(),
  product_ids: z.array(z.coerce.number().int().positive()).optional(),
});

const updateSupplierSchema = createSupplierSchema;

module.exports = {
  supplierIdParamSchema,
  listSuppliersQuerySchema,
  createSupplierSchema,
  updateSupplierSchema,
};
