const ApiError = require("../utils/ApiError");

function formatZodIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join(".") || "root",
    message: issue.message,
    code: issue.code,
  }));
}

function validate(schemaConfig) {
  return function validateMiddleware(req, _res, next) {
    // Support passing either a direct Zod schema (for req.body) or { body, params, query }
    const isDirectZod = typeof schemaConfig?.safeParse === "function";
    const schemas = isDirectZod ? { body: schemaConfig } : schemaConfig || {};

    const errors = [];
    req.validated = req.validated || {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params || {});
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues));
      } else {
        req.validatedParams = result.data;
        req.validated.params = result.data;
        Object.assign(req.params, result.data);
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query || {});
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues));
      } else {
        req.validatedQuery = result.data;
        req.validated.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body ?? {});
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues));
      } else {
        req.body = result.data;
        req.validated.body = result.data;
      }
    }

    if (errors.length > 0) {
      return next(ApiError.validationError("Validation failed", errors));
    }

    return next();
  };
}

module.exports = validate;
