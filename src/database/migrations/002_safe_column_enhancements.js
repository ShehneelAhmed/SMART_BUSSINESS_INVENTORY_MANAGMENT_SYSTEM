function ensureColumn(db, tableName, columnName, definition) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const exists = columns.some((col) => col.name === columnName);
  if (!exists) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`);
  }
}

function up(db) {
  ensureColumn(db, "users", "updated_at", "TEXT");
  ensureColumn(db, "users", "last_login_at", "TEXT");

  ensureColumn(db, "roles", "is_system", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "roles", "created_at", "TEXT");

  ensureColumn(db, "categories", "status", "TEXT NOT NULL DEFAULT 'active'");
  ensureColumn(db, "categories", "updated_at", "TEXT");

  ensureColumn(db, "products", "price_cents", "INTEGER");
  ensureColumn(db, "products", "cost_price_cents", "INTEGER");
  ensureColumn(db, "products", "updated_at", "TEXT");

  ensureColumn(db, "suppliers", "status", "TEXT NOT NULL DEFAULT 'active'");
  ensureColumn(db, "suppliers", "notes", "TEXT");
  ensureColumn(db, "suppliers", "updated_at", "TEXT");

  ensureColumn(db, "product_suppliers", "supplier_sku", "TEXT");
  ensureColumn(db, "product_suppliers", "cost_price", "REAL");
  ensureColumn(db, "product_suppliers", "cost_price_cents", "INTEGER");
  ensureColumn(db, "product_suppliers", "created_at", "TEXT");

  ensureColumn(db, "inventory_transactions", "supplier_id", "INTEGER REFERENCES suppliers(id)");
  ensureColumn(db, "inventory_transactions", "created_by", "INTEGER REFERENCES users(id)");
  ensureColumn(db, "inventory_transactions", "unit_cost", "REAL");
  ensureColumn(db, "inventory_transactions", "unit_cost_cents", "INTEGER");
  ensureColumn(db, "inventory_transactions", "notes", "TEXT");

  ensureColumn(db, "customers", "status", "TEXT NOT NULL DEFAULT 'active'");
  ensureColumn(db, "customers", "notes", "TEXT");
  ensureColumn(db, "customers", "updated_at", "TEXT");

  ensureColumn(db, "orders", "subtotal_cents", "INTEGER");
  ensureColumn(db, "orders", "discount_cents", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "total_cents", "INTEGER");
  ensureColumn(db, "orders", "created_by", "INTEGER REFERENCES users(id)");
  ensureColumn(db, "orders", "stock_deducted", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "cancelled_at", "TEXT");
  ensureColumn(db, "orders", "completed_at", "TEXT");
  ensureColumn(db, "orders", "updated_at", "TEXT");

  ensureColumn(db, "order_items", "unit_price_cents", "INTEGER");
  ensureColumn(db, "order_items", "subtotal_cents", "INTEGER");
  ensureColumn(db, "order_items", "product_name", "TEXT");
  ensureColumn(db, "order_items", "product_sku", "TEXT");

  ensureColumn(db, "employees", "bio", "TEXT");
  ensureColumn(db, "employees", "updated_at", "TEXT");

  ensureColumn(db, "appointments", "service_name", "TEXT");
  ensureColumn(db, "appointments", "duration_minutes", "INTEGER");
  ensureColumn(db, "appointments", "cancelled_reason", "TEXT");
  ensureColumn(db, "appointments", "confirmed_at", "TEXT");
  ensureColumn(db, "appointments", "cancelled_at", "TEXT");
  ensureColumn(db, "appointments", "created_by", "INTEGER REFERENCES users(id)");
  ensureColumn(db, "appointments", "updated_at", "TEXT");

  ensureColumn(db, "notifications", "type", "TEXT NOT NULL DEFAULT 'info'");
  ensureColumn(db, "notifications", "reference_type", "TEXT");
  ensureColumn(db, "notifications", "reference_id", "INTEGER");
  ensureColumn(db, "notifications", "read_at", "TEXT");

  ensureColumn(db, "business_settings", "timezone", "TEXT NOT NULL DEFAULT 'UTC'");
  ensureColumn(db, "business_settings", "tax_rate", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "business_settings", "appointment_slot_minutes", "INTEGER NOT NULL DEFAULT 30");
  ensureColumn(db, "business_settings", "opening_hours", "TEXT");

  ensureColumn(db, "ai_conversations", "role", "TEXT");
  ensureColumn(db, "ai_conversations", "intent", "TEXT");
  ensureColumn(db, "ai_conversations", "provider", "TEXT");
  ensureColumn(db, "ai_conversations", "model", "TEXT");
  ensureColumn(db, "ai_conversations", "metadata", "TEXT");

  ensureColumn(db, "audit_logs", "details", "TEXT");
  ensureColumn(db, "audit_logs", "ip_address", "TEXT");

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_inventory_tx_supplier_id ON inventory_transactions(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_categories_status ON categories(status);
    CREATE INDEX IF NOT EXISTS idx_suppliers_status ON suppliers(status);
    CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status);
  `);
}

module.exports = { up };
