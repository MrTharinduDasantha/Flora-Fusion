// ------------------------------------------------------------
// Wrappers around the Cloudinary SDK for uploading and deleting
// images. We accept Multer's in-memory buffer and pipe it to
// Cloudinary using its upload_stream API.
// ------------------------------------------------------------

import { v2 as cloudinary } from "cloudinary";

/**
 * Upload a single image buffer to Cloudinary.
 * @param {Buffer} buffer - The image bytes (from multer memoryStorage)
 * @param {string} folder - Cloudinary folder, e.g. "flora-fusion/products"
 * @returns {Promise<{url: string, publicId: string}>}
 */
export const uploadImage = (buffer, folder = "flora-fusion") => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        // Limit file dimensions to prevent extra-large uploads
        transformation: [{ width: 1600, height: 1600, crop: "limit" }],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );

    // Pipe the in-memory buffer to the Cloudinary upload stream
    stream.end(buffer);
  });
};

/**
 * Upload multiple image buffers in parallel.
 * @param {Buffer[]} files - Array of image buffers
 * @param {string} folder
 */
export const uploadMultipleImages = async (files, folder = "flora-fusion") => {
  const uploads = files.map((file) => uploadImage(file.buffer, folder));
  return Promise.all(uploads);
};

/**
 * Delete a single image from Cloudinary by publicId.
 */
export const deleteImage = async (publicId) => {
  if (!publicId) return null;
  return cloudinary.uploader.destroy(publicId);
};

/**
 * Delete multiple images in parallel.
 */
export const deleteMultipleImages = async (publicIds = []) => {
  if (!publicIds.length) return [];
  const deletions = publicIds.map((id) => deleteImage(id));
  return Promise.all(deletions);
};

export default cloudinary;
