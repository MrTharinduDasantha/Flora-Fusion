// ------------------------------------------------------------
// Generates a PDF invoice for an order using PDFKit. The output
// is streamed straight to the HTTP response so we don't keep
// files on disk.
// ------------------------------------------------------------

import PDFDocument from "pdfkit";

/**
 * Stream an invoice PDF for `order` directly into `res`.
 * @param {object} order   - A populated Order document
 * @param {Response} res   - Express response
 */
export const streamInvoicePdf = (order, res) => {
  const doc = new PDFDocument({ size: "A4", margin: 50 });

  // Set response headers so the browser downloads the file
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="invoice-${order.orderId}.pdf"`,
  );

  // Pipe the PDF stream straight to the client
  doc.pipe(res);

  // ----- Header -----
  doc.fillColor("#d4a857").fontSize(26).text("FLORA FUSION", { align: "left" });

  doc
    .fillColor("#555")
    .fontSize(10)
    .text("Ornamental Plant Boutique", { align: "left" });

  doc.moveDown(2);

  // ----- Invoice meta -----
  doc.fillColor("#000").fontSize(14).text(`Invoice ${order.orderId}`);
  doc.fontSize(10).fillColor("#555");
  doc.text(`Date: ${new Date(order.createdAt).toLocaleDateString()}`);
  doc.text(`Status: ${order.status}`);
  doc.text(`Payment: ${order.paymentStatus}`);

  doc.moveDown();

  // ----- Bill-to -----
  doc.fillColor("#000").fontSize(12).text("Bill To:", { underline: true });
  doc.fillColor("#333").fontSize(10);
  doc.text(order.shippingAddress.fullName);
  doc.text(order.shippingAddress.addressLine1);
  if (order.shippingAddress.addressLine2)
    doc.text(order.shippingAddress.addressLine2);
  doc.text(
    `${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.postalCode}`,
  );
  doc.text(order.shippingAddress.country);
  doc.text(`Phone: ${order.shippingAddress.phone}`);

  doc.moveDown(2);

  // ----- Items table -----
  const tableTop = doc.y;
  const leftX = 50;
  const colItem = 50;
  const colQty = 320;
  const colPrice = 380;
  const colTotal = 470;

  // Table header
  doc.fontSize(11).fillColor("#000");
  doc.text("Item", colItem, tableTop);
  doc.text("Qty", colQty, tableTop);
  doc.text("Price", colPrice, tableTop);
  doc.text("Total", colTotal, tableTop);

  doc
    .moveTo(leftX, tableTop + 15)
    .lineTo(545, tableTop + 15)
    .stroke("#d4a857");

  // Table rows
  let y = tableTop + 25;
  doc.fontSize(10).fillColor("#333");
  order.items.forEach((it) => {
    doc.text(`${it.name} (${it.variantSize})`, colItem, y, { width: 260 });
    doc.text(String(it.quantity), colQty, y);
    doc.text(`$${it.unitPrice.toFixed(2)}`, colPrice, y);
    doc.text(`$${it.lineTotal.toFixed(2)}`, colTotal, y);
    y += 22;
  });

  // ----- Totals -----
  doc.moveTo(leftX, y).lineTo(545, y).stroke("#d4a857");
  y += 10;

  const printLine = (label, value, bold = false) => {
    doc.fontSize(bold ? 12 : 10).fillColor(bold ? "#000" : "#555");
    doc.text(label, 380, y);
    doc.text(value, colTotal, y);
    y += 16;
  };

  printLine("Subtotal:", `$${order.subtotal.toFixed(2)}`);
  if (order.discount > 0)
    printLine("Discount:", `- $${order.discount.toFixed(2)}`);
  if (order.shippingFee > 0)
    printLine("Shipping:", `$${order.shippingFee.toFixed(2)}`);
  if (order.tax > 0) printLine("Tax:", `$${order.tax.toFixed(2)}`);
  printLine("Total:", `$${order.total.toFixed(2)}`, true);

  // ----- Footer -----
  doc.moveDown(4);
  doc
    .fontSize(9)
    .fillColor("#999")
    .text("Thank you for choosing Flora Fusion. 🌿", 50, 770, {
      align: "center",
    });

  doc.end();
};
