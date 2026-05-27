// ------------------------------------------------------------
// Stripe Checkout session creation + payment history.
//
// NOTE: the Stripe webhook (raw-body) lives in
// routes/stripeWebhook.route.js — kept separate so it can be
// mounted BEFORE express.json() in server.js.
// ------------------------------------------------------------

import express from "express";

import {
  createCheckoutSession,
  listMyPayments,
  adminListPayments,
} from "../controllers/payment.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

// Customer — start checkout
router.post("/checkout-session", authMiddleware, createCheckoutSession);

// Customer — payment history
router.get("/me", authMiddleware, listMyPayments);

// Admin — all payments
router.get("/admin", authMiddleware, adminAuthMiddleware, adminListPayments);

export default router;
