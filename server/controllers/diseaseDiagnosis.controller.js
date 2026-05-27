// ------------------------------------------------------------
// AI Pest & Disease Diagnosis.
//
// User uploads a photo of a sick plant. OpenAI returns a structured
// diagnosis (issue, severity, treatment, prevention, recommended
// product types). We then look up matching products from the
// store (neem oil, fungicide, pest spray, etc.) and attach them
// to the response.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Product from "../models/product.model.js";

import { uploadImage } from "../utils/cloudinary.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";
import {
  callOpenAIImage,
  bumpAIUsage,
  SYSTEM_PROMPTS,
} from "../utils/openai.util.js";

const escapeRegex = (s = "") => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");

// ============================================================
// POST /api/disease-diagnosis/diagnose  (auth)
// Multipart: "image"
// ============================================================
export const diagnose = asyncHandler(async (req, res) => {
  if (!req.file)
    return sendError(res, 400, "Please upload a photo of the affected plant.");

  // ----- 1. Call OpenAI vision -----
  let diagnosis;
  try {
    diagnosis = await callOpenAIImage(
      SYSTEM_PROMPTS.diseaseDiagnosis,
      "Please analyse this plant and diagnose the issue.",
      req.file.buffer,
      true, // expect JSON
    );
  } catch (err) {
    console.error("❌ Diagnosis OpenAI error:", err.message);
    return sendError(
      res,
      502,
      "Diagnosis service unavailable. Please try again shortly.",
    );
  }

  if (!diagnosis || !diagnosis.issue) {
    return sendError(
      res,
      502,
      "Could not diagnose the plant. Please try a clearer photo.",
    );
  }

  // ----- 2. Upload the photo to Cloudinary (so the admin can review) -----
  const uploaded = await uploadImage(
    req.file.buffer,
    "flora-fusion/ai-diagnoses",
  );

  // ----- 3. Find matching treatment products in the catalogue -----
  // The AI suggests product CATEGORIES (e.g. "neem oil", "fungicide").
  // We search by name / tags for matching items in the store.
  let recommendedProducts = [];
  if (
    Array.isArray(diagnosis.recommendedProducts) &&
    diagnosis.recommendedProducts.length > 0
  ) {
    const regexQueries = diagnosis.recommendedProducts.map((term) => ({
      $or: [
        { name: new RegExp(escapeRegex(term), "i") },
        { tags: new RegExp(escapeRegex(term), "i") },
      ],
    }));

    recommendedProducts = await Product.find({
      isActive: true,
      $or: regexQueries,
    })
      .select("name slug images variants discount")
      .limit(6);
  }

  bumpAIUsage("diseaseDiagnosis");

  return sendSuccess(res, 200, "Diagnosis complete.", {
    diagnosis,
    imageUrl: uploaded.url,
    recommendedProducts,
  });
});
