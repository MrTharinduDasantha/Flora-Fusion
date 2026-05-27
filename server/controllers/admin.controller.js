// ------------------------------------------------------------
// Admin dashboard + customer management.
//
// Dashboard:
//   getDashboardStats         — top-line numbers
//   getSalesChart             — revenue per day/week (last N days)
//   getOrderStatusDistribution — pie chart data
//   getLowStockAlerts         — products under threshold
//
// Customer management:
//   listCustomers             — search, paginate
//   getCustomerDetail         — orders + total spent + wishlist
//   setCustomerActive         — activate / deactivate
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";
import mongoose from "mongoose";

import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import Order from "../models/order.model.js";
import Settings from "../models/settings.model.js";
import Wishlist from "../models/wishlist.model.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ============================================================
// GET /api/admin/dashboard/stats
// ============================================================
export const getDashboardStats = asyncHandler(async (req, res) => {
  // Run independent counts in parallel
  const [
    totalProducts,
    totalOrders,
    totalCustomers,
    revenueAgg,
    pendingOrders,
    settings,
  ] = await Promise.all([
    Product.countDocuments({}),
    Order.countDocuments({ paymentStatus: "Paid" }),
    User.countDocuments({ role: "customer" }),
    Order.aggregate([
      { $match: { paymentStatus: "Paid" } },
      { $group: { _id: null, total: { $sum: "$total" } } },
    ]),
    Order.countDocuments({
      status: { $in: ["Pending", "Confirmed", "Processing"] },
    }),
    Settings.findOne(),
  ]);

  const threshold = settings?.lowStockThreshold ?? 5;

  // Count products that have at least one variant at/under the low-stock threshold
  const lowStockCount = await Product.countDocuments({
    "variants.stock": { $lte: threshold },
    isActive: true,
  });

  return sendSuccess(res, 200, "Stats fetched.", {
    totalProducts,
    totalOrders,
    totalCustomers,
    totalRevenue: revenueAgg[0]?.total || 0,
    pendingOrders,
    lowStockCount,
  });
});

// ============================================================
// GET /api/admin/dashboard/sales-chart?range=7|30|90
// Revenue grouped by day for the last N days.
// ============================================================
export const getSalesChart = asyncHandler(async (req, res) => {
  const range = Math.max(1, Math.min(365, Number(req.query.range) || 7));

  const since = new Date();
  since.setDate(since.getDate() - range + 1);
  since.setHours(0, 0, 0, 0);

  const chart = await Order.aggregate([
    {
      $match: {
        paymentStatus: "Paid",
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        revenue: { $sum: "$total" },
        orders: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, date: "$_id", revenue: 1, orders: 1 } },
  ]);

  return sendSuccess(res, 200, "Sales chart data.", { chart });
});

// ============================================================
// GET /api/admin/dashboard/order-status
// Pie chart: number of orders per status (excludes Pending).
// ============================================================
export const getOrderStatusDistribution = asyncHandler(async (req, res) => {
  const distribution = await Order.aggregate([
    { $match: { status: { $ne: "Pending" } } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
    { $project: { _id: 0, status: "$_id", count: 1 } },
  ]);

  return sendSuccess(res, 200, "Order status distribution.", { distribution });
});

// ============================================================
// GET /api/admin/dashboard/low-stock
// ============================================================
export const getLowStockAlerts = asyncHandler(async (req, res) => {
  const settings = await Settings.findOne();
  const threshold = settings?.lowStockThreshold ?? 5;

  const products = await Product.find({
    "variants.stock": { $lte: threshold },
    isActive: true,
  })
    .select("name slug images variants")
    .limit(50);

  // Flatten — one entry per low-stock variant
  const alerts = [];
  products.forEach((p) => {
    p.variants.forEach((v) => {
      if (v.stock <= threshold) {
        alerts.push({
          productId: p._id,
          name: p.name,
          slug: p.slug,
          image: p.images[0]?.url || "",
          variantSize: v.size,
          variantId: v._id,
          stock: v.stock,
        });
      }
    });
  });

  return sendSuccess(res, 200, "Low-stock alerts.", { alerts, threshold });
});

// ============================================================
// GET /api/admin/customers
// Query: ?search=&page=&limit=
// ============================================================
export const listCustomers = asyncHandler(async (req, res) => {
  const { search, page = 1, limit = 20 } = req.query;

  const filter = { role: "customer" };
  if (search) {
    const regex = new RegExp(search, "i");
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.max(1, Math.min(100, Number(limit)));

  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, "Customers fetched.", {
    items,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// ============================================================
// GET /api/admin/customers/:id
// Returns the customer + their orders + total spent + wishlist
// ============================================================
export const getCustomerDetail = asyncHandler(async (req, res) => {
  const customer = await User.findOne({ _id: req.params.id, role: "customer" });
  if (!customer) return sendError(res, 404, "Customer not found.");

  const [orders, totals, wishlist] = await Promise.all([
    Order.find({ user: customer._id }).sort({ createdAt: -1 }).limit(50),
    Order.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(customer._id),
          paymentStatus: "Paid",
        },
      },
      {
        $group: {
          _id: null,
          totalSpent: { $sum: "$total" },
          orderCount: { $sum: 1 },
        },
      },
    ]),
    Wishlist.findOne({ user: customer._id }).populate(
      "products",
      "name slug images",
    ),
  ]);

  return sendSuccess(res, 200, "Customer detail fetched.", {
    customer,
    orders,
    totalSpent: totals[0]?.totalSpent || 0,
    orderCount: totals[0]?.orderCount || 0,
    wishlist: wishlist?.products || [],
  });
});

// ============================================================
// PATCH /api/admin/customers/:id/active
// body: { isActive: boolean }
// ============================================================
export const setCustomerActive = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  if (typeof isActive !== "boolean") {
    return sendError(res, 400, "'isActive' boolean is required.");
  }

  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: "customer" },
    { isActive },
    { new: true },
  );

  if (!user) return sendError(res, 404, "Customer not found.");

  return sendSuccess(
    res,
    200,
    `Customer ${isActive ? "activated" : "deactivated"}.`,
    { user },
  );
});
