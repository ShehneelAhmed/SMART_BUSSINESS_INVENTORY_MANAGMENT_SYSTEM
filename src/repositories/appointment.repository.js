const { getDb } = require("../config/database");
const ApiError = require("../utils/ApiError");

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function getUtcDayAndHHMM(isoString) {
  const date = new Date(isoString);
  const dayName = WEEKDAY_NAMES[date.getUTCDay()];
  const yyyyMmDd = date.toISOString().slice(0, 10);
  const hhMm = date.toISOString().slice(11, 16);
  return { date, dayName, yyyyMmDd, hhMm };
}

function validateWorkingHoursInTx(db, employeeId, startIso, endIso) {
  const startInfo = getUtcDayAndHHMM(startIso);
  const endInfo = getUtcDayAndHHMM(endIso);

  if (startInfo.yyyyMmDd !== endInfo.yyyyMmDd) {
    throw ApiError.badRequest(
      "Appointment start_time and end_time must fall on the same UTC date",
      "INVALID_APPOINTMENT_SPAN"
    );
  }

  const wh = db
    .prepare("SELECT * FROM working_hours WHERE employee_id = ? AND day_of_week = ?")
    .get(employeeId, startInfo.dayName);

  if (!wh || wh.is_available !== 1 || !wh.start_time || !wh.end_time) {
    throw ApiError.conflict(
      `Employee is not available on ${startInfo.dayName}`,
      "OUTSIDE_WORKING_HOURS"
    );
  }

  if (startInfo.hhMm < wh.start_time || endInfo.hhMm > wh.end_time) {
    throw ApiError.conflict(
      `Requested time (${startInfo.hhMm}-${endInfo.hhMm} UTC) is outside employee working hours (${wh.start_time}-${wh.end_time})`,
      "OUTSIDE_WORKING_HOURS"
    );
  }
}

function findById(id) {
  const db = getDb();
  return db
    .prepare(
      `SELECT a.*, c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              e.name AS employee_name, e.designation AS employee_designation
       FROM appointments a
       LEFT JOIN customers c ON c.id = a.customer_id
       LEFT JOIN employees e ON e.id = a.employee_id
       WHERE a.id = ?`
    )
    .get(id);
}

function list({
  date,
  startDate,
  endDate,
  status,
  employeeId,
  customerId,
  upcomingOnly = false,
  limit = 20,
  offset = 0,
  sortBy = "a.start_time",
  order = "ASC",
}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (date) {
    conditions.push("SUBSTR(a.start_time, 1, 10) = ?");
    params.push(date);
  }
  if (startDate) {
    conditions.push("SUBSTR(a.start_time, 1, 10) >= ?");
    params.push(startDate);
  }
  if (endDate) {
    conditions.push("SUBSTR(a.start_time, 1, 10) <= ?");
    params.push(endDate);
  }
  if (status) {
    conditions.push("a.status = ?");
    params.push(status);
  }
  if (employeeId !== undefined) {
    conditions.push("a.employee_id = ?");
    params.push(employeeId);
  }
  if (customerId !== undefined) {
    conditions.push("a.customer_id = ?");
    params.push(customerId);
  }
  if (upcomingOnly) {
    conditions.push("a.start_time >= ? AND a.status IN ('pending', 'confirmed')");
    params.push(new Date().toISOString());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM appointments a ${whereClause}`).get(...params).cnt;

  const items = db
    .prepare(
      `SELECT a.*, c.name AS customer_name, c.email AS customer_email,
              e.name AS employee_name, e.designation AS employee_designation
       FROM appointments a
       LEFT JOIN customers c ON c.id = a.customer_id
       LEFT JOIN employees e ON e.id = a.employee_id
       ${whereClause}
       ORDER BY ${sortBy} ${order}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return { items, total };
}

function createAppointment(data, actorId = null) {
  const db = getDb();
  const now = new Date().toISOString();
  const startIso = new Date(data.start_time).toISOString();
  const endIso = new Date(data.end_time).toISOString();
  const durationMinutes = Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000);

  const tx = db.transaction(() => {
    const customer = db.prepare("SELECT * FROM customers WHERE id = ?").get(data.customer_id);
    if (!customer) {
      throw ApiError.notFound("Customer not found", "CUSTOMER_NOT_FOUND");
    }
    if (customer.status === "inactive") {
      throw ApiError.badRequest("Cannot book an appointment for an inactive customer", "CUSTOMER_INACTIVE");
    }

    const employee = db.prepare("SELECT * FROM employees WHERE id = ?").get(data.employee_id);
    if (!employee) {
      throw ApiError.notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
    }
    if (employee.status !== "active") {
      throw ApiError.badRequest("Employee is inactive and unavailable for appointments", "EMPLOYEE_INACTIVE");
    }

    validateWorkingHoursInTx(db, data.employee_id, startIso, endIso);

    const conflict = db
      .prepare(
        `SELECT id, start_time, end_time
         FROM appointments
         WHERE employee_id = ?
           AND status IN ('pending', 'confirmed')
           AND start_time < ?
           AND end_time > ?
         LIMIT 1`
      )
      .get(data.employee_id, endIso, startIso);

    if (conflict) {
      throw ApiError.conflict(
        "Employee already has an overlapping appointment in the requested time slot",
        "APPOINTMENT_CONFLICT"
      );
    }

    const status = data.status || "pending";
    const confirmedAt = status === "confirmed" ? now : null;

    const info = db
      .prepare(
        `INSERT INTO appointments (
          customer_id, employee_id, title, service_name, description,
          start_time, end_time, duration_minutes, status, notes,
          confirmed_at, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.customer_id,
        data.employee_id,
        data.title,
        data.service_name ?? null,
        data.description ?? null,
        startIso,
        endIso,
        durationMinutes,
        status,
        data.notes ?? null,
        confirmedAt,
        actorId,
        now,
        now
      );

    return Number(info.lastInsertRowid);
  });

  return findById(tx());
}

function updateAppointment(id, data) {
  const db = getDb();
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const existing = db.prepare("SELECT * FROM appointments WHERE id = ?").get(id);
    if (!existing) {
      throw ApiError.notFound("Appointment not found", "APPOINTMENT_NOT_FOUND");
    }
    if (existing.status === "cancelled" || existing.status === "completed") {
      throw ApiError.conflict(
        `Cannot modify an appointment with status "${existing.status}"`,
        "APPOINTMENT_LOCKED"
      );
    }

    const targetEmployeeId = data.employee_id ?? existing.employee_id;
    const targetCustomerId = data.customer_id ?? existing.customer_id;
    const startIso = data.start_time ? new Date(data.start_time).toISOString() : existing.start_time;
    const endIso = data.end_time ? new Date(data.end_time).toISOString() : existing.end_time;

    if (targetCustomerId !== existing.customer_id) {
      const cust = db.prepare("SELECT id, status FROM customers WHERE id = ?").get(targetCustomerId);
      if (!cust) throw ApiError.notFound("Customer not found", "CUSTOMER_NOT_FOUND");
    }
    if (targetEmployeeId !== existing.employee_id) {
      const emp = db.prepare("SELECT id, status FROM employees WHERE id = ?").get(targetEmployeeId);
      if (!emp) throw ApiError.notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
      if (emp.status !== "active") throw ApiError.badRequest("Employee is inactive", "EMPLOYEE_INACTIVE");
    }

    if (data.start_time || data.end_time || data.employee_id) {
      validateWorkingHoursInTx(db, targetEmployeeId, startIso, endIso);
      const conflict = db
        .prepare(
          `SELECT id FROM appointments
           WHERE employee_id = ?
             AND id != ?
             AND status IN ('pending', 'confirmed')
             AND start_time < ?
             AND end_time > ?
           LIMIT 1`
        )
        .get(targetEmployeeId, id, endIso, startIso);

      if (conflict) {
        throw ApiError.conflict(
          "Employee already has an overlapping appointment in the requested time slot",
          "APPOINTMENT_CONFLICT"
        );
      }
    }

    const durationMinutes = Math.round(
      (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000
    );

    db.prepare(
      `UPDATE appointments
       SET customer_id = ?, employee_id = ?, title = ?, service_name = ?, description = ?,
           start_time = ?, end_time = ?, duration_minutes = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      targetCustomerId,
      targetEmployeeId,
      data.title ?? existing.title,
      data.service_name !== undefined ? data.service_name : existing.service_name,
      data.description !== undefined ? data.description : existing.description,
      startIso,
      endIso,
      durationMinutes,
      data.notes !== undefined ? data.notes : existing.notes,
      now,
      id
    );
  });

  tx();
  return findById(id);
}

function transitionStatus(id, newStatus, { reason = null } = {}) {
  const db = getDb();
  const now = new Date().toISOString();

  const ALLOWED = {
    pending: new Set(["confirmed", "cancelled", "completed", "no_show"]),
    confirmed: new Set(["completed", "cancelled", "no_show"]),
    completed: new Set([]),
    cancelled: new Set([]),
    no_show: new Set([]),
  };

  const tx = db.transaction(() => {
    const existing = db.prepare("SELECT * FROM appointments WHERE id = ?").get(id);
    if (!existing) {
      throw ApiError.notFound("Appointment not found", "APPOINTMENT_NOT_FOUND");
    }
    if (existing.status === newStatus) {
      throw ApiError.conflict(`Appointment is already "${newStatus}"`, "DUPLICATE_STATUS_TRANSITION");
    }
    const allowed = ALLOWED[existing.status];
    if (!allowed || !allowed.has(newStatus)) {
      throw ApiError.conflict(
        `Invalid status transition from "${existing.status}" to "${newStatus}"`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    db.prepare(
      `UPDATE appointments
       SET status = ?,
           confirmed_at = CASE WHEN ? = 'confirmed' THEN ? ELSE confirmed_at END,
           cancelled_at = CASE WHEN ? = 'cancelled' THEN ? ELSE cancelled_at END,
           cancelled_reason = CASE WHEN ? = 'cancelled' THEN ? ELSE cancelled_reason END,
           updated_at = ?
       WHERE id = ?`
    ).run(newStatus, newStatus, now, newStatus, now, newStatus, reason, now, id);
  });

  tx();
  return findById(id);
}

function getAvailability({ date, employeeId = null, durationMinutes = 30 }) {
  const db = getDb();
  const dayDate = new Date(`${date}T00:00:00.000Z`);
  const dayName = WEEKDAY_NAMES[dayDate.getUTCDay()];

  const employees = employeeId
    ? db.prepare("SELECT * FROM employees WHERE id = ? AND status = 'active'").all(employeeId)
    : db.prepare("SELECT * FROM employees WHERE status = 'active' ORDER BY id ASC").all();

  if (employeeId && employees.length === 0) {
    const exists = db.prepare("SELECT id FROM employees WHERE id = ?").get(employeeId);
    if (!exists) {
      throw ApiError.notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
    }
    return [];
  }

  const results = [];

  for (const emp of employees) {
    const wh = db
      .prepare("SELECT * FROM working_hours WHERE employee_id = ? AND day_of_week = ?")
      .get(emp.id, dayName);

    if (!wh || wh.is_available !== 1 || !wh.start_time || !wh.end_time) {
      results.push({
        employee_id: emp.id,
        employee_name: emp.name,
        designation: emp.designation,
        date,
        day_of_week: dayName,
        available_slots: [],
      });
      continue;
    }

    const booked = db
      .prepare(
        `SELECT start_time, end_time
         FROM appointments
         WHERE employee_id = ?
           AND status IN ('pending', 'confirmed')
           AND SUBSTR(start_time, 1, 10) = ?
         ORDER BY start_time ASC`
      )
      .all(emp.id, date)
      .map((b) => ({
        startMs: new Date(b.start_time).getTime(),
        endMs: new Date(b.end_time).getTime(),
      }));

    const shiftStartMs = new Date(`${date}T${wh.start_time}:00.000Z`).getTime();
    const shiftEndMs = new Date(`${date}T${wh.end_time}:00.000Z`).getTime();
    const slotMs = durationMinutes * 60000;

    const slots = [];
    for (let cursor = shiftStartMs; cursor + slotMs <= shiftEndMs; cursor += slotMs) {
      const slotEnd = cursor + slotMs;
      const overlaps = booked.some((b) => b.startMs < slotEnd && b.endMs > cursor);
      if (!overlaps) {
        slots.push({
          start_time: new Date(cursor).toISOString(),
          end_time: new Date(slotEnd).toISOString(),
        });
      }
    }

    results.push({
      employee_id: emp.id,
      employee_name: emp.name,
      designation: emp.designation,
      date,
      day_of_week: dayName,
      working_hours: { start_time: wh.start_time, end_time: wh.end_time },
      available_slots: slots,
    });
  }

  return results;
}

function remove(id) {
  const db = getDb();
  return db.prepare("DELETE FROM appointments WHERE id = ?").run(id).changes;
}

module.exports = {
  findById,
  list,
  createAppointment,
  updateAppointment,
  transitionStatus,
  getAvailability,
  remove,
};
