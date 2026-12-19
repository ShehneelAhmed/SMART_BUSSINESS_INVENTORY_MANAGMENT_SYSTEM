const { z } = require("zod");

const DAYS_OF_WEEK = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const employeeIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Employee ID must be a positive integer"),
});

const listEmployeesQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  designation: z.string().trim().max(100).optional(),
  sort_by: z.enum(["id", "name", "designation", "status", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const workingHourEntrySchema = z
  .object({
    day_of_week: z.enum(DAYS_OF_WEEK),
    start_time: z.string().regex(timeRegex, "start_time must be HH:MM (24h)").nullable().optional(),
    end_time: z.string().regex(timeRegex, "end_time must be HH:MM (24h)").nullable().optional(),
    is_available: z.boolean().or(z.number().int().min(0).max(1)).transform((v) => Boolean(v)),
  })
  .refine(
    (entry) => {
      if (!entry.is_available) return true;
      return Boolean(entry.start_time && entry.end_time && entry.start_time < entry.end_time);
    },
    { message: "Available working hours require start_time < end_time" }
  );

const createEmployeeSchema = z.object({
  user_id: z.coerce.number().int().positive().optional().nullable(),
  name: z.string().trim().min(2, "Employee name must be at least 2 characters").max(150),
  email: z.string().trim().email("Valid email is required").max(255).optional().nullable(),
  phone: z.string().trim().min(7).max(25).optional().nullable(),
  designation: z.string().trim().min(2).max(100).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
  bio: z.string().trim().max(1000).optional().nullable(),
  working_hours: z.array(workingHourEntrySchema).optional(),
});

const updateEmployeeSchema = z.object({
  user_id: z.coerce.number().int().positive().optional().nullable(),
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(255).optional().nullable(),
  phone: z.string().trim().min(7).max(25).optional().nullable(),
  designation: z.string().trim().min(2).max(100).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional().default("active"),
  bio: z.string().trim().max(1000).optional().nullable(),
});

const setWorkingHoursSchema = z.object({
  working_hours: z.array(workingHourEntrySchema).min(1, "At least one working hours entry is required"),
});

const employeeAvailabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be in YYYY-MM-DD format"),
  duration_minutes: z.coerce.number().int().min(5).max(480).optional(),
});

const employeeScheduleQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

module.exports = {
  DAYS_OF_WEEK,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  workingHourEntrySchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  setWorkingHoursSchema,
  employeeAvailabilityQuerySchema,
  employeeScheduleQuerySchema,
};
