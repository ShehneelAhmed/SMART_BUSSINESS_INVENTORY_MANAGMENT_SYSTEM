const express = require("express");
const aiController = require("../controllers/ai.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const { aiRateLimiter } = require("../middleware/rate-limit.middleware");
const {
  aiIdParamSchema,
  aiChatSchema,
  aiProductSearchSchema,
  aiCreateOrderSchema,
  aiAppointmentAvailabilitySchema,
  aiCreateAppointmentSchema,
  aiCancelAppointmentSchema,
  aiCustomerLookupQuerySchema,
  aiCreateCustomerSchema,
} = require("../validations/ai.validation");

const router = express.Router();

router.use(authenticate);
router.use(aiRateLimiter);

router.post(
  "/chat",
  authorizePermissions("ai:use"),
  validate({ body: aiChatSchema }),
  aiController.chat
);

router.post(
  "/products/search",
  authorizePermissions("ai:use", "products:read"),
  validate({ body: aiProductSearchSchema }),
  aiController.searchProducts
);

router.get(
  "/products/:id/availability",
  authorizePermissions("ai:use", "products:read", "inventory:read"),
  validate({ params: aiIdParamSchema }),
  aiController.getProductAvailability
);

router.post(
  "/orders",
  authorizePermissions("ai:use", "ai:write", "orders:write"),
  validate({ body: aiCreateOrderSchema }),
  aiController.createOrder
);

router.get(
  "/orders/:id",
  authorizePermissions("ai:use", "orders:read"),
  validate({ params: aiIdParamSchema }),
  aiController.getOrder
);

router.post(
  "/appointments/availability",
  authorizePermissions("ai:use", "appointments:read"),
  validate({ body: aiAppointmentAvailabilitySchema }),
  aiController.checkAppointmentAvailability
);

router.post(
  "/appointments",
  authorizePermissions("ai:use", "ai:write", "appointments:write"),
  validate({ body: aiCreateAppointmentSchema }),
  aiController.createAppointment
);

router.get(
  "/appointments/:id",
  authorizePermissions("ai:use", "appointments:read"),
  validate({ params: aiIdParamSchema }),
  aiController.getAppointment
);

router.post(
  "/appointments/:id/cancel",
  authorizePermissions("ai:use", "ai:write", "appointments:write"),
  validate({ params: aiIdParamSchema, body: aiCancelAppointmentSchema }),
  aiController.cancelAppointment
);

router.get(
  "/customers/lookup",
  authorizePermissions("ai:use", "customers:read"),
  validate({ query: aiCustomerLookupQuerySchema }),
  aiController.lookupCustomers
);

router.post(
  "/customers",
  authorizePermissions("ai:use", "ai:write", "customers:write"),
  validate({ body: aiCreateCustomerSchema }),
  aiController.createCustomer
);

router.get(
  "/business-info",
  authorizePermissions("ai:use"),
  aiController.getBusinessInfo
);

router.get(
  "/services",
  authorizePermissions("ai:use"),
  aiController.getServices
);

module.exports = router;
