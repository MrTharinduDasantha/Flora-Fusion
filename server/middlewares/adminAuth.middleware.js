// ------------------------------------------------------------
// Guards admin-only routes. MUST be used AFTER auth.middleware
// so that req.user is already populated.
// ------------------------------------------------------------

import { sendError } from "../utils/response.util.js";

const adminAuthMiddleware = (req, res, next) => {
  // req.user is set by auth.middleware.js
  if (!req.user) {
    return sendError(res, 401, "Authentication required.");
  }

  if (req.user.role !== "admin") {
    return sendError(res, 403, "Access denied. Admins only.");
  }

  next();
};

export default adminAuthMiddleware;
