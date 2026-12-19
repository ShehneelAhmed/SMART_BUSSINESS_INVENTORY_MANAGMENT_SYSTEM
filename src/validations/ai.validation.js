const { z } = require("zod");

const aiIdParamSchema = z.object({
  id: z.coerce.number().int().positive("ID must be a positive integer"),
});

const aiChatSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(2000),
  session_id: z.string().trim().min(1).max(100).optional(),
});

const aiProductSearchSchema = z.object({
  query: z.string().trim().max(150).optional().default(""),
  category_id: z.coerce.number().int().positive().optional(),
  min_price: z.coerce.number().nonnegative().optional(),
  max_price: z.coerce.number().nonnegative().optional(),
  limit: z.coerce.number().int().positive().max(50).optional().default(10),
  session_id: z.string().trim().max(100).optional(),
});

const aiCreateOrderSchema = z.object({
  customer_id: z.coerce.number().int().positive("Valid customer_id is required"),
  items: z
    .array(
      z.object({
        product_id: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .min(1, "At least one item is required"),
  discount: z.coerce.number().min(0).optional().default(0),
  status: z.enum(["pending", "confirmed"]).optional().default("pending"),
  notes: z.string().trim().max(1000).optional().nullable(),
  session_id: z.string().trim().max(100).optional(),
});

const aiAppointmentAvailabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  employee_id: z.coerce.number().int().positive().optional(),
  duration_minutes: z.coerce.number().int().min(5).max(480).optional(),
  session_id: z.string().trim().max(100).optional(),
});

const aiCreateAppointmentSchema = z
  .object({
    customer_id: z.coerce.number().int().positive(),
    employee_id: z.coerce.number().int().positive(),
    title: z.string().trim().min(2).max(150),
    service_name: z.string().trim().max(150).optional().nullable(),
    start_time: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid start_time"),
    end_time: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid end_time"),
    notes: z.string().trim().max(1000).optional().nullable(),
    session_id: z.string().trim().max(100).optional(),
  })
  .refine((d) => new Date(d.start_time).getTime() < new Date(d.end_time).getTime(), {
    message: "start_time must be earlier than end_time",
  });

const aiCancelAppointmentSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
  session_id: z.string().trim().max(100).optional(),
});

const aiCustomerLookupQuerySchema = z
  .object({
    email: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    search: z.string().trim().optional(),
    q: z.string().trim().optional(),
  })
  .refine((q) => Boolean(q.email || q.phone || q.search || q.q), {
    message: "Provide email, phone, or search parameter",
  });

const aiCreateCustomerSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(255).optional().nullable(),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(25)
    .regex(/^[+0-9()\-\s]+$/)
    .optional()
    .nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  session_id: z.string().trim().max(100).optional(),
});

module.exports = {
  aiIdParamSchema,
  aiChatSchema,
  aiProductSearchSchema,
  aiCreateOrderSchema,
  aiAppointmentAvailabilitySchema,
  aiCreateAppointmentSchema,
  aiCancelAppointmentSchema,
  aiCustomerLookupQuerySchema,
  aiCreateCustomerSchema,
};
