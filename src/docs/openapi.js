function jsonContent(schema) {
  return { "application/json": { schema } };
}

function stdResponses(successDesc = "Operation completed successfully", extra = {}) {
  return {
    200: { description: successDesc, content: jsonContent({ $ref: "#/components/schemas/SuccessResponse" }) },
    400: { description: "Bad request", content: jsonContent({ $ref: "#/components/schemas/ErrorResponse" }) },
    401: { description: "Unauthorized", content: jsonContent({ $ref: "#/components/schemas/ErrorResponse" }) },
    403: { description: "Forbidden (insufficient role/permission)", content: jsonContent({ $ref: "#/components/schemas/ErrorResponse" }) },
    404: { description: "Resource not found", content: jsonContent({ $ref: "#/components/schemas/ErrorResponse" }) },
    422: { description: "Validation error", content: jsonContent({ $ref: "#/components/schemas/ValidationErrorResponse" }) },
    ...extra,
  };
}

function createdResponses(desc = "Resource created successfully") {
  const base = stdResponses(desc, {
    201: { description: desc, content: jsonContent({ $ref: "#/components/schemas/SuccessResponse" }) },
    409: { description: "Conflict (duplicate or business rule constraint)", content: jsonContent({ $ref: "#/components/schemas/ErrorResponse" }) },
  });
  delete base[200];
  return base;
}

function idParam(name = "id") {
  return [{ name, in: "path", required: true, schema: { type: "integer", minimum: 1 } }];
}

function paginationParams() {
  return [
    { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
    { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
    { name: "sort_by", in: "query", schema: { type: "string" } },
    { name: "order", in: "query", schema: { type: "string", enum: ["ASC", "DESC"] } },
  ];
}

function op({ tag, summary, description, security = true, params = [], body = null, responses }) {
  const result = {
    tags: [tag],
    summary,
    ...(description ? { description } : {}),
    ...(security ? { security: [{ bearerAuth: [] }] } : {}),
    ...(params.length ? { parameters: params } : {}),
    responses: responses || stdResponses(),
  };
  if (body) {
    result.requestBody = {
      required: true,
      content: jsonContent(body),
    };
  }
  return result;
}

function buildOpenApiSpec(apiPrefix = "/api/v1") {
  const objBody = (props, required = []) => ({
    type: "object",
    properties: props,
    ...(required.length ? { required } : {}),
  });

  return {
    openapi: "3.0.3",
    info: {
      title: "SIBMS – Smart Integrated Business Management System API",
      version: "1.0.0",
      description:
        "Production-oriented REST API for SIBMS covering Authentication, RBAC, Products, Categories, Inventory, Suppliers, Customers, Orders, Employees, Appointments, Dashboard, Reports, Notifications, and AI Receptionist.",
    },
    servers: [{ url: apiPrefix, description: "API v1 Base Path" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {
        SuccessResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string", example: "Operation completed successfully" },
            data: { type: "object" },
          },
        },
        ErrorResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string", example: "Resource not found" },
            error: {
              type: "object",
              properties: {
                code: { type: "string", example: "NOT_FOUND" },
                details: { nullable: true },
              },
            },
          },
        },
        ValidationErrorResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string", example: "Validation failed" },
            error: {
              type: "object",
              properties: {
                code: { type: "string", example: "VALIDATION_ERROR" },
                details: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      field: { type: "string" },
                      message: { type: "string" },
                      code: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    paths: {
      "/auth/register": {
        post: op({
          tag: "Auth",
          summary: "Register a new standard employee account",
          security: false,
          body: objBody({ name: { type: "string" }, email: { type: "string", format: "email" }, password: { type: "string", minLength: 8 } }, ["name", "email", "password"]),
          responses: createdResponses("User registered"),
        }),
      },
      "/auth/login": {
        post: op({
          tag: "Auth",
          summary: "Authenticate user and issue JWT access & refresh tokens",
          security: false,
          body: objBody({ email: { type: "string", format: "email" }, password: { type: "string" } }, ["email", "password"]),
        }),
      },
      "/auth/logout": {
        post: op({
          tag: "Auth",
          summary: "Revoke refresh token and log out",
          security: false,
          body: objBody({ refresh_token: { type: "string" }, all_devices: { type: "boolean" } }),
        }),
      },
      "/auth/refresh": {
        post: op({
          tag: "Auth",
          summary: "Rotate refresh token and issue new access token",
          security: false,
          body: objBody({ refresh_token: { type: "string" } }),
        }),
      },
      "/auth/me": {
        get: op({ tag: "Auth", summary: "Get authenticated user profile, roles, and permissions" }),
      },
      "/auth/forgot-password": {
        post: op({
          tag: "Auth",
          summary: "Request password reset token via configured email adapter",
          security: false,
          body: objBody({ email: { type: "string", format: "email" } }, ["email"]),
        }),
      },
      "/auth/reset-password": {
        post: op({
          tag: "Auth",
          summary: "Reset password using valid reset token",
          security: false,
          body: objBody({ token: { type: "string" }, new_password: { type: "string" } }, ["token", "new_password"]),
        }),
      },
      "/auth/change-password": {
        patch: op({
          tag: "Auth",
          summary: "Change authenticated user password",
          body: objBody({ current_password: { type: "string" }, new_password: { type: "string" } }, ["current_password", "new_password"]),
        }),
      },

      "/users": {
        get: op({ tag: "Users", summary: "List users (users:read)", params: [...paginationParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "status", in: "query", schema: { type: "string", enum: ["active", "inactive"] } }, { name: "role", in: "query", schema: { type: "string" } }] }),
        post: op({ tag: "Users", summary: "Create user (admin only)", body: objBody({ name: { type: "string" }, email: { type: "string" }, password: { type: "string" }, status: { type: "string" }, role_ids: { type: "array", items: { type: "integer" } }, roles: { type: "array", items: { type: "string" } } }, ["name", "email", "password"]), responses: createdResponses("User created") }),
      },
      "/users/{id}": {
        get: op({ tag: "Users", summary: "Get user by ID", params: idParam() }),
        put: op({ tag: "Users", summary: "Replace user (admin only)", params: idParam(), body: objBody({ name: { type: "string" }, email: { type: "string" }, status: { type: "string" } }, ["name", "email", "status"]) }),
        patch: op({ tag: "Users", summary: "Partially update user (admin only)", params: idParam(), body: objBody({ name: { type: "string" }, email: { type: "string" }, status: { type: "string" } }) }),
        delete: op({ tag: "Users", summary: "Delete or deactivate user (admin only)", params: idParam() }),
      },
      "/users/{id}/status": {
        patch: op({ tag: "Users", summary: "Update user status (admin only)", params: idParam(), body: objBody({ status: { type: "string", enum: ["active", "inactive"] } }, ["status"]) }),
      },
      "/users/{id}/roles": {
        put: op({ tag: "Users", summary: "Assign roles to user (admin only)", params: idParam(), body: objBody({ role_ids: { type: "array", items: { type: "integer" } }, roles: { type: "array", items: { type: "string" } } }) }),
      },

      "/roles": {
        get: op({ tag: "Roles", summary: "List roles and permissions (roles:read)" }),
        post: op({ tag: "Roles", summary: "Create custom role (admin only)", body: objBody({ name: { type: "string" }, description: { type: "string" }, permissions: { type: "array", items: { type: "string" } } }, ["name", "description"]), responses: createdResponses("Role created") }),
      },
      "/roles/{id}": {
        get: op({ tag: "Roles", summary: "Get role by ID", params: idParam() }),
        patch: op({ tag: "Roles", summary: "Update role (admin only)", params: idParam(), body: objBody({ name: { type: "string" }, description: { type: "string" }, permissions: { type: "array", items: { type: "string" } } }) }),
        delete: op({ tag: "Roles", summary: "Delete custom role (admin only)", params: idParam() }),
      },

      "/categories": {
        get: op({ tag: "Categories", summary: "List categories", params: [...paginationParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "parent_id", in: "query", schema: { type: "integer" } }] }),
        post: op({ tag: "Categories", summary: "Create category (products:write)", body: objBody({ name: { type: "string" }, description: { type: "string" }, parent_id: { type: "integer" } }, ["name"]), responses: createdResponses("Category created") }),
      },
      "/categories/{id}": {
        get: op({ tag: "Categories", summary: "Get category by ID", params: idParam() }),
        put: op({ tag: "Categories", summary: "Update category (products:write)", params: idParam(), body: objBody({ name: { type: "string" }, description: { type: "string" }, parent_id: { type: "integer" } }, ["name"]) }),
        delete: op({ tag: "Categories", summary: "Delete category (products:write)", params: idParam() }),
      },
      "/categories/{id}/products": {
        get: op({ tag: "Categories", summary: "List products in category", params: [...idParam(), ...paginationParams()] }),
      },

      "/products": {
        get: op({ tag: "Products", summary: "List products with filters and pagination", params: [...paginationParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "category_id", in: "query", schema: { type: "integer" } }, { name: "status", in: "query", schema: { type: "string", enum: ["active", "inactive"] } }, { name: "min_price", in: "query", schema: { type: "number" } }, { name: "max_price", in: "query", schema: { type: "number" } }] }),
        post: op({ tag: "Products", summary: "Create product (products:write)", body: objBody({ name: { type: "string" }, sku: { type: "string" }, price: { type: "number" }, cost_price: { type: "number" }, stock_quantity: { type: "integer" }, min_stock: { type: "integer" }, category_id: { type: "integer" }, unit: { type: "string" }, status: { type: "string" } }, ["name", "price"]), responses: createdResponses("Product created") }),
      },
      "/products/search": {
        get: op({ tag: "Products", summary: "Search products", params: [...paginationParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "q", in: "query", schema: { type: "string" } }] }),
      },
      "/products/sku/{sku}": {
        get: op({ tag: "Products", summary: "Get product by SKU", params: [{ name: "sku", in: "path", required: true, schema: { type: "string" } }] }),
      },
      "/products/{id}": {
        get: op({ tag: "Products", summary: "Get product by ID", params: idParam() }),
        put: op({ tag: "Products", summary: "Replace product (products:write)", params: idParam(), body: objBody({ name: { type: "string" }, price: { type: "number" } }, ["name", "price"]) }),
        patch: op({ tag: "Products", summary: "Update product (products:write)", params: idParam(), body: objBody({ name: { type: "string" }, price: { type: "number" } }) }),
        delete: op({ tag: "Products", summary: "Delete or deactivate product (products:write)", params: idParam() }),
      },
      "/products/{id}/status": {
        patch: op({ tag: "Products", summary: "Update product status", params: idParam(), body: objBody({ status: { type: "string", enum: ["active", "inactive"] } }, ["status"]) }),
      },
      "/products/{id}/history": {
        get: op({ tag: "Products", summary: "Get product inventory history", params: [...idParam(), ...paginationParams()] }),
      },

      "/inventory": {
        get: op({ tag: "Inventory", summary: "List inventory levels", params: [...paginationParams(), { name: "low_stock", in: "query", schema: { type: "boolean" } }, { name: "out_of_stock", in: "query", schema: { type: "boolean" } }, { name: "product_id", in: "query", schema: { type: "integer" } }] }),
      },
      "/inventory/summary": { get: op({ tag: "Inventory", summary: "Get inventory summary" }) },
      "/inventory/low-stock": { get: op({ tag: "Inventory", summary: "List low-stock products", params: paginationParams() }) },
      "/inventory/out-of-stock": { get: op({ tag: "Inventory", summary: "List out-of-stock products", params: paginationParams() }) },
      "/inventory/transactions": { get: op({ tag: "Inventory", summary: "List inventory transactions", params: [...paginationParams(), { name: "product_id", in: "query", schema: { type: "integer" } }, { name: "transaction_type", in: "query", schema: { type: "string" } }] }) },
      "/inventory/transactions/{id}": { get: op({ tag: "Inventory", summary: "Get inventory transaction by ID", params: idParam() }) },
      "/inventory/stock-in": { post: op({ tag: "Inventory", summary: "Add stock (inventory:write)", body: objBody({ product_id: { type: "integer" }, quantity: { type: "integer" }, supplier_id: { type: "integer" }, reason: { type: "string" }, reference: { type: "string" } }, ["product_id", "quantity"]), responses: createdResponses("Stock added") }) },
      "/inventory/stock-out": { post: op({ tag: "Inventory", summary: "Remove stock (inventory:write)", body: objBody({ product_id: { type: "integer" }, quantity: { type: "integer" }, reason: { type: "string" }, reference: { type: "string" } }, ["product_id", "quantity"]), responses: createdResponses("Stock deducted") }) },
      "/inventory/adjustments": { post: op({ tag: "Inventory", summary: "Adjust stock (inventory:write)", body: objBody({ product_id: { type: "integer" }, new_stock: { type: "integer" }, quantity_change: { type: "integer" }, reason: { type: "string" } }, ["product_id", "reason"]), responses: createdResponses("Inventory adjusted") }) },
      "/inventory/{product_id}": {
        get: op({ tag: "Inventory", summary: "Get inventory for product", params: idParam("product_id") }),
        patch: op({ tag: "Inventory", summary: "Update min_stock or stock quantity", params: idParam("product_id"), body: objBody({ min_stock: { type: "integer" }, stock_quantity: { type: "integer" }, reason: { type: "string" } }) }),
      },
      "/inventory/{product_id}/transactions": {
        get: op({ tag: "Inventory", summary: "Get inventory transactions for product", params: [...idParam("product_id"), ...paginationParams()] }),
      },

      "/suppliers": {
        get: op({ tag: "Suppliers", summary: "List suppliers", params: [...paginationParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "status", in: "query", schema: { type: "string" } }] }),
        post: op({ tag: "Suppliers", summary: "Create supplier", body: objBody({ name: { type: "string" }, email: { type: "string" }, phone: { type: "string" }, contact_person: { type: "string" } }, ["name"]), responses: createdResponses("Supplier created") }),
      },
      "/suppliers/{id}": {
        get: op({ tag: "Suppliers", summary: "Get supplier by ID", params: idParam() }),
        put: op({ tag: "Suppliers", summary: "Update supplier", params: idParam(), body: objBody({ name: { type: "string" } }, ["name"]) }),
        delete: op({ tag: "Suppliers", summary: "Delete or deactivate supplier", params: idParam() }),
      },
      "/suppliers/{id}/products": { get: op({ tag: "Suppliers", summary: "Get supplier products", params: idParam() }) },
      "/suppliers/{id}/transactions": { get: op({ tag: "Suppliers", summary: "Get supplier inventory transactions", params: idParam() }) },

      "/customers": {
        get: op({ tag: "Customers", summary: "List customers", params: [...paginationParams(), { name: "search", in: "query", schema: { type: "string" } }, { name: "email", in: "query", schema: { type: "string" } }, { name: "phone", in: "query", schema: { type: "string" } }] }),
        post: op({ tag: "Customers", summary: "Create customer", body: objBody({ name: { type: "string" }, email: { type: "string" }, phone: { type: "string" }, address: { type: "string" } }, ["name"]), responses: createdResponses("Customer created") }),
      },
      "/customers/search": { get: op({ tag: "Customers", summary: "Search customers", params: paginationParams() }) },
      "/customers/{id}": {
        get: op({ tag: "Customers", summary: "Get customer by ID", params: idParam() }),
        put: op({ tag: "Customers", summary: "Replace customer", params: idParam(), body: objBody({ name: { type: "string" } }, ["name"]) }),
        patch: op({ tag: "Customers", summary: "Update customer", params: idParam(), body: objBody({ name: { type: "string" } }) }),
        delete: op({ tag: "Customers", summary: "Delete or deactivate customer", params: idParam() }),
      },
      "/customers/{id}/orders": { get: op({ tag: "Customers", summary: "Get customer orders", params: idParam() }) },
      "/customers/{id}/appointments": { get: op({ tag: "Customers", summary: "Get customer appointments", params: idParam() }) },
      "/customers/{id}/history": { get: op({ tag: "Customers", summary: "Get customer timeline history", params: idParam() }) },

      "/orders": {
        get: op({ tag: "Orders", summary: "List orders", params: [...paginationParams(), { name: "status", in: "query", schema: { type: "string" } }, { name: "customer_id", in: "query", schema: { type: "integer" } }, { name: "start_date", in: "query", schema: { type: "string" } }, { name: "end_date", in: "query", schema: { type: "string" } }] }),
        post: op({ tag: "Orders", summary: "Create order", body: objBody({ customer_id: { type: "integer" }, items: { type: "array", items: { type: "object" } }, discount: { type: "number" }, status: { type: "string", enum: ["pending", "confirmed"] }, notes: { type: "string" } }, ["customer_id", "items"]), responses: createdResponses("Order created") }),
      },
      "/orders/statistics": { get: op({ tag: "Orders", summary: "Get order statistics" }) },
      "/orders/{id}": {
        get: op({ tag: "Orders", summary: "Get order by ID", params: idParam() }),
        patch: op({ tag: "Orders", summary: "Update order metadata/discount", params: idParam(), body: objBody({ discount: { type: "number" }, notes: { type: "string" } }) }),
        delete: op({ tag: "Orders", summary: "Cancel order and reverse stock if deducted", params: idParam() }),
      },
      "/orders/{id}/status": {
        patch: op({ tag: "Orders", summary: "Transition order status (handles stock deduction & cancellation reversal)", params: idParam(), body: objBody({ status: { type: "string", enum: ["pending", "confirmed", "processing", "completed", "cancelled"] }, reason: { type: "string" } }, ["status"]) }),
      },
      "/orders/{id}/items": {
        get: op({ tag: "Orders", summary: "Get order items", params: idParam() }),
        post: op({ tag: "Orders", summary: "Add item to order", params: idParam(), body: objBody({ product_id: { type: "integer" }, quantity: { type: "integer" } }, ["product_id", "quantity"]), responses: createdResponses("Order item added") }),
      },
      "/orders/{id}/items/{item_id}": {
        patch: op({ tag: "Orders", summary: "Update order item quantity", params: [...idParam(), ...idParam("item_id")], body: objBody({ quantity: { type: "integer" } }, ["quantity"]) }),
        delete: op({ tag: "Orders", summary: "Remove item from order", params: [...idParam(), ...idParam("item_id")] }),
      },
      "/orders/{id}/invoice": { get: op({ tag: "Orders", summary: "Generate order invoice from price snapshots", params: idParam() }) },

      "/employees": {
        get: op({ tag: "Employees", summary: "List employees", params: paginationParams() }),
        post: op({ tag: "Employees", summary: "Create employee", body: objBody({ name: { type: "string" }, email: { type: "string" }, designation: { type: "string" }, working_hours: { type: "array", items: { type: "object" } } }, ["name"]), responses: createdResponses("Employee created") }),
      },
      "/employees/{id}": {
        get: op({ tag: "Employees", summary: "Get employee by ID", params: idParam() }),
        put: op({ tag: "Employees", summary: "Update employee", params: idParam(), body: objBody({ name: { type: "string" } }, ["name"]) }),
        delete: op({ tag: "Employees", summary: "Delete or deactivate employee", params: idParam() }),
      },
      "/employees/{id}/appointments": { get: op({ tag: "Employees", summary: "Get employee appointments", params: idParam() }) },
      "/employees/{id}/availability": { get: op({ tag: "Employees", summary: "Get employee available time slots", params: [...idParam(), { name: "date", in: "query", required: true, schema: { type: "string" } }] }) },
      "/employees/{id}/schedule": { get: op({ tag: "Employees", summary: "Get employee working hours and scheduled appointments", params: idParam() }) },
      "/employees/{id}/working-hours": { put: op({ tag: "Employees", summary: "Set employee working hours", params: idParam(), body: objBody({ working_hours: { type: "array", items: { type: "object" } } }, ["working_hours"]) }) },

      "/appointments": {
        get: op({ tag: "Appointments", summary: "List appointments", params: [...paginationParams(), { name: "date", in: "query", schema: { type: "string" } }, { name: "status", in: "query", schema: { type: "string" } }, { name: "employee_id", in: "query", schema: { type: "integer" } }, { name: "customer_id", in: "query", schema: { type: "integer" } }] }),
        post: op({ tag: "Appointments", summary: "Book appointment with working-hours and double-booking protection", body: objBody({ customer_id: { type: "integer" }, employee_id: { type: "integer" }, title: { type: "string" }, start_time: { type: "string", format: "date-time" }, end_time: { type: "string", format: "date-time" } }, ["customer_id", "employee_id", "title", "start_time", "end_time"]), responses: createdResponses("Appointment created") }),
      },
      "/appointments/availability": { get: op({ tag: "Appointments", summary: "Check available appointment slots", params: [{ name: "date", in: "query", required: true, schema: { type: "string" } }, { name: "employee_id", in: "query", schema: { type: "integer" } }] }) },
      "/appointments/calendar": { get: op({ tag: "Appointments", summary: "Get appointment calendar grouped by date" }) },
      "/appointments/today": { get: op({ tag: "Appointments", summary: "Get today's appointments" }) },
      "/appointments/upcoming": { get: op({ tag: "Appointments", summary: "Get upcoming appointments" }) },
      "/appointments/{id}": {
        get: op({ tag: "Appointments", summary: "Get appointment by ID", params: idParam() }),
        put: op({ tag: "Appointments", summary: "Replace appointment", params: idParam(), body: objBody({ customer_id: { type: "integer" }, employee_id: { type: "integer" }, title: { type: "string" }, start_time: { type: "string" }, end_time: { type: "string" } }, ["customer_id", "employee_id", "title", "start_time", "end_time"]) }),
        patch: op({ tag: "Appointments", summary: "Partially update appointment", params: idParam(), body: objBody({ title: { type: "string" }, notes: { type: "string" } }) }),
        delete: op({ tag: "Appointments", summary: "Cancel or delete appointment", params: idParam() }),
      },
      "/appointments/{id}/status": { patch: op({ tag: "Appointments", summary: "Update appointment status", params: idParam(), body: objBody({ status: { type: "string" }, reason: { type: "string" } }, ["status"]) }) },
      "/appointments/{id}/confirm": { post: op({ tag: "Appointments", summary: "Confirm appointment", params: idParam() }) },
      "/appointments/{id}/cancel": { post: op({ tag: "Appointments", summary: "Cancel appointment", params: idParam(), body: objBody({ reason: { type: "string" } }) }) },
      "/appointments/{id}/reschedule": { post: op({ tag: "Appointments", summary: "Reschedule appointment", params: idParam(), body: objBody({ start_time: { type: "string" }, end_time: { type: "string" }, employee_id: { type: "integer" } }, ["start_time", "end_time"]) }) },

      "/dashboard": { get: op({ tag: "Dashboard", summary: "Get business dashboard overview" }) },
      "/dashboard/inventory": { get: op({ tag: "Dashboard", summary: "Get inventory dashboard" }) },
      "/dashboard/orders": { get: op({ tag: "Dashboard", summary: "Get orders dashboard" }) },
      "/dashboard/appointments": { get: op({ tag: "Dashboard", summary: "Get appointments dashboard" }) },

      "/reports/inventory": { get: op({ tag: "Reports", summary: "Get inventory valuation & movement report" }) },
      "/reports/sales": { get: op({ tag: "Reports", summary: "Get sales & top products report" }) },
      "/reports/orders": { get: op({ tag: "Reports", summary: "Get orders status & cancellation report" }) },
      "/reports/appointments": { get: op({ tag: "Reports", summary: "Get appointments utilization report" }) },
      "/reports/customers": { get: op({ tag: "Reports", summary: "Get customer & top spenders report" }) },

      "/notifications": { get: op({ tag: "Notifications", summary: "List current user notifications", params: paginationParams() }) },
      "/notifications/read-all": { patch: op({ tag: "Notifications", summary: "Mark all user notifications as read" }) },
      "/notifications/send": { post: op({ tag: "Notifications", summary: "Send notification (notifications:send)", body: objBody({ user_id: { type: "integer" }, role: { type: "string" }, title: { type: "string" }, message: { type: "string" }, send_email: { type: "boolean" } }, ["title", "message"]), responses: createdResponses("Notification sent") }) },
      "/notifications/{id}": {
        get: op({ tag: "Notifications", summary: "Get notification by ID", params: idParam() }),
        delete: op({ tag: "Notifications", summary: "Delete notification", params: idParam() }),
      },
      "/notifications/{id}/read": { patch: op({ tag: "Notifications", summary: "Mark notification as read", params: idParam() }) },

      "/ai/chat": { post: op({ tag: "AI Receptionist", summary: "Grounded AI receptionist chat", body: objBody({ message: { type: "string" }, session_id: { type: "string" } }, ["message"]) }) },
      "/ai/products/search": { post: op({ tag: "AI Receptionist", summary: "AI product search", body: objBody({ query: { type: "string" } }) }) },
      "/ai/products/{id}/availability": { get: op({ tag: "AI Receptionist", summary: "AI check product availability", params: idParam() }) },
      "/ai/orders": { post: op({ tag: "AI Receptionist", summary: "AI create order (requires ai:write + orders:write)", body: objBody({ customer_id: { type: "integer" }, items: { type: "array", items: { type: "object" } } }, ["customer_id", "items"]), responses: createdResponses("Order created") }) },
      "/ai/orders/{id}": { get: op({ tag: "AI Receptionist", summary: "AI get order", params: idParam() }) },
      "/ai/appointments/availability": { post: op({ tag: "AI Receptionist", summary: "AI check appointment availability", body: objBody({ date: { type: "string" }, employee_id: { type: "integer" } }, ["date"]) }) },
      "/ai/appointments": { post: op({ tag: "AI Receptionist", summary: "AI book appointment (requires ai:write + appointments:write)", body: objBody({ customer_id: { type: "integer" }, employee_id: { type: "integer" }, title: { type: "string" }, start_time: { type: "string" }, end_time: { type: "string" } }, ["customer_id", "employee_id", "title", "start_time", "end_time"]), responses: createdResponses("Appointment booked") }) },
      "/ai/appointments/{id}": { get: op({ tag: "AI Receptionist", summary: "AI get appointment", params: idParam() }) },
      "/ai/appointments/{id}/cancel": { post: op({ tag: "AI Receptionist", summary: "AI cancel appointment", params: idParam(), body: objBody({ reason: { type: "string" } }) }) },
      "/ai/customers/lookup": { get: op({ tag: "AI Receptionist", summary: "AI lookup customers", params: [{ name: "email", in: "query", schema: { type: "string" } }, { name: "phone", in: "query", schema: { type: "string" } }, { name: "search", in: "query", schema: { type: "string" } }] }) },
      "/ai/customers": { post: op({ tag: "AI Receptionist", summary: "AI create customer", body: objBody({ name: { type: "string" }, email: { type: "string" }, phone: { type: "string" } }, ["name"]), responses: createdResponses("Customer created") }) },
      "/ai/business-info": { get: op({ tag: "AI Receptionist", summary: "AI get business information" }) },
      "/ai/services": { get: op({ tag: "AI Receptionist", summary: "AI get services, categories, and staff" }) },
    },
  };
}

module.exports = {
  buildOpenApiSpec,
};
