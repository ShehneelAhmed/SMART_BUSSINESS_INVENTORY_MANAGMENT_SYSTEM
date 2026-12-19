const express = require("express");
const reportController = require("../controllers/report.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const { dateRangeQuerySchema } = require("../validations/report.validation");

const router = express.Router();

router.use(authenticate);
router.use(authorizePermissions("reports:read"));

router.get("/inventory", validate({ query: dateRangeQuerySchema }), reportController.getInventoryReport);
router.get("/sales", validate({ query: dateRangeQuerySchema }), reportController.getSalesReport);
router.get("/orders", validate({ query: dateRangeQuerySchema }), reportController.getOrdersReport);
router.get("/appointments", validate({ query: dateRangeQuerySchema }), reportController.getAppointmentsReport);
router.get("/customers", validate({ query: dateRangeQuerySchema }), reportController.getCustomersReport);

module.exports = router;
