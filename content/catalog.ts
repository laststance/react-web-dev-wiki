import { categories } from "./categories.ts";
import { libraries } from "./libraries.ts";

export { categories, libraries };
export type { Library, CategoryId } from "./catalog-types.ts";
export const groups = [...new Set(categories.map((category) => category.group))];
export const featuredCategories = categories.filter((category) => ["dates", "drag-and-drop", "data-tables", "forms", "auth", "testing"].includes(category.id));

// Only the first 563 entries ever had their own overview page. Two of them came without a Notion source.
export const withOverviewPage = libraries.filter(
  ({ id, sourceIds }) => sourceIds.length > 0 || id === "mui-data-grid" || id === "cypress",
);

export const overviewRedirects = withOverviewPage.map(({ category, id }) => ({
  from: `/${category}/${id}`,
  to: `/${category}#library-${id}`,
  status: 308 as const,
}));

export const markdownRedirects = withOverviewPage.flatMap(({ category, id }) =>
  ["md", "mdx"].map((extension) => ({
    from: `/${category}/${id}.${extension}`,
    to: `/${category}.${extension}`,
    status: 308 as const,
  })),
);
