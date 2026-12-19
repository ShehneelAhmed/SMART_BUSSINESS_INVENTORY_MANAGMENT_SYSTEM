const { z } = require("zod");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const productService = require("../../services/product.service");
const inventoryService = require("../../services/inventory.service");
const orderService = require("../../services/order.service");
const customerService = require("../../services/customer.service");
const appointmentService = require("../../services/appointment.service");
const dashboardService = require("../../services/dashboard.service");
const businessSettingsService = require("../../services/businessSettings.service");

function toToolResult(payload) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function toToolError(err) {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            success: false,
            message: err?.message || "Tool execution failed",
            code: err?.code || "MCP_TOOL_ERROR",
          },
          null,
          2
        ),
      },
    ],
  };
}

function checkPermission(context, requiredPermission, isWrite = false) {
  if (isWrite && context.allowWrites === false) {
    const err = new Error("Write operations are disabled for this MCP session");
    err.code = "MCP_WRITE_FORBIDDEN";
    throw err;
  }

  if (context.actor) {
    const roles = context.actor.roles || [];
    if (roles.includes("admin")) return;
    const perms = new Set(context.actor.permissions || []);
    if (!perms.has(requiredPermission)) {
      const err = new Error(`Missing required permission: ${requiredPermission}`);
      err.code = "INSUFFICIENT_PERMISSION";
      throw err;
    }
  }
}

function createSibmsMcpServer(options = {}) {
  const context = {
    actor: options.actor || null,
    allowWrites:
      options.allowWrites !== undefined
        ? options.allowWrites
        : process.env.MCP_ALLOW_WRITES !== "false",
  };

  const server = new McpServer({
    name: "sibms-mcp-server",
    version: "1.0.0",
  });

  function wrapTool(requiredPermission, isWrite, schema, handler) {
    return async (rawArgs) => {
      try {
        checkPermission(context, requiredPermission, isWrite);
        const parsed = schema ? schema.parse(rawArgs || {}) : rawArgs || {};
        const result = await handler(parsed);
        return toToolResult({ success: true, data: result });
      } catch (err) {
        return toToolError(err);
      }
    };
  }

  const searchProductsSchema = z.object({
    query: z.string().trim().max(150).optional(),
    category_id: z.coerce.number().int().positive().optional(),
    status: z.enum(["active", "inactive"]).optional(),
    limit: z.coerce.number().int().positive().max(50).optional().default(20),
  });
  server.registerTool(
    "search_products",
    {
      title: "Search Products",
      description: "Search products by name, SKU, description, category, or status",
      inputSchema: searchProductsSchema,
      annotations: { readOnlyHint: true },
    },
    wrapTool("products:read", false, searchProductsSchema, (args) =>
      productService.listProducts({
        search: args.query,
        category_id: args.category_id,
        status: args.status,
        limit: args.limit,
        page: 1,
      })
    )
  );

  const getProductSchema = z.object({
    product_id: z.coerce.number().int().positive().optional(),
    sku: z.string().trim().min(1).optional(),
  });
  server.registerTool(
    "get_product",
    {
      title: "Get Product",
      description: "Get product details by product_id or SKU",
      inputSchema: getProductSchema,
      annotations: { readOnlyHint: true },
    },
    wrapTool("products:read", false, getProductSchema, (args) => {
      if (args.product_id) return productService.getProductById(args.product_id);
      if (args.sku) return productService.getProductBySku(args.sku);
      throw new Error("Provide either product_id or sku");
    })
  );

  const checkInventorySchema = z.object({
    product_id: z.coerce.number().int().positive().optional(),
    low_stock: z.boolean().optional(),
    out_of_stock: z.boolean().optional(),
  });
  server.registerTool(
    "check_inventory",
    {
      title: "Check Inventory",
      description: "Check inventory levels for a specific product or list low/out-of-stock items",
      inputSchema: checkInventorySchema,
      annotations: { readOnlyHint: true },
    },
    wrapTool("inventory:read", false, checkInventorySchema, (args) => {
      if (args.product_id) {
        return inventoryService.getInventoryByProductId(args.product_id);
      }
      return inventoryService.listInventory({
        low_stock: args.low_stock,
        out_of_stock: args.out_of_stock,
        limit: 50,
        page: 1,
      });
    })
  );

  const addStockSchema = z.object({
    product_id: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().positive(),
    supplier_id: z.coerce.number().int().positive().optional(),
    reason: z.string().trim().min(2).max(255).optional().default("MCP stock replenishment"),
    reference: z.string().trim().max(100).optional(),
  });
  server.registerTool(
    "add_stock",
    {
      title: "Add Stock",
      description: "Add stock quantity to a product and record an inventory transaction",
      inputSchema: addStockSchema,
      annotations: { destructiveHint: false },
    },
    wrapTool("inventory:write", true, addStockSchema, (args) =>
      inventoryService.stockIn(args, context.actor?.id || null)
    )
  );

  const createOrderSchema = z.object({
    customer_id: z.coerce.number().int().positive(),
    items: z
      .array(
        z.object({
          product_id: z.coerce.number().int().positive(),
          quantity: z.coerce.number().int().positive(),
        })
      )
      .min(1),
    discount: z.coerce.number().min(0).optional().default(0),
    status: z.enum(["pending", "confirmed"]).optional().default("pending"),
    notes: z.string().trim().max(1000).optional(),
  });
  server.registerTool(
    "create_order",
    {
      title: "Create Order",
      description: "Create a new customer order with validated products and stock checks",
      inputSchema: createOrderSchema,
    },
    wrapTool("orders:write", true, createOrderSchema, (args) =>
      orderService.createOrder(args, context.actor?.id || null)
    )
  );

  const getOrderSchema = z.object({
    order_id: z.coerce.number().int().positive(),
  });
  server.registerTool(
    "get_order",
    {
      title: "Get Order",
      description: "Retrieve an order with its line items and customer details",
      inputSchema: getOrderSchema,
      annotations: { readOnlyHint: true },
    },
    wrapTool("orders:read", false, getOrderSchema, (args) =>
      orderService.getOrderById(args.order_id)
    )
  );

  const searchCustomersSchema = z.object({
    query: z.string().trim().max(150).optional(),
    email: z.string().trim().max(255).optional(),
    phone: z.string().trim().max(30).optional(),
    limit: z.coerce.number().int().positive().max(50).optional().default(20),
  });
  server.registerTool(
    "search_customers",
    {
      title: "Search Customers",
      description: "Search customers by name, email, or phone",
      inputSchema: searchCustomersSchema,
      annotations: { readOnlyHint: true },
    },
    wrapTool("customers:read", false, searchCustomersSchema, (args) =>
      customerService.listCustomers({
        search: args.query,
        email: args.email,
        phone: args.phone,
        limit: args.limit,
        page: 1,
      })
    )
  );

  const createCustomerSchema = z.object({
    name: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(255).optional(),
    phone: z.string().trim().min(7).max(25).optional(),
    address: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(1000).optional(),
  });
  server.registerTool(
    "create_customer",
    {
      title: "Create Customer",
      description: "Register a new customer record",
      inputSchema: createCustomerSchema,
    },
    wrapTool("customers:write", true, createCustomerSchema, (args) =>
      customerService.createCustomer(args, context.actor?.id || null)
    )
  );

  const checkAvailabilitySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
    employee_id: z.coerce.number().int().positive().optional(),
    duration_minutes: z.coerce.number().int().min(5).max(480).optional(),
  });
  server.registerTool(
    "check_appointment_availability",
    {
      title: "Check Appointment Availability",
      description: "Check available appointment slots on a date for an employee or all active staff",
      inputSchema: checkAvailabilitySchema,
      annotations: { readOnlyHint: true },
    },
    wrapTool("appointments:read", false, checkAvailabilitySchema, (args) =>
      appointmentService.getAvailability(args)
    )
  );

  const bookAppointmentSchema = z.object({
    customer_id: z.coerce.number().int().positive(),
    employee_id: z.coerce.number().int().positive(),
    title: z.string().trim().min(2).max(150),
    service_name: z.string().trim().max(150).optional(),
    start_time: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid start_time"),
    end_time: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid end_time"),
    status: z.enum(["pending", "confirmed"]).optional().default("pending"),
    notes: z.string().trim().max(1000).optional(),
  });
  server.registerTool(
    "book_appointment",
    {
      title: "Book Appointment",
      description: "Book a new appointment while enforcing employee working hours and conflict checks",
      inputSchema: bookAppointmentSchema,
    },
    wrapTool("appointments:write", true, bookAppointmentSchema, (args) =>
      appointmentService.createAppointment(args, context.actor?.id || null)
    )
  );

  const rescheduleAppointmentSchema = z.object({
    appointment_id: z.coerce.number().int().positive(),
    employee_id: z.coerce.number().int().positive().optional(),
    start_time: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid start_time"),
    end_time: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid end_time"),
    notes: z.string().trim().max(1000).optional(),
  });
  server.registerTool(
    "reschedule_appointment",
    {
      title: "Reschedule Appointment",
      description: "Reschedule an existing appointment with conflict and working hours verification",
      inputSchema: rescheduleAppointmentSchema,
    },
    wrapTool("appointments:write", true, rescheduleAppointmentSchema, (args) =>
      appointmentService.rescheduleAppointment(
        args.appointment_id,
        {
          employee_id: args.employee_id,
          start_time: args.start_time,
          end_time: args.end_time,
          notes: args.notes,
        },
        context.actor?.id || null
      )
    )
  );

  const cancelAppointmentSchema = z.object({
    appointment_id: z.coerce.number().int().positive(),
    reason: z.string().trim().max(500).optional(),
  });
  server.registerTool(
    "cancel_appointment",
    {
      title: "Cancel Appointment",
      description: "Cancel an existing appointment",
      inputSchema: cancelAppointmentSchema,
    },
    wrapTool("appointments:write", true, cancelAppointmentSchema, (args) =>
      appointmentService.cancelAppointment(
        args.appointment_id,
        args.reason || "Cancelled via MCP",
        context.actor?.id || null
      )
    )
  );

  server.registerTool(
    "get_business_summary",
    {
      title: "Get Business Summary",
      description: "Get live SIBMS business settings, dashboard metrics, and inventory overview",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    wrapTool("reports:read", false, z.object({}), () => ({
      business: businessSettingsService.getBusinessInfo(),
      dashboard: dashboardService.getOverview(),
    }))
  );

  return server;
}

module.exports = {
  createSibmsMcpServer,
};
