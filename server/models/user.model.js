// ------------------------------------------------------------
// User schema for both customers and admins.
// Admin accounts can either be seeded from .env or created
// via the admin login route (no public admin registration).
// ------------------------------------------------------------

import mongoose from "mongoose";

// Embedded shipping address schema
const addressSchema = new mongoose.Schema(
  {
    label: { type: String, default: "Home" }, // e.g. "Home", "Office"
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    addressLine1: { type: String, required: true },
    addressLine2: { type: String, default: "" },
    city: { type: String, required: true },
    state: { type: String, required: true },
    postalCode: { type: String, required: true },
    country: { type: String, required: true, default: "Sri Lanka" },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true, timestamps: true },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: { type: String, required: true, minlength: 6, select: false },

    // Cloudinary URL for the profile photo
    profilePhoto: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },

    phone: { type: String, default: "" },

    // Role-based access
    role: {
      type: String,
      enum: ["customer", "admin"],
      default: "customer",
    },

    addresses: [addressSchema],

    // Soft-disable an account without deleting it
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const User = mongoose.model("User", userSchema);
export default User;
