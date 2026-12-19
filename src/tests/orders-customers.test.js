const request = require("supertest");
const { setupTestApp, teardownTestApp } = require("./helpers/testEnv");

describe("Customers & Orders Lifecycle", () => {
  let ctx;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(() => {
    teardownTestApp();
  });

  it("manages customers, creates orders with price snapshots, deducts stock, and reverses stock on cancellation", async () => {
    const custRes = await request(ctx.app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "Acme Client",
        email: "acme@client.test",
        phone: "+1-555-0101",
      });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.customer.id;

    const prodRes = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "Wireless Mouse",
        sku: "MS-100",
        price: 25.5,
        stock_quantity: 20,
        min_stock: 5,
      });
    const productId = prodRes.body.data.product.id;

    // Create pending order (stock should still be 20 until confirmed)
    const orderRes = await request(ctx.app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: customerId,
        items: [{ product_id: productId, quantity: 4 }],
        discount: 2.0,
        status: "pending",
        notes: "Urgent delivery",
      });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.order.id;
    expect(orderRes.body.data.order.subtotal).toBe(102);
    expect(orderRes.body.data.order.total).toBe(100);
    expect(orderRes.body.data.order.stock_deducted).toBe(0);

    // Update product price AFTER order creation -> historical order price snapshot must NOT change
    await request(ctx.app)
      .patch(`/api/v1/products/${productId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ price: 40.0 });

    const invoiceBefore = await request(ctx.app)
      .get(`/api/v1/orders/${orderId}/invoice`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(invoiceBefore.status).toBe(200);
    expect(invoiceBefore.body.data.invoice.line_items[0].unit_price).toBe(25.5);
    expect(invoiceBefore.body.data.invoice.total).toBe(100);

    // Confirm order -> deducts stock (20 - 4 = 16)
    const confirmRes = await request(ctx.app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ status: "confirmed" });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.order.stock_deducted).toBe(1);

    const invAfterConfirm = await request(ctx.app)
      .get(`/api/v1/inventory/${productId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(invAfterConfirm.body.data.inventory.stock_quantity).toBe(16);

    // Cancel confirmed order -> reverses stock back to 20!
    const cancelRes = await request(ctx.app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ status: "cancelled", reason: "Customer changed mind" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.stock_deducted).toBe(0);

    const invAfterCancel = await request(ctx.app)
      .get(`/api/v1/inventory/${productId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(invAfterCancel.body.data.inventory.stock_quantity).toBe(20);

    // Verify reversal transaction exists
    const txRes = await request(ctx.app)
      .get(`/api/v1/inventory/${productId}/transactions`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    const types = txRes.body.data.transactions.map((t) => t.transaction_type);
    expect(types).toContain("order_deduction");
    expect(types).toContain("order_reversal");

    // Customer history & orders
    const custHist = await request(ctx.app)
      .get(`/api/v1/customers/${customerId}/history`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(custHist.status).toBe(200);
    expect(custHist.body.data.summary.total_orders).toBe(1);
  });

  it("prevents ordering more than available stock", async () => {
    const custRes = await request(ctx.app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Beta Buyer" });
    const customerId = custRes.body.data.customer.id;

    const prodRes = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Limited Item", sku: "LIM-1", price: 15, stock_quantity: 2 });
    const productId = prodRes.body.data.product.id;

    const badOrder = await request(ctx.app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        customer_id: customerId,
        items: [{ product_id: productId, quantity: 5 }],
        status: "confirmed",
      });
    expect(badOrder.status).toBe(409);
    expect(badOrder.body.error.code).toBe("INSUFFICIENT_STOCK");
  });
});
