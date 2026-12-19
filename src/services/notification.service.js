const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const notificationRepository = require("../repositories/notification.repository");
const userRepository = require("../repositories/user.repository");
const emailService = require("../integrations/email/email.service");

function listNotifications(userId, query) {
  const { page, limit, offset } = parsePagination(query, {
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total, unread_count } = notificationRepository.listForUser(userId, {
    isRead: query.is_read,
    limit,
    offset,
  });

  return {
    notifications: items,
    unread_count,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getNotificationById(id, userId) {
  const notification = notificationRepository.findById(id);
  if (!notification) {
    throw ApiError.notFound("Notification not found", "NOTIFICATION_NOT_FOUND");
  }
  if (notification.user_id !== userId) {
    throw ApiError.forbidden("You do not have access to this notification", "FORBIDDEN");
  }
  return notification;
}

function markAsRead(id, userId) {
  getNotificationById(id, userId);
  return notificationRepository.markAsRead(id, userId);
}

function markAllAsRead(userId) {
  const updatedCount = notificationRepository.markAllAsRead(userId);
  return { marked_read_count: updatedCount };
}

function deleteNotification(id, userId) {
  getNotificationById(id, userId);
  notificationRepository.remove(id, userId);
  return { deleted: true };
}

async function sendNotification(payload) {
  const db = getDb();
  const targetUserIds = new Set();

  if (payload.user_id) {
    const u = userRepository.findById(payload.user_id);
    if (!u) {
      throw ApiError.notFound("Target user not found", "USER_NOT_FOUND");
    }
    targetUserIds.add(u.id);
  }

  if (Array.isArray(payload.user_ids)) {
    for (const uid of payload.user_ids) {
      const u = userRepository.findById(uid);
      if (!u) {
        throw ApiError.notFound(`Target user ${uid} not found`, "USER_NOT_FOUND");
      }
      targetUserIds.add(u.id);
    }
  }

  if (payload.role) {
    const roleUsers = db
      .prepare(
        `SELECT DISTINCT u.id
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.id
         INNER JOIN roles r ON r.id = ur.role_id
         WHERE u.status = 'active' AND r.name = ?`
      )
      .all(payload.role);
    for (const u of roleUsers) {
      targetUserIds.add(u.id);
    }
  }

  if (targetUserIds.size === 0) {
    throw ApiError.badRequest("No active recipient users matched target", "NO_RECIPIENTS");
  }

  const created = [];
  const emailDeliveries = [];

  for (const uid of targetUserIds) {
    const notif = notificationRepository.createForUser({
      userId: uid,
      title: payload.title,
      message: payload.message,
      type: payload.type || "info",
    });
    created.push(notif);

    if (payload.send_email) {
      const recipient = userRepository.findById(uid);
      if (recipient && recipient.email) {
        const res = await emailService.sendEmail({
          to: recipient.email,
          subject: payload.title,
          text: payload.message,
        });
        emailDeliveries.push({
          user_id: uid,
          email: recipient.email,
          ...res,
        });
      }
    }
  }

  return {
    sent_count: created.length,
    notifications: created,
    email_deliveries: emailDeliveries,
  };
}

module.exports = {
  listNotifications,
  getNotificationById,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  sendNotification,
};
