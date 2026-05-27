// ------------------------------------------------------------
// Generates a 6-digit numeric OTP for the forgot-password flow.
// Uses crypto.randomInt for cryptographically-secure randomness.
// ------------------------------------------------------------

import crypto from "crypto";
import bcrypt from "bcrypt";

/**
 * Generate a random 6-digit OTP as a string (e.g. "048291").
 */
export const generateOTP = () => {
  // randomInt(0, 1_000_000) -> 0 to 999,999. padStart guarantees 6 digits.
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
};

/**
 * Hash an OTP before saving it in the database.
 * We never store OTPs in plaintext.
 */
export const hashOTP = async (otp) => {
  return bcrypt.hash(otp, 8);
};

/**
 * Compare a plain OTP against its stored hash.
 */
export const verifyOTP = async (plain, hash) => {
  return bcrypt.compare(plain, hash);
};

/**
 * Returns the expiry Date for a new OTP — default 10 minutes from now.
 */
export const getOTPExpiry = (minutes = 10) => {
  return new Date(Date.now() + minutes * 60 * 1000);
};
