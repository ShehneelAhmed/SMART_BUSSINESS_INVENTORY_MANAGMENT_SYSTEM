const crypto = require("crypto");
const productService = require("./product.service");
const categoryService = require("./category.service");
const inventoryService = require("./inventory.service");
const orderService = require("./order.service");
const appointmentService = require("./appointment.service");
const customerService = require("./customer.service");
const employeeService = require("./employee.service");
const businessSettingsService = require("./businessSettings.service");
const aiConversationRepository = require("../repositories/aiConversation.repository");
const aiProvider = require("../integrations/ai/ai.provider");

function buildGroundedContext(message) {
  const businessInfo = businessSettingsService.getBusinessInfo();
  const products = productService.listProducts({
    search: message.length <= 60 ? message : undefined,
    status: "active",
    limit: 15,
    page: 1,
  });

  const fallbackProducts =
    products.products.length > 0
      ? products.products
      : productService.listProducts({ status: "active", limit: 15, page: 1 }).products;

  const employees = employeeService.listEmployees({ status: "active", limit: 20, page: 1 });

  return {
    business: {
      name: businessInfo.business_name,
      email: businessInfo.email,
      phone: businessInfo.phone,
      address: businessInfo.address,
      currency: businessInfo.currency,
      opening_hours: businessInfo.opening_hours,
    },
    active_products: fallbackProducts.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      price: p.price,
      stock_quantity: p.stock_quantity,
      unit: p.unit,
    })),
    active_staff: employees.employees.map((e) => ({
      id: e.id,
      name: e.name,
      designation: e.designation,
    })),
  };
}

async function chat({ message, sessionId }, actor) {
  const effectiveSessionId = sessionId || `sess_${crypto.randomBytes(8).toString("hex")}`;
  const history = aiConversationRepository.getSessionHistory(effectiveSessionId, 6);
  const groundedContext = buildGroundedContext(message);

  const systemInstruction = [
    "You are the AI Receptionist for SIBMS (Smart Integrated Business Management System).",
    "Strict rule: Only state product prices, stock quantities, staff details, and business information present in the grounded JSON context provided below.",
    "Never invent or guess prices, stock availability, appointment slots, or policies.",
    "If requested details are missing from the context, tell the user what endpoint or action can look it up.",
  ].join(" ");

  const promptPayload = JSON.stringify({
    grounded_context: groundedContext,
    recent_history: history,
    user_message: message,
  });

  const aiResult = await aiProvider.generateGroundedResponse({
    systemInstruction,
    prompt: promptPayload,
  });

  const logged = aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: effectiveSessionId,
    message,
    response: aiResult.reply,
    role: "assistant",
    intent: "chat",
    provider: aiResult.provider,
    model: aiResult.model,
    metadata: { products_context_count: groundedContext.active_products.length },
  });

  return {
    session_id: effectiveSessionId,
    conversation_id: logged.id,
    provider: aiResult.provider,
    model: aiResult.model,
    reply: aiResult.reply,
    grounded_summary: {
      business_name: groundedContext.business.name,
      products_referenced: groundedContext.active_products.length,
    },
  };
}

function searchProducts(payload, actor) {
  const result = productService.listProducts({
    search: payload.query,
    category_id: payload.category_id,
    min_price: payload.min_price,
    max_price: payload.max_price,
    status: "active",
    limit: payload.limit || 10,
    page: 1,
  });

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: payload.session_id || null,
    message: `AI product search: ${payload.query || "*"}`,
    response: `Found ${result.products.length} products`,
    intent: "product_search",
    metadata: { count: result.products.length },
  });

  return result;
}

function getProductAvailability(productId, actor) {
  const product = productService.getProductById(productId);
  const inventory = inventoryService.getInventoryByProductId(productId);

  const availability = {
    product_id: product.id,
    name: product.name,
    sku: product.sku,
    status: product.status,
    price: product.price,
    stock_quantity: inventory.stock_quantity,
    in_stock: product.status === "active" && inventory.stock_quantity > 0,
    is_low_stock: inventory.is_low_stock,
  };

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    message: `AI availability check for product ${productId}`,
    response: JSON.stringify(availability),
    intent: "product_availability",
  });

  return availability;
}

function createOrder(payload, actor) {
  const order = orderService.createOrder(payload, actor?.id || null);

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: payload.session_id || null,
    message: `AI create order for customer ${payload.customer_id}`,
    response: `Created order ${order.order_number} (status: ${order.status})`,
    intent: "create_order",
    metadata: { order_id: order.id, order_number: order.order_number },
  });

  return order;
}

function getOrder(orderId, actor) {
  const order = orderService.getOrderById(orderId);
  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    message: `AI get order ${orderId}`,
    response: `Retrieved order ${order.order_number}`,
    intent: "get_order",
  });
  return order;
}

function checkAppointmentAvailability(payload, actor) {
  const result = appointmentService.getAvailability({
    date: payload.date,
    employee_id: payload.employee_id,
    duration_minutes: payload.duration_minutes,
  });

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: payload.session_id || null,
    message: `AI appointment availability check for ${payload.date}`,
    response: `Returned availability for ${result.availability.length} staff member(s)`,
    intent: "appointment_availability",
  });

  return result;
}

function createAppointment(payload, actor) {
  const appointment = appointmentService.createAppointment(payload, actor?.id || null);

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: payload.session_id || null,
    message: `AI book appointment for customer ${payload.customer_id}`,
    response: `Booked appointment #${appointment.id} at ${appointment.start_time}`,
    intent: "book_appointment",
    metadata: { appointment_id: appointment.id },
  });

  return appointment;
}

function getAppointment(appointmentId, actor) {
  const appointment = appointmentService.getAppointmentById(appointmentId);
  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    message: `AI get appointment ${appointmentId}`,
    response: `Retrieved appointment #${appointment.id}`,
    intent: "get_appointment",
  });
  return appointment;
}

function cancelAppointment(appointmentId, payload, actor) {
  const appointment = appointmentService.cancelAppointment(
    appointmentId,
    payload?.reason ?? "Cancelled via AI assistant",
    actor?.id || null
  );

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: payload?.session_id || null,
    message: `AI cancel appointment ${appointmentId}`,
    response: `Cancelled appointment #${appointment.id}`,
    intent: "cancel_appointment",
  });

  return appointment;
}

function lookupCustomers(query, actor) {
  const result = customerService.listCustomers({
    email: query.email,
    phone: query.phone,
    search: query.search || query.q,
    limit: 20,
    page: 1,
  });

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    message: `AI customer lookup`,
    response: `Found ${result.customers.length} customer(s)`,
    intent: "customer_lookup",
  });

  return result;
}

function createCustomer(payload, actor) {
  const customer = customerService.createCustomer(payload, actor?.id || null);

  aiConversationRepository.logInteraction({
    userId: actor?.id || null,
    sessionId: payload.session_id || null,
    message: `AI create customer ${payload.name}`,
    response: `Created customer #${customer.id}`,
    intent: "create_customer",
    metadata: { customer_id: customer.id },
  });

  return customer;
}

function getBusinessInfo() {
  return businessSettingsService.getBusinessInfo();
}

function getServices() {
  const categories = categoryService.listCategories({ status: "active", limit: 50, page: 1 });
  const staff = employeeService.listEmployees({ status: "active", limit: 50, page: 1 });
  const products = productService.listProducts({ status: "active", limit: 50, page: 1 });

  return {
    categories: categories.categories,
    staff_services: staff.employees.map((e) => ({
      employee_id: e.id,
      name: e.name,
      designation: e.designation,
      bio: e.bio,
    })),
    featured_products: products.products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      price: p.price,
      in_stock: p.stock_quantity > 0,
    })),
  };
}

module.exports = {
  chat,
  searchProducts,
  getProductAvailability,
  createOrder,
  getOrder,
  checkAppointmentAvailability,
  createAppointment,
  getAppointment,
  cancelAppointment,
  lookupCustomers,
  createCustomer,
  getBusinessInfo,
  getServices,
};
