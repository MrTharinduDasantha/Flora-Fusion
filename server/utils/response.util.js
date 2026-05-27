// ------------------------------------------------------------
// Tiny helpers to enforce a consistent JSON response shape
// across every controller in the project.
// ------------------------------------------------------------

/**
 * Standard success response.
 * @param {Response} res
 * @param {number}   statusCode - HTTP status (200, 201, ...)
 * @param {string}   message
 * @param {object}   [data]     - Optional payload
 */
export const sendSuccess = (
  res,
  statusCode = 200,
  message = "Success",
  data = null,
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

/**
 * Standard error response.
 * @param {Response} res
 * @param {number}   statusCode
 * @param {string}   message
 * @param {any}      [details]  - Optional extra context (validation errors, etc.)
 */
export const sendError = (
  res,
  statusCode = 500,
  message = "Something went wrong",
  details = null,
) => {
  return res.status(statusCode).json({
    success: false,
    message,
    details,
  });
};
