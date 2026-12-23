import { createContext, useContext, useMemo } from "react";
import { categoryIndex } from "../lib/categories";

const CategoryContext = createContext(null);
export function CategoryProvider({ rows, children }) {
  const index = useMemo(() => categoryIndex(rows), [rows]);
  return (
    <CategoryContext.Provider value={index}>
      {children}
    </CategoryContext.Provider>
  );
}
export const useCategories = () => useContext(CategoryContext);
