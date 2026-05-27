// ------------------------------------------------------------
// AI Plant Recommendation Quiz.
//
// Customer answers a quick quiz → OpenAI returns 3–5 plant
// recommendations → we look those up in the catalogue (by name
// and tags) and return both lists so the frontend can show
// "Add to Cart" for in-stock items and "Notify when available"
// for the rest.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Product from "../models/product.model.js";

import { sendSuccess, sendError } from "../utils/response.util.js";
import {
  callOpenAIText,
  bumpAIUsage,
  SYSTEM_PROMPTS,
} from "../utils/openai.util.js";

// Escape a string so it can be used safely inside a RegExp
const escapeRegex = (s = "") => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");

// ============================================================
// POST /api/recommendation-quiz/recommend  (auth)
// body: {
//   lightConditions: "Low" | "Medium" | "Bright Indirect" | "Direct Sunlight",
//   space: "Small" | "Medium" | "Large",
//   wateringHabits: "Forgetful" | "Average" | "Attentive",
//   petPresence: boolean,
//   experienceLevel: "Beginner" | "Intermediate" | "Expert"
// }
// ============================================================
export const recommend = asyncHandler(async (req, res) => {
  const {
    lightConditions,
    space,
    wateringHabits,
    petPresence,
    experienceLevel,
  } = req.body;

  if (
    !lightConditions ||
    !space ||
    !wateringHabits ||
    experienceLevel === undefined
  ) {
    return sendError(res, 400, "Please answer all required quiz questions.");
  }

  // ----- Build a natural-language summary of the user's preferences -----
  const userPrompt = `Recommend ornamental plants for someone with these preferences:
- Light available: ${lightConditions}
- Space available: ${space}
- Watering habits: ${wateringHabits}
- Pets in home: ${petPresence ? "Yes (plant must be pet-safe)" : "No"}
- Experience level: ${experienceLevel}

Return 3–5 well-suited plants in the required JSON format.`;

  // ----- Call OpenAI -----
  let aiResponse;
  try {
    aiResponse = await callOpenAIText(
      SYSTEM_PROMPTS.recommendationQuiz,
      userPrompt,
      true, // expect JSON
    );
  } catch (err) {
    console.error("❌ Quiz OpenAI error:", err.message);
    return sendError(
      res,
      502,
      "Recommendation service unavailable. Please try again shortly.",
    );
  }

  const recommendations = aiResponse?.recommendations || [];
  if (recommendations.length === 0) {
    return sendError(
      res,
      502,
      "Couldn't generate recommendations right now. Please try again.",
    );
  }

  bumpAIUsage("recommendationQuiz");

  // ----- For each AI recommendation, look up matching store products -----
  // We attach a `products[]` array directly onto each recommendation.
  const enriched = await Promise.all(
    recommendations.map(async (rec) => {
      const queries = [];
      if (rec.commonName) {
        queries.push({ name: new RegExp(escapeRegex(rec.commonName), "i") });
      }
      if (rec.scientificName) {
        queries.push({
          scientificName: new RegExp(escapeRegex(rec.scientificName), "i"),
        });
      }
      if (Array.isArray(rec.tags) && rec.tags.length > 0) {
        queries.push({ tags: { $in: rec.tags } });
      }

      const products =
        queries.length > 0
          ? await Product.find({ isActive: true, $or: queries })
              .select(
                "name scientificName slug images variants discount averageRating",
              )
              .limit(3)
          : [];

      return { ...rec, products };
    }),
  );

  // ----- Split: matched (we sell at least one) vs unmatched (notify-when-available) -----
  const matched = enriched.filter((r) => r.products.length > 0);
  const unmatched = enriched.filter((r) => r.products.length === 0);

  return sendSuccess(res, 200, "Recommendations generated.", {
    recommendations: enriched,
    matched,
    unmatched,
  });
});
