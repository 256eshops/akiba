import { lockDraftOwner, onHold, lockVendor, productHistory } from "./vendors";
import { validCover } from "./inventory";
import { tiers, languages } from "./uganda";
import { storeKeys } from "./market";
import { writeReferrals } from "./referrals";
import { activeCategory } from "./category-data";
import { kindLabels } from "./categories";
import { queueMessage, sendQueued, configured } from "./mail";
import { canEdit } from "./team";
import { randomUUID } from "node:crypto";
import { query, transaction } from "./db";
import { revokeOthers } from "./sessions";

export const validEmail = (s) => /^\S+@\S+\.\S+$/.test(s) && s.length <= 254;
function safeLink(url) {
  try {
    return ["https:", "http:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
async function save({ user, field, go, fail }) {
  // Legacy forms are in USD. Free products use the existing no-payment flow.
  const currency = field("currency") || "USD";
  const ugx = currency === "UGX";
  const amount = field("price");
  if (ugx) {
    if (
      !/^\d+(?:\.0+)?$/.test(amount) ||
      (Number(amount) && Number(amount) < 1000) ||
      (field("id") && !Number(amount))
    )
      return fail("Use whole shillings, at least UGX 1,000 for paid products.");
  } else if (
    currency !== "USD" ||
    !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount)
  )
    return fail("Enter a USD price with up to two decimal places.");
  const id = field("id") || randomUUID(),
    price = ugx ? Number(amount) : Math.round(Number(amount) * 100);
  const draft = ugx && price > 0;
  let file = field("fileContent");
  let filename = field("filename").slice(0, 180);
  if (
    file &&
    (draft ||
      !filename ||
      file.length > 2796204 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(file) ||
      Buffer.byteLength(file, "base64") > 2097152)
  )
    return fail("Choose a file up to 2 MiB.");
  // Large PDFs stay in the private chunk store. The colon distinguishes
  // server-created references from inline base64 files.
  if (field("pdfAsset")) {
    if (draft || file) return fail("Choose one product file.");
    const [pdf] = await query(
      "SELECT id,filename FROM ak_assets WHERE id=$1 AND owner=$2 AND kind='pdf' AND ready=1",
      field("pdfAsset"),
      user.id,
    );
    if (!pdf) return fail("PDF unavailable.", 403);
    file = "asset:" + pdf.id;
    filename = pdf.filename;
  }
  const assets = [0, 1, 2].map((i) => field("asset" + i));
  if (draft && (assets.some(Boolean) || field("voiceAsset"))) {
    if (
      !storeKeys.includes(field("store")) ||
      !languages.includes(field("language"))
    )
      return fail("Choose a delivery store and language.");
    for (const [i, asset] of [...assets, field("voiceAsset")].entries()) {
      if (!asset) continue;
      const [row] = await query(
        "SELECT kind FROM ak_assets WHERE id=$1 AND owner=$2 AND ready=1",
        asset,
        user.id,
      );
      if (!row || row.kind === "cover" || (row.kind === "voice") !== (i === 3))
        return fail("File unavailable.", 403);
      if (
        i > 0 &&
        i < 3 &&
        (field("store") !== "build" ||
          !/^\d{1,9}$/.test(field("price" + i)) ||
          !Number(field("price" + i)))
      )
        return fail("Enter a price for each file.");
    }
  }
  const kind = field("kind") || "digital",
    category = field("category"),
    variants = field("variants")
      .replaceAll("\r", "")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
  if (
    !field("title") ||
    field("title").length > 150 ||
    (!draft &&
      (field("saveDraft") !== "1" || field("published")) &&
      !file &&
      !field("body") &&
      !(
        field("id") &&
        (await query("SELECT 1 FROM files WHERE product=$1", id)).length
      )) ||
    (draft && (field("published") || kind === "membership")) ||
    !Number.isInteger(price) ||
    price < 0 ||
    price > (ugx ? 100000000 : 99999999) ||
    (kind === "membership" && !price)
  )
    return fail("Invalid product or price");
  if (
    !Object.hasOwn(kindLabels, kind) ||
    (field("cover") &&
      !safeLink(field("cover")) &&
      !(await validCover(field("cover"), user.id, field("id"))))
  )
    return fail("Invalid product details");
  const owner = field("id") && !draft ? await canEdit(user.id, id) : user.id;
  if (!owner) return fail("Forbidden", 403);
  const saved = await transaction(async (run) => {
    if (!user.vendorApproved) {
      if (
        field("published") ||
        field("saveDraft") !== "1" ||
        owner !== user.id ||
        !(await lockDraftOwner(run, owner))
      )
        return false;
      if (field("id")) {
        const [privateDraft] = await run(
          `SELECT id FROM products WHERE id=$1 AND owner=$2 AND published=0
        AND NOT EXISTS(SELECT 1 FROM ak_listing_history WHERE product=$1 AND action='publish')
        AND NOT EXISTS(SELECT 1 FROM receipts WHERE product=$1)`,
          id,
          owner,
        );
        if (!privateDraft) return false;
      }
    } else {
      for (const member of [...new Set([user.id, owner])].sort())
        if (!(await lockVendor(run, member))) return false;
    }
    if (await onHold(run, "products", id)) return false;
    if (category && !(await activeCategory(category, run))) return null;
    // A UGX draft has no public preview. Published and
    // previously published listings must never be edited as drafts.
    if (draft && field("id")) {
      const rows = await run(
        "UPDATE products SET title=$1,description=$2,price=$3 WHERE id=$4 AND owner=$5 AND published=0 AND id IN (SELECT product FROM ak_listings WHERE preview='') RETURNING id",
        field("title"),
        field("description"),
        price,
        id,
        owner,
      );
      if (!rows.length) return false;
    } else {
      const rows = await run(
        "INSERT INTO products VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET title=$3,description=$4,price=$5,body=$6,published=$7 WHERE products.owner=$2 RETURNING id",
        id,
        owner,
        field("title"),
        field("description"),
        price,
        field("body"),
        field("published") ? 1 : 0,
        Date.now(),
      );
      if (!rows.length) return false;
      if (draft)
        await run(
          "INSERT INTO ak_listings(product,slug,language,preview,installments) VALUES($1,$2,'English','',0)",
          id,
          "draft-" + id,
        );
    }
    if (file)
      await run(
        "INSERT INTO files VALUES($1,$2,$3) ON CONFLICT(product) DO UPDATE SET name=$2,content=$3",
        id,
        filename,
        file,
      );
    if (draft && (assets.some(Boolean) || field("voiceAsset"))) {
      await run(
        "UPDATE ak_listings SET store_key=$1,language=$2,voice=$3,site=$4,installments=$5 WHERE product=$6 AND preview=''",
        field("store"),
        field("language"),
        field("voiceAsset") || null,
        field("site").slice(0, 150),
        Number(!!field("installments")),
        id,
      );
      await run("DELETE FROM ak_tiers WHERE product=$1", id);
      for (const [i, asset] of assets.entries()) {
        if (asset)
          await run(
            "INSERT INTO ak_tiers(product,tier,terms,amount,asset) VALUES($1,$2,'',$3,$4)",
            id,
            tiers[i][0],
            i ? Number(field("price" + i)) : price,
            asset,
          );
      }
    }
    if (draft && field("saveDraft") === "1")
      await writeReferrals(run, id, field("referrals") === "on");
    await run(
      "INSERT INTO details VALUES($1,$2,$3,$4,$5) ON CONFLICT(product) DO UPDATE SET kind=$2,category=$3,variants=$4,cover=$5",
      id,
      kind,
      category,
      [...new Set(variants)].join("\n"),
      field("cover"),
    );
    await productHistory(
      run,
      id,
      user.id,
      field("published") ? "publish" : "save",
    );
    return true;
  });
  if (saved === null) return fail("Choose an active category.");
  if (!saved) return fail("Forbidden", 403);
  return go("/products");
}
export async function accountAction(ctx) {
  const { user, field, action, go, fail, req } = ctx,
    owner = user.id,
    id = field("id");
  const owns = async (product, usdOnly = false) =>
    (
      await query(
        "SELECT id FROM products WHERE owner=$1 AND id=$2" +
          (usdOnly ? " AND id NOT IN (SELECT product FROM ak_listings)" : ""),
        owner,
        product,
      )
    ).length;
  switch (action) {
    case "save":
      return save(ctx);

    case "upload": {
      const vendor = await canEdit(owner, id);
      if (!vendor) return fail("Unknown product", 404);
      const content = field("content");
      if (
        !content ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(content) ||
        Buffer.byteLength(content, "base64") > 2097152 ||
        !field("name")
      )
        return fail("Choose a file up to 2 MB");
      const allowed = await transaction(async (run) => {
        for (const member of [...new Set([owner, vendor])].sort())
          if (!(await lockVendor(run, member))) return false;
        if (await onHold(run, "products", id)) return false;
        await productHistory(run, id, owner, "file");
        await run(
          "INSERT INTO files VALUES($1,$2,$3) ON CONFLICT(product) DO UPDATE SET name=$2,content=$3",
          id,
          field("name").slice(0, 180),
          content,
        );
        return true;
      });
      if (!allowed) return fail("Vendor approval required", 403);
      return go("/products/" + id + "/edit");
    }
    case "archive":
    case "unarchive":
    case "delete":
      await query(
        "UPDATE receipts SET archived=$1 WHERE buyer=$2 AND id=$3",
        action === "archive" ? 1 : action === "delete" ? 2 : 0,
        owner,
        id,
      );
      return go("/library");
    case "wishlist":
      if (field("remove"))
        await query(
          "DELETE FROM saved WHERE member=$1 AND product=$2",
          owner,
          id,
        );
      else
        await query(
          "INSERT INTO saved SELECT $1,id FROM products WHERE id=$2 AND published=1 ON CONFLICT DO NOTHING",
          owner,
          id,
        );
      if (req.headers.accept === "application/json")
        return ctx.res.status(204).end();
      return go("/wishlists");
    case "follow":
      if (field("remove"))
        await query(
          "DELETE FROM follows WHERE owner=$1 AND member=$2",
          id,
          owner,
        );
      else if (owner !== id)
        await query(
          "INSERT INTO follows SELECT id,$1,$2 FROM members WHERE id=$3 ON CONFLICT DO NOTHING",
          owner,
          Date.now(),
          id,
        );
      if (field("remove"))
        await query(
          "DELETE FROM mail_preferences WHERE member=$1 AND owner=$2",
          owner,
          id,
        );
      else if (field("optIn"))
        await query(
          "INSERT INTO mail_preferences VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          id,
          owner,
          randomUUID(),
        );
      return go("/creator/" + id);
    case "profile": {
      if (
        (field("website") && !safeLink(field("website"))) ||
        (field("social") && !safeLink(field("social")))
      )
        return fail("Enter a full website address");
      await query(
        "INSERT INTO profiles VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner) DO UPDATE SET name=$2,bio=$3,website=$4,social=$5",
        owner,
        field("name"),
        field("bio"),
        field("website"),
        field("social"),
      );
      return go("/profile");
    }
    case "revoke":
      if (!(await revokeOthers(req, owner)))
        return fail(
          "Other devices were signed out locally. WorkOS could not revoke every session.",
          502,
        );
      return go("/settings/advanced");
    case "discount": {
      const code = field("code").toUpperCase(),
        rate = Number(field("percent"));
      if (field("remove"))
        await query(
          "DELETE FROM discounts WHERE owner=$1 AND code=$2",
          owner,
          code,
        );
      else if (
        /^[A-Z0-9_-]{1,40}$/.test(code) &&
        Number.isInteger(rate) &&
        rate > 0 &&
        rate <= 100
      )
        await query(
          "INSERT INTO discounts VALUES($1,$2,$3) ON CONFLICT(owner,code) DO UPDATE SET percent=$3",
          owner,
          code,
          rate,
        );
      else return fail("Enter a code and a discount from 1 to 100");
      return go("/checkout/discounts");
    }
    case "upsell": {
      if (field("remove"))
        await query(
          "DELETE FROM upsells WHERE owner=$1 AND product=$2",
          owner,
          id,
        );
      else if (
        id !== field("offer") &&
        (await owns(id, true)) &&
        (await owns(field("offer"), true))
      )
        await query(
          "INSERT INTO upsells VALUES($1,$2,$3) ON CONFLICT(product) DO UPDATE SET offer=$3",
          owner,
          id,
          field("offer"),
        );
      else return fail("Choose two different products");
      return go("/checkout/upsells");
    }
    case "join": {
      const rows = await query(
        "INSERT INTO grants SELECT id,$1 FROM contacts WHERE id=$2 AND email=$3 AND kind IN ('team','collaborators') AND owner<>$1 ON CONFLICT DO NOTHING RETURNING contact",
        owner,
        id,
        user.email,
      );
      if (!rows.length)
        return fail("Invitation unavailable or already accepted");
      return go("/products");
    }
    case "contact": {
      const kind = field("kind"),
        email = field("email").toLowerCase();
      if (!["affiliates", "collaborators", "team"].includes(kind))
        return fail("Invalid list");
      if (field("remove")) {
        await query(
          "DELETE FROM grants WHERE contact IN (SELECT id FROM contacts WHERE owner=$1 AND id=$2)",
          owner,
          id,
        );
        await query("DELETE FROM contacts WHERE owner=$1 AND id=$2", owner, id);
      } else if (validEmail(email))
        await query(
          "INSERT INTO contacts VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner,kind,email) DO UPDATE SET role=$5",
          randomUUID(),
          owner,
          kind,
          email,
          kind === "affiliates"
            ? field("role")
            : field("role") === "editor"
              ? "editor"
              : "viewer",
        );
      else return fail("Invalid email");
      return go(kind === "team" ? "/settings/team" : "/" + kind);
    }
    case "deliver": {
      if (!(await sendQueued(owner)))
        return fail(
          "Email delivery unavailable. Check Resend settings and retry.",
          503,
        );
      return go("/emails");
    }
    case "message": {
      const kind = field("kind");
      if (!["emails", "workflows"].includes(kind))
        return fail("Invalid message type");
      if (field("remove"))
        await query("DELETE FROM messages WHERE id=$1 AND owner=$2", id, owner);
      else {
        const mid = randomUUID();
        if (!field("subject") || !field("body"))
          return fail("Enter a subject and message");
        await query(
          "INSERT INTO messages VALUES($1,$2,$3,$4,$5,$6)",
          mid,
          owner,
          kind,
          field("subject"),
          field("body"),
          Date.now(),
        );
        if (kind === "emails")
          await query(
            "INSERT INTO inbox SELECT $1,member,CAST($2 AS BIGINT) FROM follows WHERE owner=$3 UNION SELECT $1,r.buyer,$2 FROM receipts r JOIN products p ON p.id=r.product WHERE p.owner=$3 AND r.state='paid'",
            mid,
            Date.now(),
            owner,
          );
        if (kind === "emails" && field("mail") && configured())
          await queueMessage(mid, owner);
      }
      return go("/" + kind);
    }
    case "report":
      if (!safeLink(field("url")) || !(await owns(id)))
        return fail("Choose a product and a valid URL");
      await query(
        "INSERT INTO reports VALUES($1,$2,$3,$4,$5)",
        randomUUID(),
        owner,
        id,
        field("url"),
        Date.now(),
      );
      return go("/dashboard/piracy_reports");
    default:
      return fail("Unknown action", 404);
  }
}
