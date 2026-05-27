// ------------------------------------------------------------
// Customer-facing self-service endpoints:
//   - View / update profile (incl. profile photo)
//   - Change password
//   - Manage shipping addresses (CRUD + setDefault)
// All routes require the auth middleware.
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import User from "../models/user.model.js";
import { hashPassword, comparePassword } from "../utils/password.util.js";
import { uploadImage, deleteImage } from "../utils/cloudinary.util.js";
import { sendSuccess, sendError } from "../utils/response.util.js";

// ============================================================
// GET /api/users/profile
// ============================================================
export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, "User not found.");
  return sendSuccess(res, 200, "Profile fetched.", { user });
});

// ============================================================
// PUT /api/users/profile
// body: { name?, phone? } + optional multipart profilePhoto
// ============================================================
export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, "User not found.");

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;

  // Optional new profile photo — replace the old one
  if (req.file) {
    // Delete the previous photo from Cloudinary, if any
    if (user.profilePhoto?.publicId) {
      await deleteImage(user.profilePhoto.publicId);
    }
    user.profilePhoto = await uploadImage(
      req.file.buffer,
      "flora-fusion/users",
    );
  }

  await user.save();
  return sendSuccess(res, 200, "Profile updated.", { user });
});

// ============================================================
// PUT /api/users/password
// body: { currentPassword, newPassword }
// ============================================================
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return sendError(res, 400, "Both current and new password are required.");
  }
  if (newPassword.length < 6) {
    return sendError(
      res,
      400,
      "New password must be at least 6 characters long.",
    );
  }

  // Need the password field — re-fetch with +password
  const user = await User.findById(req.user._id).select("+password");
  if (!user) return sendError(res, 404, "User not found.");

  const ok = await comparePassword(currentPassword, user.password);
  if (!ok) return sendError(res, 401, "Current password is incorrect.");

  user.password = await hashPassword(newPassword);
  await user.save();

  return sendSuccess(res, 200, "Password changed successfully.");
});

// ============================================================
// Address management
// ============================================================

// GET /api/users/addresses
export const getAddresses = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  return sendSuccess(res, 200, "Addresses fetched.", {
    addresses: user.addresses,
  });
});

// POST /api/users/addresses — add a new address
export const addAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, "User not found.");

  const newAddress = req.body;

  // If this is being marked default — or it's the first address — clear other defaults
  if (newAddress.isDefault || user.addresses.length === 0) {
    user.addresses.forEach((a) => (a.isDefault = false));
    newAddress.isDefault = true;
  }

  user.addresses.push(newAddress);
  await user.save();

  return sendSuccess(res, 201, "Address added.", { addresses: user.addresses });
});

// PUT /api/users/addresses/:addressId — update an existing address
export const updateAddress = asyncHandler(async (req, res) => {
  const { addressId } = req.params;
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, "User not found.");

  const address = user.addresses.id(addressId);
  if (!address) return sendError(res, 404, "Address not found.");

  // Patch fields
  Object.assign(address, req.body);

  // If being made default, clear others
  if (req.body.isDefault) {
    user.addresses.forEach((a) => {
      if (a._id.toString() !== addressId) a.isDefault = false;
    });
  }

  await user.save();
  return sendSuccess(res, 200, "Address updated.", {
    addresses: user.addresses,
  });
});

// DELETE /api/users/addresses/:addressId
export const deleteAddress = asyncHandler(async (req, res) => {
  const { addressId } = req.params;
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, "User not found.");

  const address = user.addresses.id(addressId);
  if (!address) return sendError(res, 404, "Address not found.");

  const wasDefault = address.isDefault;
  address.deleteOne();

  // If we removed the default, promote the first remaining address
  if (wasDefault && user.addresses.length > 0) {
    user.addresses[0].isDefault = true;
  }

  await user.save();
  return sendSuccess(res, 200, "Address deleted.", {
    addresses: user.addresses,
  });
});

// PATCH /api/users/addresses/:addressId/default
export const setDefaultAddress = asyncHandler(async (req, res) => {
  const { addressId } = req.params;
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, "User not found.");

  const address = user.addresses.id(addressId);
  if (!address) return sendError(res, 404, "Address not found.");

  user.addresses.forEach((a) => (a.isDefault = a._id.toString() === addressId));
  await user.save();

  return sendSuccess(res, 200, "Default address updated.", {
    addresses: user.addresses,
  });
});
