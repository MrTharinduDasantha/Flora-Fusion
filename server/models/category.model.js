// ------------------------------------------------------------
// Plant categories: Indoor, Outdoor, Flowering, Succulents,
// Bonsai, Air Plants, Tropical, Herbs, etc.
// ------------------------------------------------------------

import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },

    // URL-friendly slug for nice category URLs (e.g. /shop/indoor)
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    description: { type: String, default: "" },

    // Cloudinary image for the category card
    image: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },

    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const Category = mongoose.model("Category", categorySchema);
export default Category;
