// ------------------------------------------------------------
// Stores Stripe payment records. Linked back to the Order
// once the webhook confirms a successful charge.
// ------------------------------------------------------------

import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Stripe identifiers
    stripeSessionId: { type: String, required: true, unique: true },
    stripePaymentIntentId: { type: String, default: "" },

    amount: { type: Number, required: true, min: 0 }, // total in major units (e.g. LKR)
    currency: { type: String, default: "usd", lowercase: true },

    status: {
      type: String,
      enum: ["pending", "succeeded", "failed", "refunded"],
      default: "pending",
    },

    method: { type: String, default: "card" }, // Stripe always = card via Checkout

    // Snapshot of the raw webhook event id for idempotency
    lastEventId: { type: String, default: "" },
  },
  { timestamps: true },
);

paymentSchema.index({ user: 1, createdAt: -1 });

const Payment = mongoose.model("Payment", paymentSchema);
export default Payment;
