// ------------------------------------------------------------
// Categories — public read, admin write.
// ------------------------------------------------------------

import express from "express";

import {
  listCategories,
  getCategoryBySlug,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../controllers/category.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import adminAuthMiddleware from "../middlewares/adminAuth.middleware.js";
import { uploadCategoryImage } from "../middlewares/upload.middleware.js";

const router = express.Router();

// Public
router.get("/", listCategories);
router.get("/:slug", getCategoryBySlug);

// Admin
router.post(
  "/",
  authMiddleware,
  adminAuthMiddleware,
  uploadCategoryImage,
  createCategory,
);
router.put(
  "/:id",
  authMiddleware,
  adminAuthMiddleware,
  uploadCategoryImage,
  updateCategory,
);
router.delete("/:id", authMiddleware, adminAuthMiddleware, deleteCategory);

export default router;
