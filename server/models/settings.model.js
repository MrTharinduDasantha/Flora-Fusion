// ------------------------------------------------------------
// Singleton: only ONE settings document should ever exist.
// The settings.controller will use findOneAndUpdate with
// { upsert: true } to enforce that.
// ------------------------------------------------------------

import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    storeName: { type: String, default: "Flora Fusion" },
    tagline: { type: String, default: "Where ornamental beauty meets nature." },

    // Contact info shown in footer / contact page
    contact: {
      email: { type: String, default: "hello@florafusion.com" },
      phone: { type: String, default: "" },
      address: { type: String, default: "" },
    },

    // Social media handles for footer icons
    social: {
      facebook: { type: String, default: "" },
      instagram: { type: String, default: "" },
      twitter: { type: String, default: "" },
      youtube: { type: String, default: "" },
    },

    // Shipping configuration
    shipping: {
      freeShippingThreshold: { type: Number, default: 100 }, // free over $100
      defaultRate: { type: Number, default: 10 }, // flat $10 default
    },

    // Tax (applied to subtotal before total)
    taxRate: { type: Number, default: 0, min: 0, max: 100 }, // percentage

    // Low-stock threshold for admin alerts
    lowStockThreshold: { type: Number, default: 5, min: 0 },
  },
  { timestamps: true },
);

const Settings = mongoose.model("Settings", settingsSchema);
export default Settings;
