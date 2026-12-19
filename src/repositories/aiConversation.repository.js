const { getDb } = require("../config/database");

function logInteraction({
  userId = null,
  sessionId = null,
  message,
  response,
  role = "assistant",
  intent = null,
  provider = null,
  model = null,
  metadata = null,
}) {
  const db = getDb();
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO ai_conversations (
        user_id, session_id, message, response, role, intent, provider, model, metadata, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      sessionId,
      message,
      typeof response === "string" ? response : JSON.stringify(response),
      role,
      intent,
      provider,
      model,
      metadata ? JSON.stringify(metadata) : null,
      now
    );

  return db.prepare("SELECT * FROM ai_conversations WHERE id = ?").get(info.lastInsertRowid);
}

function getSessionHistory(sessionId, limit = 10) {
  if (!sessionId) return [];
  const db = getDb();
  return db
    .prepare(
      `SELECT id, message, response, intent, created_at
       FROM ai_conversations
       WHERE session_id = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(sessionId, limit)
    .reverse();
}

module.exports = {
  logInteraction,
  getSessionHistory,
};
