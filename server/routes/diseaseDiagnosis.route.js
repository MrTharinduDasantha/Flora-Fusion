// ------------------------------------------------------------
// AI Disease Diagnosis — auth + rate-limited (multimodal call).
// ------------------------------------------------------------

import express from "express";

import { diagnose } from "../controllers/diseaseDiagnosis.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import aiRateLimit from "../middlewares/aiRateLimit.middleware.js";
import { uploadAIImage } from "../middlewares/upload.middleware.js";

const router = express.Router();

// 10 diagnoses per minute per user
router.post(
  "/diagnose",
  authMiddleware,
  aiRateLimit(10, 60 * 1000, "Disease Diagnosis"),
  uploadAIImage,
  diagnose,
);

export default router;
