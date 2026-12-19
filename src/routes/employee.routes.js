const express = require("express");
const employeeController = require("../controllers/employee.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  setWorkingHoursSchema,
  employeeAvailabilityQuerySchema,
  employeeScheduleQuerySchema,
} = require("../validations/employee.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  authorizePermissions("employees:read"),
  validate({ query: listEmployeesQuerySchema }),
  employeeController.listEmployees
);

router.post(
  "/",
  authorizePermissions("employees:write"),
  validate({ body: createEmployeeSchema }),
  employeeController.createEmployee
);

router.get(
  "/:id/appointments",
  authorizePermissions("employees:read", "appointments:read"),
  validate({ params: employeeIdParamSchema }),
  employeeController.getEmployeeAppointments
);

router.get(
  "/:id/availability",
  authorizePermissions("employees:read", "appointments:read"),
  validate({ params: employeeIdParamSchema, query: employeeAvailabilityQuerySchema }),
  employeeController.getEmployeeAvailability
);

router.get(
  "/:id/schedule",
  authorizePermissions("employees:read"),
  validate({ params: employeeIdParamSchema, query: employeeScheduleQuerySchema }),
  employeeController.getEmployeeSchedule
);

router.put(
  "/:id/working-hours",
  authorizePermissions("employees:write"),
  validate({ params: employeeIdParamSchema, body: setWorkingHoursSchema }),
  employeeController.setWorkingHours
);

router.get(
  "/:id",
  authorizePermissions("employees:read"),
  validate({ params: employeeIdParamSchema }),
  employeeController.getEmployeeById
);

router.put(
  "/:id",
  authorizePermissions("employees:write"),
  validate({ params: employeeIdParamSchema, body: updateEmployeeSchema }),
  employeeController.updateEmployee
);

router.delete(
  "/:id",
  authorizePermissions("employees:write"),
  validate({ params: employeeIdParamSchema }),
  employeeController.deleteEmployee
);

module.exports = router;
