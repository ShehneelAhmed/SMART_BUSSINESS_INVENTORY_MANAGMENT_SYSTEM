class ApiResponse {
  static success(res, { statusCode = 200, message = "Operation completed successfully", data = {} } = {}) {
    return res.status(statusCode).json({
      success: true,
      message,
      data,
    });
  }

  static created(res, { message = "Resource created successfully", data = {} } = {}) {
    return ApiResponse.success(res, { statusCode: 201, message, data });
  }

  static noContent(res) {
    return res.status(204).send();
  }
}

module.exports = ApiResponse;
