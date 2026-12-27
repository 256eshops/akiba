import { useCategories } from "./CategoryContext";
import { trail } from "../lib/categories";
export function Categories({
  value,
  onChange,
  required = false,
  scholarOnly = false,
}) {
  const { childrenOf, categoryName, byPath, styleFor } = useCategories();
  const choicesFor = (parent) =>
    childrenOf(parent).filter(
      (path) => !scholarOnly || styleFor(path) === "scholar",
    );
  const levels = ["", ...trail(value)];
  if (value && !byPath.has(value))
    return (
      <label>
        Category unavailable. Choose a new category.
        <select required value="" onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose a category</option>
          {choicesFor("").map((path) => (
            <option key={path} value={path}>
              {categoryName(path)}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <>
      <input type="hidden" name="category" value={value} />
      {levels.map((parent, i) => {
        const choices = choicesFor(parent);
        if (!choices.length) return null;
        return (
          <label key={parent}>
            {i === 0
              ? "Category"
              : i === 1
                ? "Subcategory"
                : "Under " + categoryName(parent)}
            <select
              required={required && !parent}
              value={levels[i + 1] || parent}
              onChange={(e) => onChange(e.target.value)}
            >
              <option value={parent}>
                {parent ? "All " + categoryName(parent) : "Choose a category"}
              </option>
              {choices.map((path) => (
                <option value={path} key={path}>
                  {categoryName(path)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </>
  );
}
