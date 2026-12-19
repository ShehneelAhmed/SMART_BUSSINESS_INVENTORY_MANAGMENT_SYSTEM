const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { getDb } = require("../config/database");
const { getEnv } = require("../config/env");
const ApiError = require("../utils/ApiError");
const { hashToken, generateRandomToken } = require("../utils/crypto");
const userRepository = require("../repositories/user.repository");
const roleRepository = require("../repositories/role.repository");
const auditService = require("./audit.service");
const emailService = require("../integrations/email/email.service");

const BCRYPT_ROUNDS = 12;

function parseExpiryToMs(expiryStr) {
  if (typeof expiryStr === "number") return expiryStr * 1000;
  const match = /^(\d+)([smhd])$/i.exec(String(expiryStr).trim());
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return safeUser;
}

function issueTokenPair(user, { userAgent = null, ipAddress = null } = {}) {
  const env = getEnv();
  const db = getDb();

  const accessToken = jwt.sign(
    {
      sub: String(user.id),
      type: "access",
      roles: user.roles || [],
      jti: generateRandomToken(8),
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );

  const refreshToken = jwt.sign(
    {
      sub: String(user.id),
      type: "refresh",
      jti: generateRandomToken(16),
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );

  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + parseExpiryToMs(env.JWT_REFRESH_EXPIRES_IN)).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(user.id, tokenHash, expiresAt, userAgent, ipAddress, new Date().toISOString());

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: "Bearer",
    expires_in: env.JWT_ACCESS_EXPIRES_IN,
  };
}

async function register({ name, email, password }, context = {}) {
  const existing = userRepository.findByEmail(email);
  if (existing) {
    throw ApiError.conflict("Email address is already registered", "EMAIL_ALREADY_EXISTS");
  }

  const employeeRole = roleRepository.findByName("employee");
  if (!employeeRole) {
    throw ApiError.internal("Default employee role is not configured; run database seeds", "ROLE_SEED_MISSING");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = userRepository.createUser({
    name,
    email,
    passwordHash,
    status: "active",
    roleIds: [employeeRole.id],
  });

  const tokens = issueTokenPair(user, context);

  auditService.recordAudit({
    userId: user.id,
    action: "AUTH_REGISTER",
    tableName: "users",
    recordId: user.id,
    ipAddress: context.ipAddress,
  });

  return {
    user: sanitizeUser(user),
    tokens,
  };
}

async function login({ email, password }, context = {}) {
  const user = userRepository.findByEmail(email, { includePassword: true });
  if (!user) {
    throw ApiError.unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const passwordMatch = await bcrypt.compare(password, user.password);
  if (!passwordMatch) {
    throw ApiError.unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (user.status !== "active") {
    throw ApiError.forbidden("Your account is inactive. Please contact an administrator.", "ACCOUNT_INACTIVE");
  }

  const updatedUser = userRepository.updateUser(user.id, {
    last_login_at: new Date().toISOString(),
  });

  const tokens = issueTokenPair(updatedUser, context);

  auditService.recordAudit({
    userId: user.id,
    action: "AUTH_LOGIN",
    tableName: "users",
    recordId: user.id,
    ipAddress: context.ipAddress,
  });

  return {
    user: sanitizeUser(updatedUser),
    tokens,
  };
}

function refreshSession(refreshToken, context = {}) {
  if (!refreshToken) {
    throw ApiError.unauthorized("Refresh token is required", "REFRESH_TOKEN_MISSING");
  }

  const env = getEnv();
  let payload;
  try {
    payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
  } catch (_err) {
    throw ApiError.unauthorized("Invalid or expired refresh token", "INVALID_REFRESH_TOKEN");
  }

  if (!payload || payload.type !== "refresh" || !payload.sub) {
    throw ApiError.unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  const db = getDb();
  const tokenHash = hashToken(refreshToken);
  const stored = db
    .prepare("SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ?")
    .get(tokenHash);

  if (!stored) {
    throw ApiError.unauthorized("Refresh token not recognized", "INVALID_REFRESH_TOKEN");
  }

  const now = new Date().toISOString();

  if (stored.revoked_at) {
    // Token reuse detected: revoke all active tokens for this user
    db.prepare(
      "UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL"
    ).run(now, stored.user_id);

    auditService.recordAudit({
      userId: stored.user_id,
      action: "REFRESH_TOKEN_REUSE_DETECTED",
      tableName: "refresh_tokens",
      recordId: stored.id,
      ipAddress: context.ipAddress,
    });

    throw ApiError.unauthorized(
      "Refresh token has already been used or revoked; all sessions revoked",
      "REFRESH_TOKEN_REUSED"
    );
  }

  if (stored.expires_at <= now) {
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?").run(now, stored.id);
    throw ApiError.unauthorized("Refresh token has expired", "REFRESH_TOKEN_EXPIRED");
  }

  const user = userRepository.findById(stored.user_id);
  if (!user || user.status !== "active") {
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
      now,
      stored.user_id
    );
    throw ApiError.unauthorized("User account is unavailable or inactive", "ACCOUNT_INACTIVE");
  }

  const rotated = db.transaction(() => {
    const newAccessToken = jwt.sign(
      {
        sub: String(user.id),
        type: "access",
        roles: user.roles || [],
        jti: generateRandomToken(8),
      },
      env.JWT_ACCESS_SECRET,
      { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
    );

    const newRefreshToken = jwt.sign(
      {
        sub: String(user.id),
        type: "refresh",
        jti: generateRandomToken(16),
      },
      env.JWT_REFRESH_SECRET,
      { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
    );

    const newHash = hashToken(newRefreshToken);
    const expiresAt = new Date(Date.now() + parseExpiryToMs(env.JWT_REFRESH_EXPIRES_IN)).toISOString();

    db.prepare(
      "UPDATE refresh_tokens SET revoked_at = ?, replaced_by_token_hash = ? WHERE id = ?"
    ).run(now, newHash, stored.id);

    db.prepare(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(user.id, newHash, expiresAt, context.userAgent || null, context.ipAddress || null, now);

    return {
      access_token: newAccessToken,
      refresh_token: newRefreshToken,
      token_type: "Bearer",
      expires_in: env.JWT_ACCESS_EXPIRES_IN,
    };
  })();

  return {
    user: sanitizeUser(user),
    tokens: rotated,
  };
}

function logout({ refreshToken, userId = null, allDevices = false }, context = {}) {
  const db = getDb();
  const now = new Date().toISOString();

  if (allDevices && userId) {
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
      now,
      userId
    );
  } else if (refreshToken) {
    const tokenHash = hashToken(refreshToken);
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL").run(
      now,
      tokenHash
    );
  }

  if (userId) {
    auditService.recordAudit({
      userId,
      action: "AUTH_LOGOUT",
      tableName: "refresh_tokens",
      ipAddress: context.ipAddress,
      details: { allDevices },
    });
  }

  return { logged_out: true };
}

function getProfile(userId) {
  const user = userRepository.findById(userId);
  if (!user) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }
  return sanitizeUser(user);
}

async function forgotPassword(email, context = {}) {
  const user = userRepository.findByEmail(email);
  let emailResult = null;

  if (user && user.status === "active") {
    const db = getDb();
    const rawToken = generateRandomToken(32);
    const tokenHash = hashToken(rawToken);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    db.transaction(() => {
      db.prepare("UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL").run(
        now,
        user.id
      );
      db.prepare(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?)`
      ).run(user.id, tokenHash, expiresAt, now);
    })();

    emailResult = await emailService.sendEmail({
      to: user.email,
      subject: "SIBMS Password Reset Request",
      text: `Use this token to reset your password (valid for 1 hour): ${rawToken}`,
      html: `<p>Use this token to reset your password (valid for 1 hour):</p><p><code>${rawToken}</code></p>`,
    });

    auditService.recordAudit({
      userId: user.id,
      action: "AUTH_FORGOT_PASSWORD",
      tableName: "password_reset_tokens",
      ipAddress: context.ipAddress,
      details: { emailDelivered: Boolean(emailResult?.delivered) },
    });
  }

  return {
    processed: true,
    email_delivery: emailResult
      ? { delivered: emailResult.delivered, configured: emailResult.configured }
      : { delivered: false, configured: false },
  };
}

async function resetPassword({ token, newPassword }, context = {}) {
  const db = getDb();
  const tokenHash = hashToken(token);
  const now = new Date().toISOString();

  const record = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ?`
    )
    .get(tokenHash);

  if (!record || record.used_at || record.expires_at <= now) {
    throw ApiError.badRequest("Invalid or expired password reset token", "INVALID_RESET_TOKEN");
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  db.transaction(() => {
    db.prepare("UPDATE users SET password = ?, updated_at = ? WHERE id = ?").run(
      passwordHash,
      now,
      record.user_id
    );
    db.prepare("UPDATE password_reset_tokens SET used_at = ? WHERE id = ?").run(now, record.id);
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
      now,
      record.user_id
    );
  })();

  auditService.recordAudit({
    userId: record.user_id,
    action: "AUTH_RESET_PASSWORD",
    tableName: "users",
    recordId: record.user_id,
    ipAddress: context.ipAddress,
  });

  return { reset: true };
}

async function changePassword(userId, { currentPassword, newPassword }, context = {}) {
  if (currentPassword === newPassword) {
    throw ApiError.badRequest(
      "New password must be different from current password",
      "SAME_PASSWORD"
    );
  }

  const user = userRepository.findById(userId, { includePassword: true });
  if (!user) {
    throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  }

  const matches = await bcrypt.compare(currentPassword, user.password);
  if (!matches) {
    throw ApiError.unauthorized("Current password is incorrect", "INVALID_CURRENT_PASSWORD");
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  const now = new Date().toISOString();
  const db = getDb();

  db.transaction(() => {
    db.prepare("UPDATE users SET password = ?, updated_at = ? WHERE id = ?").run(passwordHash, now, userId);
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
      now,
      userId
    );
  })();

  auditService.recordAudit({
    userId,
    action: "AUTH_CHANGE_PASSWORD",
    tableName: "users",
    recordId: userId,
    ipAddress: context.ipAddress,
  });

  return { changed: true };
}

module.exports = {
  register,
  login,
  refreshSession,
  logout,
  getProfile,
  forgotPassword,
  resetPassword,
  changePassword,
};
