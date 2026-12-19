const ApiError = require("../utils/ApiError");

function authorizeRoles(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(ApiError.unauthorized("Authentication required", "UNAUTHORIZED"));
    }

    const userRoles = Array.isArray(req.user.roles) ? req.user.roles : [];
    const hasRole = allowedRoles.some((role) => userRoles.includes(role));

    if (!hasRole) {
      return next(
        ApiError.forbidden(
          "You do not have the required role to access this resource",
          "INSUFFICIENT_ROLE"
        )
      );
    }

    return next();
  };
}

function authorizePermissions(...requiredPermissions) {
  return function permissionGuard(req, _res, next) {
    if (!req.user) {
      return next(ApiError.unauthorized("Authentication required", "UNAUTHORIZED"));
    }

    const userRoles = Array.isArray(req.user.roles) ? req.user.roles : [];
    if (userRoles.includes("admin")) {
      return next();
    }

    const userPerms = new Set(Array.isArray(req.user.permissions) ? req.user.permissions : []);
    const hasAll = requiredPermissions.every((perm) => userPerms.has(perm));

    if (!hasAll) {
      return next(
        ApiError.forbidden(
          "You do not have the required permission to perform this action",
          "INSUFFICIENT_PERMISSION"
        )
      );
    }

    return next();
  };
}

module.exports = {
  authorizeRoles,
  authorizePermissions,
};
