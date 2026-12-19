const express = require("express");
const dashboardController = require("../controllers/dashboard.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizePermissions } = require("../middleware/authorize.middleware");

const router = express.Router();

router.use(authenticate);
router.use(authorizePermissions("reports:read"));

router.get("/", dashboardController.getOverview);
router.get("/inventory", dashboardController.getInventoryDashboard);
router.get("/orders", dashboardController.getOrdersDashboard);
router.get("/appointments", dashboardController.getAppointmentsDashboard);

module.exports = router;
