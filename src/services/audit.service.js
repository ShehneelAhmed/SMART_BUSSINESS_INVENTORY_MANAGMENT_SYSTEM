const { getDb } = require("../config/database");
const logger = require("../utils/logger");

function recordAudit({ userId = null, action, tableName, recordId = null, details = null, ipAddress = null }) {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (user_id, action, table_name, record_id, details, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      action,
      tableName,
      recordId,
      details ? JSON.stringify(details) : null,
      ipAddress,
      new Date().toISOString()
    );
  } catch (err) {
    logger.warn("Failed to record audit log", { message: err.message, action, tableName });
  }
}

module.exports = {
  recordAudit,
};
