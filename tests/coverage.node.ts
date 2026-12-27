import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { libraries } from "../content/catalog.ts";

/** Reads the rows of a table in `coverage/`, without its header. */
async function readRows(file: string) {
  const table = await readFile(new URL(`../coverage/${file}`, import.meta.url), "utf8");
  return table.trim().split("\n").slice(1).map((line) => line.split("\t"));
}

const packages: Record<string, string> = JSON.parse(await readFile(new URL("../content/npm-packages.json", import.meta.url), "utf8"));
const candidates = (await readRows("candidates.tsv")).map(([name, sources, decision, detail]) => ({ name, sources, decision, detail }));
const reviewedNames = await readRows("other-names.tsv");
const entryNames = new Set(libraries.map(({ name }) => name));

test("every tool named by a source is listed, covered by an entry, or left out for a written reason", () => {
  // Act
  const undecided = candidates.filter(({ decision, detail }) => !["listed", "covered", "excluded"].includes(decision) || !detail);
  const missing = candidates.filter(({ decision, detail }) => decision !== "excluded" && !entryNames.has(detail));

  // Assert
  assert.deepEqual(undecided, []);
  assert.deepEqual(missing.map(({ name, detail }) => `${name}: no entry called ${detail}`), []);
});

test("a candidate points to the entry for the same tool, or to a pair that a person reviewed", () => {
  // Arrange
  const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const ownNames = new Map(libraries.map(({ id, name, aliases = [] }) => [name, new Set([name, id, packages[id] ?? name, ...aliases].map(plain))]));
  const reviewed = new Set(reviewedNames.map(([name, entry]) => `${name} → ${entry}`));

  // Act
  const unexplained = candidates.filter(({ name, decision, detail }) => {
    if (decision === "excluded" || reviewed.has(`${name} → ${detail}`)) return false;
    // GitHub sources name a tool as owner/repository.
    const repository = name.split("/").at(-1) ?? name;
    return !ownNames.get(detail)?.has(plain(name)) && !ownNames.get(detail)?.has(plain(repository));
  });

  // Assert
  assert.deepEqual(unexplained.map(({ name, detail }) => `${name} → ${detail}`), []);
  assert.deepEqual(reviewedNames.filter(([, entry]) => !entryNames.has(entry)), []);
});

test("current React frameworks, runtimes, and TanStack libraries can be found by name", () => {
  // Arrange
  const expected = [
    "React", "Next.js", "React Router", "TanStack Start", "Redux Waypoint", "Void", "vinext", "Waku", "Vite", "Vite+",
    "Node.js", "Bun", "Deno", "Hono", "Elysia", "Express", "Fastify", "NestJS",
    "TanStack Query", "TanStack Router", "TanStack Table", "TanStack Form", "TanStack Virtual", "TanStack DB", "TanStack Store",
    "TanStack AI", "TanStack Charts", "TanStack Markdown", "TanStack Highlight", "TanStack Hotkeys", "TanStack Pacer",
    "TanStack Intent", "TanStack Oracles", "TanStack Devtools", "TanStack Config", "TanStack CLI", "TanStack Redact",
    "React Native", "Expo", "Electron", "Tauri", "Ink", "fallow", "Claude Code",
  ];

  // Act
  const absent = expected.filter((name) => !entryNames.has(name));

  // Assert
  assert.deepEqual(absent, []);
});
