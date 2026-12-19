const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const authService = require("../services/auth.service");
const { getEnv } = require("../config/env");

function getCookieOptions() {
  const isProd = getEnv().NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
  };
}

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body, {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  });

  res.cookie("refreshToken", result.tokens.refresh_token, getCookieOptions());

  return ApiResponse.created(res, {
    message: "User registered successfully",
    data: result,
  });
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  });

  res.cookie("refreshToken", result.tokens.refresh_token, getCookieOptions());

  return ApiResponse.success(res, {
    message: "Login successful",
    data: result,
  });
});

const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.body?.refresh_token || req.cookies?.refreshToken;
  const result = authService.refreshSession(refreshToken, {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  });

  res.cookie("refreshToken", result.tokens.refresh_token, getCookieOptions());

  return ApiResponse.success(res, {
    message: "Token refreshed successfully",
    data: result,
  });
});

const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.body?.refresh_token || req.cookies?.refreshToken;
  const allDevices = Boolean(req.body?.all_devices);

  authService.logout(
    {
      refreshToken,
      userId: req.user?.id || null,
      allDevices,
    },
    { ipAddress: req.ip }
  );

  res.clearCookie("refreshToken", getCookieOptions());

  return ApiResponse.success(res, {
    message: "Logged out successfully",
    data: { logged_out: true },
  });
});

const me = asyncHandler(async (req, res) => {
  const profile = authService.getProfile(req.user.id);
  return ApiResponse.success(res, {
    message: "Authenticated user profile retrieved",
    data: { user: profile },
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body.email, {
    ipAddress: req.ip,
  });

  return ApiResponse.success(res, {
    message: "If an active account with that email exists, password reset instructions have been processed",
    data: result,
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(
    {
      token: req.body.token,
      newPassword: req.body.new_password,
    },
    { ipAddress: req.ip }
  );

  return ApiResponse.success(res, {
    message: "Password has been reset successfully",
    data: result,
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword(
    req.user.id,
    {
      currentPassword: req.body.current_password,
      newPassword: req.body.new_password,
    },
    { ipAddress: req.ip }
  );

  res.clearCookie("refreshToken", getCookieOptions());

  return ApiResponse.success(res, {
    message: "Password changed successfully",
    data: result,
  });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
};
