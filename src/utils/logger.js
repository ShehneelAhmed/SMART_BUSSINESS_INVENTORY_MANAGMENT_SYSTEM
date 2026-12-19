const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const REDACT_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "resetToken",
  "secret",
  "authorization",
  "apiKey",
  "AI_API_KEY",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
]);

function redact(value) {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(redact);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = REDACT_KEYS.has(k) ? "[REDACTED]" : redact(v);
  }
  return out;
}

function getCurrentLevel() {
  const envLevel = (process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info")).toLowerCase();
  return LEVELS[envLevel] ?? LEVELS.info;
}

function log(levelName, message, meta) {
  const level = LEVELS[levelName] ?? LEVELS.info;
  if (level < getCurrentLevel()) {
    return;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level: levelName,
    message,
    ...(meta !== undefined ? { meta: redact(meta) } : {}),
  };

  const line = JSON.stringify(entry);
  if (levelName === "error") {
    console.error(line);
  } else if (levelName === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  debug: (msg, meta) => log("debug", msg, meta),
  info: (msg, meta) => log("info", msg, meta),
  warn: (msg, meta) => log("warn", msg, meta),
  error: (msg, meta) => log("error", msg, meta),
};
