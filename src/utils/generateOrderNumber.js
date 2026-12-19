const crypto = require("crypto");

function generateOrderNumber(prefix = "ORD") {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${y}${m}${d}-${randomPart}`;
}

module.exports = generateOrderNumber;
