// ------------------------------------------------------------
// Stores 6-digit OTP codes for forgot-password flow.
// MongoDB automatically deletes documents once expiresAt is hit,
// thanks to the TTL index.
// ------------------------------------------------------------

import mongoose from "mongoose";

const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },

    otp: { type: String, required: true }, // hashed in DB for safety

    // MongoDB will auto-delete the document at this timestamp
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// TTL index — Mongo removes documents whose expiresAt is in the past
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// Fast lookup by email
otpSchema.index({ email: 1 });

const Otp = mongoose.model("Otp", otpSchema);
export default Otp;
