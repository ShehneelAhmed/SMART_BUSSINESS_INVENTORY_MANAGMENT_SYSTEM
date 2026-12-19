const jwt = require("jsonwebtoken");
const ApiError = require("../utils/ApiError");
const { getEnv } = require("../config/env");
const userRepository = require("../repositories/user.repository");

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies.accessToken) {
    return req.cookies.accessToken;
  }
  return null;
}

function authenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(ApiError.unauthorized("Access token is required", "AUTH_TOKEN_MISSING"));
    }

    const env = getEnv();
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (!payload || payload.type !== "access" || !payload.sub) {
      return next(ApiError.unauthorized("Invalid access token", "INVALID_TOKEN"));
    }

    const user = userRepository.findById(Number(payload.sub));
    if (!user) {
      return next(ApiError.unauthorized("User account no longer exists", "USER_NOT_FOUND"));
    }

    if (user.status !== "active") {
      return next(ApiError.forbidden("User account is inactive", "ACCOUNT_INACTIVE"));
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      roles: user.roles,
      permissions: user.permissions,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = authenticate;
