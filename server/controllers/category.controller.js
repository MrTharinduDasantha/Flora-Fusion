// ------------------------------------------------------------
// Plant categories — Indoor, Outdoor, Flowering, Succulents,
// Bonsai, Air Plants, Tropical, Herbs, etc.
//
// Public: list, get by slug
// Admin : create, update, delete
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Category from "../models/category.model.js";
import Product from "../models/product.model.js";
import { uploadImage, deleteImage } from "../utils/cloudinary.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// Slugify a string: "Air Plants" -> "air-plants"
const slugify = (str) =>
  str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

// ============================================================
// GET /api/categories
// Public — list active categories
// Query: ?includeInactive=1 (admin only — gated at the route level)
// ============================================================
export const listCategories = asyncHandler(async (req, res) => {
  const filter = req.query.includeInactive === "1" ? {} : { isActive: true };
  const categories = await Category.find(filter).sort({ name: 1 });
  return sendSuccess(res, 200, "Categories fetched.", { categories });
});

// ============================================================
// GET /api/categories/:slug
// ============================================================
export const getCategoryBySlug = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ slug: req.params.slug });
  if (!category) return sendError(res, 404, "Category not found.");
  return sendSuccess(res, 200, "Category fetched.", { category });
});

// ============================================================
// POST /api/categories  (admin)
// body: { name, description? } + multipart "image"
// ============================================================
export const createCategory = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  if (!name) return sendError(res, 400, "Name is required.");

  const slug = slugify(name);

  // Reject duplicates
  if (await Category.findOne({ slug })) {
    return sendError(res, 409, "A category with this name already exists.");
  }

  // Upload category image (optional)
  let image = { url: "", publicId: "" };
  if (req.file) {
    image = await uploadImage(req.file.buffer, "flora-fusion/categories");
  }

  const category = await Category.create({
    name,
    slug,
    description: description || "",
    image,
  });

  return sendSuccess(res, 201, "Category created.", { category });
});

// ============================================================
// PUT /api/categories/:id  (admin)
// ============================================================
export const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) return sendError(res, 404, "Category not found.");

  const { name, description, isActive } = req.body;

  if (name && name !== category.name) {
    const newSlug = slugify(name);

    // Make sure another category isn't already using the new slug
    const exists = await Category.findOne({
      slug: newSlug,
      _id: { $ne: category._id },
    });
    if (exists)
      return sendError(
        res,
        409,
        "Another category with this name already exists.",
      );

    category.name = name;
    category.slug = newSlug;
  }

  if (description !== undefined) category.description = description;
  if (isActive !== undefined) category.isActive = isActive;

  // Replace image if a new file was sent
  if (req.file) {
    if (category.image?.publicId) await deleteImage(category.image.publicId);
    category.image = await uploadImage(
      req.file.buffer,
      "flora-fusion/categories",
    );
  }

  await category.save();
  return sendSuccess(res, 200, "Category updated.", { category });
});

// ============================================================
// DELETE /api/categories/:id  (admin)
// Refuses to delete if products still reference this category.
// ============================================================
export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) return sendError(res, 404, "Category not found.");

  const inUse = await Product.exists({ category: category._id });
  if (inUse) {
    return sendError(
      res,
      400,
      "Cannot delete this category — there are products still assigned to it. Reassign or remove those products first.",
    );
  }

  // Clean up the Cloudinary image
  if (category.image?.publicId) await deleteImage(category.image.publicId);

  await category.deleteOne();
  return sendSuccess(res, 200, "Category deleted.");
});
