const request = require("supertest");
const { setupTestApp, teardownTestApp } = require("./helpers/testEnv");

describe("Employees & Appointments Scheduling", () => {
  let ctx;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(() => {
    teardownTestApp();
  });

  it("enforces working hours, prevents double booking (409), and supports confirm/reschedule/cancel", async () => {
    const custRes = await request(ctx.app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Appt Customer", email: "appt@cust.test" });
    const customerId = custRes.body.data.customer.id;

    // 2026-12-21 is a Monday
    const empRes = await request(ctx.app)
      .post("/api/v1/employees")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "Dr. Sarah Specialist",
        designation: "Consultant",
        status: "active",
        working_hours: [
          {
            day_of_week: "monday",
            start_time: "09:00",
            end_time: "17:00",
            is_available: true,
          },
          {
            day_of_week: "sunday",
            start_time: null,
            end_time: null,
            is_available: false,
          },
        ],
      });
    expect(empRes.status).toBe(201);
    const employeeId = empRes.body.data.employee.id;

    // Outside working hours (18:00-19:00 on Monday) -> 409
    const outsideRes = await request(ctx.app)
      .post("/api/v1/appointments")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: customerId,
        employee_id: employeeId,
        title: "Late Consult",
        start_time: "2026-12-21T18:00:00.000Z",
        end_time: "2026-12-21T19:00:00.000Z",
      });
    expect(outsideRes.status).toBe(409);
    expect(outsideRes.body.error.code).toBe("OUTSIDE_WORKING_HOURS");

    // Valid booking 10:00 - 11:00 UTC
    const bookRes = await request(ctx.app)
      .post("/api/v1/appointments")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: customerId,
        employee_id: employeeId,
        title: "Initial Consultation",
        start_time: "2026-12-21T10:00:00.000Z",
        end_time: "2026-12-21T11:00:00.000Z",
      });
    expect(bookRes.status).toBe(201);
    const apptId = bookRes.body.data.appointment.id;

    // Overlapping booking 10:30 - 11:30 UTC -> 409 CONFLICT
    const overlapRes = await request(ctx.app)
      .post("/api/v1/appointments")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: customerId,
        employee_id: employeeId,
        title: "Conflicting Consult",
        start_time: "2026-12-21T10:30:00.000Z",
        end_time: "2026-12-21T11:30:00.000Z",
      });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error.code).toBe("APPOINTMENT_CONFLICT");

    // Availability slots exclude 10:00-11:00
    const availRes = await request(ctx.app)
      .get(`/api/v1/appointments/availability?date=2026-12-21&employee_id=${employeeId}&duration_minutes=60`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(availRes.status).toBe(200);
    const slots = availRes.body.data.availability[0].available_slots;
    expect(slots.some((s) => s.start_time === "2026-12-21T10:00:00.000Z")).toBe(false);
    expect(slots.some((s) => s.start_time === "2026-12-21T11:00:00.000Z")).toBe(true);

    // Confirm appointment
    const confirmRes = await request(ctx.app)
      .post(`/api/v1/appointments/${apptId}/confirm`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.appointment.status).toBe("confirmed");

    // Reschedule to 14:00 - 15:00 UTC
    const reschedRes = await request(ctx.app)
      .post(`/api/v1/appointments/${apptId}/reschedule`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        start_time: "2026-12-21T14:00:00.000Z",
        end_time: "2026-12-21T15:00:00.000Z",
      });
    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.data.appointment.start_time).toBe("2026-12-21T14:00:00.000Z");

    // Now 10:00-11:00 is free again; book another appointment there
    const book2 = await request(ctx.app)
      .post("/api/v1/appointments")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: customerId,
        employee_id: employeeId,
        title: "Second Consultation",
        start_time: "2026-12-21T10:00:00.000Z",
        end_time: "2026-12-21T11:00:00.000Z",
      });
    expect(book2.status).toBe(201);

    // Cancel first appointment
    const cancelRes = await request(ctx.app)
      .post(`/api/v1/appointments/${apptId}/cancel`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ reason: "Rescheduled offline" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.appointment.status).toBe("cancelled");

    // Calendar & Employee schedule
    const calRes = await request(ctx.app)
      .get("/api/v1/appointments/calendar?start_date=2026-12-21&end_date=2026-12-21")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(calRes.status).toBe(200);
    expect(calRes.body.data.total_appointments).toBe(2);
  });
});
