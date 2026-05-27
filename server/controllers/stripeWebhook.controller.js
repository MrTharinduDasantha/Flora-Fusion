// ------------------------------------------------------------
// Receives webhook events from Stripe. The associated route must
// be mounted with express.raw({type: "application/json"}) BEFORE
// express.json() so we can verify the signature against the
// untouched request body.
//
// Events handled:
//   - checkout.session.completed   → mark order Paid+Confirmed,
//                                    decrement stock, email user
//   - checkout.session.expired     → cancel the pending order
//   - payment_intent.payment_failed→ mark order as failed
// ------------------------------------------------------------

import asyncHandler from "express-async-handler";

import stripe from "../configs/stripe.config.js";
import Order from "../models/order.model.js";
import Payment from "../models/payment.model.js";
import Product from "../models/product.model.js";
import Coupon from "../models/coupon.model.js";
import User from "../models/user.model.js";

import { sendOrderConfirmationEmail } from "../utils/email.util.js";

// ============================================================
// POST /api/stripe/webhook
// ============================================================
export const handleStripeWebhook = asyncHandler(async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;

  // ----- Verify the signature using the raw body -----
  try {
    event = stripe.webhooks.constructEvent(
      req.body, // raw Buffer thanks to express.raw()
      sig,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    console.error("⚠️ Stripe signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Always respond 200 to Stripe quickly — they retry otherwise.
  // We log and swallow errors that happen inside the handlers.

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event);
        break;
      case "checkout.session.expired":
        await handleCheckoutExpired(event);
        break;
      case "payment_intent.payment_failed":
        await handlePaymentFailed(event);
        break;
      default:
        // Unhandled event types are perfectly fine
        console.log(`ℹ️ Unhandled Stripe event: ${event.type}`);
    }
  } catch (err) {
    console.error(`❌ Webhook handler error for ${event.type}:`, err);
  }

  res.status(200).json({ received: true });
});

// ----------------------------------------------------------------
// checkout.session.completed
// ----------------------------------------------------------------
const handleCheckoutCompleted = async (event) => {
  const session = event.data.object;
  const { orderMongoId, orderId } = session.metadata || {};

  if (!orderMongoId) {
    console.warn("⚠️ checkout.session.completed missing metadata.orderMongoId");
    return;
  }

  const order = await Order.findById(orderMongoId);
  if (!order) {
    console.warn(`⚠️ Order ${orderMongoId} not found for completed session.`);
    return;
  }

  // ----- Idempotency: if we've already processed this event, bail -----
  if (order.paymentStatus === "Paid") {
    console.log(`ℹ️ Order ${orderId} already marked paid — skipping.`);
    return;
  }

  // ----- Create the Payment record -----
  const payment = await Payment.create({
    order: order._id,
    user: order.user,
    stripeSessionId: session.id,
    stripePaymentIntentId: session.payment_intent || "",
    amount: order.total,
    currency: (session.currency || "usd").toLowerCase(),
    status: "succeeded",
    method: "card",
    lastEventId: event.id,
  });

  // ----- Update the order -----
  order.paymentStatus = "Paid";
  order.paymentRef = payment._id;
  order.status = "Confirmed";
  order.statusHistory.push({
    status: "Confirmed",
    note: "Payment received via Stripe.",
    changedAt: new Date(),
  });
  await order.save();

  // ----- Decrement stock for every item -----
  await Promise.all(
    order.items.map(async (item) => {
      const product = await Product.findById(item.product);
      if (!product) return;
      const variant = product.variants.find((v) => v.size === item.variantSize);
      if (variant) {
        variant.stock = Math.max(0, variant.stock - item.quantity);
        await product.save();
      }
    }),
  );

  // ----- Bump coupon usedCount if applicable -----
  if (order.coupon?.code) {
    await Coupon.updateOne(
      { code: order.coupon.code },
      { $inc: { usedCount: 1 } },
    );
  }

  // ----- Email the customer (best-effort) -----
  try {
    const user = await User.findById(order.user);
    if (user?.email) {
      await sendOrderConfirmationEmail(user.email, {
        name: user.name,
        orderId: order.orderId,
        total: order.total,
        items: order.items,
      });
    }
  } catch (e) {
    console.error("⚠️ Confirmation email failed:", e.message);
  }

  console.log(`✅ Order ${orderId} confirmed via Stripe.`);
};

// ----------------------------------------------------------------
// checkout.session.expired — user closed Stripe without paying
// ----------------------------------------------------------------
const handleCheckoutExpired = async (event) => {
  const session = event.data.object;
  const { orderMongoId } = session.metadata || {};
  if (!orderMongoId) return;

  const order = await Order.findById(orderMongoId);
  if (!order || order.paymentStatus === "Paid") return;

  order.status = "Cancelled";
  order.paymentStatus = "Failed";
  order.statusHistory.push({
    status: "Cancelled",
    note: "Checkout session expired without payment.",
    changedAt: new Date(),
  });
  await order.save();

  console.log(`ℹ️ Order ${order.orderId} cancelled (session expired).`);
};

// ----------------------------------------------------------------
// payment_intent.payment_failed
// ----------------------------------------------------------------
const handlePaymentFailed = async (event) => {
  const pi = event.data.object;

  // Try to find the order via payment_intent → session → metadata
  const sessions = await stripe.checkout.sessions.list({
    payment_intent: pi.id,
    limit: 1,
  });
  const session = sessions.data?.[0];
  if (!session) return;

  const { orderMongoId } = session.metadata || {};
  if (!orderMongoId) return;

  const order = await Order.findById(orderMongoId);
  if (!order || order.paymentStatus === "Paid") return;

  order.paymentStatus = "Failed";
  order.statusHistory.push({
    status: order.status,
    note: "Payment failed.",
    changedAt: new Date(),
  });
  await order.save();

  console.log(`⚠️ Order ${order.orderId} payment failed.`);
};
