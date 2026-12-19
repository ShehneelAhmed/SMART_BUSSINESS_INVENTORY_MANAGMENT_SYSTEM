const { rateLimit } = require("express-rate-limit");

function createLimiter({ windowMs, max, message, code }) {
  return rateLimit({
    windowMs,
    max: () => (process.env.NODE_ENV === "test" && process.env.ENABLE_RATE_LIMIT_IN_TEST !== "true" ? 10000 : max),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message,
        error: {
          code,
          details: null,
        },
      });
    },
  });
}

const apiRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: "Too many requests from this IP, please try again later",
  code: "RATE_LIMIT_EXCEEDED",
});

const authRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many authentication attempts, please try again later",
  code: "AUTH_RATE_LIMIT_EXCEEDED",
});

const passwordRecoveryRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many password recovery attempts, please try again later",
  code: "RECOVERY_RATE_LIMIT_EXCEEDED",
});

const aiRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many AI assistant requests, please try again later",
  code: "AI_RATE_LIMIT_EXCEEDED",
});

module.exports = {
  apiRateLimiter,
  authRateLimiter,
  passwordRecoveryRateLimiter,
  aiRateLimiter,
};
