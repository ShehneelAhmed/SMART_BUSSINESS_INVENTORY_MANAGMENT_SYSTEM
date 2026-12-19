const request = require("supertest");
const { getEnv } = require("../../config/env");
const { createConnection, setDb, closeDb, getDb } = require("../../config/database");
const { runMigrations } = require("../../database/migrate");
const { seedDatabase } = require("../../database/seed");
const createApp = require("../../app");

async function setupTestApp({
  adminEmail = "admin@test.sibms.local",
  adminPassword = "AdminPassword123!",
  aiProvider = "none",
  aiApiKey = "",
} = {}) {
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "silent";
  process.env.DATABASE_PATH = ":memory:";
  process.env.JWT_ACCESS_SECRET = "test_access_secret_key_for_vitest_only_12345";
  process.env.JWT_REFRESH_SECRET = "test_refresh_secret_key_for_vitest_only_12345";
  process.env.JWT_ACCESS_EXPIRES_IN = "15m";
  process.env.JWT_REFRESH_EXPIRES_IN = "7d";
  process.env.FRONTEND_URL = "http://localhost:3000";
  process.env.AI_PROVIDER = aiProvider;
  process.env.AI_API_KEY = aiApiKey;
  process.env.AI_MODEL = "gemini-2.0-flash";

  getEnv(true);
  closeDb();

  const db = createConnection(":memory:");
  setDb(db, ":memory:");
  runMigrations(db);
  await seedDatabase(db, {
    adminName: "Test Admin",
    adminEmail,
    adminPassword,
  });

  const app = createApp();

  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: adminEmail, password: adminPassword });

  return {
    app,
    db,
    adminToken: loginRes.body.data.tokens.access_token,
    adminRefreshToken: loginRes.body.data.tokens.refresh_token,
    adminUser: loginRes.body.data.user,
  };
}

function teardownTestApp() {
  closeDb();
}

module.exports = {
  setupTestApp,
  teardownTestApp,
  getDb,
};
