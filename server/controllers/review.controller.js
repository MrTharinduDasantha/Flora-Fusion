// ------------------------------------------------------------
// Product reviews — moderated workflow.
//
// Customer:
//   listForProduct   — public, returns only approved reviews
//   createReview     — submit (status: pending)
//   updateMyReview   — edit own (resets to pending)
//   deleteMyReview
//
// Admin:
//   adminListReviews
//   adminApprove
//   adminReject
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Review from "../models/review.model.js";
import Product from "../models/product.model.js";
import { uploadImage, deleteImage } from "../utils/cloudinary.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ----------------------------------------------------------------
// Internal helper: recompute averageRating + reviewCount on Product.
// Called whenever an approved review is added / removed / changed.
// ----------------------------------------------------------------
const recomputeProductRating = async (productId) => {
  const stats = await Review.aggregate([
    { $match: { product: productId, status: "approved" } },
    {
      $group: {
        _id: "$product",
        avg: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);

  await Product.findByIdAndUpdate(productId, {
    averageRating: stats[0]?.avg || 0,
    reviewCount: stats[0]?.count || 0,
  });
};

// ============================================================
// GET /api/reviews/product/:productId
// Public — only approved reviews
// ============================================================
export const listForProduct = asyncHandler(async (req, res) => {
  const reviews = await Review.find({
    product: req.params.productId,
    status: "approved",
  })
    .populate("user", "name profilePhoto")
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, "Reviews fetched.", { reviews });
});

// ============================================================
// POST /api/reviews  (auth)
// body: { product, rating, text } + optional multipart "photo"
// ============================================================
export const createReview = asyncHandler(async (req, res) => {
  const { product, rating, text } = req.body;

  if (!product || !rating || !text) {
    return sendError(res, 400, "Product, rating, and text are required.");
  }

  const ratingNum = Number(rating);
  if (ratingNum < 1 || ratingNum > 5) {
    return sendError(res, 400, "Rating must be between 1 and 5.");
  }

  // Make sure product exists
  const prodDoc = await Product.findById(product);
  if (!prodDoc) return sendError(res, 404, "Product not found.");

  // One review per user per product (enforced by unique compound index)
  const existing = await Review.findOne({ user: req.user._id, product });
  if (existing)
    return sendError(res, 409, "You have already reviewed this product.");

  // Optional review photo upload
  let photo = { url: "", publicId: "" };
  if (req.file) {
    photo = await uploadImage(req.file.buffer, "flora-fusion/reviews");
  }

  const review = await Review.create({
    user: req.user._id,
    product,
    rating: ratingNum,
    text,
    photo,
    status: "pending",
  });

  return sendSuccess(
    res,
    201,
    "Review submitted. It will appear after moderation.",
    {
      review,
    },
  );
});

// ============================================================
// PUT /api/reviews/:id  (auth — own only)
// ============================================================
export const updateMyReview = asyncHandler(async (req, res) => {
  const review = await Review.findOne({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!review) return sendError(res, 404, "Review not found.");

  const wasApproved = review.status === "approved";

  if (req.body.rating !== undefined) {
    const r = Number(req.body.rating);
    if (r < 1 || r > 5)
      return sendError(res, 400, "Rating must be between 1 and 5.");
    review.rating = r;
  }
  if (req.body.text !== undefined) review.text = req.body.text;

  // Photo replacement
  if (req.file) {
    if (review.photo?.publicId) await deleteImage(review.photo.publicId);
    review.photo = await uploadImage(req.file.buffer, "flora-fusion/reviews");
  }

  // Edited reviews go back to pending for re-moderation
  review.status = "pending";
  review.sentiment = { label: "", score: 0, summary: "" };
  await review.save();

  // If this review was previously approved, refresh product stats
  if (wasApproved) await recomputeProductRating(review.product);

  return sendSuccess(
    res,
    200,
    "Review updated. It will be re-reviewed by an admin.",
    {
      review,
    },
  );
});

// ============================================================
// DELETE /api/reviews/:id  (auth — own OR admin)
// ============================================================
export const deleteMyReview = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role !== "admin") filter.user = req.user._id;

  const review = await Review.findOne(filter);
  if (!review) return sendError(res, 404, "Review not found.");

  if (review.photo?.publicId) await deleteImage(review.photo.publicId);

  const productId = review.product;
  const wasApproved = review.status === "approved";

  await review.deleteOne();

  if (wasApproved) await recomputeProductRating(productId);

  return sendSuccess(res, 200, "Review deleted.");
});

// ============================================================
// GET /api/reviews/admin  (admin)
// Filters: ?status=pending|approved|rejected
// ============================================================
export const adminListReviews = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(100, Number(limit)));

  const [items, total] = await Promise.all([
    Review.find(filter)
      .populate("user", "name email profilePhoto")
      .populate("product", "name slug images")
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Review.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Reviews fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// ============================================================
// PATCH /api/reviews/admin/:id/approve
// ============================================================
export const adminApprove = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) return sendError(res, 404, "Review not found.");

  review.status = "approved";
  await review.save();

  // Refresh product stats
  await recomputeProductRating(review.product);

  return sendSuccess(res, 200, "Review approved.", { review });
});

// ============================================================
// PATCH /api/reviews/admin/:id/reject
// ============================================================
export const adminReject = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) return sendError(res, 404, "Review not found.");

  const wasApproved = review.status === "approved";
  review.status = "rejected";
  await review.save();

  if (wasApproved) await recomputeProductRating(review.product);

  return sendSuccess(res, 200, "Review rejected.", { review });
});
