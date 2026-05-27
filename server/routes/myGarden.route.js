// ------------------------------------------------------------
// My Garden — all routes are auth-only.
// ------------------------------------------------------------

import express from "express";

import {
  getMyGarden,
  addPlant,
  updatePlant,
  removePlant,
  addFromIdentification,
} from "../controllers/myGarden.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import { uploadMyGardenPhoto } from "../middlewares/upload.middleware.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getMyGarden);
router.post("/plants", uploadMyGardenPhoto, addPlant);
router.put("/plants/:plantId", uploadMyGardenPhoto, updatePlant);
router.delete("/plants/:plantId", removePlant);

// Save an AI Plant Identifier result directly to the garden
router.post("/from-identification", addFromIdentification);

export default router;
