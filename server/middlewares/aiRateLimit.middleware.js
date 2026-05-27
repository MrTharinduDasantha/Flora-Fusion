// ------------------------------------------------------------
// Lightweight in-memory rate limiter for AI endpoints.
// Prevents users from hammering the OpenAI API and racking up
// unexpected costs. Limits are configurable per feature.
//
// NOTE: For multi-instance / production deployments, swap this
// with a Redis-backed limiter.
// ------------------------------------------------------------

import { sendError } from "../utils/response.util.js";

// Map: key -> { count, resetAt }
const buckets = new Map();

/**
 * Returns an Express middleware that limits a client to
 * `max` requests per `windowMs` milliseconds.
 *
 * @param {number} max       Max requests in the window
 * @param {number} windowMs  Time window in milliseconds
 * @param {string} featureName Human-readable feature name for the error message
 */
const aiRateLimit = (
  max = 10,
  windowMs = 60 * 1000,
  featureName = "this AI feature",
) => {
  return (req, res, next) => {
    // Identify the caller — prefer authenticated user id, fall back to IP
    const key =
      (req.user && req.user._id ? `user:${req.user._id}` : null) ||
      `ip:${req.ip}`;

    const now = Date.now();
    const bucket = buckets.get(key);

    // First request in the window OR window expired -> reset
    if (!bucket || now > bucket.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    // Within the window
    if (bucket.count >= max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      return sendError(
        res,
        429,
        `Too many requests for ${featureName}. Please try again in ${retryAfter} second(s).`,
      );
    }

    bucket.count += 1;
    next();
  };
};

// Periodically clean up expired buckets to prevent memory leak
setInterval(
  () => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (now > bucket.resetAt) buckets.delete(key);
    }
  },
  5 * 60 * 1000,
); // every 5 minutes

export default aiRateLimit;
