// ------------------------------------------------------------
// Thin wrappers around bcrypt for password hashing and
// comparison. The salt rounds are kept in one place so we can
// adjust the security/CPU tradeoff easily.
// ------------------------------------------------------------

import bcrypt from "bcrypt";

const SALT_ROUNDS = 10;

/**
 * Hashes a plaintext password.
 * @param {string} plain
 * @returns {Promise<string>} The bcrypt hash
 */
export const hashPassword = async (plain) => {
  return bcrypt.hash(plain, SALT_ROUNDS);
};

/**
 * Compares a plaintext password against a hashed one.
 * @param {string} plain
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
export const comparePassword = async (plain, hash) => {
  return bcrypt.compare(plain, hash);
};
