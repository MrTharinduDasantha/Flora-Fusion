// ------------------------------------------------------------
// Initialises the Stripe SDK with the secret key from .env.
// This single instance is imported wherever payments are handled.
// ------------------------------------------------------------

import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2024-11-20.acacia", // Pin API version for stability
});

export default stripe;
