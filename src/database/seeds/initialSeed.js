const bcrypt = require("bcrypt");

const DEFAULT_ROLES = [
  {
    name: "admin",
    description: "System administrator with full access to all modules and settings",
    is_system: 1,
  },
  {
    name: "manager",
    description: "Operations manager with access to catalog, inventory, orders, appointments, staff, and reports",
    is_system: 1,
  },
  {
    name: "employee",
    description: "Staff member with operational access to products, inventory views, customers, orders, and appointments",
    is_system: 1,
  },
];

const DEFAULT_PERMISSIONS = [
  ["users:read", "View users"],
  ["users:write", "Create, update, deactivate users"],
  ["users:roles", "Assign roles to users"],
  ["roles:read", "View roles and permissions"],
  ["roles:write", "Manage custom roles"],
  ["products:read", "View products and categories"],
  ["products:write", "Create, update, delete products and categories"],
  ["inventory:read", "View inventory and transactions"],
  ["inventory:write", "Perform stock-in, stock-out, and adjustments"],
  ["suppliers:read", "View suppliers"],
  ["suppliers:write", "Manage suppliers"],
  ["customers:read", "View customers"],
  ["customers:write", "Manage customers"],
  ["orders:read", "View orders and invoices"],
  ["orders:write", "Create, update, and manage orders"],
  ["appointments:read", "View appointments and schedules"],
  ["appointments:write", "Book, confirm, reschedule, and cancel appointments"],
  ["employees:read", "View employees and working hours"],
  ["employees:write", "Manage employees and working hours"],
  ["reports:read", "View dashboard and business reports"],
  ["notifications:read", "View own notifications"],
  ["notifications:send", "Send notifications to users"],
  ["ai:use", "Use AI receptionist endpoints"],
  ["ai:write", "Allow AI receptionist to create orders/appointments/customers"],
  ["settings:write", "Manage business settings"],
];

const ROLE_PERMISSION_MAP = {
  admin: DEFAULT_PERMISSIONS.map(([name]) => name),
  manager: [
    "users:read",
    "roles:read",
    "products:read",
    "products:write",
    "inventory:read",
    "inventory:write",
    "suppliers:read",
    "suppliers:write",
    "customers:read",
    "customers:write",
    "orders:read",
    "orders:write",
    "appointments:read",
    "appointments:write",
    "employees:read",
    "employees:write",
    "reports:read",
    "notifications:read",
    "notifications:send",
    "ai:use",
    "ai:write",
  ],
  employee: [
    "products:read",
    "inventory:read",
    "inventory:write",
    "suppliers:read",
    "customers:read",
    "customers:write",
    "orders:read",
    "orders:write",
    "appointments:read",
    "appointments:write",
    "employees:read",
    "reports:read",
    "notifications:read",
    "ai:use",
    "ai:write",
  ],
};

async function runSeed(db, options = {}) {
  const now = new Date().toISOString();

  const insertRole = db.prepare(`
    INSERT INTO roles (name, description, is_system, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      description = excluded.description,
      is_system = excluded.is_system
  `);

  const insertPermission = db.prepare(`
    INSERT INTO permissions (name, description)
    VALUES (?, ?)
    ON CONFLICT(name) DO UPDATE SET description = excluded.description
  `);

  const getRoleByName = db.prepare("SELECT id FROM roles WHERE name = ?");
  const getPermByName = db.prepare("SELECT id FROM permissions WHERE name = ?");
  const insertRolePerm = db.prepare(`
    INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
    VALUES (?, ?)
  `);

  const seedTx = db.transaction(() => {
    for (const role of DEFAULT_ROLES) {
      insertRole.run(role.name, role.description, role.is_system, now);
    }

    for (const [name, description] of DEFAULT_PERMISSIONS) {
      insertPermission.run(name, description);
    }

    for (const [roleName, permNames] of Object.entries(ROLE_PERMISSION_MAP)) {
      const role = getRoleByName.get(roleName);
      if (!role) continue;
      for (const permName of permNames) {
        const perm = getPermByName.get(permName);
        if (perm) {
          insertRolePerm.run(role.id, perm.id);
        }
      }
    }

    const existingSettings = db.prepare("SELECT id FROM business_settings LIMIT 1").get();
    if (!existingSettings) {
      db.prepare(`
        INSERT INTO business_settings (
          business_name, email, phone, address, currency, timezone, tax_rate, appointment_slot_minutes, opening_hours, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        "SIBMS Business",
        "contact@sibms.local",
        "",
        "",
        "USD",
        "UTC",
        0,
        30,
        JSON.stringify({
          monday: { open: "09:00", close: "17:00", closed: false },
          tuesday: { open: "09:00", close: "17:00", closed: false },
          wednesday: { open: "09:00", close: "17:00", closed: false },
          thursday: { open: "09:00", close: "17:00", closed: false },
          friday: { open: "09:00", close: "17:00", closed: false },
          saturday: { open: "10:00", close: "14:00", closed: false },
          sunday: { open: null, close: null, closed: true },
        }),
        now
      );
    }
  });

  seedTx();

  const adminEmail = (options.adminEmail ?? process.env.SEED_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminPassword = options.adminPassword ?? process.env.SEED_ADMIN_PASSWORD ?? "";
  const adminName = (options.adminName ?? process.env.SEED_ADMIN_NAME ?? "System Administrator").trim();

  let adminCreated = false;
  if (adminEmail && adminPassword) {
    const existingAdminUser = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(adminEmail);

    if (!existingAdminUser) {
      const hashedPassword = await bcrypt.hash(adminPassword, 12);
      const createAdminTx = db.transaction(() => {
        const info = db
          .prepare(
            "INSERT INTO users (name, email, password, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)"
          )
          .run(adminName, adminEmail, hashedPassword, now, now);

        const adminRole = getRoleByName.get("admin");
        if (adminRole) {
          db.prepare("INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)").run(
            info.lastInsertRowid,
            adminRole.id
          );
        }
      });
      createAdminTx();
      adminCreated = true;
    }
  }

  return {
    rolesSeeded: DEFAULT_ROLES.length,
    permissionsSeeded: DEFAULT_PERMISSIONS.length,
    adminCreated,
  };
}

module.exports = {
  DEFAULT_ROLES,
  DEFAULT_PERMISSIONS,
  ROLE_PERMISSION_MAP,
  runSeed,
};
