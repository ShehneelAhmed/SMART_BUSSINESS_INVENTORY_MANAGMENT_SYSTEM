const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const employeeRepository = require("../repositories/employee.repository");
const appointmentRepository = require("../repositories/appointment.repository");
const userRepository = require("../repositories/user.repository");
const auditService = require("./audit.service");

function validateUserLink(userId, excludeEmployeeId = null) {
  if (!userId) return;
  const user = userRepository.findById(userId);
  if (!user) {
    throw ApiError.notFound("Linked user not found", "USER_NOT_FOUND");
  }
  const existingEmp = employeeRepository.findByUserId(userId);
  if (existingEmp && existingEmp.id !== excludeEmployeeId) {
    throw ApiError.conflict(
      "This user account is already linked to another employee",
      "USER_ALREADY_LINKED"
    );
  }
}

function listEmployees(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "e.id",
      name: "e.name",
      designation: "e.designation",
      status: "e.status",
      created_at: "e.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = employeeRepository.list({
    search: query.search,
    status: query.status,
    designation: query.designation,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    employees: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getEmployeeById(id) {
  const employee = employeeRepository.findById(id);
  if (!employee) {
    throw ApiError.notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
  }
  return employee;
}

function createEmployee(payload, actorId = null) {
  validateUserLink(payload.user_id);
  const employee = employeeRepository.create(payload);

  auditService.recordAudit({
    userId: actorId,
    action: "EMPLOYEE_CREATE",
    tableName: "employees",
    recordId: employee.id,
  });

  return employee;
}

function updateEmployee(id, payload, actorId = null) {
  const existing = employeeRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
  }
  validateUserLink(payload.user_id, id);

  const updated = employeeRepository.update(id, payload);

  auditService.recordAudit({
    userId: actorId,
    action: "EMPLOYEE_UPDATE",
    tableName: "employees",
    recordId: id,
  });

  return updated;
}

function deleteEmployee(id, actorId = null) {
  const existing = employeeRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
  }

  if (employeeRepository.hasAppointments(id)) {
    const deactivated = employeeRepository.deactivate(id);
    auditService.recordAudit({
      userId: actorId,
      action: "EMPLOYEE_DEACTIVATE",
      tableName: "employees",
      recordId: id,
    });
    return { deleted: false, deactivated: true, employee: deactivated };
  }

  employeeRepository.remove(id);
  auditService.recordAudit({
    userId: actorId,
    action: "EMPLOYEE_DELETE",
    tableName: "employees",
    recordId: id,
  });
  return { deleted: true, deactivated: false };
}

function setWorkingHours(employeeId, workingHours, actorId = null) {
  getEmployeeById(employeeId);
  const updated = employeeRepository.setWorkingHours(employeeId, workingHours);

  auditService.recordAudit({
    userId: actorId,
    action: "EMPLOYEE_WORKING_HOURS_UPDATE",
    tableName: "working_hours",
    recordId: employeeId,
  });

  return updated;
}

function getEmployeeAppointments(employeeId, query) {
  const employee = getEmployeeById(employeeId);
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "a.id",
      start_time: "a.start_time",
      status: "a.status",
    },
    defaultSortBy: "start_time",
    defaultOrder: "ASC",
  });

  const { items, total } = appointmentRepository.list({
    employeeId,
    date: query.date,
    status: query.status,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    employee: { id: employee.id, name: employee.name, designation: employee.designation },
    appointments: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getEmployeeAvailability(employeeId, query) {
  getEmployeeById(employeeId);
  const db = getDb();
  const settings = db.prepare("SELECT appointment_slot_minutes FROM business_settings LIMIT 1").get();
  const defaultSlot = settings?.appointment_slot_minutes || 30;
  const durationMinutes = query.duration_minutes || defaultSlot;

  const availability = appointmentRepository.getAvailability({
    date: query.date,
    employeeId,
    durationMinutes,
  });

  return availability[0] || null;
}

function getEmployeeSchedule(employeeId, query) {
  const employee = getEmployeeById(employeeId);
  const { items } = appointmentRepository.list({
    employeeId,
    date: query.date,
    startDate: query.start_date,
    endDate: query.end_date,
    limit: 100,
    offset: 0,
    sortBy: "a.start_time",
    order: "ASC",
  });

  return {
    employee: {
      id: employee.id,
      name: employee.name,
      designation: employee.designation,
      status: employee.status,
    },
    working_hours: employee.working_hours,
    appointments: items,
  };
}

module.exports = {
  listEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  setWorkingHours,
  getEmployeeAppointments,
  getEmployeeAvailability,
  getEmployeeSchedule,
};
