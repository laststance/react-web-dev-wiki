import { categories, overviewRedirects, withOverviewPage } from "./content/catalog.ts";

export const config = {
  framework: null,
  installCommand: "npm install --global pnpm@12.30.1 && pnpm install --frozen-lockfile",
  buildCommand: "pnpm run build",
  outputDirectory: "dist",
  cleanUrls: true,
  trailingSlash: false,
  redirects: [
    ...overviewRedirects.map(({ from, to, status }) => ({ source: from, destination: to, statusCode: status })),
    // Group the retired Markdown mirrors by category to stay within Vercel's route limit.
    ...categories.flatMap(({ id }) => {
      const slugs = withOverviewPage.filter((entry) => entry.category === id).map((entry) => entry.id);
      // Newer categories never had overview pages.
      if (!slugs.length) return [];
      return [{
        source: `/${id}/:library(${slugs.join("|")}).:extension(md|mdx)`,
        destination: `/${id}.:extension`,
        statusCode: 308,
      }];
    }),
  ],
};
