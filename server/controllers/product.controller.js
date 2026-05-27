// ------------------------------------------------------------
// Plants CRUD + storefront listing.
//
// Public:
//   listProducts      — filtered/paginated catalogue
//   getProductBySlug  — single product page
//   getFeatured       — homepage row
//   getNewArrivals    — homepage row
//   searchAutocomplete — type-ahead search
//
// Admin:
//   adminListProducts — includes inactive products
//   createProduct
//   updateProduct
//   deleteProduct
//   updateStock       — quick inline stock edit from the table
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";
import mongoose from "mongoose";

import Product from "../models/product.model.js";
import Category from "../models/category.model.js";
import {
  uploadMultipleImages,
  deleteImage,
  uploadImage,
} from "../utils/cloudinary.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

const slugify = (str) =>
  str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

// Parse a JSON string field that arrived from a multipart form
// (multer doesn't auto-parse JSON for non-file fields)
const safeJSON = (value, fallback = null) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

// ============================================================
// GET /api/products
// Public — filters, sort, pagination
// ============================================================
export const listProducts = asyncHandler(async (req, res) => {
  const {
    category,
    light,
    careLevel,
    petFriendly,
    minPrice,
    maxPrice,
    search,
    sort = "newest",
    page = 1,
    limit = 12,
  } = req.query;

  const filter = { isActive: true };

  // Category — can be a slug or an ObjectId
  if (category) {
    if (mongoose.isValidObjectId(category)) {
      filter.category = category;
    } else {
      const cat = await Category.findOne({ slug: category });
      if (cat) filter.category = cat._id;
      else filter.category = null; // no results
    }
  }

  if (light) filter["attributes.lightRequirement"] = light;
  if (careLevel) filter.careLevel = careLevel;
  if (petFriendly === "true") filter["attributes.petFriendly"] = true;

  // Price filter applies to ANY of the variants in the variant array
  if (minPrice || maxPrice) {
    filter["variants.price"] = {};
    if (minPrice) filter["variants.price"].$gte = Number(minPrice);
    if (maxPrice) filter["variants.price"].$lte = Number(maxPrice);
  }

  // Full-text search (uses the text index defined on the schema)
  if (search) {
    filter.$text = { $search: search };
  }

  // Sort
  const sortMap = {
    newest: { createdAt: -1 },
    "price-asc": { "variants.price": 1 },
    "price-desc": { "variants.price": -1 },
    popular: { reviewCount: -1, averageRating: -1 },
    rating: { averageRating: -1 },
  };
  const sortObj = sortMap[sort] || { createdAt: -1 };

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(50, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .populate("category", "name slug")
      .sort(sortObj)
      .skip(skip)
      .limit(limitNum),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Products fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// ============================================================
// GET /api/products/featured
// ============================================================
export const getFeatured = asyncHandler(async (req, res) => {
  const items = await Product.find({ isActive: true, isFeatured: true })
    .populate("category", "name slug")
    .limit(8);
  return sendSuccess(res, 200, "Featured products.", { items });
});

// ============================================================
// GET /api/products/new-arrivals
// ============================================================
export const getNewArrivals = asyncHandler(async (req, res) => {
  const items = await Product.find({ isActive: true, isNewArrival: true })
    .populate("category", "name slug")
    .sort({ createdAt: -1 })
    .limit(8);
  return sendSuccess(res, 200, "New arrivals.", { items });
});

// ============================================================
// GET /api/products/autocomplete?q=mon
// Lightweight type-ahead search
// ============================================================
export const searchAutocomplete = asyncHandler(async (req, res) => {
  const q = (req.query.q || "").trim();
  if (q.length < 2)
    return sendSuccess(res, 200, "Query too short.", { items: [] });

  const regex = new RegExp(q, "i");
  const items = await Product.find({
    isActive: true,
    $or: [{ name: regex }, { scientificName: regex }],
  })
    .select("name scientificName slug images variants")
    .limit(7);

  return sendSuccess(res, 200, "Autocomplete results.", { items });
});

// ============================================================
// GET /api/products/:slug
// ============================================================
export const getProductBySlug = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ slug: req.params.slug }).populate(
    "category",
    "name slug",
  );
  if (!product) return sendError(res, 404, "Product not found.");
  return sendSuccess(res, 200, "Product fetched.", { product });
});

// ============================================================
// GET /api/products/admin/all  (admin)
// Lists ALL products including inactive ones, with search + pagination.
// ============================================================
export const adminListProducts = asyncHandler(async (req, res) => {
  const { search, page = 1, limit = 20, status } = req.query;
  const filter = {};

  if (search) {
    const regex = new RegExp(search, "i");
    filter.$or = [{ name: regex }, { scientificName: regex }];
  }
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;
  if (status === "lowstock") filter["variants.stock"] = { $lte: 5 };

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(100, Number(limit)));

  const [items, total] = await Promise.all([
    Product.find(filter)
      .populate("category", "name slug")
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Products fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// ============================================================
// POST /api/products  (admin)
// Multipart fields:
//   name, scientificName, description, category, careLevel,
//   discount, isFeatured, isNewArrival
//   variants  (JSON string)
//   attributes (JSON string)
//   tags (JSON string of array)
//   + files: "images" (1..6)
// ============================================================
export const createProduct = asyncHandler(async (req, res) => {
  const {
    name,
    scientificName = "",
    description = "",
    category,
    careLevel = "Easy",
    discount = 0,
    isFeatured = false,
    isNewArrival = false,
  } = req.body;

  if (!name || !category) {
    return sendError(res, 400, "Name and category are required.");
  }

  const variants = safeJSON(req.body.variants, []);
  if (!Array.isArray(variants) || variants.length === 0) {
    return sendError(
      res,
      400,
      "At least one variant (size + price + stock) is required.",
    );
  }

  const attributes = safeJSON(req.body.attributes, {});
  const tags = safeJSON(req.body.tags, []);

  // Make sure the category exists
  const catDoc = await Category.findById(category);
  if (!catDoc) return sendError(res, 400, "Invalid category.");

  // Generate a unique slug
  let slug = slugify(name);
  let suffix = 1;
  while (await Product.findOne({ slug })) {
    slug = `${slugify(name)}-${suffix++}`;
  }

  // Upload images to Cloudinary
  let images = [];
  if (req.files && req.files.length > 0) {
    images = await uploadMultipleImages(req.files, "flora-fusion/products");
  }

  const product = await Product.create({
    name,
    scientificName,
    slug,
    description,
    category: catDoc._id,
    images,
    variants,
    discount: Number(discount),
    attributes,
    careLevel,
    tags,
    isFeatured: isFeatured === "true" || isFeatured === true,
    isNewArrival: isNewArrival === "true" || isNewArrival === true,
  });

  return sendSuccess(res, 201, "Product created.", { product });
});

// ============================================================
// PUT /api/products/:id  (admin)
// ============================================================
export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return sendError(res, 404, "Product not found.");

  const fields = [
    "name",
    "scientificName",
    "description",
    "careLevel",
    "discount",
    "isFeatured",
    "isNewArrival",
    "isActive",
  ];
  fields.forEach((f) => {
    if (req.body[f] !== undefined) {
      // Cast booleans / numbers properly
      if (f === "discount") product[f] = Number(req.body[f]);
      else if (["isFeatured", "isNewArrival", "isActive"].includes(f))
        product[f] = req.body[f] === "true" || req.body[f] === true;
      else product[f] = req.body[f];
    }
  });

  // Category change
  if (req.body.category) {
    const cat = await Category.findById(req.body.category);
    if (!cat) return sendError(res, 400, "Invalid category.");
    product.category = cat._id;
  }

  // Slug regenerate on name change
  if (req.body.name && req.body.name !== product.name) {
    let slug = slugify(req.body.name);
    let suffix = 1;
    while (await Product.findOne({ slug, _id: { $ne: product._id } })) {
      slug = `${slugify(req.body.name)}-${suffix++}`;
    }
    product.slug = slug;
  }

  // Variants / attributes / tags arrive as JSON strings from multipart
  if (req.body.variants !== undefined) {
    const v = safeJSON(req.body.variants, null);
    if (!Array.isArray(v) || v.length === 0) {
      return sendError(res, 400, "Variants must be a non-empty array.");
    }
    product.variants = v;
  }
  if (req.body.attributes !== undefined) {
    product.attributes = safeJSON(req.body.attributes, product.attributes);
  }
  if (req.body.tags !== undefined) {
    product.tags = safeJSON(req.body.tags, product.tags);
  }

  // Image management
  // - "removedImages": JSON array of publicIds to delete
  // - new uploaded files in req.files are appended
  if (req.body.removedImages) {
    const removed = safeJSON(req.body.removedImages, []);
    if (Array.isArray(removed) && removed.length) {
      // Remove from Cloudinary
      await Promise.all(removed.map((pid) => deleteImage(pid)));
      product.images = product.images.filter(
        (img) => !removed.includes(img.publicId),
      );
    }
  }

  if (req.files && req.files.length > 0) {
    const newImages = await uploadMultipleImages(
      req.files,
      "flora-fusion/products",
    );
    product.images.push(...newImages);
  }

  await product.save();
  return sendSuccess(res, 200, "Product updated.", { product });
});

// ============================================================
// DELETE /api/products/:id  (admin)
// ============================================================
export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return sendError(res, 404, "Product not found.");

  // Clean up Cloudinary images
  if (product.images.length > 0) {
    await Promise.all(product.images.map((img) => deleteImage(img.publicId)));
  }

  await product.deleteOne();
  return sendSuccess(res, 200, "Product deleted.");
});

// ============================================================
// PATCH /api/products/:id/stock  (admin)
// body: { variantId, stock }
// Inline stock edit from the admin product table.
// ============================================================
export const updateStock = asyncHandler(async (req, res) => {
  const { variantId, stock } = req.body;
  if (variantId === undefined || stock === undefined) {
    return sendError(res, 400, "variantId and stock are required.");
  }
  if (Number(stock) < 0)
    return sendError(res, 400, "Stock cannot be negative.");

  const product = await Product.findById(req.params.id);
  if (!product) return sendError(res, 404, "Product not found.");

  const variant = product.variants.id(variantId);
  if (!variant) return sendError(res, 404, "Variant not found.");

  variant.stock = Number(stock);
  await product.save();

  return sendSuccess(res, 200, "Stock updated.", { product });
});
