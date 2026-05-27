// ------------------------------------------------------------
// Initialises the OpenAI SDK using the API key from .env.
// All AI features (identifier, chatbot, quiz, diagnosis,
// description generator, review sentiment) import this instance.
// ------------------------------------------------------------

import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// The model used across the project — defined in .env
// so we can swap models without touching the codebase.
export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.5";

export default openai;
