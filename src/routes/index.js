const express = require("express");

const authRoutes = require("./auth.routes");
const userRoutes = require("./user.routes");
const roleRoutes = require("./role.routes");
const productRoutes = require("./product.routes");
const categoryRoutes = require("./category.routes");
const inventoryRoutes = require("./inventory.routes");
const supplierRoutes = require("./supplier.routes");
const customerRoutes = require("./customer.routes");
const orderRoutes = require("./order.routes");
const appointmentRoutes = require("./appointment.routes");
const employeeRoutes = require("./employee.routes");
const dashboardRoutes = require("./dashboard.routes");
const reportRoutes = require("./report.routes");
const notificationRoutes = require("./notification.routes");
const aiRoutes = require("./ai.routes");

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/roles", roleRoutes);
router.use("/products", productRoutes);
router.use("/categories", categoryRoutes);
router.use("/inventory", inventoryRoutes);
router.use("/suppliers", supplierRoutes);
router.use("/customers", customerRoutes);
router.use("/orders", orderRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/employees", employeeRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/reports", reportRoutes);
router.use("/notifications", notificationRoutes);
router.use("/ai", aiRoutes);

module.exports = router;
