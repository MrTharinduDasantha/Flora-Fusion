// ------------------------------------------------------------
// Customer order. One per Stripe Checkout completion.
// Status timeline is appended on each transition for tracking UI.
// ------------------------------------------------------------

import mongoose from "mongoose";

// Snapshot of a purchased line item (decoupled from product
// so price/name changes later don't rewrite history)
const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: { type: String, required: true },
    scientificName: { type: String, default: "" },
    image: { type: String, default: "" }, // single representative image URL
    variantSize: { type: String, required: true }, // e.g. "Small Pot"
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// Snapshot of the shipping address at the moment of order
const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    addressLine1: { type: String, required: true },
    addressLine2: { type: String, default: "" },
    city: { type: String, required: true },
    state: { type: String, required: true },
    postalCode: { type: String, required: true },
    country: { type: String, required: true },
  },
  { _id: false },
);

// History entry — appended every time status changes
const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    note: { type: String, default: "" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    // Custom human-friendly ID (e.g. "FF-AB12CD")
    orderId: { type: String, required: true, unique: true },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: (v) => v.length > 0,
    },

    shippingAddress: { type: shippingAddressSchema, required: true },

    // Pricing breakdown
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },

    // Optional coupon used
    coupon: {
      code: { type: String, default: "" },
      type: { type: String, enum: ["percent", "fixed", ""], default: "" },
      value: { type: Number, default: 0 },
    },

    // Order lifecycle
    status: {
      type: String,
      enum: [
        "Pending",
        "Confirmed",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },
    statusHistory: { type: [statusHistorySchema], default: [] },

    // Payment summary (full payment record is stored separately in Payment model)
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed", "Refunded"],
      default: "Pending",
    },
    paymentRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
  },
  { timestamps: true },
);

// Indexes for admin filtering / customer history queries
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

const Order = mongoose.model("Order", orderSchema);
export default Order;
