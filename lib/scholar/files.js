import { randomUUID } from "node:crypto";
import { query, transaction } from "../db";
import { requireValue as check } from "../ak-config";
import { chunkBytes } from "../uganda";
import {
  courseRow,
  enrollment,
  requireOwner,
  text,
  uuid,
  lock,
  staffAccess,
} from "./access";
import { lessons, unlocked, formats, fileLimit, mediaKinds } from "./model";

function matches(mime, b) {
  const prefix = b.subarray(0, 16);
  const sig = prefix.toString("hex");
  if (mime === "video/mp4") return prefix.toString("ascii", 4, 8) === "ftyp";
  if (mime === "video/webm") return sig.startsWith("1a45dfa3");
  if (mime === "audio/mpeg")
    return sig.startsWith("494433") || (b[0] === 255 && (b[1] & 224) === 224);
  if (mime === "application/pdf") return sig.startsWith("255044462d");
  if (mime === "image/png") return sig.startsWith("89504e470d0a1a0a");
  if (mime === "image/jpeg") return sig.startsWith("ffd8ff");
  if (mime === "image/webp")
    return (
      sig.startsWith("52494646") && prefix.toString("ascii", 8, 12) === "WEBP"
    );
  if (mime === "text/plain") return !b.includes(0);
  return sig.startsWith("504b0304");
}
export async function upload(user, body) {
  check(user, "Sign in first.", 401);
  const { action, id } = body;
  if (action === "begin") {
    const row = await courseRow(query, id);
    const { bytes, purpose } = body;
    if (purpose === "submission") {
      const n = await enrollment(query, id, user.id);
      check(
        lessons(n.course).some(
          (l) =>
            l.type === "Assignment" &&
            !n.progress[l.id]?.done &&
            unlocked(n.course, n.progress, l.id),
        ),
        "No open assignment.",
        403,
      );
    } else {
      requireOwner(user, row);
      check(
        !row.blocked && ["cover", "video", "file"].includes(purpose),
        "Upload unavailable.",
        403,
      );
    }
    const filename = text(body.filename, 180, true).replace(/[^\w .-]/g, "_");
    const ext = filename.split(".").pop().toLowerCase();
    check(
      mediaKinds[purpose === "submission" ? "file" : purpose].includes(ext),
      "Unsupported file type.",
    );
    check(
      Number.isSafeInteger(bytes) &&
        bytes > 0 &&
        bytes <= fileLimit(purpose) * chunkBytes,
      "File is empty or too large.",
    );
    const file = randomUUID();
    await query(
      "INSERT INTO ak_sc_files(id,course,owner,purpose,filename,mime,bytes,created) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      file,
      id,
      user.id,
      purpose,
      filename,
      formats[ext],
      bytes,
      Date.now(),
    );
    return { id: file };
  }
  return transaction(async (run) => {
    check(typeof id === "string" && uuid.test(id), "Invalid upload.");
    const [f] = await run(
      "SELECT * FROM ak_sc_files f WHERE f.id=$1 AND f.owner=$2 AND f.ready=0" +
        lock("f"),
      id,
      user.id,
    );
    check(f, "Upload not found.", 404);
    if (action === "part") {
      const { part, data } = body;
      check(
        Number.isSafeInteger(part) &&
          part >= 0 &&
          part * chunkBytes < f.bytes &&
          typeof data === "string",
        "Invalid part.",
      );
      const raw = Buffer.from(data, "base64");
      check(
        raw.length === Math.min(chunkBytes, f.bytes - part * chunkBytes),
        "Incomplete part.",
      );
      if (!part)
        check(
          matches(f.mime, raw),
          "The file contents do not match its extension.",
        );
      await run(
        "INSERT INTO ak_sc_parts VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        id,
        part,
        raw.toString("base64"),
      );
      return { ok: true };
    }
    const [result] = await run(
      "SELECT count(*) AS n FROM ak_sc_parts WHERE file_id=$1",
      id,
    );
    check(
      action === "finish" &&
        Number(result.n) === Math.ceil(f.bytes / chunkBytes),
      "Upload incomplete.",
    );
    if (f.purpose === "cover") {
      const parts = await run(
        "SELECT content FROM ak_sc_parts WHERE file_id=$1 ORDER BY part",
        id,
      );
      const sharp = (await import("sharp")).default;
      const cover = await sharp(
        Buffer.concat(parts.map((p) => Buffer.from(p.content, "base64"))),
        { limitInputPixels: 40000000 },
      )
        .rotate()
        .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
        .webp()
        .toBuffer()
        .catch(() => null);
      check(cover, "Unable to read this cover.");
      f.mime = "image/webp";
      f.bytes = cover.length;
      await run("DELETE FROM ak_sc_parts WHERE file_id=$1", id);
      for (let i = 0; i < cover.length; i += chunkBytes)
        await run(
          "INSERT INTO ak_sc_parts VALUES($1,$2,$3)",
          id,
          i / chunkBytes,
          cover.subarray(i, i + chunkBytes).toString("base64"),
        );
    }
    await run(
      "UPDATE ak_sc_files SET ready=1,mime=$2,bytes=$3 WHERE id=$1",
      id,
      f.mime,
      f.bytes,
    );
    return { id, filename: f.filename, mime: f.mime, bytes: f.bytes };
  });
}
function attached(l, id) {
  return l.video?.id === id || l.files.some((f) => f.id === id);
}
async function authorize(user, f) {
  const row = await courseRow(query, f.course);
  if (user?.id === row.owner && user.roles.includes("vendor")) {
    if (f.owner === user.id) return;
    if (f.purpose === "submission") {
      const n = await enrollment(query, f.course, f.owner);
      if (Object.values(n.progress).some((p) => p.file?.id === f.id)) return;
    }
  }
  const current = row.syllabus && JSON.parse(row.syllabus);
  if (row.listed && current?.cover?.id === f.id) return;
  if (
    staffAccess(user) &&
    current &&
    (current.cover?.id === f.id ||
      lessons(current).some((l) => attached(l, f.id)))
  )
    return;
  check(user, "Enrollment required.", 403);
  const n = await enrollment(query, f.course, user.id);
  if (n.course.cover?.id === f.id || f.owner === user.id) return;
  check(
    lessons(n.course).some(
      (l) => attached(l, f.id) && unlocked(n.course, n.progress, l.id),
    ),
    "Lesson unavailable.",
    403,
  );
}

export async function media(req, res, user, id) {
  check(typeof id === "string" && uuid.test(id), "File not found.", 404);
  const [f] = await query(
    "SELECT * FROM ak_sc_files WHERE id=$1 AND ready=1",
    id,
  );
  check(f, "File not found.", 404);
  await authorize(user, f);
  let start = 0,
    end = f.bytes - 1;
  if (req.headers.range) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (range && (range[1] || range[2])) {
      if (!range[1]) start = Math.max(0, f.bytes - Number(range[2]));
      else {
        start = Number(range[1]);
        if (range[2]) end = Math.min(end, Number(range[2]));
      }
    } else start = f.bytes;
    if (start > end) {
      res.setHeader("Content-Range", "bytes */" + f.bytes);
      return res.status(416).end();
    }
    res.status(206);
    res.setHeader(
      "Content-Range",
      "bytes " + start + "-" + end + "/" + f.bytes,
    );
  }
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", f.mime);
  res.setHeader("Content-Length", end - start + 1);
  const inline =
    f.purpose === "video" || f.purpose === "cover" || f.mime === "audio/mpeg";
  res.setHeader(
    "Content-Disposition",
    (inline ? "inline" : "attachment") + '; filename="' + f.filename + '"',
  );
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  if (req.method === "HEAD") return res.end();
  for (
    let i = Math.floor(start / chunkBytes);
    i <= Math.floor(end / chunkBytes);
    i++
  ) {
    if (res.destroyed) return;
    const [part] = await query(
      "SELECT content FROM ak_sc_parts WHERE file_id=$1 AND part=$2",
      id,
      i,
    );
    const buffer = Buffer.from(part.content, "base64");
    const offset = i * chunkBytes;
    if (
      !res.write(
        buffer.subarray(Math.max(0, start - offset), end - offset + 1),
      ) &&
      !res.destroyed
    )
      await new Promise((resolve) => {
        function ready() {
          res.off("drain", ready);
          res.off("close", ready);
          resolve();
        }
        res.once("drain", ready);
        res.once("close", ready);
      });
  }
  res.end();
}
