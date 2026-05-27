// ------------------------------------------------------------
// AI Description Generator + Review Sentiment — admin only.
// ------------------------------------------------------------

import express from "express";

import {
  generateDescription,
  summariseReviewSentiment,
} from "../controllers/descriptionGenerator.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";
import aiRateLimit from "../middlewares/aiRateLimit.middleware.js";

const router = express.Router();

router.use(authMiddleware, adminAuthMiddleware);

// 30 generations per minute — admin tool, used sparingly anyway
router.post(
  "/generate",
  aiRateLimit(30, 60 * 1000, "Description Generator"),
  generateDescription,
);

router.post(
  "/review-sentiment/:productId",
  aiRateLimit(20, 60 * 1000, "Review Sentiment"),
  summariseReviewSentiment,
);

export default router;
