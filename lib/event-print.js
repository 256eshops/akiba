import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { eventTime } from "./event-format";

export const makeQR = (code) =>
  QRCode.toBuffer(code, { margin: 4, width: 420, errorCorrectionLevel: "M" });

export async function ticketPDF(booking) {
  const file = await PDFDocument.create();
  file.setTitle("AKIBA tickets");
  const bold = await file.embedFont(StandardFonts.HelveticaBold);
  const regular = await file.embedFont(StandardFonts.Helvetica);
  for (const pass of booking.passes) {
    const page = file.addPage([420, 630]);
    const text = (value, y, size = 13, font = regular) => {
      const str = String(value)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\x20-\x7e]/g, " ");
      page.drawText(str, {
        x: 30,
        y,
        size: Math.min(size, 360 / font.widthOfTextAtSize(str, 1)),
        font,
        color: rgb(0.05, 0.21, 0.14),
      });
    };
    page.drawRectangle({
      x: 0,
      y: 618,
      height: 12,
      width: 420,
      color: rgb(1, 0.5, 0.09),
    });
    text("AKIBA   /   ADMIT ONE", 578, 16, bold);
    text(booking.title, 540, 24, bold);
    text(eventTime(booking.starts) + " EAT", 512, 14, bold);
    const venue = booking.venue.match(/.{1,55}(?:\s|$)|.{1,55}/g) || [];
    venue.forEach((line, i) => text(line, 490 - i * 14, 12));
    const qr = await file.embedPng(await makeQR(pass.code));
    page.drawImage(qr, { x: 88, y: 193, width: 244, height: 244 });
    text(pass.code.match(/.{4}/g).join(" "), 178, 12, bold);
    text(pass.attendee, 133, 20, bold);
    text(booking.tier, 108, 14);
    text("One admission only. Keep this code private.", 65, 12, bold);
    text("Booking " + booking.booking, 43, 10);
    if (!["free", "live"].includes(booking.mode))
      text("TEST TICKET", 18, 11, bold);
  }
  return Buffer.from(await file.save());
}
