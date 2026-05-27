// ------------------------------------------------------------
// Reviews.
//
// Public:
//   GET /product/:productId  — approved reviews only
//
// Customer (auth):
//   POST   /                 — create (with optional photo)
//   PUT    /:id              — edit own (resets to pending)
//   DELETE /:id              — delete own (or admin)
//
// Admin:
//   GET    /admin
//   PATCH  /admin/:id/approve
//   PATCH  /admin/:id/reject
// ------------------------------------------------------------

import express from "express";

import {
  listForProduct,
  createReview,
  updateMyReview,
  deleteMyReview,
  adminListReviews,
  adminApprove,
  adminReject,
} from "../controllers/review.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";
import { uploadReviewPhoto } from "../middlewares/upload.middleware.js";

const router = express.Router();

// ----- Specific paths first -----
router.get("/admin", authMiddleware, adminAuthMiddleware, adminListReviews);
router.patch(
  "/admin/:id/approve",
  authMiddleware,
  adminAuthMiddleware,
  adminApprove,
);
router.patch(
  "/admin/:id/reject",
  authMiddleware,
  adminAuthMiddleware,
  adminReject,
);

// ----- Public -----
router.get("/product/:productId", listForProduct);

// ----- Customer -----
router.post("/", authMiddleware, uploadReviewPhoto, createReview);
router.put("/:id", authMiddleware, uploadReviewPhoto, updateMyReview);
router.delete("/:id", authMiddleware, deleteMyReview);

export default router;
