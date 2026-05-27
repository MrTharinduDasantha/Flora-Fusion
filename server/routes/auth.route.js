// ------------------------------------------------------------
// Public auth endpoints + a protected /me lookup.
// ------------------------------------------------------------

import express from "express";

import {
  register,
  login,
  adminLogin,
  logout,
  getMe,
  forgotPassword,
  verifyOtp,
  resetPassword,
} from "../controllers/auth.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import { uploadProfilePhoto } from "../middlewares/upload.middleware.js";

const router = express.Router();

// Public
router.post("/register", uploadProfilePhoto, register);
router.post("/login", login);
router.post("/admin-login", adminLogin);
router.post("/logout", logout);

// Forgot-password flow
router.post("/forgot-password", forgotPassword);
router.post("/verify-otp", verifyOtp);
router.post("/reset-password", resetPassword);

// Auth-protected
router.get("/me", authMiddleware, getMe);

export default router;
