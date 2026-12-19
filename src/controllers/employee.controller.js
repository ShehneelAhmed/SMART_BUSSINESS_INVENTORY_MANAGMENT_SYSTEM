const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const employeeService = require("../services/employee.service");

const listEmployees = asyncHandler(async (req, res) => {
  const result = employeeService.listEmployees(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Employees retrieved successfully",
    data: result,
  });
});

const getEmployeeById = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const employee = employeeService.getEmployeeById(id);
  return ApiResponse.success(res, {
    message: "Employee retrieved successfully",
    data: { employee },
  });
});

const createEmployee = asyncHandler(async (req, res) => {
  const employee = employeeService.createEmployee(req.body, req.user?.id);
  return ApiResponse.created(res, {
    message: "Employee created successfully",
    data: { employee },
  });
});

const updateEmployee = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const employee = employeeService.updateEmployee(id, req.body, req.user?.id);
  return ApiResponse.success(res, {
    message: "Employee updated successfully",
    data: { employee },
  });
});

const deleteEmployee = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = employeeService.deleteEmployee(id, req.user?.id);
  return ApiResponse.success(res, {
    message: result.deactivated
      ? "Employee deactivated because appointment history exists"
      : "Employee deleted successfully",
    data: result,
  });
});

const getEmployeeAppointments = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const result = employeeService.getEmployeeAppointments(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Employee appointments retrieved successfully",
    data: result,
  });
});

const getEmployeeAvailability = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const availability = employeeService.getEmployeeAvailability(
    id,
    req.validatedQuery || req.query
  );
  return ApiResponse.success(res, {
    message: "Employee availability retrieved successfully",
    data: { availability },
  });
});

const getEmployeeSchedule = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const schedule = employeeService.getEmployeeSchedule(id, req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Employee schedule retrieved successfully",
    data: schedule,
  });
});

const setWorkingHours = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const workingHours = employeeService.setWorkingHours(
    id,
    req.body.working_hours,
    req.user?.id
  );
  return ApiResponse.success(res, {
    message: "Employee working hours updated successfully",
    data: { working_hours: workingHours },
  });
});

module.exports = {
  listEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  getEmployeeAppointments,
  getEmployeeAvailability,
  getEmployeeSchedule,
  setWorkingHours,
};
