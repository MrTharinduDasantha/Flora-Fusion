// ------------------------------------------------------------
// Helpers for creating JWTs and writing them into a secure,
// HTTP-only cookie on the response.
// ------------------------------------------------------------

import jwt from "jsonwebtoken";

/**
 * Sign a JWT with a user's id and role.
 * @param {object} payload - e.g. { id, role }
 * @returns {string}
 */
export const generateToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
};

/**
 * Attach the JWT to the response as an HTTP-only cookie.
 * - Secure & SameSite=None in production for cross-site cookies
 * - Lax + non-secure in development for easy local testing
 */
export const setTokenCookie = (res, token) => {
  const days = Number(process.env.COOKIE_EXPIRES_IN || 7);

  res.cookie("token", token, {
    httpOnly: true, // not accessible via JS
    secure: process.env.NODE_ENV === "production", // HTTPS only in prod
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge: days * 24 * 60 * 60 * 1000, // ms
  });
};

/**
 * Clear the auth cookie (logout).
 */
export const clearTokenCookie = (res) => {
  res.cookie("token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    expires: new Date(0),
  });
};
