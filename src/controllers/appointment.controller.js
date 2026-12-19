const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const appointmentService = require("../services/appointment.service");

const listAppointments = asyncHandler(async (req, res) => {
  const result = appointmentService.listAppointments(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Appointments retrieved successfully",
    data: result,
  });
});

const getTodayAppointments = asyncHandler(async (req, res) => {
  const result = appointmentService.getTodayAppointments(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Today's appointments retrieved successfully",
    data: result,
  });
});

const getUpcomingAppointments = asyncHandler(async (req, res) => {
  const result = appointmentService.getUpcomingAppointments(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Upcoming appointments retrieved successfully",
    data: result,
  });
});

const getCalendar = asyncHandler(async (req, res) => {
  const calendar = appointmentService.getCalendar(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Appointment calendar retrieved successfully",
    data: calendar,
  });
});

const getAvailability = asyncHandler(async (req, res) => {
  const result = appointmentService.getAvailability(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Appointment availability retrieved successfully",
    data: result,
  });
});

const getAppointmentById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = appointmentService.getAppointmentById(id);
  return ApiResponse.success(res, {
    message: "Appointment retrieved successfully",
    data: { appointment },
  });
});

const createAppointment = asyncHandler(async (req, res) => {
  const appointment = appointmentService.createAppointment(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Appointment created successfully",
    data: { appointment },
  });
});

const updateAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = appointmentService.updateAppointment(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Appointment updated successfully",
    data: { appointment },
  });
});

const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = appointmentService.updateAppointmentStatus(
    id,
    req.body.status,
    req.body.reason ?? null,
    req.user?.id
  );
  return ApiResponse.success(res, {
    message: "Appointment status updated successfully",
    data: { appointment },
  });
});

const confirmAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = appointmentService.confirmAppointment(id, req.user?.id);
  return ApiResponse.success(res, {
    message: "Appointment confirmed successfully",
    data: { appointment },
  });
});

const cancelAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = appointmentService.cancelAppointment(
    id,
    req.body?.reason ?? null,
    req.user?.id
  );
  return ApiResponse.success(res, {
    message: "Appointment cancelled successfully",
    data: { appointment },
  });
});

const rescheduleAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = appointmentService.rescheduleAppointment(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Appointment rescheduled successfully",
    data: { appointment },
  });
});

const deleteAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = appointmentService.deleteAppointment(id, req.user?.id);
  return ApiResponse.success(res, {
    message: "Appointment deleted or cancelled successfully",
    data: result,
  });
});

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
