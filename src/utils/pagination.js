function parsePagination(query = {}, options = {}) {
  const {
    allowedSortColumns = { id: "id", created_at: "created_at" },
    defaultSortBy = "id",
    defaultOrder = "DESC",
    maxLimit = 100,
    defaultLimit = 20,
  } = options;

  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;
  const offset = (page - 1) * limit;

  const requestedSort = typeof query.sort_by === "string" ? query.sort_by.trim() : defaultSortBy;
  const sortColumn = Object.prototype.hasOwnProperty.call(allowedSortColumns, requestedSort)
    ? allowedSortColumns[requestedSort]
    : allowedSortColumns[defaultSortBy] || Object.values(allowedSortColumns)[0];

  const requestedOrder = typeof query.order === "string" ? query.order.trim().toUpperCase() : defaultOrder;
  const order = requestedOrder === "ASC" || requestedOrder === "DESC" ? requestedOrder : defaultOrder;

  return {
    page,
    limit,
    offset,
    sortBy: sortColumn,
    order,
  };
}

function buildPaginationMeta(page, limit, total) {
  const totalCount = Number(total) || 0;
  const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);
  return {
    page,
    limit,
    total: totalCount,
    total_pages: totalPages,
  };
}

module.exports = {
  parsePagination,
  buildPaginationMeta,
};
