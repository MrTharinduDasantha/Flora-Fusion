// ------------------------------------------------------------
// AI Description Generator (admin tool).
//
// The admin enters plant name + a few attributes and clicks
// "Generate Description". OpenAI returns a single SEO-friendly
// paragraph the admin can then edit and save with the product.
//
// Also includes a sibling endpoint for the review-sentiment
// summary on the admin reviews moderation page.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import Review from "../models/review.model.js";

import { sendSuccess, sendError } from "../utils/response.util.js";
import {
  callOpenAIText,
  bumpAIUsage,
  SYSTEM_PROMPTS,
} from "../utils/openai.util.js";

// ============================================================
// POST /api/description-generator/generate  (admin)
// body: {
//   name,
//   scientificName?,
//   categoryName?,
//   careLevel?,
//   attributes?: { lightRequirement, wateringFrequency, petFriendly, bloomingSeason, height, humidity, soilType }
// }
// returns: { description }
// ============================================================
export const generateDescription = asyncHandler(async (req, res) => {
  const {
    name,
    scientificName,
    categoryName,
    careLevel,
    attributes = {},
  } = req.body;

  if (!name) return sendError(res, 400, "Plant name is required.");

  // ----- Build a clear prompt from the structured plant details -----
  const lines = [
    `Plant name: ${name}`,
    scientificName ? `Scientific name: ${scientificName}` : null,
    categoryName ? `Category: ${categoryName}` : null,
    careLevel ? `Care level: ${careLevel}` : null,
    attributes.lightRequirement
      ? `Light: ${attributes.lightRequirement}`
      : null,
    attributes.wateringFrequency
      ? `Watering: ${attributes.wateringFrequency}`
      : null,
    attributes.petFriendly !== undefined
      ? `Pet-friendly: ${attributes.petFriendly ? "Yes" : "No"}`
      : null,
    attributes.bloomingSeason
      ? `Blooming season: ${attributes.bloomingSeason}`
      : null,
    attributes.height ? `Height: ${attributes.height}` : null,
    attributes.humidity ? `Humidity: ${attributes.humidity}` : null,
    attributes.soilType ? `Soil: ${attributes.soilType}` : null,
  ].filter(Boolean);

  const userPrompt = `Write a single product description paragraph for the following ornamental plant.
${lines.join("\n")}

Keep it 90–130 words, evocative, SEO-friendly, and customer-focused.`;

  // ----- Call OpenAI -----
  let description;
  try {
    description = await callOpenAIText(
      SYSTEM_PROMPTS.descriptionGenerator,
      userPrompt,
      false, // plain text
    );
  } catch (err) {
    console.error("❌ Description Generator OpenAI error:", err.message);
    return sendError(
      res,
      502,
      "Description generator unavailable. Please try again shortly.",
    );
  }

  if (!description || description.trim().length === 0) {
    return sendError(
      res,
      502,
      "Couldn't generate a description. Please try again.",
    );
  }

  bumpAIUsage("descriptionGenerator");

  return sendSuccess(res, 200, "Description generated.", {
    description: description.trim(),
  });
});

// ============================================================
// POST /api/description-generator/review-sentiment/:productId  (admin)
// Generates an AI sentiment summary of all approved reviews for a product.
// The summary is cached on each review document.
// ============================================================
export const summariseReviewSentiment = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  const reviews = await Review.find({
    product: productId,
    status: "approved",
  }).select("rating text");

  if (reviews.length === 0) {
    return sendError(res, 400, "No approved reviews to summarise yet.");
  }

  // Cap input size — top 30 most recent reviews is plenty
  const sample = reviews
    .slice(0, 30)
    .map((r) => `(${r.rating}★) ${r.text}`)
    .join("\n");

  let result;
  try {
    result = await callOpenAIText(
      SYSTEM_PROMPTS.reviewSentiment,
      `Reviews:\n${sample}`,
      true, // expect JSON
    );
  } catch (err) {
    console.error("❌ Sentiment OpenAI error:", err.message);
    return sendError(
      res,
      502,
      "Sentiment analysis unavailable. Please try again shortly.",
    );
  }

  if (!result || !result.label) {
    return sendError(res, 502, "Couldn't analyse sentiment. Please try again.");
  }

  // Cache the same overall sentiment on each review for that product
  await Review.updateMany(
    { product: productId, status: "approved" },
    { sentiment: result },
  );

  bumpAIUsage("reviewSentiment");

  return sendSuccess(res, 200, "Sentiment analysed.", { sentiment: result });
});
