const { getDb } = require("../config/database");
const { fromCents } = require("../utils/money");

function getOverview() {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const productStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_products,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_products,
        SUM(CASE WHEN min_stock > 0 AND stock_quantity <= min_stock THEN 1 ELSE 0 END) AS low_stock_products,
        SUM(CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_products
       FROM products`
    )
    .get();

  const customerStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_customers,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_customers
       FROM customers`
    )
    .get();

  const orderStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_orders,
        SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_orders,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_orders,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS total_revenue_cents
       FROM orders`
    )
    .get();

  const todayApptsCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM appointments
       WHERE SUBSTR(start_time, 1, 10) = ? AND status != 'cancelled'`
    )
    .get(today).cnt;

  const upcomingApptsCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM appointments
       WHERE start_time >= ? AND status IN ('pending', 'confirmed')`
    )
    .get(nowIso).cnt;

  const employeeCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM employees WHERE status = 'active'")
    .get().cnt;

  const lowStockList = db
    .prepare(
      `SELECT id, name, sku, stock_quantity, min_stock
       FROM products
       WHERE min_stock > 0 AND stock_quantity <= min_stock
       ORDER BY stock_quantity ASC
       LIMIT 10`
    )
    .all();

  return {
    total_products: productStats.total_products || 0,
    active_products: productStats.active_products || 0,
    total_customers: customerStats.total_customers || 0,
    active_customers: customerStats.active_customers || 0,
    total_employees: employeeCount || 0,
    total_orders: orderStats.total_orders || 0,
    pending_orders: orderStats.pending_orders || 0,
    confirmed_orders: orderStats.confirmed_orders || 0,
    completed_orders: orderStats.completed_orders || 0,
    low_stock_products: productStats.low_stock_products || 0,
    out_of_stock_products: productStats.out_of_stock_products || 0,
    today_appointments: todayApptsCount || 0,
    upcoming_appointments: upcomingApptsCount || 0,
    total_revenue: fromCents(orderStats.total_revenue_cents || 0),
    low_stock_items: lowStockList,
  };
}

function getInventoryDashboard() {
  const db = getDb();
  const summary = db
    .prepare(
      `SELECT
        COUNT(*) AS total_products,
        COALESCE(SUM(stock_quantity), 0) AS total_units,
        COALESCE(SUM(stock_quantity * price), 0) AS total_retail_value,
        COALESCE(SUM(stock_quantity * COALESCE(cost_price, 0)), 0) AS total_cost_value,
        SUM(CASE WHEN min_stock > 0 AND stock_quantity <= min_stock THEN 1 ELSE 0 END) AS low_stock_count,
        SUM(CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_count
       FROM products`
    )
    .get();

  const lowStockItems = db
    .prepare(
      `SELECT id, name, sku, stock_quantity, min_stock, price
       FROM products
       WHERE min_stock > 0 AND stock_quantity <= min_stock
       ORDER BY stock_quantity ASC
       LIMIT 20`
    )
    .all();

  const outOfStockItems = db
    .prepare(
      `SELECT id, name, sku, stock_quantity, min_stock, price
       FROM products
       WHERE stock_quantity = 0
       ORDER BY id DESC
       LIMIT 20`
    )
    .all();

  const recentTransactions = db
    .prepare(
      `SELECT it.*, p.name AS product_name, p.sku AS product_sku
       FROM inventory_transactions it
       LEFT JOIN products p ON p.id = it.product_id
       ORDER BY it.id DESC
       LIMIT 15`
    )
    .all();

  return {
    summary: {
      total_products: summary.total_products || 0,
      total_units: summary.total_units || 0,
      total_retail_value: Math.round((summary.total_retail_value || 0) * 100) / 100,
      total_cost_value: Math.round((summary.total_cost_value || 0) * 100) / 100,
      low_stock_count: summary.low_stock_count || 0,
      out_of_stock_count: summary.out_of_stock_count || 0,
    },
    low_stock_items: lowStockItems,
    out_of_stock_items: outOfStockItems,
    recent_transactions: recentTransactions,
  };
}

function getOrdersDashboard() {
  const db = getDb();
  const byStatus = db
    .prepare(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(total_cents), 0) AS revenue_cents
       FROM orders
       GROUP BY status`
    )
    .all()
    .map((r) => ({
      status: r.status,
      count: r.count,
      revenue: fromCents(r.revenue_cents),
    }));

  const recentOrders = db
    .prepare(
      `SELECT o.id, o.order_number, o.total, o.status, o.created_at, c.name AS customer_name
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       ORDER BY o.id DESC
       LIMIT 15`
    )
    .all();

  const dailySales = db
    .prepare(
      `SELECT DATE(created_at) AS date, COUNT(*) AS orders_count, COALESCE(SUM(total_cents), 0) AS revenue_cents
       FROM orders
       WHERE status != 'cancelled'
       GROUP BY DATE(created_at)
       ORDER BY date DESC
       LIMIT 14`
    )
    .all()
    .map((r) => ({
      date: r.date,
      orders_count: r.orders_count,
      revenue: fromCents(r.revenue_cents),
    }));

  return {
    by_status: byStatus,
    recent_orders: recentOrders,
    daily_sales: dailySales,
  };
}

function getAppointmentsDashboard() {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const byStatus = db
    .prepare("SELECT status, COUNT(*) AS count FROM appointments GROUP BY status")
    .all();

  const todayAppointments = db
    .prepare(
      `SELECT a.*, c.name AS customer_name, e.name AS employee_name
       FROM appointments a
       LEFT JOIN customers c ON c.id = a.customer_id
       LEFT JOIN employees e ON e.id = a.employee_id
       WHERE SUBSTR(a.start_time, 1, 10) = ?
       ORDER BY a.start_time ASC`
    )
    .all(today);

  const upcomingAppointments = db
    .prepare(
      `SELECT a.*, c.name AS customer_name, e.name AS employee_name
       FROM appointments a
       LEFT JOIN customers c ON c.id = a.customer_id
       LEFT JOIN employees e ON e.id = a.employee_id
       WHERE a.start_time >= ? AND a.status IN ('pending', 'confirmed')
       ORDER BY a.start_time ASC
       LIMIT 20`
    )
    .all(nowIso);

  return {
    by_status: byStatus,
    today_count: todayAppointments.length,
    today_appointments: todayAppointments,
    upcoming_count: upcomingAppointments.length,
    upcoming_appointments: upcomingAppointments,
  };
}

module.exports = {
  getOverview,
  getInventoryDashboard,
  getOrdersDashboard,
  getAppointmentsDashboard,
};
