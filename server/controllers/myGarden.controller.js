// ------------------------------------------------------------
// "My Garden" — the user's personal plant collection. Plants can
// be added manually, attached to a store product (auto-added on
// order delivery would be a nice future addition), or saved
// directly from an AI Plant Identifier result.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import MyGarden from "../models/myGarden.model.js";
import Product from "../models/product.model.js";

import { uploadImage, deleteImage } from "../utils/cloudinary.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// Internal: get-or-create the user's garden document
const ensureGarden = async (userId) => {
  let g = await MyGarden.findOne({ user: userId });
  if (!g) g = await MyGarden.create({ user: userId, plants: [] });
  return g;
};

// ============================================================
// GET /api/my-garden  (auth)
// ============================================================
export const getMyGarden = asyncHandler(async (req, res) => {
  const garden = await MyGarden.findOne({ user: req.user._id }).populate(
    "plants.productRef",
    "name slug images",
  );

  return sendSuccess(res, 200, "Garden fetched.", {
    garden: garden || { user: req.user._id, plants: [] },
  });
});

// ============================================================
// POST /api/my-garden/plants  (auth)
// Multipart: optional "photo"
// body: { name, scientificName?, nickname?, careNotes?, productRef?, nextWateringAt? }
// ============================================================
export const addPlant = asyncHandler(async (req, res) => {
  const {
    name,
    scientificName = "",
    nickname = "",
    careNotes = "",
    productRef = null,
    nextWateringAt = null,
  } = req.body;

  if (!name) return sendError(res, 400, "Plant name is required.");

  // If a productRef was provided, make sure it exists
  if (productRef) {
    const prod = await Product.findById(productRef);
    if (!prod) return sendError(res, 400, "Linked product not found.");
  }

  // Optional photo upload
  let photo = { url: "", publicId: "" };
  if (req.file) {
    photo = await uploadImage(req.file.buffer, "flora-fusion/my-garden");
  }

  const garden = await ensureGarden(req.user._id);
  garden.plants.push({
    name,
    scientificName,
    nickname,
    careNotes,
    productRef: productRef || null,
    photo,
    nextWateringAt: nextWateringAt ? new Date(nextWateringAt) : null,
  });
  await garden.save();

  return sendSuccess(res, 201, "Plant added to your garden.", { garden });
});

// ============================================================
// PUT /api/my-garden/plants/:plantId  (auth)
// Update fields and/or replace photo.
// ============================================================
export const updatePlant = asyncHandler(async (req, res) => {
  const { plantId } = req.params;
  const garden = await MyGarden.findOne({ user: req.user._id });
  if (!garden) return sendError(res, 404, "Garden not found.");

  const plant = garden.plants.id(plantId);
  if (!plant) return sendError(res, 404, "Plant not found in your garden.");

  const editable = ["nickname", "name", "scientificName", "careNotes"];
  editable.forEach((field) => {
    if (req.body[field] !== undefined) plant[field] = req.body[field];
  });

  if (req.body.nextWateringAt !== undefined) {
    plant.nextWateringAt = req.body.nextWateringAt
      ? new Date(req.body.nextWateringAt)
      : null;
  }

  // Replace photo if a new one was uploaded
  if (req.file) {
    if (plant.photo?.publicId) await deleteImage(plant.photo.publicId);
    plant.photo = await uploadImage(req.file.buffer, "flora-fusion/my-garden");
  }

  await garden.save();
  return sendSuccess(res, 200, "Plant updated.", { garden });
});

// ============================================================
// DELETE /api/my-garden/plants/:plantId  (auth)
// ============================================================
export const removePlant = asyncHandler(async (req, res) => {
  const { plantId } = req.params;
  const garden = await MyGarden.findOne({ user: req.user._id });
  if (!garden) return sendError(res, 404, "Garden not found.");

  const plant = garden.plants.id(plantId);
  if (!plant) return sendError(res, 404, "Plant not found in your garden.");

  // Clean up Cloudinary photo
  if (plant.photo?.publicId) await deleteImage(plant.photo.publicId);

  plant.deleteOne();
  await garden.save();

  return sendSuccess(res, 200, "Plant removed.", { garden });
});

// ============================================================
// POST /api/my-garden/from-identification  (auth)
// Saves an AI Plant Identifier result directly to the garden.
// body: { result: {...}, imageUrl: "..." }
// ============================================================
export const addFromIdentification = asyncHandler(async (req, res) => {
  const { result, imageUrl } = req.body;
  if (!result?.commonName) {
    return sendError(res, 400, "Invalid identification payload.");
  }

  const careNotes = [
    result.description ? `Overview: ${result.description}` : null,
    result.care?.light ? `Light: ${result.care.light}` : null,
    result.care?.water ? `Water: ${result.care.water}` : null,
    result.care?.soil ? `Soil: ${result.care.soil}` : null,
    result.care?.humidity ? `Humidity: ${result.care.humidity}` : null,
    result.care?.temperature ? `Temperature: ${result.care.temperature}` : null,
    result.petToxicity ? `Pets: ${result.petToxicity}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const garden = await ensureGarden(req.user._id);
  garden.plants.push({
    name: result.commonName,
    scientificName: result.scientificName || "",
    careNotes,
    // We don't have a Cloudinary publicId for the cached identification image,
    // so just store the URL (publicId stays empty)
    photo: { url: imageUrl || "", publicId: "" },
  });

  await garden.save();
  return sendSuccess(
    res,
    201,
    "Plant added to your garden from identification.",
    { garden },
  );
});
