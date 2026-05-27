// ------------------------------------------------------------
// One wishlist per user. Operations:
//   getMyWishlist      — populated list
//   addToWishlist      — idempotent ($addToSet)
//   removeFromWishlist — pulls one product
//   clearWishlist      — empties it
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Wishlist from "../models/wishlist.model.js";
import Product from "../models/product.model.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// Internal helper: get-or-create the wishlist for the current user.
// Most accounts will have one already (created at registration),
// but admin users / older accounts may not.
const ensureWishlist = async (userId) => {
  let wl = await Wishlist.findOne({ user: userId });
  if (!wl) wl = await Wishlist.create({ user: userId, products: [] });
  return wl;
};

// ============================================================
// GET /api/wishlist
// ============================================================
export const getMyWishlist = asyncHandler(async (req, res) => {
  const wl = await Wishlist.findOne({ user: req.user._id }).populate({
    path: "products",
    populate: { path: "category", select: "name slug" },
  });

  return sendSuccess(res, 200, "Wishlist fetched.", {
    wishlist: wl || { user: req.user._id, products: [] },
  });
});

// ============================================================
// POST /api/wishlist/:productId
// ============================================================
export const addToWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  const product = await Product.findById(productId);
  if (!product) return sendError(res, 404, "Product not found.");

  const wl = await ensureWishlist(req.user._id);

  // $addToSet avoids duplicates
  await Wishlist.updateOne(
    { _id: wl._id },
    { $addToSet: { products: productId } },
  );

  const updated = await Wishlist.findById(wl._id).populate({
    path: "products",
    populate: { path: "category", select: "name slug" },
  });

  return sendSuccess(res, 200, "Added to wishlist.", { wishlist: updated });
});

// ============================================================
// DELETE /api/wishlist/:productId
// ============================================================
export const removeFromWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const wl = await ensureWishlist(req.user._id);

  await Wishlist.updateOne({ _id: wl._id }, { $pull: { products: productId } });

  const updated = await Wishlist.findById(wl._id).populate({
    path: "products",
    populate: { path: "category", select: "name slug" },
  });

  return sendSuccess(res, 200, "Removed from wishlist.", { wishlist: updated });
});

// ============================================================
// DELETE /api/wishlist
// ============================================================
export const clearWishlist = asyncHandler(async (req, res) => {
  const wl = await ensureWishlist(req.user._id);
  wl.products = [];
  await wl.save();
  return sendSuccess(res, 200, "Wishlist cleared.", { wishlist: wl });
});
