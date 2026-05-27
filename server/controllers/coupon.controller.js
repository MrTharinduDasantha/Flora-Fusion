// ------------------------------------------------------------
// Promotional codes.
//
// Public (auth required):
//   validateCoupon — POST /api/coupons/validate  body: { code, subtotal, categoryIds[] }
//
// Admin:
//   create, update, delete, list
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Coupon from "../models/coupon.model.js";
import Category from "../models/category.model.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ============================================================
// POST /api/coupons/validate  (auth)
// body: { code, subtotal, categoryIds? }
// Returns the calculated discount + a "valid: true" flag.
// ============================================================
export const validateCoupon = asyncHandler(async (req, res) => {
  const { code, subtotal, categoryIds = [] } = req.body;
  if (!code || subtotal === undefined) {
    return sendError(res, 400, "Code and subtotal are required.");
  }

  const coupon = await Coupon.findOne({
    code: code.toUpperCase().trim(),
    isActive: true,
  });

  if (!coupon) return sendError(res, 404, "Invalid coupon code.");

  if (coupon.expiresAt < new Date()) {
    return sendError(res, 400, "This coupon has expired.");
  }
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    return sendError(res, 400, "This coupon has reached its usage limit.");
  }
  if (Number(subtotal) < coupon.minPurchase) {
    return sendError(
      res,
      400,
      `Minimum purchase of $${coupon.minPurchase} required.`,
    );
  }
  if (coupon.categories.length > 0 && categoryIds.length > 0) {
    const ok = categoryIds.every((cid) =>
      coupon.categories.some((c) => c.toString() === cid.toString()),
    );
    if (!ok)
      return sendError(
        res,
        400,
        "Coupon not applicable to all items in your cart.",
      );
  }

  // Calculate discount
  let discount = 0;
  if (coupon.type === "percent") {
    discount = Number(((Number(subtotal) * coupon.value) / 100).toFixed(2));
    if (coupon.maxDiscount > 0)
      discount = Math.min(discount, coupon.maxDiscount);
  } else {
    discount = Math.min(coupon.value, Number(subtotal));
  }

  return sendSuccess(res, 200, "Coupon is valid.", {
    valid: true,
    code: coupon.code,
    type: coupon.type,
    value: coupon.value,
    discount,
  });
});

// ============================================================
// POST /api/coupons  (admin)
// ============================================================
export const createCoupon = asyncHandler(async (req, res) => {
  const {
    code,
    description,
    type,
    value,
    minPurchase = 0,
    maxDiscount = 0,
    categories = [],
    expiresAt,
    usageLimit = 0,
  } = req.body;

  if (!code || !type || value === undefined || !expiresAt) {
    return sendError(
      res,
      400,
      "Code, type, value, and expiresAt are required.",
    );
  }
  if (!["percent", "fixed"].includes(type)) {
    return sendError(res, 400, "Type must be 'percent' or 'fixed'.");
  }
  if (Number(value) <= 0)
    return sendError(res, 400, "Value must be greater than 0.");
  if (type === "percent" && Number(value) > 100) {
    return sendError(res, 400, "Percentage discount cannot exceed 100.");
  }

  const upperCode = code.toUpperCase().trim();
  if (await Coupon.findOne({ code: upperCode })) {
    return sendError(res, 409, "This coupon code already exists.");
  }

  // Validate category IDs if provided
  if (categories.length > 0) {
    const validCount = await Category.countDocuments({
      _id: { $in: categories },
    });
    if (validCount !== categories.length) {
      return sendError(res, 400, "One or more category IDs are invalid.");
    }
  }

  const coupon = await Coupon.create({
    code: upperCode,
    description: description || "",
    type,
    value: Number(value),
    minPurchase: Number(minPurchase),
    maxDiscount: Number(maxDiscount),
    categories,
    expiresAt: new Date(expiresAt),
    usageLimit: Number(usageLimit),
  });

  return sendSuccess(res, 201, "Coupon created.", { coupon });
});

// ============================================================
// PUT /api/coupons/:id  (admin)
// ============================================================
export const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) return sendError(res, 404, "Coupon not found.");

  const allowed = [
    "description",
    "type",
    "value",
    "minPurchase",
    "maxDiscount",
    "categories",
    "expiresAt",
    "usageLimit",
    "isActive",
  ];
  allowed.forEach((f) => {
    if (req.body[f] !== undefined) coupon[f] = req.body[f];
  });

  await coupon.save();
  return sendSuccess(res, 200, "Coupon updated.", { coupon });
});

// ============================================================
// DELETE /api/coupons/:id  (admin)
// ============================================================
export const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) return sendError(res, 404, "Coupon not found.");
  return sendSuccess(res, 200, "Coupon deleted.");
});

// ============================================================
// GET /api/coupons  (admin)
// ============================================================
export const listCoupons = asyncHandler(async (req, res) => {
  const coupons = await Coupon.find()
    .populate("categories", "name slug")
    .sort({ createdAt: -1 });
  return sendSuccess(res, 200, "Coupons fetched.", { coupons });
});

// ============================================================
// GET /api/coupons/:id  (admin)
// ============================================================
export const getCouponById = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id).populate(
    "categories",
    "name slug",
  );
  if (!coupon) return sendError(res, 404, "Coupon not found.");
  return sendSuccess(res, 200, "Coupon fetched.", { coupon });
});
