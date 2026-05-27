// ------------------------------------------------------------
// Generates a custom human-readable order ID in the format
// FF-XXXXXX where X is an uppercase alphanumeric character.
// Used as a friendly reference (e.g. for emails and invoices).
// ------------------------------------------------------------

import crypto from "crypto";

const PREFIX = "FF";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid confusion
const LENGTH = 6;

/**
 * Generate one ID. The controller should still check the DB
 * for uniqueness and retry on the very rare chance of collision.
 */
export const generateOrderId = () => {
  let id = "";
  for (let i = 0; i < LENGTH; i++) {
    const idx = crypto.randomInt(0, ALPHABET.length);
    id += ALPHABET[idx];
  }
  return `${PREFIX}-${id}`;
};
