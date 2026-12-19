const { getDb, closeDb } = require("../config/database");
const { runMigrations } = require("./migrate");
const { runSeed } = require("./seeds/initialSeed");

async function seedDatabase(db = getDb(), options = {}) {
  runMigrations(db);
  return runSeed(db, options);
}

if (require.main === module) {
  require("dotenv").config({ quiet: true });
  seedDatabase()
    .then((result) => {
      console.log("Database seed completed:", result);
      if (!result.adminCreated) {
        console.log(
          "Note: No initial admin created (set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create one if not already present)."
        );
      }
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exitCode = 1;
    })
    .finally(() => {
      closeDb();
    });
}

module.exports = {
  seedDatabase,
};
