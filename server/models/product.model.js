// ------------------------------------------------------------
// Ornamental plant product schema. Includes price/size variants,
// plant care attributes, and inventory tracking.
// ------------------------------------------------------------

import mongoose from "mongoose";

// Each plant can have multiple size/pot variants (e.g. small, medium, large)
const variantSchema = new mongoose.Schema(
  {
    size: { type: String, required: true }, // e.g. "Small Pot", "Large Pot"
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    sku: { type: String, default: "" },
  },
  { _id: true },
);

// Image entry (Cloudinary URL + publicId for deletion)
const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    scientificName: { type: String, default: "", trim: true },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    description: { type: String, default: "" }, // can be AI-generated

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    images: { type: [imageSchema], default: [] },

    // Size variants — at least one must exist
    variants: {
      type: [variantSchema],
      required: true,
      validate: (v) => v.length > 0,
    },

    // Optional flat discount percentage applied across all variants
    discount: { type: Number, default: 0, min: 0, max: 100 },

    // Plant-specific attributes
    attributes: {
      lightRequirement: {
        type: String,
        enum: ["Low", "Medium", "Bright Indirect", "Direct Sunlight"],
        default: "Medium",
      },
      wateringFrequency: {
        type: String,
        enum: ["Daily", "Twice a Week", "Weekly", "Bi-weekly", "Monthly"],
        default: "Weekly",
      },
      petFriendly: { type: Boolean, default: false },
      bloomingSeason: {
        type: String,
        enum: [
          "Spring",
          "Summer",
          "Autumn",
          "Winter",
          "Year-round",
          "Non-blooming",
        ],
        default: "Non-blooming",
      },
      height: { type: String, default: "" }, // e.g. "30-50 cm"
      humidity: {
        type: String,
        enum: ["Low", "Medium", "High"],
        default: "Medium",
      },
      soilType: { type: String, default: "Well-draining potting mix" },
    },

    careLevel: {
      type: String,
      enum: ["Easy", "Moderate", "Expert"],
      default: "Easy",
    },

    // Stored as comma-separated tags for AI quiz matching
    tags: { type: [String], default: [] },

    // Storefront flags
    isActive: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    isNewArrival: { type: Boolean, default: false },

    // Denormalised rating stats for fast rendering
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

// Compound indexes for shop filtering
productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ name: "text", scientificName: "text", tags: "text" });

const Product = mongoose.model("Product", productSchema);
export default Product;
