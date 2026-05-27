// ------------------------------------------------------------
// Re-exports preset Multer handlers for the different upload
// scenarios across the app. All use memoryStorage (configured
// in configs/multer.config.js) and stream straight to Cloudinary.
// ------------------------------------------------------------

import upload from "../configs/multer.config.js";

// Single profile photo (registration / profile update)
export const uploadProfilePhoto = upload.single("profilePhoto");

// Single category image
export const uploadCategoryImage = upload.single("image");

// Up to 6 product images at once
export const uploadProductImages = upload.array("images", 6);

// Single AI image upload (plant identifier / disease diagnosis)
export const uploadAIImage = upload.single("image");

// Single review photo (optional)
export const uploadReviewPhoto = upload.single("photo");

// Single My Garden plant photo
export const uploadMyGardenPhoto = upload.single("photo");
