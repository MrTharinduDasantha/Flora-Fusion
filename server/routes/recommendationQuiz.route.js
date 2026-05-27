// ------------------------------------------------------------
// AI Recommendation Quiz — auth + rate-limited.
// ------------------------------------------------------------

import express from "express";

import { recommend } from "../controllers/recommendationQuiz.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import aiRateLimit from "../middlewares/aiRateLimit.middleware.js";

const router = express.Router();

// 5 quiz submissions per minute
router.post(
  "/recommend",
  authMiddleware,
  aiRateLimit(5, 60 * 1000, "Recommendation Quiz"),
  recommend,
);

export default router;
