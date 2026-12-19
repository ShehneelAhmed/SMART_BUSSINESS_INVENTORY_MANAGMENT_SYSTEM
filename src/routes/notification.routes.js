const express = require("express");
const notificationController = require("../controllers/notification.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  notificationIdParamSchema,
  listNotificationsQuerySchema,
  sendNotificationSchema,
} = require("../validations/notification.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  authorizePermissions("notifications:read"),
  validate({ query: listNotificationsQuerySchema }),
  notificationController.listNotifications
);

router.patch(
  "/read-all",
  authorizePermissions("notifications:read"),
  notificationController.markAllAsRead
);

router.post(
  "/send",
  authorizePermissions("notifications:send"),
  validate({ body: sendNotificationSchema }),
  notificationController.sendNotification
);

router.get(
  "/:id",
  authorizePermissions("notifications:read"),
  validate({ params: notificationIdParamSchema }),
  notificationController.getNotificationById
);

router.patch(
  "/:id/read",
  authorizePermissions("notifications:read"),
  validate({ params: notificationIdParamSchema }),
  notificationController.markAsRead
);

router.delete(
  "/:id",
  authorizePermissions("notifications:read"),
  validate({ params: notificationIdParamSchema }),
  notificationController.deleteNotification
);

module.exports = router;
