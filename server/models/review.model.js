// ------------------------------------------------------------
// Product reviews. Each review must be moderated by an admin
// before becoming publicly visible. AI sentiment summary is
// cached on the document to avoid re-calling OpenAI for the
// same review.
// ------------------------------------------------------------

import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    rating: { type: Number, required: true, min: 1, max: 5 },

    text: { type: String, required: true, trim: true, maxlength: 1000 },

    // Optional review photo (Cloudinary)
    photo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },

    // AI-computed sentiment (only set after admin runs the
    // sentiment-summary tool on this product's reviews).
    sentiment: {
      label: {
        type: String,
        enum: ["positive", "neutral", "negative", ""],
        default: "",
      },
      score: { type: Number, default: 0 }, // 0 - 1 confidence
      summary: { type: String, default: "" }, // short AI summary
    },
  },
  { timestamps: true },
);

// One review per user per product
reviewSchema.index({ user: 1, product: 1 }, { unique: true });

const Review = mongoose.model("Review", reviewSchema);
export default Review;
