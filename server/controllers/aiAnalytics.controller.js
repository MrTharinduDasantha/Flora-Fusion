// ------------------------------------------------------------
// Admin AI Usage analytics — surfaces the data stored by
// bumpAIUsage() across all six AI features.
//
// Endpoints:
//   GET /api/ai-analytics/overview    — totals + today/yesterday/7-day counts
//   GET /api/ai-analytics/daily       — daily counters for chart rendering
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import AIUsage from "../models/aiUsage.model.js";
import { sendSuccess } from "../utils/response.util.js";

// Helper: today / yesterday / N-days-ago as YYYY-MM-DD strings
const isoDate = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
};

// ============================================================
// GET /api/ai-analytics/overview
// Returns: { totalsByFeature, today, yesterday, last7Days, allTimeTotal }
// ============================================================
export const getOverview = asyncHandler(async (req, res) => {
  const today = isoDate(new Date());
  const yesterday = daysAgo(1);
  const sevenDaysAgo = daysAgo(7);

  // Run independent aggregations in parallel
  const [totalsByFeature, todayDocs, yesterdayDocs, last7DaysAgg, allTimeAgg] =
    await Promise.all([
      AIUsage.aggregate([
        { $group: { _id: "$feature", count: { $sum: "$count" } } },
        { $project: { _id: 0, feature: "$_id", count: 1 } },
      ]),
      AIUsage.find({ date: today }).select("feature count"),
      AIUsage.find({ date: yesterday }).select("feature count"),
      AIUsage.aggregate([
        { $match: { date: { $gte: sevenDaysAgo } } },
        { $group: { _id: null, total: { $sum: "$count" } } },
      ]),
      AIUsage.aggregate([{ $group: { _id: null, total: { $sum: "$count" } } }]),
    ]);

  return sendSuccess(res, 200, "AI usage overview.", {
    totalsByFeature,
    today: todayDocs,
    yesterday: yesterdayDocs,
    last7Days: last7DaysAgg[0]?.total || 0,
    allTimeTotal: allTimeAgg[0]?.total || 0,
  });
});

// ============================================================
// GET /api/ai-analytics/daily?days=30
// Returns the daily count per feature, suitable for a stacked
// area / line chart.
// ============================================================
export const getDaily = asyncHandler(async (req, res) => {
  const days = Math.max(1, Math.min(365, Number(req.query.days) || 30));
  const since = daysAgo(days - 1);

  const data = await AIUsage.aggregate([
    { $match: { date: { $gte: since } } },
    {
      $group: {
        _id: { date: "$date", feature: "$feature" },
        count: { $sum: "$count" },
      },
    },
    {
      $project: {
        _id: 0,
        date: "$_id.date",
        feature: "$_id.feature",
        count: 1,
      },
    },
    { $sort: { date: 1 } },
  ]);

  return sendSuccess(res, 200, "Daily AI usage.", { data, days });
});
