// ------------------------------------------------------------
// Handles:
//   - Customer registration (with profile photo upload)
//   - Customer login / logout
//   - Admin login (credentials read from .env, seeded into DB on first login)
//   - Forgot password (OTP email → verify → reset)
//   - "Get current user" (used by the frontend on app load)
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import User from "../models/user.model.js";
import Otp from "../models/otp.model.js";
import Wishlist from "../models/wishlist.model.js";
import MyGarden from "../models/myGarden.model.js";

import { hashPassword, comparePassword } from "../utils/password.util.js";
import {
  generateToken,
  setTokenCookie,
  clearTokenCookie,
} from "../utils/token.util.js";
import { uploadImage, deleteImage } from "../utils/cloudinary.util.js";
import {
  generateOTP,
  hashOTP,
  verifyOTP,
  getOTPExpiry,
} from "../utils/otp.util.js";
import { sendOtpEmail } from "../utils/email.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ============================================================
// POST /api/auth/register
// Public — body: { name, email, password } + multipart profilePhoto
// ============================================================
export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  // Basic validation
  if (!name || !email || !password) {
    return sendError(res, 400, "Name, email, and password are required.");
  }
  if (password.length < 6) {
    return sendError(res, 400, "Password must be at least 6 characters long.");
  }

  // Check for duplicate email
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return sendError(res, 409, "An account with this email already exists.");
  }

  // Optional profile photo upload → Cloudinary
  let profilePhoto = { url: "", publicId: "" };
  if (req.file) {
    profilePhoto = await uploadImage(req.file.buffer, "flora-fusion/users");
  }

  // Hash the password and create the user
  const hashed = await hashPassword(password);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password: hashed,
    profilePhoto,
    role: "customer",
  });

  // Eagerly create their wishlist + garden documents so we never have to upsert later
  await Promise.all([
    Wishlist.create({ user: user._id, products: [] }),
    MyGarden.create({ user: user._id, plants: [] }),
  ]);

  // Sign JWT and put it in an HTTP-only cookie
  const token = generateToken({ id: user._id, role: user.role });
  setTokenCookie(res, token);

  // Strip password before returning
  const { password: _pw, ...safeUser } = user.toObject();

  return sendSuccess(res, 201, "Account created successfully.", {
    user: safeUser,
  });
});

// ============================================================
// POST /api/auth/login
// Public — body: { email, password }
// ============================================================
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return sendError(res, 400, "Email and password are required.");
  }

  // The password field has select:false in the schema — explicitly request it here
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    "+password",
  );
  if (!user) {
    return sendError(res, 401, "Invalid email or password.");
  }

  // Reject deactivated accounts
  if (!user.isActive) {
    return sendError(
      res,
      403,
      "Your account has been deactivated. Please contact support.",
    );
  }

  // Reject admin accounts from the customer login route
  if (user.role === "admin") {
    return sendError(res, 403, "Please use the admin login.");
  }

  const ok = await comparePassword(password, user.password);
  if (!ok) {
    return sendError(res, 401, "Invalid email or password.");
  }

  const token = generateToken({ id: user._id, role: user.role });
  setTokenCookie(res, token);

  const { password: _pw, ...safeUser } = user.toObject();
  return sendSuccess(res, 200, "Logged in successfully.", { user: safeUser });
});

// ============================================================
// POST /api/auth/admin-login
// Public — body: { email, password }
// Credentials are checked against the .env file. On first successful
// admin login, a corresponding admin user is upserted into the DB.
// ============================================================
export const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return sendError(res, 400, "Email and password are required.");
  }

  // Compare against .env credentials
  if (
    email.toLowerCase() !== (process.env.ADMIN_EMAIL || "").toLowerCase() ||
    password !== process.env.ADMIN_PASSWORD
  ) {
    return sendError(res, 401, "Invalid admin credentials.");
  }

  // Find or create the admin user document in the DB
  let admin = await User.findOne({ email: email.toLowerCase(), role: "admin" });
  if (!admin) {
    const hashed = await hashPassword(password);
    admin = await User.create({
      name: "Administrator",
      email: email.toLowerCase(),
      password: hashed,
      role: "admin",
    });
  }

  const token = generateToken({ id: admin._id, role: admin.role });
  setTokenCookie(res, token);

  const { password: _pw, ...safeUser } = admin.toObject();
  return sendSuccess(res, 200, "Admin logged in successfully.", {
    user: safeUser,
  });
});

// ============================================================
// POST /api/auth/logout
// Public — clears the auth cookie
// ============================================================
export const logout = asyncHandler(async (req, res) => {
  clearTokenCookie(res);
  return sendSuccess(res, 200, "Logged out successfully.");
});

// ============================================================
// GET /api/auth/me
// Auth — returns the logged-in user (from req.user set by middleware)
// ============================================================
export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, "Current user.", { user: req.user });
});

// ============================================================
// POST /api/auth/forgot-password
// Public — body: { email }
// Generates a 6-digit OTP, emails it, stores its hash with a TTL.
// ============================================================
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) return sendError(res, 400, "Email is required.");

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    return sendError(res, 404, "No account found with that email.");
  }

  // Remove any prior OTPs for this email
  await Otp.deleteMany({ email: email.toLowerCase() });

  // Generate, hash, persist
  const otp = generateOTP();
  const hashed = await hashOTP(otp);
  await Otp.create({
    email: email.toLowerCase(),
    otp: hashed,
    expiresAt: getOTPExpiry(10), // 10 minutes
  });

  // Send the plain OTP to the user's email
  await sendOtpEmail(user.email, otp, user.name);

  return sendSuccess(res, 200, "OTP sent to your email.");
});

// ============================================================
// POST /api/auth/verify-otp
// Public — body: { email, otp }
// Confirms the OTP matches; does NOT mutate anything yet.
// ============================================================
export const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return sendError(res, 400, "Email and OTP are required.");

  const record = await Otp.findOne({ email: email.toLowerCase() });
  if (!record)
    return sendError(res, 400, "OTP expired or not found. Request a new one.");

  const ok = await verifyOTP(otp, record.otp);
  if (!ok) return sendError(res, 400, "Invalid OTP.");

  return sendSuccess(
    res,
    200,
    "OTP verified. You may now reset your password.",
  );
});

// ============================================================
// POST /api/auth/reset-password
// Public — body: { email, otp, newPassword }
// Re-verifies the OTP one final time then updates the password.
// ============================================================
export const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return sendError(res, 400, "Email, OTP, and new password are required.");
  }
  if (newPassword.length < 6) {
    return sendError(res, 400, "Password must be at least 6 characters long.");
  }

  const record = await Otp.findOne({ email: email.toLowerCase() });
  if (!record)
    return sendError(res, 400, "OTP expired or not found. Request a new one.");

  const ok = await verifyOTP(otp, record.otp);
  if (!ok) return sendError(res, 400, "Invalid OTP.");

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return sendError(res, 404, "No account found with that email.");

  user.password = await hashPassword(newPassword);
  await user.save();

  // Burn the OTP — single-use
  await Otp.deleteMany({ email: email.toLowerCase() });

  return sendSuccess(
    res,
    200,
    "Password reset successfully. You can now log in.",
  );
});
