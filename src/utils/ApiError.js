class ApiError extends Error {
  constructor(statusCode, message, code = "INTERNAL_ERROR", details = null) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message = "Bad request", code = "BAD_REQUEST", details = null) {
    return new ApiError(400, message, code, details);
  }

  static unauthorized(message = "Authentication required", code = "UNAUTHORIZED", details = null) {
    return new ApiError(401, message, code, details);
  }

  static forbidden(message = "You do not have permission to perform this action", code = "FORBIDDEN", details = null) {
    return new ApiError(403, message, code, details);
  }

  static notFound(message = "Resource not found", code = "NOT_FOUND", details = null) {
    return new ApiError(404, message, code, details);
  }

  static conflict(message = "Resource conflict", code = "CONFLICT", details = null) {
    return new ApiError(409, message, code, details);
  }

  static validationError(message = "Validation failed", details = null, code = "VALIDATION_ERROR") {
    return new ApiError(422, message, code, details);
  }

  static tooManyRequests(message = "Too many requests, please try again later", code = "RATE_LIMIT_EXCEEDED") {
    return new ApiError(429, message, code, null);
  }

  static internal(message = "Internal server error", code = "INTERNAL_ERROR") {
    return new ApiError(500, message, code, null);
  }
}

module.exports = ApiError;
