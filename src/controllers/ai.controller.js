const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const aiService = require("../services/ai.service");

const chat = asyncHandler(async (req, res) => {
  const result = await aiService.chat(
    { message: req.body.message, sessionId: req.body.session_id },
    req.user
  );
  return ApiResponse.success(res, {
    message: "AI response generated successfully",
    data: result,
  });
});

const searchProducts = asyncHandler(async (req, res) => {
  const result = aiService.searchProducts(req.body, req.user);
  return ApiResponse.success(res, {
    message: "AI product search completed",
    data: result,
  });
});

const getProductAvailability = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const availability = aiService.getProductAvailability(id, req.user);
  return ApiResponse.success(res, {
    message: "Product availability retrieved",
    data: { availability },
  });
});

const createOrder = asyncHandler(async (req, res) => {
  const order = aiService.createOrder(req.body, req.user);
  return ApiResponse.created(res, {
    message: "Order created via AI receptionist",
    data: { order },
  });
});

const getOrder = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const order = aiService.getOrder(id, req.user);
  return ApiResponse.success(res, {
    message: "Order retrieved",
    data: { order },
  });
});

const checkAppointmentAvailability = asyncHandler(async (req, res) => {
  const result = aiService.checkAppointmentAvailability(req.body, req.user);
  return ApiResponse.success(res, {
    message: "Appointment availability retrieved",
    data: result,
  });
});

const createAppointment = asyncHandler(async (req, res) => {
  const appointment = aiService.createAppointment(req.body, req.user);
  return ApiResponse.created(res, {
    message: "Appointment booked via AI receptionist",
    data: { appointment },
  });
});

const getAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = aiService.getAppointment(id, req.user);
  return ApiResponse.success(res, {
    message: "Appointment retrieved",
    data: { appointment },
  });
});

const cancelAppointment = asyncHandler(async (req, res) => {
  const id = Number((req.validatedParams || req.params).id);
  const appointment = aiService.cancelAppointment(id, req.body, req.user);
  return ApiResponse.success(res, {
    message: "Appointment cancelled via AI receptionist",
    data: { appointment },
  });
});

const lookupCustomers = asyncHandler(async (req, res) => {
  const result = aiService.lookupCustomers(req.validatedQuery || req.query, req.user);
  return ApiResponse.success(res, {
    message: "Customer lookup completed",
    data: result,
  });
});

const createCustomer = asyncHandler(async (req, res) => {
  const customer = aiService.createCustomer(req.body, req.user);
  return ApiResponse.created(res, {
    message: "Customer created via AI receptionist",
    data: { customer },
  });
});

const getBusinessInfo = asyncHandler(async (_req, res) => {
  const businessInfo = aiService.getBusinessInfo();
  return ApiResponse.success(res, {
    message: "Business information retrieved",
    data: { business_info: businessInfo },
  });
});

const getServices = asyncHandler(async (_req, res) => {
  const services = aiService.getServices();
  return ApiResponse.success(res, {
    message: "Business services retrieved",
    data: services,
  });
});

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
