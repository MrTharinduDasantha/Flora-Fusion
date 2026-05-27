// ------------------------------------------------------------
// Admin reports — revenue PDF + top products JSON.
// ------------------------------------------------------------

import express from "express";

import {
  downloadRevenuePdf,
  getTopProducts,
  getReportSummary,
} from "../controllers/report.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";

const router = express.Router();

router.use(authMiddleware, adminAuthMiddleware);

router.get("/revenue/pdf", downloadRevenuePdf);
router.get("/top-products", getTopProducts);
router.get("/summary", getReportSummary);

export default router;
