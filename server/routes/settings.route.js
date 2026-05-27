// ------------------------------------------------------------
// Public read of safe settings + admin read/update of everything.
// ------------------------------------------------------------

import express from "express";

import {
  getPublicSettings,
  getAdminSettings,
  updateSettings,
} from "../controllers/settings.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

// Public
router.get("/", getPublicSettings);

// Admin
router.get("/admin", authMiddleware, adminAuthMiddleware, getAdminSettings);
router.put("/", authMiddleware, adminAuthMiddleware, updateSettings);

export default router;
