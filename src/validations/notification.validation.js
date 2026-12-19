const { z } = require("zod");

const notificationIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Notification ID must be a positive integer"),
});

const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  is_read: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true" || v === "1")),
});

const sendNotificationSchema = z
  .object({
    user_id: z.coerce.number().int().positive().optional(),
    user_ids: z.array(z.coerce.number().int().positive()).min(1).optional(),
    role: z.enum(["admin", "manager", "employee"]).optional(),
    title: z.string().trim().min(2, "Title is required").max(150),
    message: z.string().trim().min(2, "Message is required").max(2000),
    type: z.enum(["info", "success", "warning", "error"]).optional().default("info"),
    send_email: z.boolean().optional().default(false),
  })
  .refine((d) => Boolean(d.user_id || (d.user_ids && d.user_ids.length > 0) || d.role), {
    message: "Provide user_id, user_ids, or role as notification target",
  });

module.exports = {
  notificationIdParamSchema,
  listNotificationsQuerySchema,
  sendNotificationSchema,
};
