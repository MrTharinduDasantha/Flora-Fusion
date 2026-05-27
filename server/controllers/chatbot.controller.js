// ------------------------------------------------------------
// AI Plant-care Chatbot.
//
// - Works for guests (sessionId only) and authenticated users.
// - Sessions persist in MongoDB so users can resume conversations.
// - If a productId is passed, it is prepended to the system prompt
//   so the bot can answer "about this plant" questions accurately.
//
// Endpoints:
//   POST   /chat            — send a message, get a reply
//   GET    /session/:sid    — fetch session history
//   DELETE /session/:sid    — clear conversation
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import ChatSession from "../models/chatSession.model.js";
import Product from "../models/product.model.js";

import { sendSuccess, sendError } from "../utils/response.util.js";
import {
  callOpenAIChat,
  bumpAIUsage,
  SYSTEM_PROMPTS,
} from "../utils/openai.util.js";

// Cap how much history we send to OpenAI to keep token usage reasonable
const HISTORY_LIMIT = 12;

// ============================================================
// POST /api/chatbot/chat
// body: { sessionId, message, productId? }
// (auth optional — falls back to guest if not logged in)
// ============================================================
export const chat = asyncHandler(async (req, res) => {
  const { sessionId, message, productId } = req.body;

  if (!sessionId || !message) {
    return sendError(res, 400, "sessionId and message are required.");
  }
  if (message.trim().length === 0) {
    return sendError(res, 400, "Message cannot be empty.");
  }

  // ----- 1. Find or create the chat session -----
  let session = await ChatSession.findOne({ sessionId });
  if (!session) {
    session = await ChatSession.create({
      sessionId,
      user: req.user?._id || null,
      messages: [],
    });
  } else if (req.user && !session.user) {
    // Attach the now-authenticated user to a previously-guest session
    session.user = req.user._id;
  }

  // ----- 2. Optionally enrich the system prompt with product context -----
  let systemPrompt = SYSTEM_PROMPTS.chatbot;
  if (productId) {
    const product = await Product.findById(productId).select(
      "name scientificName description attributes careLevel",
    );
    if (product) {
      systemPrompt += `\n\nThe user is currently viewing this plant in the Flora Fusion store:
        Name: ${product.name}
        Scientific name: ${product.scientificName || "N/A"}
        Care level: ${product.careLevel}
        Light: ${product.attributes?.lightRequirement || "N/A"}
        Watering: ${product.attributes?.wateringFrequency || "N/A"}
        Pet-friendly: ${product.attributes?.petFriendly ? "Yes" : "No"}
        When asked about "this plant", refer to the plant above.`;
    }
  }

  // ----- 3. Append the user message and build the prompt history -----
  session.messages.push({
    role: "user",
    content: message,
    productContext: productId || null,
  });

  // Send only the last N messages to OpenAI (with role + content fields only)
  const history = session.messages.slice(-HISTORY_LIMIT).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // ----- 4. Call OpenAI -----
  let assistantReply;
  try {
    assistantReply = await callOpenAIChat(systemPrompt, history);
  } catch (err) {
    console.error("❌ Chatbot OpenAI error:", err.message);
    return sendError(
      res,
      502,
      "The chatbot is currently unavailable. Please try again shortly.",
    );
  }

  if (!assistantReply) {
    return sendError(
      res,
      502,
      "The chatbot didn't return a response. Please try again.",
    );
  }

  // ----- 5. Persist the assistant reply -----
  session.messages.push({
    role: "assistant",
    content: assistantReply,
    productContext: productId || null,
  });
  session.lastActivity = new Date();
  await session.save();

  bumpAIUsage("chatbot");

  return sendSuccess(res, 200, "Chat reply.", {
    reply: assistantReply,
    sessionId: session.sessionId,
  });
});

// ============================================================
// GET /api/chatbot/session/:sessionId
// Returns recent messages so the chat widget can resume.
// ============================================================
export const getSession = asyncHandler(async (req, res) => {
  const session = await ChatSession.findOne({
    sessionId: req.params.sessionId,
  });
  if (!session) {
    return sendSuccess(res, 200, "No prior session.", { messages: [] });
  }

  // Only show user/assistant turns — strip any internal system messages
  const messages = session.messages.filter((m) => m.role !== "system");

  return sendSuccess(res, 200, "Session fetched.", { messages });
});

// ============================================================
// DELETE /api/chatbot/session/:sessionId
// ============================================================
export const clearSession = asyncHandler(async (req, res) => {
  const session = await ChatSession.findOne({
    sessionId: req.params.sessionId,
  });
  if (!session) return sendSuccess(res, 200, "Nothing to clear.");

  session.messages = [];
  await session.save();

  return sendSuccess(res, 200, "Chat history cleared.");
});
