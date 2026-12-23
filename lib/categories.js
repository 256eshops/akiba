import taxonomy from "../data/taxonomy.json";
import { sections } from "./market";

// Keep local store paths separate from the original, linkable taxonomy.
const local = {
  scholar: ["study-guides", "past-papers", "lecture-notes", "revision-courses"],
  shamba: ["crop-farming", "livestock", "poultry", "agribusiness"],
  books: ["fiction", "nonfiction", "poetry", "short-stories"],
  beats: ["instrumentals", "drum-kits", "sample-packs", "songs"],
  shots: ["stock-photos", "presets", "portraits", "video-footage"],
  build: [
    "house-plans",
    "commercial-plans",
    "interiors",
    "bills-of-quantities",
  ],
};
export const categoryPaths = [
  ...sections.flatMap(({ key }) => [
    key,
    ...local[key].map((sub) => key + "/" + sub),
  ]),
  ...taxonomy,
];
const paths = new Set(categoryPaths);
export const validCategory = (value) => paths.has(value);
export const storeKey = (value) => value?.split("/")[0];
export function childrenOf(path = "") {
  return categoryPaths.filter(
    (entry) => entry.slice(0, Math.max(0, entry.lastIndexOf("/"))) === path,
  );
}
export function trail(path) {
  return path
    ? path.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))
    : [];
}
const names = new Map(
  Object.entries({
    "3d": "3D",
    "3dsmax": "3ds Max",
    arvr: "AR / VR",
    vrchat: "VRChat",
    asmr: "ASMR",
    ui: "UI",
    ios: "iOS",
    html: "HTML",
    xd: "XD",
    ai: "AI",
    php: "PHP",
    qa: "QA",
    js: "JS",
    javascript: "JavaScript",
    midi: "MIDI",
    and: "&",
    of: "of",
    childrens: "Children’s",
    dyi: "DIY",
  }),
);
export function categoryName(path) {
  return path
    .split("/")
    .at(-1)
    .split("-")
    .map(
      (word) => names.get(word) || word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}
export const kindLabels = {
  digital: "Digital product",
  ebook: "E-book",
  course: "Course or tutorial",
  membership: "Monthly membership",
};
