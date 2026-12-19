const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const reportService = require("../services/report.service");

const getInventoryReport = asyncHandler(async (req, res) => {
  const report = reportService.getInventoryReport(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Inventory report generated successfully",
    data: report,
  });
});

const getSalesReport = asyncHandler(async (req, res) => {
  const report = reportService.getSalesReport(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Sales report generated successfully",
    data: report,
  });
});

const getOrdersReport = asyncHandler(async (req, res) => {
  const report = reportService.getOrdersReport(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Orders report generated successfully",
    data: report,
  });
});

const getAppointmentsReport = asyncHandler(async (req, res) => {
  const report = reportService.getAppointmentsReport(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Appointments report generated successfully",
    data: report,
  });
});

const getCustomersReport = asyncHandler(async (req, res) => {
  const report = reportService.getCustomersReport(req.validatedQuery || req.query);
  return ApiResponse.success(res, {
    message: "Customers report generated successfully",
    data: report,
  });
});

module.exports = {
  getInventoryReport,
  getSalesReport,
  getOrdersReport,
  getAppointmentsReport,
  getCustomersReport,
};
