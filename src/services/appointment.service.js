const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const appointmentRepository = require("../repositories/appointment.repository");
const employeeRepository = require("../repositories/employee.repository");
const notificationRepository = require("../repositories/notification.repository");
const auditService = require("./audit.service");

function notifyAppointmentEvent(appointment, title, message, type = "info") {
  const emp = employeeRepository.findById(appointment.employee_id);
  if (emp && emp.user_id) {
    notificationRepository.createForUser({
      userId: emp.user_id,
      title,
      message,
      type,
      referenceType: "appointment",
      referenceId: appointment.id,
    });
  }

  notificationRepository.createForRoles(["admin", "manager"], {
    title,
    message,
    type,
    referenceType: "appointment",
    referenceId: appointment.id,
  });
}

function listAppointments(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "a.id",
      start_time: "a.start_time",
      end_time: "a.end_time",
      status: "a.status",
      created_at: "a.created_at",
    },
    defaultSortBy: "start_time",
    defaultOrder: "ASC",
  });

  const { items, total } = appointmentRepository.list({
    date: query.date,
    startDate: query.start_date,
    endDate: query.end_date,
    status: query.status,
    employeeId: query.employee_id,
    customerId: query.customer_id,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    appointments: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getTodayAppointments(query) {
  const today = new Date().toISOString().slice(0, 10);
  return listAppointments({ ...query, date: today });
}

function getUpcomingAppointments(query) {
  const { page, limit, offset } = parsePagination(query, {
    defaultSortBy: "start_time",
    defaultOrder: "ASC",
  });

  const { items, total } = appointmentRepository.list({
    employeeId: query.employee_id,
    customerId: query.customer_id,
    upcomingOnly: true,
    limit,
    offset,
    sortBy: "a.start_time",
    order: "ASC",
  });

  return {
    appointments: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getCalendar(query) {
  const startDate = query.start_date || new Date().toISOString().slice(0, 10);
  const endDate =
    query.end_date ||
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const { items } = appointmentRepository.list({
    startDate,
    endDate,
    employeeId: query.employee_id,
    limit: 500,
    offset: 0,
    sortBy: "a.start_time",
    order: "ASC",
  });

  const byDate = {};
  for (const appt of items) {
    const day = String(appt.start_time).slice(0, 10);
    if (!byDate[day]) byDate[day] = [];
    byDate[day].push(appt);
  }

  return {
    start_date: startDate,
    end_date: endDate,
    total_appointments: items.length,
    calendar: byDate,
  };
}

function getAvailability(query) {
  const db = getDb();
  const settings = db.prepare("SELECT appointment_slot_minutes FROM business_settings LIMIT 1").get();
  const defaultSlot = settings?.appointment_slot_minutes || 30;
  const durationMinutes = query.duration_minutes || defaultSlot;

  const slots = appointmentRepository.getAvailability({
    date: query.date,
    employeeId: query.employee_id ?? null,
    durationMinutes,
  });

  return {
    date: query.date,
    duration_minutes: durationMinutes,
    availability: slots,
  };
}

function getAppointmentById(id) {
  const appointment = appointmentRepository.findById(id);
  if (!appointment) {
    throw ApiError.notFound("Appointment not found", "APPOINTMENT_NOT_FOUND");
  }
  return appointment;
}

function createAppointment(payload, actorId = null) {
  const appointment = appointmentRepository.createAppointment(payload, actorId);

  notifyAppointmentEvent(
    appointment,
    "New Appointment Booked",
    `Appointment "${appointment.title}" scheduled for ${appointment.start_time} with ${appointment.employee_name}.`,
    "info"
  );

  auditService.recordAudit({
    userId: actorId,
    action: "APPOINTMENT_CREATE",
    tableName: "appointments",
    recordId: appointment.id,
  });

  return appointment;
}

function updateAppointment(id, payload, actorId = null) {
  const updated = appointmentRepository.updateAppointment(id, payload);

  auditService.recordAudit({
    userId: actorId,
    action: "APPOINTMENT_UPDATE",
    tableName: "appointments",
    recordId: id,
  });

  return updated;
}

function updateAppointmentStatus(id, status, reason = null, actorId = null) {
  const updated = appointmentRepository.transitionStatus(id, status, { reason });

  notifyAppointmentEvent(
    updated,
    `Appointment ${status}`,
    `Appointment "${updated.title}" is now ${status}.`,
    status === "cancelled" ? "warning" : "info"
  );

  auditService.recordAudit({
    userId: actorId,
    action: "APPOINTMENT_STATUS_UPDATE",
    tableName: "appointments",
    recordId: id,
    details: { status, reason },
  });

  return updated;
}

function confirmAppointment(id, actorId = null) {
  return updateAppointmentStatus(id, "confirmed", null, actorId);
}

function cancelAppointment(id, reason = null, actorId = null) {
  return updateAppointmentStatus(id, "cancelled", reason, actorId);
}

function rescheduleAppointment(id, payload, actorId = null) {
  const updated = appointmentRepository.updateAppointment(id, {
    employee_id: payload.employee_id,
    start_time: payload.start_time,
    end_time: payload.end_time,
    notes: payload.notes,
  });

  notifyAppointmentEvent(
    updated,
    "Appointment Rescheduled",
    `Appointment "${updated.title}" moved to ${updated.start_time}.`,
    "info"
  );

  auditService.recordAudit({
    userId: actorId,
    action: "APPOINTMENT_RESCHEDULE",
    tableName: "appointments",
    recordId: id,
    details: { start_time: payload.start_time, end_time: payload.end_time },
  });

  return updated;
}

function deleteAppointment(id, actorId = null) {
  const existing = getAppointmentById(id);
  if (existing.status === "pending" || existing.status === "confirmed") {
    return cancelAppointment(id, "Deleted/cancelled by user", actorId);
  }
  appointmentRepository.remove(id);
  auditService.recordAudit({
    userId: actorId,
    action: "APPOINTMENT_DELETE",
    tableName: "appointments",
    recordId: id,
  });
  return { deleted: true };
}

module.exports = {
  listAppointments,
  getTodayAppointments,
  getUpcomingAppointments,
  getCalendar,
  getAvailability,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
  confirmAppointment,
  cancelAppointment,
  rescheduleAppointment,
  deleteAppointment,
};
