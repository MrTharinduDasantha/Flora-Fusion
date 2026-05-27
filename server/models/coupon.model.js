// ------------------------------------------------------------
// Promotional codes. Can be percentage- or fixed-amount,
// optionally scoped to certain categories, with an expiry
// date and usage cap.
// ------------------------------------------------------------

import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },

    description: { type: String, default: "" },

    type: {
      type: String,
      enum: ["percent", "fixed"],
      required: true,
    },

    value: { type: Number, required: true, min: 0 }, // 10 = 10% OR $10 depending on type

    // Optional minimum cart subtotal for the coupon to apply
    minPurchase: { type: Number, default: 0, min: 0 },

    // For percent coupons, cap the maximum discount value
    maxDiscount: { type: Number, default: 0, min: 0 }, // 0 = no cap

    // Empty array = applies to all categories
    categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
      },
    ],

    // Lifecycle
    expiresAt: { type: Date, required: true },
    usageLimit: { type: Number, default: 0, min: 0 }, // 0 = unlimited
    usedCount: { type: Number, default: 0, min: 0 },

    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

couponSchema.index({ expiresAt: 1 });

const Coupon = mongoose.model("Coupon", couponSchema);
export default Coupon;
