// ------------------------------------------------------------
// Order lifecycle.
//
// Customer:
//   listMyOrders      — paginated list of the user's orders
//   getMyOrderById    — single order detail (with status timeline)
//   cancelOrder       — user-initiated cancel (only Pending/Confirmed/Processing)
//   downloadInvoice   — PDF invoice
//
// Admin:
//   adminListOrders   — search + filter
//   adminGetOrder
//   adminUpdateStatus — moves the order through the workflow + emails the user
//
// NOTE: Order CREATION happens in payment.controller (pending state)
// and stripeWebhook.controller (confirmation). This file does NOT
// expose a public "create order" endpoint.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Order from "../models/order.model.js";
import Product from "../models/product.model.js";
import { streamInvoicePdf } from "../utils/invoice.util.js";
import { sendOrderStatusEmail } from "../utils/email.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ============================================================
// GET /api/orders/me
// Customer — paginated own-order list
// ============================================================
export const listMyOrders = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  const filter = { user: req.user._id };
  if (status) filter.status = status;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(50, Number(limit)));

  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Orders fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// ============================================================
// GET /api/orders/me/:id
// Customer — own order detail
// ============================================================
export const getMyOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) return sendError(res, 404, "Order not found.");
  return sendSuccess(res, 200, "Order fetched.", { order });
});

// ============================================================
// PATCH /api/orders/me/:id/cancel
// Customer — cancel an order they own (allowed only before shipping)
// Restores stock to the products.
// ============================================================
export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) return sendError(res, 404, "Order not found.");

  const cancellable = ["Pending", "Confirmed", "Processing"];
  if (!cancellable.includes(order.status)) {
    return sendError(
      res,
      400,
      `This order can no longer be cancelled (currently ${order.status}).`,
    );
  }

  // Restore stock for each item
  await Promise.all(
    order.items.map(async (item) => {
      const product = await Product.findById(item.product);
      if (!product) return;

      const variant = product.variants.find((v) => v.size === item.variantSize);
      if (variant) {
        variant.stock += item.quantity;
        await product.save();
      }
    }),
  );

  // Update status + append history
  order.status = "Cancelled";
  order.statusHistory.push({
    status: "Cancelled",
    note: "Cancelled by customer.",
    changedAt: new Date(),
  });
  await order.save();

  // Email the user
  try {
    await sendOrderStatusEmail(req.user.email, {
      name: req.user.name,
      orderId: order.orderId,
      status: "Cancelled",
      note: "Cancelled by customer.",
    });
  } catch (e) {
    console.error("⚠️ Cancel email failed:", e.message);
  }

  return sendSuccess(res, 200, "Order cancelled.", { order });
});

// ============================================================
// GET /api/orders/:id/invoice
// Customer (own) OR admin — streams a PDF invoice
// ============================================================
export const downloadInvoice = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role !== "admin") filter.user = req.user._id;

  const order = await Order.findOne(filter);
  if (!order) return sendError(res, 404, "Order not found.");

  // Stream the PDF straight to the response
  streamInvoicePdf(order, res);
});

// ============================================================
// GET /api/orders/admin/all  (admin)
// Search by order ID, filter by status / payment status / date range
// ============================================================
export const adminListOrders = asyncHandler(async (req, res) => {
  const {
    search,
    status,
    paymentStatus,
    from,
    to,
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};

  if (search) filter.orderId = new RegExp(search, "i");
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;

  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(100, Number(limit)));

  const [items, total] = await Promise.all([
    Order.find(filter)
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Orders fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// ============================================================
// GET /api/orders/admin/:id  (admin)
// ============================================================
export const adminGetOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate(
    "user",
    "name email phone",
  );
  if (!order) return sendError(res, 404, "Order not found.");
  return sendSuccess(res, 200, "Order fetched.", { order });
});

// ============================================================
// PATCH /api/orders/admin/:id/status  (admin)
// body: { status, note? }
// Updates order status, appends history, emails the customer.
// If transitioning to Cancelled, restores stock.
// ============================================================
export const adminUpdateStatus = asyncHandler(async (req, res) => {
  const { status, note = "" } = req.body;

  const allowed = [
    "Pending",
    "Confirmed",
    "Processing",
    "Shipped",
    "Delivered",
    "Cancelled",
  ];
  if (!allowed.includes(status)) return sendError(res, 400, "Invalid status.");

  const order = await Order.findById(req.params.id).populate(
    "user",
    "name email",
  );
  if (!order) return sendError(res, 404, "Order not found.");

  if (order.status === status) {
    return sendError(res, 400, `Order is already ${status}.`);
  }

  // Stock restoration when admin cancels
  if (status === "Cancelled" && order.status !== "Cancelled") {
    await Promise.all(
      order.items.map(async (item) => {
        const product = await Product.findById(item.product);
        if (!product) return;
        const variant = product.variants.find(
          (v) => v.size === item.variantSize,
        );
        if (variant) {
          variant.stock += item.quantity;
          await product.save();
        }
      }),
    );
  }

  order.status = status;
  order.statusHistory.push({ status, note, changedAt: new Date() });
  await order.save();

  // Notify customer by email (best-effort)
  try {
    if (order.user?.email) {
      await sendOrderStatusEmail(order.user.email, {
        name: order.user.name,
        orderId: order.orderId,
        status,
        note,
      });
    }
  } catch (e) {
    console.error("⚠️ Status email failed:", e.message);
  }

  return sendSuccess(res, 200, "Order status updated.", { order });
});
