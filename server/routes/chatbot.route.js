// ------------------------------------------------------------
// AI Chatbot — public-ish (guest sessions allowed) but rate-limited.
//
// We DON'T require auth here so the chat widget works for guests,
// but the chatbot.controller attaches req.user if it's available
// so logged-in users get their sessions associated with them.
// ------------------------------------------------------------

import express from "express";

import {
  chat,
  getSession,
  clearSession,
} from "../controllers/chatbot.controller.js";

import aiRateLimit from "../middlewares/aiRateLimit.middleware.js";

const router = express.Router();

// 20 messages per minute per session — generous enough for a real conversation
router.post("/chat", aiRateLimit(20, 60 * 1000, "Chatbot"), chat);

router.get("/session/:sessionId", getSession);
router.delete("/session/:sessionId", clearSession);

export default router;
