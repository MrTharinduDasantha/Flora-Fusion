// ------------------------------------------------------------
// Flora Fusion — application entrypoint.
//
// Boot order:
//   1. Load .env vars
//   2. Connect to MongoDB
//   3. Mount Stripe webhook FIRST (raw body parser)
//   4. Global JSON / cookie / CORS / security middleware
//   5. Mount every feature route
//   6. 404 handler
//   7. Global error handler (must be LAST)
//   8. Start listening
// ------------------------------------------------------------

import "dotenv/config"; // loads .env into process.env
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import connectMongoDB from "./configs/connectMongoDB.config.js";
import errorHandler from "./middlewares/errorHandler.middleware.js";

// ----- Routes -----
import authRoute from "./routes/auth.route.js";
import userRoute from "./routes/user.route.js";
import categoryRoute from "./routes/category.route.js";
import productRoute from "./routes/product.route.js";
import orderRoute from "./routes/order.route.js";
import reviewRoute from "./routes/review.route.js";
import wishlistRoute from "./routes/wishlist.route.js";
import paymentRoute from "./routes/payment.route.js";
import stripeWebhookRoute from "./routes/stripeWebhook.route.js";
import couponRoute from "./routes/coupon.route.js";
import settingsRoute from "./routes/settings.route.js";
import adminRoute from "./routes/admin.route.js";
import reportRoute from "./routes/report.route.js";
import plantIdentifierRoute from "./routes/plantIdentifier.route.js";
import chatbotRoute from "./routes/chatbot.route.js";
import recommendationQuizRoute from "./routes/recommendationQuiz.route.js";
import diseaseDiagnosisRoute from "./routes/diseaseDiagnosis.route.js";
import descriptionGeneratorRoute from "./routes/descriptionGenerator.route.js";
import aiAnalyticsRoute from "./routes/aiAnalytics.route.js";
import myGardenRoute from "./routes/myGarden.route.js";

const app = express();

// ============================================================
// 1. STRIPE WEBHOOK — MUST be mounted BEFORE express.json()
// ------------------------------------------------------------
// Stripe verifies the webhook signature against the raw request
// body bytes. If express.json() runs first it consumes the stream
// and the signature check fails. The webhook route uses
// express.raw() at the route level instead.
// ============================================================
app.use("/api/stripe", stripeWebhookRoute);

// ============================================================
// 2. Global middleware
// ============================================================

// CORS — credentials:true is required so the browser sends our auth cookie
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  }),
);

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }, // allow Cloudinary images
  }),
);

// Request logging
app.use(morgan("dev"));

// Parse cookies (we use HTTP-only cookie auth)
app.use(cookieParser());

// JSON + URL-encoded body parsers (10 MB to comfortably fit AI image uploads
// that pass through multipart, although that's handled by Multer)
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ============================================================
// 3. Health check
// ============================================================
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Flora Fusion API is healthy 🌿",
    timestamp: new Date().toISOString(),
  });
});

// ============================================================
// 4. Feature routes
// ============================================================
app.use("/api/auth", authRoute);
app.use("/api/users", userRoute);
app.use("/api/categories", categoryRoute);
app.use("/api/products", productRoute);
app.use("/api/orders", orderRoute);
app.use("/api/reviews", reviewRoute);
app.use("/api/wishlist", wishlistRoute);
app.use("/api/payments", paymentRoute);
app.use("/api/coupons", couponRoute);
app.use("/api/settings", settingsRoute);
app.use("/api/admin", adminRoute);
app.use("/api/reports", reportRoute);

// AI features
app.use("/api/plant-identifier", plantIdentifierRoute);
app.use("/api/chatbot", chatbotRoute);
app.use("/api/recommendation-quiz", recommendationQuizRoute);
app.use("/api/disease-diagnosis", diseaseDiagnosisRoute);
app.use("/api/description-generator", descriptionGeneratorRoute);
app.use("/api/ai-analytics", aiAnalyticsRoute);

// My Garden
app.use("/api/my-garden", myGardenRoute);

// ============================================================
// 5. 404 fallback
// ============================================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ============================================================
// 6. Global error handler — MUST be the last middleware
// ============================================================
app.use(errorHandler);

// ============================================================
// 7. Start server (after DB is connected)
// ============================================================
const PORT = process.env.PORT || 5000;

connectMongoDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🌿 Flora Fusion API running on http://localhost:${PORT}`);
      console.log(`🌱 Environment: ${process.env.NODE_ENV || "development"}`);
    });
  })
  .catch((err) => {
    console.error("❌ Failed to start server:", err);
    process.exit(1);
  });

// Catch unhandled promise rejections so the process doesn't silently die
process.on("unhandledRejection", (reason) => {
  console.error("⚠️ Unhandled Promise Rejection:", reason);
});
