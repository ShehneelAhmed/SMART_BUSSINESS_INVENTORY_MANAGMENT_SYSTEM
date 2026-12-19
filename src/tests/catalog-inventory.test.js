const request = require("supertest");
const { setupTestApp, teardownTestApp } = require("./helpers/testEnv");

describe("Categories, Products, Suppliers & Inventory", () => {
  let ctx;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(() => {
    teardownTestApp();
  });

  it("handles hierarchical categories and prevents circular parent or deleting in-use category", async () => {
    const parentRes = await request(ctx.app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Electronics", description: "Electronic goods" });
    expect(parentRes.status).toBe(201);
    const parentId = parentRes.body.data.category.id;

    const childRes = await request(ctx.app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Laptops", parent_id: parentId });
    expect(childRes.status).toBe(201);
    const childId = childRes.body.data.category.id;

    // Circular parent check
    const circularRes = await request(ctx.app)
      .put(`/api/v1/categories/${parentId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Electronics", parent_id: childId });
    expect(circularRes.status).toBe(400);
    expect(circularRes.body.error.code).toBe("CIRCULAR_CATEGORY_PARENT");

    // Cannot delete parent while child exists
    const delParentRes = await request(ctx.app)
      .delete(`/api/v1/categories/${parentId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(delParentRes.status).toBe(409);

    // Delete child then parent succeeds
    const delChildRes = await request(ctx.app)
      .delete(`/api/v1/categories/${childId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(delChildRes.status).toBe(200);

    const delParent2 = await request(ctx.app)
      .delete(`/api/v1/categories/${parentId}`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(delParent2.status).toBe(200);
  });

  it("creates product with initial stock transaction, enforces SKU uniqueness, search, and filters", async () => {
    const catRes = await request(ctx.app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Peripherals" });
    const catId = catRes.body.data.category.id;

    const supRes = await request(ctx.app)
      .post("/api/v1/suppliers")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "TechSource Dist", email: "sales@techsource.test" });
    expect(supRes.status).toBe(201);
    const supId = supRes.body.data.supplier.id;

    const prodRes = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "Mechanical Keyboard",
        sku: "KB-001",
        category_id: catId,
        price: 99.99,
        cost_price: 55.0,
        stock_quantity: 10,
        min_stock: 4,
        unit: "pcs",
        status: "active",
        supplier_ids: [supId],
      });

    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.product.id;

    // Duplicate SKU rejected
    const dupSku = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Another KB", sku: "KB-001", price: 50 });
    expect(dupSku.status).toBe(409);

    // Initial stock transaction created automatically
    const histRes = await request(ctx.app)
      .get(`/api/v1/products/${productId}/history`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.transactions.length).toBe(1);
    expect(histRes.body.data.transactions[0].transaction_type).toBe("stock_in");
    expect(histRes.body.data.transactions[0].new_stock).toBe(10);

    // Search & SKU lookup & supplier products
    const skuRes = await request(ctx.app)
      .get("/api/v1/products/sku/KB-001")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(skuRes.status).toBe(200);
    expect(skuRes.body.data.product.id).toBe(productId);

    const searchRes = await request(ctx.app)
      .get("/api/v1/products/search?q=Keyboard&min_price=50&max_price=120")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.products.length).toBe(1);

    const supProdRes = await request(ctx.app)
      .get(`/api/v1/suppliers/${supId}/products`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(supProdRes.status).toBe(200);
    expect(supProdRes.body.data.products.length).toBe(1);
  });

  it("handles inventory stock-in, stock-out, adjustments, low-stock, and negative stock prevention", async () => {
    const supRes = await request(ctx.app)
      .post("/api/v1/suppliers")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ name: "Global Supply" });
    const supId = supRes.body.data.supplier.id;

    const prodRes = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        name: "USB-C Hub",
        sku: "HUB-01",
        price: 45.0,
        stock_quantity: 5,
        min_stock: 3,
      });
    const productId = prodRes.body.data.product.id;

    // Stock-in with supplier
    const inRes = await request(ctx.app)
      .post("/api/v1/inventory/stock-in")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({
        product_id: productId,
        quantity: 5,
        supplier_id: supId,
        reason: "Restock batch",
        reference: "PO-100",
      });
    expect(inRes.status).toBe(201);
    expect(inRes.body.data.product.stock_quantity).toBe(10);

    // Supplier transactions reflects this stock-in
    const supTxRes = await request(ctx.app)
      .get(`/api/v1/suppliers/${supId}/transactions`)
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(supTxRes.status).toBe(200);
    expect(supTxRes.body.data.transactions.length).toBe(1);

    // Stock-out down to low stock (10 - 8 = 2 <= min_stock 3)
    const outRes = await request(ctx.app)
      .post("/api/v1/inventory/stock-out")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ product_id: productId, quantity: 8, reason: "Store transfer" });
    expect(outRes.status).toBe(201);
    expect(outRes.body.data.product.stock_quantity).toBe(2);

    // Low-stock endpoint includes product
    const lowRes = await request(ctx.app)
      .get("/api/v1/inventory/low-stock")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(lowRes.status).toBe(200);
    expect(lowRes.body.data.inventory.some((p) => p.product_id === productId)).toBe(true);

    // Negative stock prevention (stock is 2, trying to remove 5)
    const negRes = await request(ctx.app)
      .post("/api/v1/inventory/stock-out")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ product_id: productId, quantity: 5, reason: "Invalid overdraw" });
    expect(negRes.status).toBe(409);
    expect(negRes.body.error.code).toBe("INSUFFICIENT_STOCK");

    // Adjustment to 0 -> out-of-stock
    const adjRes = await request(ctx.app)
      .post("/api/v1/inventory/adjustments")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .send({ product_id: productId, new_stock: 0, reason: "Damaged units write-off" });
    expect(adjRes.status).toBe(201);
    expect(adjRes.body.data.product.stock_quantity).toBe(0);

    const oosRes = await request(ctx.app)
      .get("/api/v1/inventory/out-of-stock")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(oosRes.status).toBe(200);
    expect(oosRes.body.data.inventory.some((p) => p.product_id === productId)).toBe(true);

    const sumRes = await request(ctx.app)
      .get("/api/v1/inventory/summary")
      .set("Authorization", `Bearer ${ctx.adminToken}`);
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.summary.out_of_stock_count).toBe(1);
  });
});
