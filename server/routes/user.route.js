// ------------------------------------------------------------
// All endpoints require auth.
// ------------------------------------------------------------

import express from "express";

import {
  getProfile,
  updateProfile,
  changePassword,
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} from "../controllers/user.controller.js";

import authMiddleware from "../middlewares/auth.middleware.js";
import { uploadProfilePhoto } from "../middlewares/upload.middleware.js";

const router = express.Router();

// Every route here is auth-only
router.use(authMiddleware);

// Profile
router.get("/profile", getProfile);
router.put("/profile", uploadProfilePhoto, updateProfile);
router.put("/password", changePassword);

// Address book
router.get("/addresses", getAddresses);
router.post("/addresses", addAddress);
router.put("/addresses/:addressId", updateAddress);
router.delete("/addresses/:addressId", deleteAddress);
router.patch("/addresses/:addressId/default", setDefaultAddress);

export default router;
