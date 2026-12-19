const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const notificationService = require("../services/notification.service");

const listNotifications = asyncHandler(async (req, res) => {
  const result = notificationService.listNotifications(
    req.user.id,
    req.validatedQuery || req.query
  );
  return ApiResponse.success(res, {
    message: "Notifications retrieved successfully",
    data: result,
  });
});

const getNotificationById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const notification = notificationService.getNotificationById(id, req.user.id);
  return ApiResponse.success(res, {
    message: "Notification retrieved successfully",
    data: { notification },
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const notification = notificationService.markAsRead(id, req.user.id);
  return ApiResponse.success(res, {
    message: "Notification marked as read",
    data: { notification },
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  const result = notificationService.markAllAsRead(req.user.id);
  return ApiResponse.success(res, {
    message: "All notifications marked as read",
    data: result,
  });
});

const deleteNotification = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = notificationService.deleteNotification(id, req.user.id);
  return ApiResponse.success(res, {
    message: "Notification deleted successfully",
    data: result,
  });
});

const sendNotification = asyncHandler(async (req, res) => {
  const result = await notificationService.sendNotification(req.body);
  return ApiResponse.created(res, {
    message: "Notifications processed successfully",
    data: result,
  });
});

module.exports = {
  listNotifications,
  getNotificationById,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  sendNotification,
};
