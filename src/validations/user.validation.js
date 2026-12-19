const { z } = require("zod");
const { passwordSchema } = require("./auth.validation");

const idParamSchema = z.object({
  id: z.coerce.number().int().positive("ID must be a positive integer"),
});

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  role: z.string().trim().max(50).optional(),
  sort_by: z.enum(["id", "name", "email", "status", "created_at"]).optional(),
  order: z.enum(["asc", "desc", "ASC", "DESC"]).optional(),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Valid email address is required").max(255),
  password: passwordSchema,
  status: z.enum(["active", "inactive"]).optional().default("active"),
  role_ids: z.array(z.coerce.number().int().positive()).optional(),
  roles: z.array(z.string().trim().min(1)).optional(),
});

const putUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Valid email address is required").max(255),
  password: passwordSchema.optional(),
  status: z.enum(["active", "inactive"]),
});

const patchUserSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().max(255).optional(),
    password: passwordSchema.optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

const updateUserStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

const assignUserRolesSchema = z
  .object({
    role_ids: z.array(z.coerce.number().int().positive()).min(1).optional(),
    roles: z.array(z.string().trim().min(1)).min(1).optional(),
  })
  .refine((data) => (data.role_ids && data.role_ids.length > 0) || (data.roles && data.roles.length > 0), {
    message: "Provide at least one role_id or role name",
  });

module.exports = {
  idParamSchema,
  listUsersQuerySchema,
  createUserSchema,
  putUserSchema,
  patchUserSchema,
  updateUserStatusSchema,
  assignUserRolesSchema,
};
