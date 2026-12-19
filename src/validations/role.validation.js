const { z } = require("zod");

const roleIdParamSchema = z.object({
  id: z.coerce.number().int().positive("Role ID must be a positive integer"),
});

const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9_-]+$/i, "Role name may only contain letters, numbers, hyphens, and underscores"),
  description: z.string().trim().min(3).max(255),
  permission_ids: z.array(z.coerce.number().int().positive()).optional(),
  permissions: z.array(z.string().trim().min(1)).optional(),
});

const updateRoleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(50)
      .regex(/^[a-z0-9_-]+$/i)
      .optional(),
    description: z.string().trim().min(3).max(255).optional(),
    permission_ids: z.array(z.coerce.number().int().positive()).optional(),
    permissions: z.array(z.string().trim().min(1)).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

module.exports = {
  roleIdParamSchema,
  createRoleSchema,
  updateRoleSchema,
};
