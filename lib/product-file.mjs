// Android document providers can return a numeric name and a generic MIME type.
// The server still validates and renders the complete PDF before accepting it.
export async function productFile(file) {
  const name = file.name.trim() || "download";
  const type = file.type.toLowerCase().split(";")[0];
  let header;
  try {
    header = await file.slice(0, 5).text();
  } catch {
    throw Error(
      "Cannot read " +
        name +
        ". Download it to your device and select it again.",
    );
  }
  if (header === "%PDF-")
    return { kind: "pdf", name: /\.pdf$/i.test(name) ? name : name + ".pdf" };
  if (/\.pdf$/i.test(name) || type === "application/pdf")
    throw Error(
      name +
        " is not a readable PDF. Export the book as a PDF and select it again.",
    );
  if (/\.zip$/i.test(name) || type === "application/zip")
    return { kind: "zip", name };
  if (type.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif)$/i.test(name))
    return { kind: "image", name };
  if (type.startsWith("audio/") || /\.(mp3|m4a|ogg|wav|flac|aac)$/i.test(name))
    return { kind: "audio", name };
  return { kind: null, name };
}
