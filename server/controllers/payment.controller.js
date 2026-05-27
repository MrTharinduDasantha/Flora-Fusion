// ------------------------------------------------------------
// Checkout / payment endpoints.
//
// Flow:
//   1. Client POSTs cart items + shipping address + (optional) coupon
//      to /api/payments/checkout-session
//   2. Server validates stock, prices, coupon → builds a price breakdown
//   3. Server creates an Order document in "Pending" status
//   4. Server creates a Stripe Checkout session referencing the order
//   5. Server returns { url } — frontend redirects the user to it
//   6. After payment, stripeWebhook.controller flips the order to
//      "Confirmed" / "Paid" and decrements stock.
//
// Also exposes:
//   listMyPayments / adminListPayments
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import stripe from "../configs/stripe.config.js";
import Order from "../models/order.model.js";
import Product from "../models/product.model.js";
import Coupon from "../models/coupon.model.js";
import Settings from "../models/settings.model.js";
import Payment from "../models/payment.model.js";

import { generateOrderId } from "../utils/orderId.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ----- Internal: compute the discounted price for a variant -----
const effectivePrice = (variantPrice, discountPct) => {
  if (!discountPct || discountPct <= 0) return variantPrice;
  return Number((variantPrice * (1 - discountPct / 100)).toFixed(2));
};

// ============================================================
// POST /api/payments/checkout-session  (auth)
// body:
// {
//   items: [ { productId, variantSize, quantity } ],
//   shippingAddress: { ...full address... },
//   couponCode?: "WELCOME10"
// }
// returns: { url, orderId }
// ============================================================
export const createCheckoutSession = asyncHandler(async (req, res) => {
  const { items, shippingAddress, couponCode } = req.body;

  // ----- Input validation -----
  if (!Array.isArray(items) || items.length === 0) {
    return sendError(res, 400, "Cart is empty.");
  }
  if (
    !shippingAddress ||
    !shippingAddress.fullName ||
    !shippingAddress.addressLine1
  ) {
    return sendError(res, 400, "Shipping address is required.");
  }

  // ----- Load all referenced products in a single query -----
  const productIds = [...new Set(items.map((i) => i.productId))];
  const products = await Product.find({
    _id: { $in: productIds },
    isActive: true,
  });

  // Build a quick lookup map
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  // ----- Build snapshot line items + stock check -----
  const orderItems = [];
  let subtotal = 0;

  for (const it of items) {
    const product = productMap.get(it.productId);
    if (!product) {
      return sendError(
        res,
        400,
        `One of the selected products is no longer available.`,
      );
    }

    const variant = product.variants.find((v) => v.size === it.variantSize);
    if (!variant) {
      return sendError(
        res,
        400,
        `Selected size "${it.variantSize}" is not available for ${product.name}.`,
      );
    }

    const qty = Math.max(1, Number(it.quantity || 1));
    if (variant.stock < qty) {
      return sendError(
        res,
        400,
        `Insufficient stock for ${product.name} (${variant.size}). Only ${variant.stock} left.`,
      );
    }

    const unitPrice = effectivePrice(variant.price, product.discount);
    const lineTotal = Number((unitPrice * qty).toFixed(2));

    orderItems.push({
      product: product._id,
      name: product.name,
      scientificName: product.scientificName,
      image: product.images[0]?.url || "",
      variantSize: variant.size,
      unitPrice,
      quantity: qty,
      lineTotal,
    });

    subtotal += lineTotal;
  }
  subtotal = Number(subtotal.toFixed(2));

  // ----- Coupon (optional) -----
  let discount = 0;
  let couponSnapshot = { code: "", type: "", value: 0 };

  if (couponCode) {
    const code = couponCode.toUpperCase().trim();
    const coupon = await Coupon.findOne({ code, isActive: true });

    if (!coupon) return sendError(res, 400, "Invalid coupon code.");
    if (coupon.expiresAt < new Date())
      return sendError(res, 400, "This coupon has expired.");
    if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
      return sendError(res, 400, "This coupon has reached its usage limit.");
    }
    if (subtotal < coupon.minPurchase) {
      return sendError(
        res,
        400,
        `Minimum purchase of $${coupon.minPurchase} required for this coupon.`,
      );
    }

    // If coupon is scoped to certain categories, all cart items must belong to one of them
    if (coupon.categories && coupon.categories.length > 0) {
      const ok = orderItems.every((oi) => {
        const p = productMap.get(oi.product.toString());
        return coupon.categories.some(
          (c) => c.toString() === p.category.toString(),
        );
      });
      if (!ok) {
        return sendError(
          res,
          400,
          "This coupon is not applicable to all items in your cart.",
        );
      }
    }

    // Apply
    if (coupon.type === "percent") {
      discount = Number(((subtotal * coupon.value) / 100).toFixed(2));
      if (coupon.maxDiscount > 0)
        discount = Math.min(discount, coupon.maxDiscount);
    } else {
      discount = Math.min(coupon.value, subtotal);
    }

    couponSnapshot = {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
    };
  }

  // ----- Shipping + tax from settings -----
  const settings = (await Settings.findOne()) || {};
  const shippingFee =
    subtotal - discount >= (settings.shipping?.freeShippingThreshold || 0)
      ? 0
      : settings.shipping?.defaultRate || 0;
  const tax = Number(
    (((subtotal - discount) * (settings.taxRate || 0)) / 100).toFixed(2),
  );
  const total = Number((subtotal - discount + shippingFee + tax).toFixed(2));

  // ----- Create the Pending order -----
  // Generate a unique order ID (with one retry just in case)
  let orderId = generateOrderId();
  if (await Order.findOne({ orderId })) orderId = generateOrderId();

  const order = await Order.create({
    orderId,
    user: req.user._id,
    items: orderItems,
    shippingAddress,
    subtotal,
    discount,
    shippingFee,
    tax,
    total,
    coupon: couponSnapshot,
    status: "Pending",
    statusHistory: [
      { status: "Pending", note: "Awaiting payment.", changedAt: new Date() },
    ],
    paymentStatus: "Pending",
  });

  // ----- Build Stripe line_items -----
  const lineItems = orderItems.map((it) => ({
    price_data: {
      currency: "usd",
      product_data: {
        name: `${it.name} (${it.variantSize})`,
        images: it.image ? [it.image] : [],
      },
      // Stripe wants the unit_amount in cents (smallest currency unit)
      unit_amount: Math.round(it.unitPrice * 100),
    },
    quantity: it.quantity,
  }));

  // Discounts / shipping / tax as separate line items so the Stripe receipt is itemised
  if (discount > 0) {
    lineItems.push({
      price_data: {
        currency: "usd",
        product_data: { name: `Discount (${couponSnapshot.code || "Coupon"})` },
        unit_amount: -Math.round(discount * 100),
      },
      quantity: 1,
    });
  }
  if (shippingFee > 0) {
    lineItems.push({
      price_data: {
        currency: "usd",
        product_data: { name: "Shipping" },
        unit_amount: Math.round(shippingFee * 100),
      },
      quantity: 1,
    });
  }
  if (tax > 0) {
    lineItems.push({
      price_data: {
        currency: "usd",
        product_data: { name: "Tax" },
        unit_amount: Math.round(tax * 100),
      },
      quantity: 1,
    });
  }

  // ----- Create the Stripe Checkout session -----
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: lineItems,
    customer_email: req.user.email,
    success_url: `${process.env.CLIENT_URL}/payment-success?orderId=${order.orderId}`,
    cancel_url: `${process.env.CLIENT_URL}/payment-failure?orderId=${order.orderId}`,
    metadata: {
      // The webhook uses these to find the order
      orderMongoId: order._id.toString(),
      orderId: order.orderId,
      userId: req.user._id.toString(),
    },
  });

  return sendSuccess(res, 200, "Checkout session created.", {
    url: session.url,
    orderId: order.orderId,
  });
});

// ============================================================
// GET /api/payments/me  (auth)
// ============================================================
export const listMyPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ user: req.user._id })
    .populate("order", "orderId total status createdAt")
    .sort({ createdAt: -1 });
  return sendSuccess(res, 200, "Payments fetched.", { payments });
});

// ============================================================
// GET /api/payments/admin  (admin)
// ============================================================
export const adminListPayments = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(100, Number(limit)));

  const [items, total] = await Promise.all([
    Payment.find(filter)
      .populate("user", "name email")
      .populate("order", "orderId total status")
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Payment.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Payments fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});
