// Reference files are read on demand in the browser and never submitted.
const limit = 6000;
async function pdfText(data) {
  const { getDocument } = await import("unpdf/pdfjs");
  const loading = getDocument({
    data,
    isEvalSupported: false,
    useWorkerFetch: false,
    disableFontFace: true,
  });
  try {
    const doc = await loading.promise;
    let text = "";
    for (
      let i = 1;
      i <= Math.min(doc.numPages, 5) && text.length < limit;
      i++
    ) {
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      text += items.map((item) => item.str || "").join(" ") + "\n";
      page.cleanup();
    }
    return text;
  } finally {
    await loading.destroy();
  }
}

async function wordText(data) {
  const { unzipSync, strFromU8 } = await import("fflate");
  const main = "word/document.xml";
  const extracted = unzipSync(data, {
    filter: (entry) =>
      entry.name === main && entry.originalSize <= 4 * 1024 * 1024,
  });
  if (!extracted[main]) return "";
  const xml = strFromU8(extracted[main]);
  if (/<!DOCTYPE/i.test(xml)) return "";
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) return "";
  let text = "";
  for (const paragraph of doc.getElementsByTagNameNS("*", "p")) {
    text +=
      Array.from(
        paragraph.getElementsByTagNameNS("*", "t"),
        (node) => node.textContent,
      ).join("") + "\n";
    if (text.length >= limit) break;
  }
  return text;
}

export async function readReferences(files) {
  if (files.length > 3) throw Error("Choose up to three documents.");
  const excerpts = [];
  for (const file of files) {
    if (file.size > 5 * 1024 * 1024)
      throw Error("Choose files up to 5 MB each.");
    const ext = file.name.toLowerCase().split(".").pop();
    if (!["txt", "md", "pdf", "docx"].includes(ext))
      throw Error("Choose PDF, Word (.docx), TXT or Markdown files.");
    let text;
    try {
      if (ext === "txt" || ext === "md")
        text = await file.slice(0, limit * 4).text();
      else {
        const data = new Uint8Array(await file.arrayBuffer());
        text = ext === "pdf" ? await pdfText(data) : await wordText(data);
      }
    } catch {
      throw Error(
        "Could not read " + file.name + ". Paste the relevant text instead.",
      );
    }
    const excerpt = text
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, Math.floor(limit / files.length));
    if (!excerpt || excerpt.includes("\0"))
      throw Error(
        "No readable text in " +
          file.name +
          ". Paste the relevant text instead.",
      );
    excerpts.push(excerpt);
  }
  return excerpts.join("\n\n").slice(0, limit);
}
