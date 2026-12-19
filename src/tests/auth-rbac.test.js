const request = require("supertest");
const { setupTestApp, teardownTestApp } = require("./helpers/testEnv");
const emailService = require("../integrations/email/email.service");

describe("Authentication, Users & RBAC", () => {
  let ctx;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(() => {
    emailService.setTransportFactory(null);
    teardownTestApp();
  });

  it("registers a standard employee user, rejects duplicate email and role injection", async () => {
    const res = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Jane Employee",
        email: "jane@example.com",
        password: "Password123",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.roles).toEqual(["employee"]);
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.tokens.access_token).toBeTruthy();

    // Duplicate email rejected with 409
    const dupRes = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Jane Duplicate",
        email: "jane@example.com",
        password: "Password123",
      });
    expect(dupRes.status).toBe(409);

    // Trying to inject roles on public register rejected with 422
    const privRes = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Hacker",
        email: "hacker@example.com",
        password: "Password123",
        roles: ["admin"],
      });
    expect(privRes.status).toBe(422);
    expect(privRes.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("handles login, /me, refresh token rotation, reuse detection, and logout", async () => {
    await request(ctx.app).post("/api/v1/auth/register").send({
      name: "Bob Staff",
      email: "bob@example.com",
      password: "Password123",
    });

    const loginRes = await request(ctx.app).post("/api/v1/auth/login").send({
      email: "bob@example.com",
      password: "Password123",
    });
    expect(loginRes.status).toBe(200);
    const { access_token: access1, refresh_token: refresh1 } = loginRes.body.data.tokens;

    // Unauthenticated /me fails with 401
    const unauthRes = await request(ctx.app).get("/api/v1/auth/me");
    expect(unauthRes.status).toBe(401);

    // Authenticated /me succeeds
    const meRes = await request(ctx.app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${access1}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe("bob@example.com");

    // Refresh rotation issues new pair
    const refRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .send({ refresh_token: refresh1 });
    expect(refRes.status).toBe(200);
    const refresh2 = refRes.body.data.tokens.refresh_token;
    expect(refresh2).not.toBe(refresh1);

    // Reusing rotated refresh1 triggers reuse detection (401) and revokes refresh2
    const reuseRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .send({ refresh_token: refresh1 });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe("REFRESH_TOKEN_REUSED");

    const afterReuseRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .send({ refresh_token: refresh2 });
    expect(afterReuseRes.status).toBe(401);

    // Login again and logout
    const login2 = await request(ctx.app).post("/api/v1/auth/login").send({
      email: "bob@example.com",
      password: "Password123",
    });
    const refresh3 = login2.body.data.tokens.refresh_token;

    const logoutRes = await request(ctx.app)
      .post("/api/v1/auth/logout")
      .send({ refresh_token: refresh3 });
    expect(logoutRes.status).toBe(200);

    const postLogoutRefresh = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .send({ refresh_token: refresh3 });
    expect(postLogoutRefresh.status).toBe(401);
  });

  it("supports forgot-password, reset-password, and change-password", async () => {
    let capturedToken = null;
    emailService.setTransportFactory(() => ({
      sendMail: async (msg) => {
        const match = /valid for 1 hour\): ([a-f0-9]+)/.exec(msg.text);
        if (match) capturedToken = match[1];
        return { messageId: "test-msg-1", accepted: [msg.to], rejected: [] };
      },
    }));

    await request(ctx.app).post("/api/v1/auth/register").send({
      name: "Alice User",
      email: "alice@example.com",
      password: "OldPassword123",
    });

    const forgotRes = await request(ctx.app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "alice@example.com" });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data.email_delivery.delivered).toBe(true);
    expect(capturedToken).toBeTruthy();

    const resetRes = await request(ctx.app)
      .post("/api/v1/auth/reset-password")
      .send({ token: capturedToken, new_password: "NewPassword456" });
    expect(resetRes.status).toBe(200);

    // Old password no longer works
    const badLogin = await request(ctx.app).post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "OldPassword123",
    });
    expect(badLogin.status).toBe(401);

    // New password works
    const goodLogin = await request(ctx.app).post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "NewPassword456",
    });
    expect(goodLogin.status).toBe(200);

    // Change password
    const changeRes = await request(ctx.app)
      .patch("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${goodLogin.body.data.tokens.access_token}`)
      .send({ current_password: "NewPassword456", new_password: "ChangedPass789" });
    expect(changeRes.status).toBe(200);
  });

  it("enforces RBAC, protects last admin, and allows custom roles", async () => {
    // Register employee
    const empReg = await request(ctx.app).post("/api/v1/auth/register").send({
      name: "Staff One",
      email: "staff@example.com",
      password: "Password123",
    });
    const empToken = empReg.body.data.tokens.access_token;
    const empId = empReg.body.data.user.id;

    // Employee cannot list users or create roles
    const empListUsers = await request(ctx.app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${empToken}`);
    expect(empListUsers.status).toBe(403);

    const empCreateRole = await request(ctx.app)
      .post("/api/v1/roles")
      .set("Authorization", `Bearer ${empToken}`)
      .send({ name: "custom", description: "Custom role" });
    expect(empCreateRole.status).toBe(403);

    // Admin can list users, create custom role, assign role
    const listRes = await request(ctx.app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.pagination.total).toBe(2);

    const roleRes = await request(ctx.app)
      .post("/api/v1/roles")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "inventory_auditor",
        description: "Read-only inventory auditor",
        permissions: ["inventory:read", "products:read"],
      });
    expect(roleRes.status).toBe(201);

    const assignRes = await request(ctx.app)
      .put(`/api/v1/users/${empId}/roles`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ roles: ["manager"] });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.user.roles).toEqual(["manager"]);

    // Prevent deactivating or removing role from last active admin
    const deactivateAdmin = await request(ctx.app)
      .patch(`/api/v1/users/${ctx.adminUser.id}/status`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ status: "inactive" });
    expect(deactivateAdmin.status).toBe(409);
    expect(deactivateAdmin.body.error.code).toBe("LAST_ADMIN_PROTECTED");

    const demoteAdmin = await request(ctx.app)
      .put(`/api/v1/users/${ctx.adminUser.id}/roles`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ roles: ["employee"] });
    expect(demoteAdmin.status).toBe(409);

    // Prevent deleting system roles
    const rolesRes = await request(ctx.app)
      .get("/api/v1/roles")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    const adminRole = rolesRes.body.data.roles.find((r) => r.name === "admin");
    const delSysRole = await request(ctx.app)
      .delete(`/api/v1/roles/${adminRole.id}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(delSysRole.status).toBe(403);
  });
});
