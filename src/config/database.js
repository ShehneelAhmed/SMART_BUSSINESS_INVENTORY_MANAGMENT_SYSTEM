const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

let dbInstance = null;
let currentDbPath = null;

function resolveDatabasePath(dbPath) {
  const raw = dbPath || process.env.DATABASE_PATH || "./database/sibms.db";
  if (raw === ":memory:") {
    return ":memory:";
  }
  return path.resolve(process.cwd(), raw);
}

function createConnection(dbPath) {
  const targetPath = resolveDatabasePath(dbPath);

  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(targetPath);
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  if (targetPath !== ":memory:") {
    db.pragma("journal_mode = WAL");
  }

  return db;
}

function getDb() {
  const targetPath = resolveDatabasePath();
  if (!dbInstance || currentDbPath !== targetPath) {
    if (dbInstance) {
      dbInstance.close();
    }
    dbInstance = createConnection(targetPath);
    currentDbPath = targetPath;
  }
  return dbInstance;
}

function setDb(db, dbPath = null) {
  if (dbInstance && dbInstance !== db) {
    dbInstance.close();
  }
  dbInstance = db;
  currentDbPath = dbPath;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }
}

function runInTransaction(fn) {
  const db = getDb();
  const tx = db.transaction(fn);
  return tx();
}

module.exports = {
  createConnection,
  getDb,
  setDb,
  closeDb,
  runInTransaction,
};
