// ------------------------------------------------------------
// Nodemailer wrapper plus branded dark-botanical email templates
// for the major transactional emails:
//   - OTP (forgot password)
//   - Order confirmation
//   - Order status update (shipped / delivered / cancelled)
// ------------------------------------------------------------

import nodemailer from "nodemailer";

// ----- Transporter (singleton) -----
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: false, // STARTTLS
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ----- Shared HTML chrome (dark, botanical, brass-gold) -----
const wrap = (innerHtml, title = "Flora Fusion") => `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#0b0f0d;font-family:'Helvetica Neue',Arial,sans-serif;color:#e8e6df;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0b0f0d;padding:40px 0;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="background-color:#111714;border:1px solid #1f2a25;border-radius:12px;overflow:hidden;">
            <!-- Header -->
            <tr>
              <td align="center" style="padding:32px;background:linear-gradient(135deg,#11201a,#1a2e26);border-bottom:1px solid #1f2a25;">
                <h1 style="margin:0;font-family:Georgia,serif;color:#d4a857;font-size:28px;letter-spacing:2px;">🌿 FLORA FUSION</h1>
                <p style="margin:8px 0 0;color:#8aa399;font-size:13px;letter-spacing:1px;">Ornamental Beauty · Curated With Love</p>
              </td>
            </tr>
            <!-- Body -->
            <tr>
              <td style="padding:32px;color:#e8e6df;font-size:15px;line-height:1.7;">
                ${innerHtml}
              </td>
            </tr>
            <!-- Footer -->
            <tr>
              <td align="center" style="padding:24px;background-color:#0d1311;border-top:1px solid #1f2a25;color:#6f857c;font-size:12px;">
                © ${new Date().getFullYear()} Flora Fusion · This is an automated email, please do not reply.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

// ----- Public send function -----
/**
 * Low-level send helper. All template senders below use this.
 */
export const sendEmail = async ({ to, subject, html }) => {
  return transporter.sendMail({
    from: process.env.SMTP_FROM || `"Flora Fusion" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  });
};

// ----- Forgot-password OTP -----
export const sendOtpEmail = async (to, otp, name = "there") => {
  const html = wrap(
    `
    <h2 style="color:#d4a857;font-family:Georgia,serif;margin-top:0;">Reset your password</h2>
    <p>Hi ${name},</p>
    <p>We received a request to reset your Flora Fusion password. Use the verification code below to continue:</p>
    <div style="margin:24px 0;padding:18px;background-color:#1a2820;border:1px dashed #d4a857;border-radius:8px;text-align:center;">
      <span style="font-size:32px;letter-spacing:8px;color:#d4a857;font-weight:bold;">${otp}</span>
    </div>
    <p style="color:#8aa399;font-size:13px;">This code expires in 10 minutes. If you didn't request a reset, you can safely ignore this email.</p>
  `,
    "Reset your password",
  );

  return sendEmail({ to, subject: "Flora Fusion — Password Reset Code", html });
};

// ----- Order confirmation -----
export const sendOrderConfirmationEmail = async (
  to,
  { name, orderId, total, items },
) => {
  const itemsHtml = items
    .map(
      (it) => `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid #1f2a25;color:#e8e6df;">${it.name} <span style="color:#8aa399;">× ${it.quantity}</span></td>
      <td style="padding:8px 0;border-bottom:1px solid #1f2a25;color:#d4a857;text-align:right;">$${it.lineTotal.toFixed(2)}</td>
    </tr>`,
    )
    .join("");

  const html = wrap(
    `
    <h2 style="color:#d4a857;font-family:Georgia,serif;margin-top:0;">Thank you for your order, ${name}! 🌿</h2>
    <p>Your order <strong style="color:#d4a857;">${orderId}</strong> has been confirmed and is being prepared for shipping.</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
      ${itemsHtml}
      <tr>
        <td style="padding:14px 0;color:#e8e6df;font-weight:bold;">Total</td>
        <td style="padding:14px 0;color:#d4a857;font-weight:bold;text-align:right;font-size:18px;">$${total.toFixed(2)}</td>
      </tr>
    </table>
    <p style="margin-top:24px;color:#8aa399;font-size:13px;">You'll receive another email once your order ships.</p>
  `,
    "Order Confirmed",
  );

  return sendEmail({ to, subject: `Order Confirmed — ${orderId}`, html });
};

// ----- Status update -----
export const sendOrderStatusEmail = async (
  to,
  { name, orderId, status, note = "" },
) => {
  const html = wrap(
    `
    <h2 style="color:#d4a857;font-family:Georgia,serif;margin-top:0;">Your order is now ${status} 🌱</h2>
    <p>Hi ${name},</p>
    <p>Your order <strong style="color:#d4a857;">${orderId}</strong> status has been updated to <strong>${status}</strong>.</p>
    ${note ? `<p style="color:#8aa399;">Note: ${note}</p>` : ""}
    <p style="margin-top:24px;">You can view full order details by logging into your Flora Fusion account.</p>
  `,
    `Order ${status}`,
  );

  return sendEmail({ to, subject: `Order ${status} — ${orderId}`, html });
};

export default sendEmail;
