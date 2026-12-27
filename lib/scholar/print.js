import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { shareOrigin } from "../app-origin.mjs";

export async function printCertificate(record, headers) {
  const doc = await PDFDocument.create();
  doc.setTitle("AKIBA Scholar • Certificate of completion");
  const page = doc.addPage([842, 595]);
  const serif = await doc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const green = rgb(0.06, 0.26, 0.19),
    gold = rgb(0.77, 0.39, 0.09);
  const center = (str, y, size, font = sans, color = green) => {
    const chars = new Set(font.getCharacterSet());
    const value =
      Array.from(str.replace(/\s+/g, " "))
        .map((c) =>
          chars.has(c.codePointAt(0))
            ? c
            : c.normalize("NFKD").replace(/[^\x20-\x7e]/g, ""),
        )
        .join("") || "See verified record";
    const scale = Math.min(size, 710 / font.widthOfTextAtSize(value, 1));
    page.drawText(value, {
      x: (842 - font.widthOfTextAtSize(value, scale)) / 2,
      y,
      size: scale,
      font,
      color,
    });
  };
  page.drawRectangle({
    x: 0,
    y: 0,
    width: 842,
    height: 595,
    color: rgb(1, 0.99, 0.96),
  });
  for (const inset of [18, 25])
    page.drawRectangle({
      x: inset,
      y: inset,
      width: 842 - 2 * inset,
      height: 595 - 2 * inset,
      borderColor: inset === 18 ? green : gold,
      borderWidth: inset === 18 ? 4 : 1,
    });
  center("A K I B A     /     S C H O L A R", 516, 16, sans, gold);
  center("Certificate of Completion", 447, 44, serif);
  center("This certifies that", 393, 16);
  center(record.name, 331, 42, serif);
  center("has successfully completed", 280, 16);
  center(record.title, 229, 32, serif);
  center("Instructor   ·   " + record.instructor, 187, 16);
  center(
    "Issued " +
      new Date(record.completed).toLocaleDateString("en-GB", {
        dateStyle: "long",
        timeZone: "Africa/Kampala",
      }),
    141,
    14,
  );
  const url =
    (shareOrigin(headers) || "https://akiba.agents256.com") +
    "/scholar/verify/" +
    record.code;
  const qr = await doc.embedPng(
    await QRCode.toBuffer(url, { width: 280, margin: 2 }),
  );
  page.drawImage(qr, { x: 699, y: 43, width: 98, height: 98 });
  center("Verify this certificate", 96, 13, sans, gold);
  center(record.code, 71, 12);
  return Buffer.from(await doc.save());
}
