const { z } = require("zod");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password must not exceed 128 characters")
  .regex(/[A-Za-z]/, "Password must contain at least one letter")
  .regex(/[0-9]/, "Password must contain at least one number");

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
    email: z.string().trim().email("Valid email address is required").max(255),
    password: passwordSchema,
  })
  .strict();

const loginSchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
  password: z.string().min(1, "Password is required"),
});

const refreshTokenSchema = z.object({
  refresh_token: z.string().min(10, "Refresh token is required").optional(),
});

const logoutSchema = z.object({
  refresh_token: z.string().min(10).optional(),
  all_devices: z.boolean().optional().default(false),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16, "Valid reset token is required"),
  new_password: passwordSchema,
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Current password is required"),
  new_password: passwordSchema,
});

module.exports = {
  passwordSchema,
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  logoutSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
};
