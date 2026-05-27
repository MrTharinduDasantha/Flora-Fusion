// ------------------------------------------------------------
// Coupons.
//
// Customer (auth):
//   POST /validate
//
// Admin:
//   GET    /
//   GET    /:id
//   POST   /
//   PUT    /:id
//   DELETE /:id
// ------------------------------------------------------------

import express from "express";

import {
  validateCoupon,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  listCoupons,
  getCouponById,
} from "../controllers/coupon.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

// Customer
router.post("/validate", authMiddleware, validateCoupon);

// Admin
router.get("/", authMiddleware, adminAuthMiddleware, listCoupons);
router.get("/:id", authMiddleware, adminAuthMiddleware, getCouponById);
router.post("/", authMiddleware, adminAuthMiddleware, createCoupon);
router.put("/:id", authMiddleware, adminAuthMiddleware, updateCoupon);
router.delete("/:id", authMiddleware, adminAuthMiddleware, deleteCoupon);

export default router;
