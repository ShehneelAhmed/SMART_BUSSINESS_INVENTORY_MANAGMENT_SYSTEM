const request = require("supertest");
const { setupTestApp, teardownTestApp } = require("./helpers/testEnv");
const aiProvider = require("../integrations/ai/ai.provider");
const { createSibmsMcpServer } = require("../integrations/mcp/mcp.server");

describe("Dashboard, Reports, Notifications, AI Receptionist & MCP", () => {
  let ctx;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(() => {
    aiProvider.setAiProviderAdapter(null);
    teardownTestApp();
  });

  it("returns live database metrics for dashboard and reports", async () => {
    const cust = await request(ctx.app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Report Customer", email: "rep@cust.test" });

    const prod = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Monitor 27", sku: "MON-27", price: 300, stock_quantity: 5, min_stock: 2 });

    await request(ctx.app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: cust.body.data.customer.id,
        items: [{ product_id: prod.body.data.product.id, quantity: 2 }],
        status: "confirmed",
      });

    const dashRes = await request(ctx.app)
      .get("/api/v1/dashboard")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.total_products).toBe(1);
    expect(dashRes.body.data.total_customers).toBe(1);
    expect(dashRes.body.data.total_orders).toBe(1);
    expect(dashRes.body.data.total_revenue).toBe(600);

    const salesRep = await request(ctx.app)
      .get("/api/v1/reports/sales")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(salesRep.status).toBe(200);
    expect(salesRep.body.data.summary.net_revenue).toBe(600);
    expect(salesRep.body.data.top_products[0].units_sold).toBe(2);

    const invRep = await request(ctx.app)
      .get("/api/v1/reports/inventory")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(invRep.status).toBe(200);
    expect(invRep.body.data.valuation.total_units).toBe(3);
  });

  it("manages user-isolated notifications and read/read-all", async () => {
    const empReg = await request(ctx.app).post("/api/v1/auth/register").send({
      name: "Notif User",
      email: "notif@example.com",
      password: "Password123",
    });
    const empToken = empReg.body.data.tokens.access_token;
    const empId = empReg.body.data.user.id;

    const sendRes = await request(ctx.app)
      .post("/api/v1/notifications/send")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        user_id: empId,
        title: "Shift Update",
        message: "Please review today's schedule.",
        send_email: true,
      });
    expect(sendRes.status).toBe(201);
    expect(sendRes.body.data.sent_count).toBe(1);
    // Email not configured -> must truthfully report delivered: false
    expect(sendRes.body.data.email_deliveries[0].delivered).toBe(false);

    const notifId = sendRes.body.data.notifications[0].id;

    // Admin cannot read employee's private notification
    const adminReadEmp = await request(ctx.app)
      .get(`/api/v1/notifications/${notifId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(adminReadEmp.status).toBe(403);

    // Employee reads and marks as read
    const listRes = await request(ctx.app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${empToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.unread_count).toBe(1);

    const markRes = await request(ctx.app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set("Authorization", `Bearer ${empToken}`);
    expect(markRes.status).toBe(200);
    expect(markRes.body.data.notification.is_read).toBe(1);
  });

  it("enforces AI configuration error, grounded chat logging, and AI permission boundaries", async () => {
    // Without AI provider configured -> 503 clear error
    const unconfRes = await request(ctx.app)
      .post("/api/v1/ai/chat")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ message: "What products are available?" });
    expect(unconfRes.status).toBe(503);
    expect(unconfRes.body.error.code).toBe("AI_PROVIDER_NOT_CONFIGURED");

    // With mocked AI provider adapter -> logs interaction in ai_conversations
    aiProvider.setAiProviderAdapter(async ({ prompt }) => {
      const parsed = JSON.parse(prompt);
      return `Welcome to ${parsed.grounded_context.business.name}. We currently list ${parsed.grounded_context.active_products.length} active product(s).`;
    });

    const chatRes = await request(ctx.app)
      .post("/api/v1/ai/chat")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ message: "Tell me about the business", session_id: "test-sess-1" });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.data.reply).toContain("SIBMS Business");

    const convRows = ctx.db.prepare("SELECT * FROM ai_conversations WHERE session_id = ?").all("test-sess-1");
    expect(convRows.length).toBe(1);

    // Create a read-only AI role (has ai:use + products:read, lacks ai:write / orders:write)
    const customRoleRes = await request(ctx.app)
      .post("/api/v1/roles")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "ai_reader",
        description: "Can chat and search products via AI, cannot write orders",
        permissions: ["ai:use", "products:read"],
      });
    expect(customRoleRes.status).toBe(201);

    const userReg = await request(ctx.app).post("/api/v1/auth/register").send({
      name: "AI Reader User",
      email: "aireader@example.com",
      password: "Password123",
    });
    await request(ctx.app)
      .put(`/api/v1/users/${userReg.body.data.user.id}/roles`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ roles: ["ai_reader"] });

    const readerToken = userReg.body.data.tokens.access_token;

    // Allowed: AI product search
    const aiSearch = await request(ctx.app)
      .post("/api/v1/ai/products/search")
      .set("Authorization", `Bearer ${readerToken}`)
      .send({ query: "Monitor" });
    expect(aiSearch.status).toBe(200);

    // Forbidden: AI create order (403)
    const aiOrder = await request(ctx.app)
      .post("/api/v1/ai/orders")
      .set("Authorization", `Bearer ${readerToken}`)
      .send({ customer_id: 1, items: [{ product_id: 1, quantity: 1 }] });
    expect(aiOrder.status).toBe(403);
  });

  it("registers and enforces permissions on MCP server tools", async () => {
    const prod = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "MCP Desk Lamp", sku: "LAMP-1", price: 35, stock_quantity: 8 });
    const productId = prod.body.data.product.id;

    // Read-only MCP server blocks write tools
    const readOnlyMcp = createSibmsMcpServer({ allowWrites: false });
    expect(readOnlyMcp._registeredTools["search_products"]).toBeDefined();
    expect(readOnlyMcp._registeredTools["get_business_summary"]).toBeDefined();

    const searchToolRes = await readOnlyMcp._registeredTools["search_products"].handler({
      query: "Lamp",
    });
    const parsedSearch = JSON.parse(searchToolRes.content[0].text);
    expect(parsedSearch.success).toBe(true);
    expect(parsedSearch.data.products.length).toBe(1);

    const blockedWriteRes = await readOnlyMcp._registeredTools["add_stock"].handler({
      product_id: productId,
      quantity: 5,
    });
    expect(blockedWriteRes.isError).toBe(true);
    expect(JSON.parse(blockedWriteRes.content[0].text).code).toBe("MCP_WRITE_FORBIDDEN");

    // Full-access MCP server executes add_stock through inventory service
    const writeMcp = createSibmsMcpServer({ allowWrites: true, actor: ctx.adminUser });
    const addStockRes = await writeMcp._registeredTools["add_stock"].handler({
      product_id: productId,
      quantity: 5,
      reason: "MCP restock test",
    });
    expect(addStockRes.isError).toBeUndefined();
    const parsedAdd = JSON.parse(addStockRes.content[0].text);
    expect(parsedAdd.data.product.stock_quantity).toBe(13);
  });

  it("serves OpenAPI JSON and Swagger UI at /api/docs", async () => {
    const docsJson = await request(ctx.app).get("/api/docs.json");
    expect(docsJson.status).toBe(200);
    expect(docsJson.body.openapi).toBe("3.0.3");
    expect(docsJson.body.paths["/orders/{id}/status"]).toBeDefined();

    const docsUi = await request(ctx.app).get("/api/docs/");
    expect(docsUi.status).toBe(200);
  });
});
