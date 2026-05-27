// ------------------------------------------------------------
// User's personal collection of plants they own. Plants can be
// added manually, from a purchased order, or from an AI
// identification result.
// ------------------------------------------------------------

import mongoose from "mongoose";

const gardenPlantSchema = new mongoose.Schema(
  {
    nickname: { type: String, default: "" }, // e.g. "My living-room monstera"
    name: { type: String, required: true }, // common name
    scientificName: { type: String, default: "" },

    photo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },

    // Optional reference to a store product (if bought from us)
    productRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    // AI-generated or user-written care notes
    careNotes: { type: String, default: "" },

    // Simple watering reminder (next scheduled watering date)
    nextWateringAt: { type: Date, default: null },

    addedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const myGardenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true, // one garden per user
    },

    plants: { type: [gardenPlantSchema], default: [] },
  },
  { timestamps: true },
);

const MyGarden = mongoose.model("MyGarden", myGardenSchema);
export default MyGarden;
