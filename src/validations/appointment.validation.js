const { z } = require("zod");

const APPOINTMENT_STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"];

const appointmentIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Appointment ID must be a positive integer"),
});

const isoDateTimeSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Must be a valid ISO datetime string");

const listAppointmentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  employee_id: z.coerce.number().int().positive().optional(),
  customer_id: z.coerce.number().int().positive().optional(),
  sort_by: z.enum(["id", "start_time", "end_time", "status", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const availabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  employee_id: z.coerce.number().int().positive().optional(),
  duration_minutes: z.coerce.number().int().min(5).max(480).optional(),
});

const calendarQuerySchema = z.object({
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "start_date must be YYYY-MM-DD").optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "end_date must be YYYY-MM-DD").optional(),
  employee_id: z.coerce.number().int().positive().optional(),
});

const createAppointmentSchema = z
  .object({
    customer_id: z.coerce.number().int().positive("Valid customer_id is required"),
    employee_id: z.coerce.number().int().positive("Valid employee_id is required"),
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(150),
    service_name: z.string().trim().max(150).optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    start_time: isoDateTimeSchema,
    end_time: isoDateTimeSchema,
    status: z.enum(["pending", "confirmed"]).optional().default("pending"),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((data) => new Date(data.start_time).getTime() < new Date(data.end_time).getTime(), {
    message: "start_time must be earlier than end_time",
  });

const putAppointmentSchema = z
  .object({
    customer_id: z.coerce.number().int().positive(),
    employee_id: z.coerce.number().int().positive(),
    title: z.string().trim().min(2).max(150),
    service_name: z.string().trim().max(150).optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    start_time: isoDateTimeSchema,
    end_time: isoDateTimeSchema,
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((data) => new Date(data.start_time).getTime() < new Date(data.end_time).getTime(), {
    message: "start_time must be earlier than end_time",
  });

const patchAppointmentSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    service_name: z.string().trim().max(150).optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

const updateAppointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
  reason: z.string().trim().max(500).optional().nullable(),
});

const rescheduleAppointmentSchema = z
  .object({
    employee_id: z.coerce.number().int().positive().optional(),
    start_time: isoDateTimeSchema,
    end_time: isoDateTimeSchema,
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((data) => new Date(data.start_time).getTime() < new Date(data.end_time).getTime(), {
    message: "start_time must be earlier than end_time",
  });

const cancelAppointmentSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
});

module.exports = {
  APPOINTMENT_STATUSES,
  appointmentIdParamSchema,
  listAppointmentsQuerySchema,
  availabilityQuerySchema,
  calendarQuerySchema,
  createAppointmentSchema,
  putAppointmentSchema,
  patchAppointmentSchema,
  updateAppointmentStatusSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
};
