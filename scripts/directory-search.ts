import { fileURLToPath } from "node:url";
import type { BlumeConfig } from "blume";
import { libraries } from "../content/libraries.ts";
import packageByLibrary from "../content/npm-packages.json" with { type: "json" };

/** The reason a query leads straight to a row: its npm package, or a former name or alias of the tool. */
type ExactMatch = "package" | "alias";
export type PackageSearchRows = Record<string, [url: string, title: string, match: ExactMatch][]>;

/** Collects the npm packages and former names used by the search client at build time.
 * Each one can point to multiple category rows.
 * @returns Rows by lowercase package name or alias.
 * @example
 * packageSearchRows()["next-auth"]; // [["/auth#library-auth-js", "Auth.js", "package"]]
 * packageSearchRows()["windsurf"]; // [["/ai-coding#library-devin", "Devin", "alias"]]
 */
function packageSearchRows(): PackageSearchRows {
  const packages = new Map(Object.entries(packageByLibrary));
  const rows = new Map<string, PackageSearchRows[string]>();
  for (const { aliases = [], category, id, name } of libraries) {
    const url = `/${category}#library-${id}`;
    const addRow = (query: string, match: ExactMatch) => {
      const matches = rows.get(query) ?? [];
      // A package can carry the tool's former name.
      if (matches.some(([listedUrl]) => listedUrl === url)) return;
      rows.set(query, [...matches, [url, name, match]]);
    };
    const packageName = packages.get(id);
    if (packageName) addRow(packageName, "package");
    for (const alias of aliases) addRow(alias.toLowerCase(), "alias");
  }
  return Object.fromEntries(rows);
}

// Keep Blume's dialog and index builder, and bind its client to the row-aware adapter.
export const directorySearch = {
  name: "directory-search",
  hooks: {
    "astro:config:setup": ({ updateConfig }) => {
      updateConfig({
        vite: {
          // Inline the compact lookup only where the lazy search client reads it.
          define: { __DIRECTORY_PACKAGE_ROWS__: JSON.stringify(packageSearchRows()) },
          resolve: {
            alias: {
              "blume:search-client": fileURLToPath(new URL("./directory-search-client.ts", import.meta.url)),
            },
          },
        },
      });
    },
  },
} satisfies NonNullable<BlumeConfig["integrations"]>[number];
