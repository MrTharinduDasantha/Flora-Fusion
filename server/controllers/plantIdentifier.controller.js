// ------------------------------------------------------------
// AI Plant Identifier — customer uploads an image, OpenAI returns
// a structured identification, and we surface matching in-store
// products via the AI's "tags" output.
//
// Caching: the sha-256 of the image buffer is the cache key.
// Identical re-uploads avoid extra OpenAI calls.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import AIIdentification from "../models/aiIdentification.model.js";
import Product from "../models/product.model.js";

import { uploadImage } from "../utils/cloudinary.util.js";
import { hashImage } from "../utils/imageHash.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";
import {
  callOpenAIImage,
  bumpAIUsage,
  SYSTEM_PROMPTS,
} from "../utils/openai.util.js";

// ============================================================
// Internal: given the AI's "tags" or names, find matching store products.
// ============================================================
const findMatchingProducts = async ({
  commonName,
  scientificName,
  tags = [],
}) => {
  const queries = [];

  // Match by common / scientific name (regex, case-insensitive)
  if (commonName) {
    queries.push({
      name: new RegExp(
        commonName.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&"),
        "i",
      ),
    });
  }
  if (scientificName) {
    queries.push({
      scientificName: new RegExp(
        scientificName.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&"),
        "i",
      ),
    });
  }

  // Match by any overlapping tag
  if (tags.length > 0) queries.push({ tags: { $in: tags } });

  if (queries.length === 0) return [];

  return Product.find({ isActive: true, $or: queries })
    .select("name scientificName slug images variants discount averageRating")
    .limit(6);
};

// ============================================================
// POST /api/plant-identifier/identify  (auth)
// Multipart: "image"
// Returns: { result, matchedProducts, cached, imageUrl }
// ============================================================
export const identifyPlant = asyncHandler(async (req, res) => {
  if (!req.file)
    return sendError(res, 400, "Please upload an image of the plant.");

  // ----- 1. Hash the bytes to look for an existing identification -----
  const imageHash = hashImage(req.file.buffer);
  const cached = await AIIdentification.findOne({ imageHash });

  if (cached) {
    // Cache hit — return immediately, no OpenAI call
    const matchedProducts = await findMatchingProducts({
      commonName: cached.result.commonName,
      scientificName: cached.result.scientificName,
      tags: cached.result.tags,
    });

    return sendSuccess(res, 200, "Plant identified (cached).", {
      result: cached.result,
      imageUrl: cached.imageUrl,
      matchedProducts,
      cached: true,
    });
  }

  // ----- 2. Cache miss — call OpenAI with the image -----
  const aiResult = await callOpenAIImage(
    SYSTEM_PROMPTS.plantIdentifier,
    "Please identify this plant.",
    req.file.buffer,
    true, // expect JSON
  );

  if (!aiResult || !aiResult.commonName) {
    return sendError(
      res,
      502,
      "Could not identify the plant. Please try a clearer photo.",
    );
  }

  // ----- 3. Upload the image to Cloudinary (for the admin to see later) -----
  const uploaded = await uploadImage(
    req.file.buffer,
    "flora-fusion/ai-identifications",
  );

  // ----- 4. Persist to the cache -----
  await AIIdentification.create({
    imageHash,
    imageUrl: uploaded.url,
    result: aiResult,
  });

  // ----- 5. Bump usage analytics (fire-and-forget — failures don't block response) -----
  bumpAIUsage("plantIdentifier");

  // ----- 6. Find matching store products via the AI's tags / names -----
  const matchedProducts = await findMatchingProducts({
    commonName: aiResult.commonName,
    scientificName: aiResult.scientificName,
    tags: aiResult.tags || [],
  });

  return sendSuccess(res, 200, "Plant identified.", {
    result: aiResult,
    imageUrl: uploaded.url,
    matchedProducts,
    cached: false,
  });
});
