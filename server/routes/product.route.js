// ------------------------------------------------------------
// Products — public storefront listings + admin CRUD.
//
// NOTE: order matters — specific paths like /featured, /admin/all
// MUST come before the dynamic /:slug catch-all.
// ------------------------------------------------------------

import express from "express";

import {
  listProducts,
  getFeatured,
  getNewArrivals,
  searchAutocomplete,
  getProductBySlug,
  adminListProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  updateStock,
} from "../controllers/product.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";
import { uploadProductImages } from "../middlewares/upload.middleware.js";

const router = express.Router();

// ----- Specific paths (must come before /:slug) -----
router.get("/featured", getFeatured);
router.get("/new-arrivals", getNewArrivals);
router.get("/autocomplete", searchAutocomplete);

// ----- Admin -----
router.get(
  "/admin/all",
  authMiddleware,
  adminAuthMiddleware,
  adminListProducts,
);
router.post(
  "/",
  authMiddleware,
  adminAuthMiddleware,
  uploadProductImages,
  createProduct,
);
router.put(
  "/:id",
  authMiddleware,
  adminAuthMiddleware,
  uploadProductImages,
  updateProduct,
);
router.delete("/:id", authMiddleware, adminAuthMiddleware, deleteProduct);
router.patch("/:id/stock", authMiddleware, adminAuthMiddleware, updateStock);

// ----- Public storefront -----
router.get("/", listProducts);
router.get("/:slug", getProductBySlug);

export default router;
