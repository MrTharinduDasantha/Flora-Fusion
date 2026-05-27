// ------------------------------------------------------------
// Dashboard + customer management — admin only.
// ------------------------------------------------------------

import express from "express";

import {
  getDashboardStats,
  getSalesChart,
  getOrderStatusDistribution,
  getLowStockAlerts,
  listCustomers,
  getCustomerDetail,
  setCustomerActive,
} from "../controllers/admin.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

// Every route here requires admin auth
router.use(authMiddleware, adminAuthMiddleware);

// Dashboard
router.get("/dashboard/stats", getDashboardStats);
router.get("/dashboard/sales-chart", getSalesChart);
router.get("/dashboard/order-status", getOrderStatusDistribution);
router.get("/dashboard/low-stock", getLowStockAlerts);

// Customer management
router.get("/customers", listCustomers);
router.get("/customers/:id", getCustomerDetail);
router.patch("/customers/:id/active", setCustomerActive);

export default router;
