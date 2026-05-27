// ------------------------------------------------------------
// AI Plant Identifier — auth + rate-limited (heavy OpenAI call).
// ------------------------------------------------------------

import express from "express";

import { identifyPlant } from "../controllers/plantIdentifier.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import aiRateLimit from "../middlewares/aiRateLimit.middleware.js";
import { uploadAIImage } from "../middlewares/upload.middleware.js";

const router = express.Router();

// 10 identifications per minute per user / IP
router.post(
  "/identify",
  authMiddleware,
  aiRateLimit(10, 60 * 1000, "Plant Identifier"),
  uploadAIImage,
  identifyPlant,
);

export default router;
