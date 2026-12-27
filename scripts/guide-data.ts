import { fileURLToPath } from "node:url";
import type { BlumeConfig } from "blume";

// The full list is too large to repeat inside the homepage, and browsers can cache a separate file.
export const guideData = {
  name: "guide-data",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      injectRoute({
        pattern: "/guide.json",
        entrypoint: fileURLToPath(new URL("./guide-route.ts", import.meta.url)),
        prerender: true,
      });
    },
  },
} satisfies NonNullable<BlumeConfig["integrations"]>[number];
