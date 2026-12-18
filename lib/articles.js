import fs from "node:fs";
export function articleText(article) {
  return fs
    .readFileSync("data/help/" + article.slug + ".html", "utf8")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
