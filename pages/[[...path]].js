import fs from "node:fs";
import Script from "next/script";
const route = (name) =>
  name === "sell_3d" ? "sell/3d" : name.replaceAll("_", "-");
export function getStaticPaths() {
  return {
    paths: [
      "/",
      ...fs.readdirSync("content").map((f) => "/" + route(f.slice(0, -5))),
    ],
    fallback: false,
  };
}
export function getStaticProps({ params }) {
  const name = params.path?.join("_").replaceAll("-", "_") || "about";
  return {
    props: { html: fs.readFileSync("content/" + name + ".html", "utf8") },
  };
}
export default function Home({ html }) {
  return (
    <>
      <div
        className="overflow-clip bg-white text-black dark:bg-black dark:text-white leading-relaxed"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <Script src="/player.js" />
    </>
  );
}
