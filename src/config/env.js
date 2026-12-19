const path = require("path");
const dotenv = require("dotenv");
const { z } = require("zod");

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  API_PREFIX: z.string().min(1).default("/api/v1"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),

  DATABASE_PATH: z.string().min(1).default("./database/sibms.db"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16, "JWT_ACCESS_SECRET must be set and at least 16 characters long"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, "JWT_REFRESH_SECRET must be set and at least 16 characters long"),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default("7d"),

  FRONTEND_URL: z.string().default("http://localhost:3000"),

  EMAIL_HOST: z.string().optional().default(""),
  EMAIL_PORT: z.coerce.number().int().positive().default(587),
  EMAIL_SECURE: z
    .enum(["true", "false", ""])
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  EMAIL_USER: z.string().optional().default(""),
  EMAIL_PASSWORD: z.string().optional().default(""),
  EMAIL_FROM: z.string().default("no-reply@sibms.local"),

  AI_PROVIDER: z.enum(["gemini", "openai", "none"]).default("gemini"),
  AI_API_KEY: z.string().optional().default(""),
  AI_MODEL: z.string().default("gemini-2.0-flash"),

  MCP_TRANSPORT: z.enum(["stdio", "sse"]).default("stdio"),

  SEED_ADMIN_NAME: z.string().optional().default(""),
  SEED_ADMIN_EMAIL: z.string().optional().default(""),
  SEED_ADMIN_PASSWORD: z.string().optional().default(""),
});

function loadEnv(sourceEnv = process.env) {
  const parsed = envSchema.safeParse(sourceEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  const resolvedDbPath =
    data.DATABASE_PATH === ":memory:"
      ? ":memory:"
      : path.resolve(process.cwd(), data.DATABASE_PATH);

  return {
    ...data,
    DATABASE_PATH_RESOLVED: resolvedDbPath,
    CORS_ORIGINS: data.FRONTEND_URL.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}

let cachedEnv = null;

function getEnv(forceReload = false) {
  if (!cachedEnv || forceReload) {
    cachedEnv = loadEnv(process.env);
  }
  return cachedEnv;
}

module.exports = {
  envSchema,
  loadEnv,
  getEnv,
};
