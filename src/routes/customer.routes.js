const express = require("express");
const customerController = require("../controllers/customer.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  customerIdParamSchema,
  listCustomersQuerySchema,
  createCustomerSchema,
  putCustomerSchema,
  patchCustomerSchema,
} = require("../validations/customer.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/search",
  authorizePermissions("customers:read"),
  validate({ query: listCustomersQuerySchema }),
  customerController.searchCustomers
);

router.get(
  "/",
  authorizePermissions("customers:read"),
  validate({ query: listCustomersQuerySchema }),
  customerController.listCustomers
);

router.post(
  "/",
  authorizePermissions("customers:write"),
  validate({ body: createCustomerSchema }),
  customerController.createCustomer
);

router.get(
  "/:id/orders",
  authorizePermissions("customers:read", "orders:read"),
  validate({ params: customerIdParamSchema }),
  customerController.getCustomerOrders
);

router.get(
  "/:id/appointments",
  authorizePermissions("customers:read", "appointments:read"),
  validate({ params: customerIdParamSchema }),
  customerController.getCustomerAppointments
);

router.get(
  "/:id/history",
  authorizePermissions("customers:read"),
  validate({ params: customerIdParamSchema }),
  customerController.getCustomerHistory
);

router.get(
  "/:id",
  authorizePermissions("customers:read"),
  validate({ params: customerIdParamSchema }),
  customerController.getCustomerById
);

router.put(
  "/:id",
  authorizePermissions("customers:write"),
  validate({ params: customerIdParamSchema, body: putCustomerSchema }),
  customerController.updateCustomer
);

router.patch(
  "/:id",
  authorizePermissions("customers:write"),
  validate({ params: customerIdParamSchema, body: patchCustomerSchema }),
  customerController.updateCustomer
);

router.delete(
  "/:id",
  authorizePermissions("customers:write"),
  validate({ params: customerIdParamSchema }),
  customerController.deleteCustomer
);

module.exports = router;
