// ------------------------------------------------------------
// Produces a sha-256 hex digest of an image buffer. Used as the
// cache key for the AI Plant Identifier — if the same image is
// uploaded twice we serve the cached identification instead of
// burning another OpenAI call.
// ------------------------------------------------------------

import crypto from "crypto";

/**
 * @param {Buffer} buffer - The raw image bytes
 * @returns {string} 64-char hex sha-256 digest
 */
export const hashImage = (buffer) => {
  return crypto.createHash("sha256").update(buffer).digest("hex");
};
