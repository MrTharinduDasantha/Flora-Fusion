// ------------------------------------------------------------
// Verifies the JWT stored in the "token" HTTP-only cookie.
// On success, attaches the user document to req.user so that
// downstream controllers know who is making the request.
// ------------------------------------------------------------

import jwt from "jsonwebtoken";
import User from "../models/user.model.js";
import { sendError } from "../utils/response.util.js";

const authMiddleware = async (req, res, next) => {
  try {
    // Extract the token from cookies
    const token = req.cookies?.token;

    if (!token) {
      return sendError(res, 401, "Not authenticated. Please log in.");
    }

    // Verify the JWT signature and decode the payload
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch the user from DB (without the password field)
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return sendError(res, 401, "User no longer exists.");
    }

    // Block deactivated accounts
    if (!user.isActive) {
      return sendError(res, 403, "Your account has been deactivated.");
    }

    // Attach user to the request and continue
    req.user = user;
    next();
  } catch (error) {
    // Invalid / expired token
    return sendError(
      res,
      401,
      "Invalid or expired session. Please log in again.",
    );
  }
};

export default authMiddleware;
