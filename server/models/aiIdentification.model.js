// ------------------------------------------------------------
// Cache for AI Plant Identifier results.
// Key = sha-256 hash of the uploaded image buffer.
// If the same image is uploaded again, the cached result is
// returned instead of calling OpenAI a second time.
// ------------------------------------------------------------

import mongoose from "mongoose";

const aiIdentificationSchema = new mongoose.Schema(
  {
    // Unique hash of the image bytes
    imageHash: { type: String, required: true, unique: true, index: true },

    // Cloudinary URL of the image that was uploaded (kept for admin debugging)
    imageUrl: { type: String, default: "" },

    // Structured response from OpenAI
    result: {
      commonName: { type: String, default: "" },
      scientificName: { type: String, default: "" },
      family: { type: String, default: "" },
      description: { type: String, default: "" },
      care: {
        light: { type: String, default: "" },
        water: { type: String, default: "" },
        soil: { type: String, default: "" },
        humidity: { type: String, default: "" },
        temperature: { type: String, default: "" },
      },
      petToxicity: { type: String, default: "" }, // e.g. "Toxic to cats and dogs"
      tags: { type: [String], default: [] }, // for store-matching
      confidence: { type: String, default: "" }, // e.g. "High", "Medium", "Low"
    },

    // Auto-delete cached entries after 90 days
    expiresAt: {
      type: Date,
      default: () => Date.now() + 90 * 24 * 60 * 60 * 1000,
    },
  },
  { timestamps: true },
);

aiIdentificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AIIdentification = mongoose.model(
  "AIIdentification",
  aiIdentificationSchema,
);
export default AIIdentification;
