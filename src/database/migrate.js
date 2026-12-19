const fs = require("fs");
const path = require("path");
const { getDb } = require("../config/database");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

function ensureMigrationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    return [];
  }
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql") || file.endsWith(".js"))
    .sort();
}

function runMigrations(db = getDb()) {
  ensureMigrationsTable(db);

  const appliedRows = db.prepare("SELECT version FROM schema_migrations").all();
  const appliedVersions = new Set(appliedRows.map((row) => row.version));
  const files = getMigrationFiles();
  const newlyApplied = [];

  for (const file of files) {
    const version = file.split("_")[0];
    if (appliedVersions.has(file) || appliedVersions.has(version)) {
      continue;
    }

    const fullPath = path.join(MIGRATIONS_DIR, file);
    const applyOne = db.transaction(() => {
      if (file.endsWith(".sql")) {
        const sql = fs.readFileSync(fullPath, "utf8");
        db.exec(sql);
      } else if (file.endsWith(".js")) {
        const migration = require(fullPath);
        if (typeof migration.up === "function") {
          migration.up(db);
        }
      }

      db.prepare("INSERT INTO schema_migrations (version, name) VALUES (?, ?)").run(
        file,
        file
      );
    });

    applyOne();
    newlyApplied.push(file);
  }

  return newlyApplied;
}

function getMigrationStatus(db = getDb()) {
  ensureMigrationsTable(db);
  const applied = db
    .prepare("SELECT version, name, applied_at FROM schema_migrations ORDER BY version")
    .all();
  const allFiles = getMigrationFiles();
  const appliedSet = new Set(applied.map((r) => r.version));
  const pending = allFiles.filter((f) => !appliedSet.has(f));

  return { applied, pending };
}

if (require.main === module) {
  require("dotenv").config({ quiet: true });
  const { closeDb } = require("../config/database");
  try {
    const applied = runMigrations();
    console.log(
      applied.length > 0
        ? `Applied migrations: ${applied.join(", ")}`
        : "Database schema is already up to date."
    );
  } finally {
    closeDb();
  }
}

module.exports = {
  runMigrations,
  getMigrationStatus,
};
