import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { libraries } from "../content/catalog.ts";

const table = await readFile(new URL("../coverage/candidates.tsv", import.meta.url), "utf8");
const candidates = table.trim().split("\n").slice(1).map((line) => {
  const [name, sources, decision, detail] = line.split("\t");
  return { name, sources, decision, detail };
});
const entryNames = new Set(libraries.map(({ name }) => name));

test("every tool named by a source is listed, covered by an entry, or left out for a written reason", () => {
  // Act
  const undecided = candidates.filter(({ decision, detail }) => !["listed", "covered", "excluded"].includes(decision) || !detail);
  const missing = candidates.filter(({ decision, detail }) => decision === "listed" && !entryNames.has(detail));

  // Assert
  assert.deepEqual(undecided, []);
  assert.deepEqual(missing.map(({ name, detail }) => `${name}: no entry called ${detail}`), []);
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
