const express = require("express");
const authController = require("../controllers/auth.controller");
const authenticate = require("../middleware/authenticate.middleware");
const validate = require("../middleware/validate.middleware");
const {
  authRateLimiter,
  passwordRecoveryRateLimiter,
} = require("../middleware/rate-limit.middleware");
const {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  logoutSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require("../validations/auth.validation");

const router = express.Router();

router.post("/register", authRateLimiter, validate({ body: registerSchema }), authController.register);
router.post("/login", authRateLimiter, validate({ body: loginSchema }), authController.login);
router.post("/refresh", authRateLimiter, validate({ body: refreshTokenSchema }), authController.refresh);
router.post("/logout", validate({ body: logoutSchema }), authController.logout);
router.get("/me", authenticate, authController.me);
router.post(
  "/forgot-password",
  passwordRecoveryRateLimiter,
  validate({ body: forgotPasswordSchema }),
  authController.forgotPassword
);
router.post(
  "/reset-password",
  passwordRecoveryRateLimiter,
  validate({ body: resetPasswordSchema }),
  authController.resetPassword
);
router.patch(
  "/change-password",
  authenticate,
  validate({ body: changePasswordSchema }),
  authController.changePassword
);

module.exports = router;
