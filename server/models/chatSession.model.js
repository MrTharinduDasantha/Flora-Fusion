// ------------------------------------------------------------
// Persists conversation history for the AI Plant Care Chatbot.
// Each authenticated user has at most one active session
// (chats can also be ephemeral for guests, identified by sessionId).
// ------------------------------------------------------------

import mongoose from "mongoose";

// Single chat message
const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true,
    },
    content: { type: String, required: true },
    // Optional product context attached to the message
    productContext: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const chatSessionSchema = new mongoose.Schema(
  {
    // Authenticated user (optional — guest sessions use sessionId only)
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Client-generated UUID for guest sessions
    sessionId: { type: String, required: true, unique: true, index: true },

    messages: { type: [messageSchema], default: [] },

    // Last interaction — used to auto-archive idle sessions
    lastActivity: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

// Delete idle guest sessions after 30 days
chatSessionSchema.index(
  { lastActivity: 1 },
  {
    expireAfterSeconds: 30 * 24 * 60 * 60,
    partialFilterExpression: { user: null },
  },
);

const ChatSession = mongoose.model("ChatSession", chatSessionSchema);
export default ChatSession;
