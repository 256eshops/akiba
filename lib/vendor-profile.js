import sharp from "sharp";
import { requireValue as check } from "./ak-config";
import { query } from "./db";

const fields = {
  kind: 12,
  name: 120,
  business: 120,
  registration: 120,
  country: 80,
  city: 80,
  phone: 30,
  goods: 300,
  beneficiary: 120,
  wallet: 30,
  birthDate: 10,
  gender: 40,
  idType: 40,
};

export async function privateProfile(
  member,
  run = query,
  submittedOnly = false,
) {
  const [row] = await run(
    `SELECT details,version,application,CASE WHEN portrait IS NULL THEN 0 ELSE 1 END AS portrait,
    CASE WHEN document IS NULL THEN 0 ELSE 1 END AS document FROM ak_vendor_profiles WHERE member=$1` +
      (submittedOnly ? " AND application IS NOT NULL" : ""),
    member,
  );
  if (!row) return null;
  const details = JSON.parse(row.details);
  return {
    ...row,
    details: submittedOnly
      ? {
          birthDate: details.birthDate,
          gender: details.gender,
          idType: details.idType,
        }
      : details,
  };
}

async function photo(value) {
  if (value === undefined || value === "") return null;
  check(
    typeof value === "string" &&
      value.length <= 700000 &&
      /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(value),
    "Choose a smaller photo.",
  );
  try {
    const image = sharp(Buffer.from(value.split(",")[1], "base64"), {
      limitInputPixels: 16000000,
    });
    const info = await image.metadata();
    if (info.format === "jpeg" && info.width >= 64 && info.height >= 64) {
      // Re-encode, discard metadata and never publish these files as product assets.
      const bytes = await image
        .rotate()
        .resize(1440, 1440, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 87 })
        .toBuffer();
      return bytes.toString("base64");
    }
  } catch {}
  check(false, "Choose a clear, valid photo.");
}

export async function prepareProfile(body) {
  const details = {};
  for (const [key, max] of Object.entries(fields)) {
    const value = body[key] ?? "";
    check(
      typeof value === "string" &&
        value.length <= max &&
        !/[\x00-\x1f]/.test(value),
      "Check the seller details.",
    );
    details[key] = value.trim();
  }
  if (details.kind !== "business") {
    details.business = "";
    details.registration = "";
  }
  if (details.birthDate) {
    const date = new Date(details.birthDate + "T00:00:00Z");
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(details.birthDate) &&
        Number.isFinite(date.valueOf()) &&
        date.toISOString().slice(0, 10) === details.birthDate &&
        details.birthDate >= "1900-01-01" &&
        details.birthDate < new Date().toISOString().slice(0, 10),
      "Enter a valid date of birth in the past.",
    );
  }
  check(
    ["", "National ID", "Passport", "Driving licence"].includes(details.idType),
    "Choose an ID type.",
  );
  return {
    details,
    portrait: await photo(body.portrait),
    document: await photo(body.document),
  };
}

export async function saveProfile(run, user, body, profile, now, apply) {
  const saved = await privateProfile(user.id, run);
  check(
    Number(body.version ?? 0) === (saved?.version ?? 0),
    "This profile changed. Reload before editing.",
    409,
  );
  const { details, portrait, document } = profile;
  let application = null;
  if (body.action === "completeProfile") {
    check(
      details.birthDate &&
        details.idType &&
        (document || (saved?.document && !body.removeDocument)),
      "Enter your date of birth, choose an ID type and add your ID photo.",
    );
    const row = await apply(
      run,
      user,
      { ...details, accept: body.accept },
      now,
    );
    application = row.id;
  }
  await run(
    `INSERT INTO ak_vendor_profiles(member,details,portrait,document,application,updated)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(member) DO UPDATE SET
    details=excluded.details, portrait=coalesce(excluded.portrait,CASE WHEN $7=1 THEN NULL ELSE ak_vendor_profiles.portrait END),
    document=coalesce(excluded.document,CASE WHEN $8=1 THEN NULL ELSE ak_vendor_profiles.document END),
    application=excluded.application,version=ak_vendor_profiles.version+1,updated=excluded.updated`,
    user.id,
    JSON.stringify(details),
    portrait,
    document,
    application,
    now,
    Number(!!body.removePortrait),
    Number(!!body.removeDocument),
  );
  return { id: application, saved: true };
}
