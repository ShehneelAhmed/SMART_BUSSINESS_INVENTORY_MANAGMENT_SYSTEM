const express = require("express");
const appointmentController = require("../controllers/appointment.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  appointmentIdParamSchema,
  listAppointmentsQuerySchema,
  availabilityQuerySchema,
  calendarQuerySchema,
  createAppointmentSchema,
  putAppointmentSchema,
  patchAppointmentSchema,
  updateAppointmentStatusSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
} = require("../validations/appointment.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/availability",
  authorizePermissions("appointments:read"),
  validate({ query: availabilityQuerySchema }),
  appointmentController.getAvailability
);

router.get(
  "/calendar",
  authorizePermissions("appointments:read"),
  validate({ query: calendarQuerySchema }),
  appointmentController.getCalendar
);

router.get(
  "/today",
  authorizePermissions("appointments:read"),
  validate({ query: listAppointmentsQuerySchema }),
  appointmentController.getTodayAppointments
);

router.get(
  "/upcoming",
  authorizePermissions("appointments:read"),
  validate({ query: listAppointmentsQuerySchema }),
  appointmentController.getUpcomingAppointments
);

router.get(
  "/",
  authorizePermissions("appointments:read"),
  validate({ query: listAppointmentsQuerySchema }),
  appointmentController.listAppointments
);

router.post(
  "/",
  authorizePermissions("appointments:write"),
  validate({ body: createAppointmentSchema }),
  appointmentController.createAppointment
);

router.patch(
  "/:id/status",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema, body: updateAppointmentStatusSchema }),
  appointmentController.updateAppointmentStatus
);

router.post(
  "/:id/confirm",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema }),
  appointmentController.confirmAppointment
);

router.post(
  "/:id/cancel",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema, body: cancelAppointmentSchema }),
  appointmentController.cancelAppointment
);

router.post(
  "/:id/reschedule",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema, body: rescheduleAppointmentSchema }),
  appointmentController.rescheduleAppointment
);

router.get(
  "/:id",
  authorizePermissions("appointments:read"),
  validate({ params: appointmentIdParamSchema }),
  appointmentController.getAppointmentById
);

router.put(
  "/:id",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema, body: putAppointmentSchema }),
  appointmentController.updateAppointment
);

router.patch(
  "/:id",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema, body: patchAppointmentSchema }),
  appointmentController.updateAppointment
);

router.delete(
  "/:id",
  authorizePermissions("appointments:write"),
  validate({ params: appointmentIdParamSchema }),
  appointmentController.deleteAppointment
);

module.exports = router;
