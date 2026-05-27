// ------------------------------------------------------------
// Multer is configured with memoryStorage because we will
// stream the uploaded file buffer straight to Cloudinary.
// No files are written to disk on the server.
// ------------------------------------------------------------

import multer from "multer";

// Store files temporarily in RAM as Buffer objects
const storage = multer.memoryStorage();

// File filter — only allow common image formats
const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error("Only JPG, JPEG, PNG, and WEBP image formats are allowed."),
      false,
    );
  }
};

// Final Multer instance with a 5 MB per-file limit
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

export default upload;
