import { useAction } from "./Uganda";

async function compress(file) {
  if (!file.size) return undefined;
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw Error("Choose a JPG, PNG or WebP photo up to 15 MB.");
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw Error("Unable to open this photo. Try a JPG.");
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 1440 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.88, 0.75, 0.6, 0.45]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length <= 700000) return data;
  }
  throw Error("This photo is too large. Try a smaller image.");
}

export default function VendorForm({ children, id }) {
  const { run, error, busy } = useAction();
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const action = e.nativeEvent.submitter?.value || "saveProfile";
    for (const k of ["accept", "identity", "payout"])
      data[k] = data[k] === "yes";
    run(async () => {
      for (const key of ["portrait", "document"])
        if (data[key] instanceof File) data[key] = await compress(data[key]);
      const response = await fetch("/api/v1/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, action, id }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Could not save changes.");
      if (id) location.reload();
      else
        location.assign(
          "/account?apply=1" + (action === "saveProfile" ? "&saved=1" : ""),
        );
    });
  }
  return (
    <form method="post" onSubmit={submit} className="ug-stack">
      <fieldset className="ug-stack ak-vendor-fields" disabled={busy}>
        {children}
      </fieldset>
      {error}
    </form>
  );
}
