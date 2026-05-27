// ------------------------------------------------------------
// Shared helpers that every AI controller can use:
//   - System prompts for each feature
//   - Image-to-base64 encoder for multimodal calls
//   - JSON-output parser (strips markdown fences before parsing)
//   - One unified callOpenAI() entry point for text + image
//   - bumpAIUsage() to track daily counts
// ------------------------------------------------------------

import openai, { OPENAI_MODEL } from "../configs/openai.config.js";
import AIUsage from "../models/aiUsage.model.js";

// ----- Encode an image Buffer to a data: URI for multimodal input -----
export const bufferToDataUrl = (buffer, mimeType = "image/jpeg") => {
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
};

// ----- Strip ```json fences from a model reply and JSON.parse it -----
export const safeParseJson = (text) => {
  if (!text) return null;
  const cleaned = text.replace(/```json\s*|\s*```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    console.error("OpenAI returned non-JSON:", cleaned);
    return null;
  }
};

// ----- System prompts (one per feature) -----
export const SYSTEM_PROMPTS = {
  plantIdentifier: `You are a botanist specialising in ornamental plants. Identify the plant in the supplied image. Respond ONLY in this JSON shape, no prose, no markdown:
{
  "commonName": "...",
  "scientificName": "...",
  "family": "...",
  "description": "2-3 sentence overview",
  "care": {
    "light": "...",
    "water": "...",
    "soil": "...",
    "humidity": "...",
    "temperature": "..."
  },
  "petToxicity": "Toxic / Non-toxic / Mildly toxic — with brief explanation",
  "tags": ["lowercase", "kebab-case", "tags"],
  "confidence": "High | Medium | Low"
}`,

  chatbot: `You are a friendly, knowledgeable horticulturist for "Flora Fusion", an ornamental plant store. Answer plant-care questions clearly and concisely. End every answer with: "🌿 Note: this is general guidance — if problems persist, consult a local horticulturist."`,

  recommendationQuiz: `You are a plant-recommendation expert. Based on the user's preferences, recommend 3-5 ornamental plants. Respond ONLY in this JSON shape:
{
  "recommendations": [
    {
      "commonName": "...",
      "scientificName": "...",
      "reason": "Why this plant suits the user (1-2 sentences)",
      "tags": ["lowercase", "tags"]
    }
  ]
}`,

  diseaseDiagnosis: `You are a plant pathology expert. Analyse the supplied photo of an ailing plant. Respond ONLY in this JSON shape:
{
  "issue": "Likely problem name",
  "severity": "Low | Medium | High",
  "description": "What you see in the photo and why",
  "treatment": ["Step 1...", "Step 2...", "Step 3..."],
  "prevention": ["Prevention tip 1", "Prevention tip 2"],
  "recommendedProducts": ["neem oil", "fungicide", "..."],
  "disclaimer": "This is not professional horticultural advice. If problem persists, consult a local expert."
}`,

  descriptionGenerator: `You are a copywriter for an ornamental plant boutique. Write a single, vivid, SEO-friendly product description (90-130 words) that highlights beauty, ease of care, and emotional benefits. Plain text, no markdown.`,

  reviewSentiment: `You are an analyst. Given an array of plant-product reviews, return ONLY this JSON:
{
  "label": "positive | neutral | negative",
  "score": 0.0,
  "summary": "1-2 sentence summary capturing the overall customer sentiment"
}`,
};

// ----- Unified text-only chat call -----
/**
 * @param {string} systemPrompt
 * @param {string} userPrompt
 * @param {boolean} expectJson - If true, runs safeParseJson() on the reply
 */
export const callOpenAIText = async (
  systemPrompt,
  userPrompt,
  expectJson = false,
) => {
  const response = await openai.chat.completions.create({
    model: OPENAI_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.7,
  });

  const text = response.choices?.[0]?.message?.content || "";
  return expectJson ? safeParseJson(text) : text;
};

// ----- Multimodal call: text + image -----
/**
 * @param {string} systemPrompt
 * @param {string} userText
 * @param {Buffer} imageBuffer
 * @param {boolean} expectJson
 */
export const callOpenAIImage = async (
  systemPrompt,
  userText,
  imageBuffer,
  expectJson = true,
) => {
  const dataUrl = bufferToDataUrl(imageBuffer);

  const response = await openai.chat.completions.create({
    model: OPENAI_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
    temperature: 0.3, // lower for identification tasks — we want accuracy
  });

  const text = response.choices?.[0]?.message?.content || "";
  return expectJson ? safeParseJson(text) : text;
};

// ----- Chat with conversation history (used by chatbot) -----
/**
 * @param {string} systemPrompt
 * @param {Array<{role, content}>} messages - Prior conversation history (excluding system)
 */
export const callOpenAIChat = async (systemPrompt, messages) => {
  const response = await openai.chat.completions.create({
    model: OPENAI_MODEL,
    messages: [{ role: "system", content: systemPrompt }, ...messages],
    temperature: 0.7,
  });

  return response.choices?.[0]?.message?.content || "";
};

// ----- AI usage bumper — call after every successful AI call -----
/**
 * Increments the daily counter for a given feature.
 * @param {string} feature - One of the enum values in aiUsage.model.js
 */
export const bumpAIUsage = async (feature) => {
  const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  try {
    await AIUsage.findOneAndUpdate(
      { date, feature },
      { $inc: { count: 1 } },
      { upsert: true, new: true },
    );
  } catch (err) {
    // Logging only — usage tracking should NEVER break an AI response
    console.error("⚠️ Failed to bump AI usage:", err.message);
  }
};
