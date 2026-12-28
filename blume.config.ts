import { defineConfig } from "blume";
import { pagefind } from "blume/search";
import { categories, groups, featuredCategories, markdownRedirects, overviewRedirects } from "./content/catalog.ts";
import { directorySearch } from "./scripts/directory-search.ts";
import { guideData } from "./scripts/guide-data.ts";

export default defineConfig({
  title: "React Web Dev Wiki",
  description: "Browse React libraries by category or task, compare weekly npm downloads, and open the official documentation.",
  content: { root: "docs" },
  logo: { image: "/logo.svg", text: "React Web Dev Wiki" },
  integrations: [directorySearch, guideData],
  redirects: [...overviewRedirects, ...markdownRedirects],
  theme: {
    accent: { light: "#08795a", dark: "#6ce8bd" },
    background: { light: "#ffffff", dark: "#0d1110" },
    mode: "system",
    radius: "md",
  },
  navigation: {
    actions: [{ label: "Decision Cards", href: "/" }, { label: "Categories", href: "/categories" }, { label: "Tasks", href: "/tasks" }],
    sidebar: [
      { label: "Explore", items: [{ label: "Decision Cards", href: "/", icon: "layout-list" }, { label: "All categories", href: "/categories", icon: "layout-grid" }, { label: "Find by task", href: "/tasks", icon: "list-checks" }, { label: "Favorites", href: "/favorites", icon: "heart" }] },
      ...groups.map((group) => ({ label: group, display: "group" as const, items: categories.filter((category) => category.group === group).map((category) => ({
        label: category.title,
        href: `/${category.id}`,
        icon: category.icon,
      })) })),
      { label: "Popular tasks", items: featuredCategories.slice(0, 3).map((category) => ({ label: category.task, href: `/tasks/${category.taskId}` })) },
    ],
  },
  search: {
    provider: pagefind(),
    popular: featuredCategories.map((category) => ({ label: category.task, href: `/tasks/${category.taskId}`, icon: category.icon })),
  },
  feedback: false,
  ai: { openInChat: false },
  footer: { copyright: "Curated by Laststance", links: [{ label: "Laststance", href: "https://laststance.io" }] },
});
