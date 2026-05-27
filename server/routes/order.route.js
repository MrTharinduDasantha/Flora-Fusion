// ------------------------------------------------------------
// Orders.
//
// Customer:
//   GET    /me              — paginated own orders
//   GET    /me/:id          — own order detail
//   PATCH  /me/:id/cancel   — cancel own order
//   GET    /:id/invoice     — download invoice PDF (own OR admin)
//
// Admin:
//   GET    /admin/all
//   GET    /admin/:id
//   PATCH  /admin/:id/status
// ------------------------------------------------------------

import express from "express";

import {
  listMyOrders,
  getMyOrderById,
  cancelOrder,
  downloadInvoice,
  adminListOrders,
  adminGetOrder,
  adminUpdateStatus,
} from "../controllers/order.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

// Customer (auth)
router.get("/me", authMiddleware, listMyOrders);
router.get("/me/:id", authMiddleware, getMyOrderById);
router.patch("/me/:id/cancel", authMiddleware, cancelOrder);

// Invoice — accessible by the order owner OR an admin (logic is in the controller)
router.get("/:id/invoice", authMiddleware, downloadInvoice);

// Admin
router.get("/admin/all", authMiddleware, adminAuthMiddleware, adminListOrders);
router.get("/admin/:id", authMiddleware, adminAuthMiddleware, adminGetOrder);
router.patch(
  "/admin/:id/status",
  authMiddleware,
  adminAuthMiddleware,
  adminUpdateStatus,
);

export default router;
