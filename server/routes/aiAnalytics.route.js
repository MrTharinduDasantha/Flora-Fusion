// ------------------------------------------------------------
// AI Usage Analytics — admin only.
// ------------------------------------------------------------

import express from "express";

import {
  getOverview,
  getDaily,
} from "../controllers/aiAnalytics.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

router.use(authMiddleware, adminAuthMiddleware);

router.get("/overview", getOverview);
router.get("/daily", getDaily);

export default router;
