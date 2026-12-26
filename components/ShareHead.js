import Head from "next/head";
import { sharePath } from "../lib/uganda";

const introduction =
  "Discover study guides, house plans, books, music and more from African creators on AKIBA.";

export default function ShareHead({ origin, path, title, description, cover }) {
  const summary = description?.trim().slice(0, 180) || introduction;
  const uploaded = origin && cover?.startsWith("/api/product-cover?id=");
  if (uploaded) cover = origin + cover;
  const hasCover = uploaded || /^https:\/\/[^/\s]+/i.test(cover);
  const image = hasCover ? cover : (origin || "") + "/akiba-v2.jpg";
  const wideImage = hasCover
    ? cover
    : (origin || "") + "/images/akiba-share.jpg";
  const alt = hasCover ? title : "AKIBA — Africa’s creator marketplace";
  const url = path && origin ? origin + path : null;
  return (
    <Head>
      <meta property="og:image" content={image} />
      {image.startsWith("https://") && (
        <meta property="og:image:secure_url" content={image} />
      )}
      {!hasCover && <meta property="og:image:type" content="image/jpeg" />}
      {!hasCover && <meta property="og:image:width" content="640" />}
      {!hasCover && <meta property="og:image:height" content="640" />}
      <meta property="og:image:alt" content={alt} />
      <link rel="image_src" href={image} />
      <title>{title}</title>
      <meta name="description" content={summary} />
      {url && <link rel="canonical" href={url} />}
      {url && <meta property="og:url" content={url} />}
      <meta property="og:site_name" content="AKIBA" />
      <meta property="og:type" content="website" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={summary} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={summary} />
      <meta name="twitter:image" content={wideImage} />
      <meta name="twitter:image:alt" content={alt} />
    </Head>
  );
}

// Share only public metadata. Keep checkout codes, referral IDs and account data
// out of the canonical URLs, even when the link contains a query string.
export function StoreHead({
  view,
  rows,
  origin,
  title,
  id,
  profile,
  category,
}) {
  const product = view === "product" || view === "preview" ? rows[0] : null;
  let path;
  if (view === "home") path = "/";
  if (view === "discover")
    path =
      "/discover" +
      (category ? "?category=" + encodeURIComponent(category) : "");
  if (view === "creator") path = "/creator/" + encodeURIComponent(id);
  if (product)
    path = product.slug
      ? sharePath(product.handle, product.slug, product.id)
      : (view === "preview" ? "/preview/" : "/l/") +
        encodeURIComponent(product.id);
  return (
    <ShareHead
      origin={origin}
      path={path}
      title={
        view === "creator" && profile?.name ? profile.name + " | AKIBA" : title
      }
      description={
        product?.description || (view === "creator" ? profile?.bio : undefined)
      }
      cover={product?.cover}
    />
  );
}
