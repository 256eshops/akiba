import { storeKeys } from "./market";
export const storeKey = (value) => value?.split("/")[0];
export const parentPath = (path) =>
  path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
export const categoryMedia = (id) =>
  "/api/category-image?id=" + encodeURIComponent(id);

export function categoryIndex(rows = []) {
  const byPath = new Map();
  const children = new Map();
  for (const row of rows) {
    byPath.set(row.path, row);
    const parent = parentPath(row.path);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(row.path);
  }
  const categoryName = (path) => byPath.get(path)?.name || "";
  return {
    rows,
    styleFor(path) {
      const root = storeKey(path);
      return storeKeys.includes(root) ? root : byPath.get(root)?.collection;
    },
    byPath,
    categoryName,
    categoryPaths: rows.map((row) => row.path),
    childrenOf: (path = "") => children.get(path) || [],
    label: (path) => trail(path).map(categoryName).join(" / "),
  };
}

export function trail(path) {
  return path
    ? path.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))
    : [];
}
export const kindLabels = {
  digital: "Digital product",
  ebook: "E-book",
  course: "Course or tutorial",
  membership: "Monthly membership",
};

// A course uses the LMS API. File upload endpoints accept only kindLabels.
export const marketplaceKinds = {
  digital: kindLabels.digital,
  lms: "LMS course",
  ebook: kindLabels.ebook,
  course: "Downloadable course or tutorial",
  membership: kindLabels.membership,
};
