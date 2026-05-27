// ------------------------------------------------------------
// CRITICAL: Stripe requires the original, untouched request body
// in order to verify the webhook signature. We therefore use
// express.raw() at the route level instead of the global JSON
// parser. This route must be mounted in server.js BEFORE
// express.json() runs.
// ------------------------------------------------------------

import express from "express";
import { handleStripeWebhook } from "../controllers/stripeWebhook.controller.js";

const router = express.Router();

router.post(
  "/webhook",
  express.raw({ type: "application/json" }), // raw body parser — NOT express.json
  handleStripeWebhook,
);

export default router;
