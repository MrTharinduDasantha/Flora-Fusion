// ------------------------------------------------------------
// Singleton store settings.
// Public  : GET /api/settings           — public info (store name, contact, shipping limits)
// Admin   : GET /api/settings/admin     — full settings
//           PUT /api/settings           — update
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Settings from "../models/settings.model.js";
import { sendSuccess } from "../utils/response.util.js";

// Internal helper — there should always be exactly one Settings doc.
// We use findOneAndUpdate with upsert to guarantee that.
const getOrCreateSettings = async () => {
  let settings = await Settings.findOne();
  if (!settings) settings = await Settings.create({});
  return settings;
};

// ============================================================
// GET /api/settings
// Public — returns the subset safe to expose to anonymous users
// ============================================================
export const getPublicSettings = asyncHandler(async (req, res) => {
  const s = await getOrCreateSettings();

  // Strip anything sensitive that we don't want anonymous users to see
  const publicView = {
    storeName: s.storeName,
    tagline: s.tagline,
    contact: s.contact,
    social: s.social,
    shipping: s.shipping,
    taxRate: s.taxRate,
  };

  return sendSuccess(res, 200, "Settings fetched.", { settings: publicView });
});

// ============================================================
// GET /api/settings/admin  (admin)
// ============================================================
export const getAdminSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();
  return sendSuccess(res, 200, "Settings fetched.", { settings });
});

// ============================================================
// PUT /api/settings  (admin)
// ============================================================
export const updateSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();

  const allowed = [
    "storeName",
    "tagline",
    "contact",
    "social",
    "shipping",
    "taxRate",
    "lowStockThreshold",
  ];

  allowed.forEach((field) => {
    if (req.body[field] !== undefined) settings[field] = req.body[field];
  });

  await settings.save();
  return sendSuccess(res, 200, "Settings updated.", { settings });
});
