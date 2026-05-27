// ------------------------------------------------------------
// Admin reports: revenue PDF + top products JSON.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";
import mongoose from "mongoose";

import Order from "../models/order.model.js";
import { streamRevenuePdf } from "../utils/pdf.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// Internal: aggregate top products in a date range.
const aggregateTopProducts = async (from, to, limit = 10) => {
  return Order.aggregate([
    {
      $match: {
        paymentStatus: "Paid",
        createdAt: { $gte: from, $lte: to },
      },
    },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.product",
        name: { $first: "$items.name" },
        unitsSold: { $sum: "$items.quantity" },
        revenue: { $sum: "$items.lineTotal" },
      },
    },
    { $sort: { revenue: -1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        productId: "$_id",
        name: 1,
        unitsSold: 1,
        revenue: 1,
      },
    },
  ]);
};

// Internal: parse and validate the date range
const parseRange = (req) => {
  const from = req.query.from ? new Date(req.query.from) : null;
  const to = req.query.to ? new Date(req.query.to) : null;

  if (!from || !to || isNaN(from) || isNaN(to)) return null;
  // Make "to" inclusive of the end of that day
  to.setHours(23, 59, 59, 999);
  return { from, to };
};

// ============================================================
// GET /api/reports/revenue/pdf?from=YYYY-MM-DD&to=YYYY-MM-DD
// Streams a revenue PDF for the requested period.
// ============================================================
export const downloadRevenuePdf = asyncHandler(async (req, res) => {
  const range = parseRange(req);
  if (!range)
    return sendError(
      res,
      400,
      "Valid 'from' and 'to' query params are required.",
    );

  const { from, to } = range;

  const [orders, topProducts] = await Promise.all([
    Order.find({
      paymentStatus: "Paid",
      createdAt: { $gte: from, $lte: to },
    }).select("orderId total createdAt"),
    aggregateTopProducts(from, to, 10),
  ]);

  streamRevenuePdf({ from, to, orders, topProducts }, res);
});

// ============================================================
// GET /api/reports/top-products?from=&to=&limit=
// JSON version — used by admin "Top Products" chart on dashboard.
// ============================================================
export const getTopProducts = asyncHandler(async (req, res) => {
  const range = parseRange(req);
  if (!range)
    return sendError(
      res,
      400,
      "Valid 'from' and 'to' query params are required.",
    );

  const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 10));
  const top = await aggregateTopProducts(range.from, range.to, limit);

  return sendSuccess(res, 200, "Top products.", { top });
});

// ============================================================
// GET /api/reports/summary?from=&to=
// Lightweight JSON summary for the reports page header.
// ============================================================
export const getReportSummary = asyncHandler(async (req, res) => {
  const range = parseRange(req);
  if (!range)
    return sendError(
      res,
      400,
      "Valid 'from' and 'to' query params are required.",
    );

  const { from, to } = range;

  const result = await Order.aggregate([
    {
      $match: {
        paymentStatus: "Paid",
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: "$total" },
        orderCount: { $sum: 1 },
        avgOrderValue: { $avg: "$total" },
      },
    },
    { $project: { _id: 0 } },
  ]);

  return sendSuccess(res, 200, "Report summary.", {
    summary: result[0] || { totalRevenue: 0, orderCount: 0, avgOrderValue: 0 },
    from,
    to,
  });
});
