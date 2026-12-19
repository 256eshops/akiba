import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import sharp from "sharp";
import { getDocumentProxy, renderPageAsImage } from "unpdf";
import { masked } from "./uganda";
import { digest } from "./db";
import { requireValue as check } from "./ak-config";

async function render(doc, page, width) {
  const viewport = (await doc.getPage(page)).getViewport({ scale: 1 });
  check(
    viewport.width > 0 &&
      viewport.height > 0 &&
      viewport.height / viewport.width < 12,
    "Unsupported PDF dimensions.",
  );
  return renderPageAsImage(doc, page, {
    width,
    canvasImport: () => import("@napi-rs/canvas"),
    maxCanvasPixels: 14000000,
  });
}
export async function previews(bytes) {
  const doc = await getDocumentProxy(new Uint8Array(bytes), {
    isEvalSupported: false,
  });
  try {
    check(doc.numPages > 0, "Empty PDF.");
    const images = [];
    // A short work must never be exposed in full. For longer works the locked
    // sample stands in for the rest, which are never sent to a public browser.
    for (let n = 1; n <= Math.min(3, doc.numPages); n++) {
      const locked = n === Math.min(3, doc.numPages);
      const image = sharp(await render(doc, n, locked ? 300 : 660));
      if (locked) image.blur(10);
      images.push(await image.webp({ quality: 70 }).toBuffer());
    }
    return { pages: doc.numPages, images };
  } finally {
    await doc.cleanup();
  }
}
export async function stamp(bytes, order) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const buyer = order.buyer_name
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "")
    .slice(0, 54);
  const day = new Date(Number(order.paid)).toISOString().slice(0, 10);
  const line =
    "AKIBA  /  " +
    buyer +
    "  /  " +
    masked(order.phone).replaceAll("•", "*") +
    "  /  " +
    day +
    "  /  " +
    order.id;
  pdf.setAuthor("AKIBA");
  pdf.setTitle(order.title);
  pdf.setKeywords([order.license, digest(order.license + order.phone)]);
  for (const page of pdf.getPages()) {
    const { x, y, width, height } = page.getCropBox();
    const size = Math.min(
      24,
      (Math.min(width, height) * 1.16) / font.widthOfTextAtSize(line, 1),
    );
    const span = font.widthOfTextAtSize(line, size) * Math.SQRT1_2;
    page.drawText(line, {
      x: x + (width - span) / 2,
      y: y + (height - span) / 2,
      size,
      font,
      rotate: degrees(45),
      opacity: 0.18,
      color: rgb(0.1, 0.1, 0.1),
    });
    const footer =
      "AKIBA  |  " +
      order.license +
      "  |  " +
      day +
      "  |  Licensed copy - do not distribute";
    page.drawText(footer, {
      x: x + width * 0.05,
      y: y + height * 0.02,
      font,
      size: Math.min(9, (width * 0.9) / font.widthOfTextAtSize(footer, 1)),
      opacity: 0.78,
    });
  }
  return Buffer.from(await pdf.save());
}
export async function viewPage(bytes, n) {
  const doc = await getDocumentProxy(new Uint8Array(bytes), {
    isEvalSupported: false,
  });
  try {
    check(
      Number.isInteger(n) && n > 0 && n <= doc.numPages,
      "Page unavailable.",
      404,
    );
    return sharp(await render(doc, n, 1100))
      .webp({ quality: 84 })
      .toBuffer();
  } finally {
    await doc.cleanup();
  }
}
