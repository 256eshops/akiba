import { member } from "../../../lib/db";
import { requireValue as check } from "../../../lib/ak-config";
import { act } from "../../../lib/scholar/courses";
import { upload, media } from "../../../lib/scholar/files";
import { certificate } from "../../../lib/scholar/read";
import { printCertificate } from "../../../lib/scholar/print";

export const config = {
  api: { bodyParser: { sizeLimit: "1800kb" }, responseLimit: false },
};
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Robots-Tag", "noindex");
  try {
    const { action, id } = req.query;
    if (action === "certificate" || action === "media") {
      check(["GET", "HEAD"].includes(req.method), "GET required.", 405);
      if (action === "media")
        return await media(req, res, await member(req), id);
      const record = await certificate(id);
      check(record, "Certificate not found.", 404);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="AKIBA-' + record.code + '.pdf"',
      );
      return res.send(await printCertificate(record, req.headers));
    }
    check(req.method === "POST", "POST required.", 405);
    check(
      req.headers["content-type"]?.split(";")[0] === "application/json" &&
        (!req.headers.origin ||
          new URL(req.headers.origin).host === req.headers.host),
      "Invalid request.",
      403,
    );
    check(
      ["upload", "course"].includes(action) &&
        req.body &&
        typeof req.body.action === "string",
      "Invalid action.",
    );
    const user = await member(req);
    return res.json(await (action === "upload" ? upload : act)(user, req.body));
  } catch (e) {
    if (res.headersSent) return res.destroy();
    if (!e.http) console.error("Scholar request failed", e.code || e.name);
    return res.status(e.http || 500).json({
      error: e.http
        ? e.message
        : "Could not process this request. Please retry.",
    });
  }
}
