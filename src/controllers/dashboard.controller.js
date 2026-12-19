const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const dashboardService = require("../services/dashboard.service");

const getOverview = asyncHandler(async (_req, res) => {
  const overview = dashboardService.getOverview();
  return ApiResponse.success(res, {
    message: "Dashboard overview retrieved successfully",
    data: overview,
  });
});

const getInventoryDashboard = asyncHandler(async (_req, res) => {
  const data = dashboardService.getInventoryDashboard();
  return ApiResponse.success(res, {
    message: "Inventory dashboard retrieved successfully",
    data,
  });
});

const getOrdersDashboard = asyncHandler(async (_req, res) => {
  const data = dashboardService.getOrdersDashboard();
  return ApiResponse.success(res, {
    message: "Orders dashboard retrieved successfully",
    data,
  });
});

const getAppointmentsDashboard = asyncHandler(async (_req, res) => {
  const data = dashboardService.getAppointmentsDashboard();
  return ApiResponse.success(res, {
    message: "Appointments dashboard retrieved successfully",
    data,
  });
});

module.exports = {
  getOverview,
  getInventoryDashboard,
  getOrdersDashboard,
  getAppointmentsDashboard,
};
