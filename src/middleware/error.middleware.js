const ApiError = require("../utils/ApiError");
const logger = require("../utils/logger");

function errorMiddleware(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: {
        code: err.code,
        details: err.details ?? null,
      },
    });
  }

  if (err && err.name === "ZodError") {
    const details = (err.issues || []).map((issue) => ({
      field: issue.path.join(".") || "root",
      message: issue.message,
      code: issue.code,
    }));
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      error: {
        code: "VALIDATION_ERROR",
        details,
      },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON payload",
      error: {
        code: "INVALID_JSON",
        details: null,
      },
    });
  }

  if (err && (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError")) {
    return res.status(401).json({
      success: false,
      message: err.name === "TokenExpiredError" ? "Token has expired" : "Invalid token",
      error: {
        code: err.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
        details: null,
      },
    });
  }

  if (err && typeof err.code === "string" && err.code.startsWith("SQLITE_CONSTRAINT")) {
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE" || err.code === "SQLITE_CONSTRAINT_PRIMARYKEY") {
      return res.status(409).json({
        success: false,
        message: "A record with this unique value already exists",
        error: {
          code: "DUPLICATE_RESOURCE",
          details: null,
        },
      });
    }
    if (err.code === "SQLITE_CONSTRAINT_FOREIGNKEY") {
      return res.status(409).json({
        success: false,
        message: "Operation violates a resource relationship constraint",
        error: {
          code: "FOREIGN_KEY_CONSTRAINT",
          details: null,
        },
      });
    }
    return res.status(400).json({
      success: false,
      message: "Data integrity constraint failed",
      error: {
        code: "CONSTRAINT_ERROR",
        details: null,
      },
    });
  }

  logger.error("Unhandled error", {
    method: req?.method,
    path: req?.originalUrl,
    name: err?.name,
    message: err?.message,
  });

  return res.status(500).json({
    success: false,
    message: "An unexpected internal server error occurred",
    error: {
      code: "INTERNAL_SERVER_ERROR",
      details: null,
    },
  });
}

module.exports = errorMiddleware;
