// ------------------------------------------------------------
// Daily counter per AI feature, used by the admin dashboard
// to monitor OpenAI consumption.
// Key = (date YYYY-MM-DD, feature).
// ------------------------------------------------------------

import mongoose from "mongoose";

const aiUsageSchema = new mongoose.Schema(
  {
    // ISO date without time, e.g. "2026-05-24"
    date: { type: String, required: true },

    feature: {
      type: String,
      enum: [
        "plantIdentifier",
        "chatbot",
        "recommendationQuiz",
        "diseaseDiagnosis",
        "descriptionGenerator",
        "reviewSentiment",
      ],
      required: true,
    },

    count: { type: Number, default: 0, min: 0 },

    // Optional aggregated cost tracking (in USD cents)
    estimatedCost: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

// One row per (date, feature)
aiUsageSchema.index({ date: 1, feature: 1 }, { unique: true });

const AIUsage = mongoose.model("AIUsage", aiUsageSchema);
export default AIUsage;
