const { getDb } = require("../config/database");
const { fromCents } = require("../utils/money");

function buildDateFilter(column, { startDate, endDate }) {
  const conditions = [];
  const params = [];
  if (startDate) {
    conditions.push(`DATE(${column}) >= DATE(?)`);
    params.push(startDate);
  }
  if (endDate) {
    conditions.push(`DATE(${column}) <= DATE(?)`);
    params.push(endDate);
  }
  return {
    whereSql: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    andSql: conditions.length > 0 ? `AND ${conditions.join(" AND ")}` : "",
    params,
  };
}

function getInventoryReport(query = {}) {
  const db = getDb();
  const df = buildDateFilter("it.created_at", {
    startDate: query.start_date,
    endDate: query.end_date,
  });

  const stockSummary = db
    .prepare(
      `SELECT
        COUNT(*) AS total_products,
        COALESCE(SUM(stock_quantity), 0) AS total_units,
        COALESCE(SUM(stock_quantity * price), 0) AS retail_valuation,
        COALESCE(SUM(stock_quantity * COALESCE(cost_price, 0)), 0) AS cost_valuation,
        SUM(CASE WHEN min_stock > 0 AND stock_quantity <= min_stock THEN 1 ELSE 0 END) AS low_stock_count,
        SUM(CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_count
       FROM products`
    )
    .get();

  const movementByType = db
    .prepare(
      `SELECT it.transaction_type, COUNT(*) AS transaction_count, COALESCE(SUM(it.quantity), 0) AS total_quantity
       FROM inventory_transactions it
       ${df.whereSql}
       GROUP BY it.transaction_type`
    )
    .all(...df.params);

  const lowStockProducts = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.stock_quantity, p.min_stock, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.min_stock > 0 AND p.stock_quantity <= p.min_stock
       ORDER BY p.stock_quantity ASC`
    )
    .all();

  return {
    filters: { start_date: query.start_date || null, end_date: query.end_date || null },
    valuation: {
      total_products: stockSummary.total_products || 0,
      total_units: stockSummary.total_units || 0,
      retail_valuation: Math.round((stockSummary.retail_valuation || 0) * 100) / 100,
      cost_valuation: Math.round((stockSummary.cost_valuation || 0) * 100) / 100,
      low_stock_count: stockSummary.low_stock_count || 0,
      out_of_stock_count: stockSummary.out_of_stock_count || 0,
    },
    movements_by_type: movementByType,
    low_stock_products: lowStockProducts,
  };
}

function getSalesReport(query = {}) {
  const db = getDb();
  const df = buildDateFilter("o.created_at", {
    startDate: query.start_date,
    endDate: query.end_date,
  });

  const totals = db
    .prepare(
      `SELECT
        COUNT(*) AS order_count,
        COALESCE(SUM(o.subtotal_cents), 0) AS gross_sales_cents,
        COALESCE(SUM(o.discount_cents), 0) AS total_discount_cents,
        COALESCE(SUM(o.total_cents), 0) AS net_revenue_cents,
        COALESCE(AVG(o.total_cents), 0) AS avg_order_cents
       FROM orders o
       WHERE o.status != 'cancelled' ${df.andSql}`
    )
    .get(...df.params);

  const dailyTrend = db
    .prepare(
      `SELECT DATE(o.created_at) AS date,
              COUNT(*) AS orders_count,
              COALESCE(SUM(o.total_cents), 0) AS revenue_cents
       FROM orders o
       WHERE o.status != 'cancelled' ${df.andSql}
       GROUP BY DATE(o.created_at)
       ORDER BY date ASC`
    )
    .all(...df.params)
    .map((r) => ({
      date: r.date,
      orders_count: r.orders_count,
      revenue: fromCents(r.revenue_cents),
    }));

  const topProducts = db
    .prepare(
      `SELECT oi.product_id,
              COALESCE(oi.product_name, p.name) AS product_name,
              COALESCE(oi.product_sku, p.sku) AS product_sku,
              SUM(oi.quantity) AS units_sold,
              COALESCE(SUM(oi.subtotal_cents), 0) AS revenue_cents
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.status != 'cancelled' ${df.andSql}
       GROUP BY oi.product_id, product_name, product_sku
       ORDER BY units_sold DESC, revenue_cents DESC
       LIMIT 10`
    )
    .all(...df.params)
    .map((p) => ({
      product_id: p.product_id,
      product_name: p.product_name,
      product_sku: p.product_sku,
      units_sold: p.units_sold,
      revenue: fromCents(p.revenue_cents),
    }));

  return {
    filters: { start_date: query.start_date || null, end_date: query.end_date || null },
    summary: {
      order_count: totals.order_count || 0,
      gross_sales: fromCents(totals.gross_sales_cents || 0),
      total_discount: fromCents(totals.total_discount_cents || 0),
      net_revenue: fromCents(totals.net_revenue_cents || 0),
      average_order_value: fromCents(Math.round(totals.avg_order_cents || 0)),
    },
    daily_trend: dailyTrend,
    top_products: topProducts,
  };
}

function getOrdersReport(query = {}) {
  const db = getDb();
  const df = buildDateFilter("o.created_at", {
    startDate: query.start_date,
    endDate: query.end_date,
  });

  const statusBreakdown = db
    .prepare(
      `SELECT o.status, COUNT(*) AS count, COALESCE(SUM(o.total_cents), 0) AS total_cents
       FROM orders o
       ${df.whereSql}
       GROUP BY o.status`
    )
    .all(...df.params)
    .map((r) => ({
      status: r.status,
      count: r.count,
      total: fromCents(r.total_cents),
    }));

  const totalOrders = statusBreakdown.reduce((acc, r) => acc + r.count, 0);
  const cancelledCount = statusBreakdown.find((r) => r.status === "cancelled")?.count || 0;

  return {
    filters: { start_date: query.start_date || null, end_date: query.end_date || null },
    total_orders: totalOrders,
    cancelled_orders: cancelledCount,
    cancellation_rate: totalOrders > 0 ? Math.round((cancelledCount / totalOrders) * 10000) / 100 : 0,
    by_status: statusBreakdown,
  };
}

function getAppointmentsReport(query = {}) {
  const db = getDb();
  const df = buildDateFilter("SUBSTR(a.start_time, 1, 10)", {
    startDate: query.start_date,
    endDate: query.end_date,
  });

  const byStatus = db
    .prepare(
      `SELECT a.status, COUNT(*) AS count
       FROM appointments a
       ${df.whereSql}
       GROUP BY a.status`
    )
    .all(...df.params);

  const byEmployee = db
    .prepare(
      `SELECT e.id AS employee_id, e.name AS employee_name, e.designation,
              COUNT(a.id) AS total_appointments,
              SUM(CASE WHEN a.status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
              SUM(CASE WHEN a.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count
       FROM employees e
       LEFT JOIN appointments a ON a.employee_id = e.id ${df.andSql}
       GROUP BY e.id, e.name, e.designation
       ORDER BY total_appointments DESC`
    )
    .all(...df.params);

  return {
    filters: { start_date: query.start_date || null, end_date: query.end_date || null },
    by_status: byStatus,
    by_employee: byEmployee,
  };
}

function getCustomersReport(query = {}) {
  const db = getDb();
  const df = buildDateFilter("c.created_at", {
    startDate: query.start_date,
    endDate: query.end_date,
  });

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total_customers,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_customers
       FROM customers`
    )
    .get();

  const newInRange = db
    .prepare(`SELECT COUNT(*) AS count FROM customers c ${df.whereSql}`)
    .get(...df.params).count;

  const orderDf = buildDateFilter("o.created_at", {
    startDate: query.start_date,
    endDate: query.end_date,
  });

  const topCustomers = db
    .prepare(
      `SELECT c.id, c.name, c.email,
              COUNT(o.id) AS order_count,
              COALESCE(SUM(o.total_cents), 0) AS total_spent_cents
       FROM customers c
       INNER JOIN orders o ON o.customer_id = c.id
       WHERE o.status != 'cancelled' ${orderDf.andSql}
       GROUP BY c.id, c.name, c.email
       ORDER BY total_spent_cents DESC
       LIMIT 10`
    )
    .all(...orderDf.params)
    .map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      order_count: c.order_count,
      total_spent: fromCents(c.total_spent_cents),
    }));

  return {
    filters: { start_date: query.start_date || null, end_date: query.end_date || null },
    summary: {
      total_customers: totals.total_customers || 0,
      active_customers: totals.active_customers || 0,
      new_customers_in_range: newInRange || 0,
    },
    top_customers: topCustomers,
  };
}

module.exports = {
  getInventoryReport,
  getSalesReport,
  getOrdersReport,
  getAppointmentsReport,
  getCustomersReport,
};
