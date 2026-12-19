const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const customerRepository = require("../repositories/customer.repository");
const orderRepository = require("../repositories/order.repository");
const appointmentRepository = require("../repositories/appointment.repository");
const auditService = require("./audit.service");

function listCustomers(query) {
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "c.id",
      name: "c.name",
      email: "c.email",
      created_at: "c.created_at",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = customerRepository.list({
    search: query.search || query.q,
    email: query.email,
    phone: query.phone,
    status: query.status,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    customers: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getCustomerById(id) {
  const customer = customerRepository.findById(id);
  if (!customer) {
    throw ApiError.notFound("Customer not found", "CUSTOMER_NOT_FOUND");
  }
  return customer;
}

function createCustomer(payload, actorId = null) {
  if (payload.email) {
    const existing = customerRepository.findByEmail(payload.email);
    if (existing) {
      throw ApiError.conflict("A customer with this email already exists", "CUSTOMER_EMAIL_EXISTS");
    }
  }

  const customer = customerRepository.create(payload);

  auditService.recordAudit({
    userId: actorId,
    action: "CUSTOMER_CREATE",
    tableName: "customers",
    recordId: customer.id,
  });

  return customer;
}

function updateCustomer(id, payload, actorId = null) {
  const existing = customerRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Customer not found", "CUSTOMER_NOT_FOUND");
  }

  if (payload.email && payload.email.toLowerCase() !== (existing.email || "").toLowerCase()) {
    const emailTaken = customerRepository.findByEmail(payload.email);
    if (emailTaken && emailTaken.id !== id) {
      throw ApiError.conflict("A customer with this email already exists", "CUSTOMER_EMAIL_EXISTS");
    }
  }

  const updated = customerRepository.update(id, payload);

  auditService.recordAudit({
    userId: actorId,
    action: "CUSTOMER_UPDATE",
    tableName: "customers",
    recordId: id,
  });

  return updated;
}

function deleteCustomer(id, actorId = null) {
  const existing = customerRepository.findById(id);
  if (!existing) {
    throw ApiError.notFound("Customer not found", "CUSTOMER_NOT_FOUND");
  }

  if (customerRepository.hasActivity(id)) {
    const deactivated = customerRepository.update(id, { status: "inactive" });
    auditService.recordAudit({
      userId: actorId,
      action: "CUSTOMER_DEACTIVATE",
      tableName: "customers",
      recordId: id,
    });
    return { deleted: false, deactivated: true, customer: deactivated };
  }

  customerRepository.remove(id);
  auditService.recordAudit({
    userId: actorId,
    action: "CUSTOMER_DELETE",
    tableName: "customers",
    recordId: id,
  });
  return { deleted: true, deactivated: false };
}

function getCustomerOrders(customerId, query) {
  const customer = getCustomerById(customerId);
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "o.id",
      created_at: "o.created_at",
      total: "o.total",
      status: "o.status",
    },
    defaultSortBy: "id",
    defaultOrder: "DESC",
  });

  const { items, total } = orderRepository.list({
    customerId,
    status: query.status,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    customer: { id: customer.id, name: customer.name, email: customer.email },
    orders: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getCustomerAppointments(customerId, query) {
  const customer = getCustomerById(customerId);
  const { page, limit, offset, sortBy, order } = parsePagination(query, {
    allowedSortColumns: {
      id: "a.id",
      start_time: "a.start_time",
      status: "a.status",
    },
    defaultSortBy: "start_time",
    defaultOrder: "DESC",
  });

  const { items, total } = appointmentRepository.list({
    customerId,
    status: query.status,
    limit,
    offset,
    sortBy,
    order,
  });

  return {
    customer: { id: customer.id, name: customer.name, email: customer.email },
    appointments: items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

function getCustomerHistory(customerId) {
  const customer = getCustomerById(customerId);
  const db = getDb();

  const orders = db
    .prepare(
      `SELECT id, order_number, total, status, created_at
       FROM orders
       WHERE customer_id = ?
       ORDER BY created_at DESC`
    )
    .all(customerId)
    .map((o) => ({
      activity_type: "order",
      reference_id: o.id,
      title: `Order ${o.order_number}`,
      status: o.status,
      amount: o.total,
      timestamp: o.created_at,
    }));

  const appointments = db
    .prepare(
      `SELECT a.id, a.title, a.start_time, a.end_time, a.status, a.created_at, e.name AS employee_name
       FROM appointments a
       LEFT JOIN employees e ON e.id = a.employee_id
       WHERE a.customer_id = ?
       ORDER BY a.start_time DESC`
    )
    .all(customerId)
    .map((a) => ({
      activity_type: "appointment",
      reference_id: a.id,
      title: a.title || "Appointment",
      status: a.status,
      employee_name: a.employee_name,
      start_time: a.start_time,
      end_time: a.end_time,
      timestamp: a.created_at,
    }));

  const timeline = [...orders, ...appointments].sort((a, b) =>
    String(b.timestamp || "").localeCompare(String(a.timestamp || ""))
  );

  return {
    customer,
    summary: {
      total_orders: orders.length,
      total_appointments: appointments.length,
      total_spent: customer.total_spent,
    },
    timeline,
  };
}

module.exports = {
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerOrders,
  getCustomerAppointments,
  getCustomerHistory,
};
