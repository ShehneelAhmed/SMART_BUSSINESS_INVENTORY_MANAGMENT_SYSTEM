const { z } = require("zod");

const dateRangeQuerySchema = z
  .object({
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "start_date must be YYYY-MM-DD").optional(),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "end_date must be YYYY-MM-DD").optional(),
  })
  .refine(
    (q) => {
      if (q.start_date && q.end_date) {
        return q.start_date <= q.end_date;
      }
      return true;
    },
    { message: "start_date must be earlier than or equal to end_date" }
  );

module.exports = {
  dateRangeQuerySchema,
};
