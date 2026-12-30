import { readFile, rename, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { categories } from "../content/categories.ts";
import { libraries } from "../content/libraries.ts";
import packageByLibrary from "../content/npm-packages.json" with { type: "json" };
import mainRepositories from "../coverage/main-repositories.json" with { type: "json" };
import { isInScope, type EntrySignals } from "./entry-signals.ts";
import { queryRepositories } from "./github-repositories.ts";
import { createNpmRequest } from "./npm-request.ts";
import { repositoryOf } from "./repository-signs.ts";

interface RepositoryNode {
  nameWithOwner: string;
  isArchived: boolean;
  stargazerCount: number;
  defaultBranchRef: { target: { committedDate?: string } } | null;
  open: { totalCount: number };
  closed: { totalCount: number };
  merged: { totalCount: number };
  licenseInfo: { spdxId: string | null } | null;
}

const signalsFile = new URL("../coverage/entry-signals.json", import.meta.url);
const maxAgeDays = 30;
// Faster reads end in an HTTP 429 that lasts for minutes.
const requestNpm = createNpmRequest(250);

/** Turns an answer from GitHub into the values that `coverage/entry-signals.json` keeps. */
const toRepository = (node: RepositoryNode): NonNullable<EntrySignals["repository"]> => ({
  name: node.nameWithOwner,
  archived: node.isArchived,
  lastCommit: node.defaultBranchRef?.target.committedDate?.slice(0, 10) ?? null,
  stars: node.stargazerCount,
  openIssues: node.open.totalCount,
  closedIssues: node.closed.totalCount,
  mergedPullRequests: node.merged.totalCount,
  license: node.licenseInfo?.spdxId ?? null,
});

/**
 * Reads where a package is developed and whether npm marks its latest version as deprecated.
 *
 * @throws When npm keeps refusing the request, because that must not look like a healthy package.
 */
async function readPackage(npmPackage: string): Promise<{ repository: string | null; deprecated: boolean }> {
  const response = await requestNpm(`https://registry.npmjs.org/${encodeURIComponent(npmPackage)}/latest`);
  if (response.status === 404) {
    await response.body?.cancel();
    return { repository: null, deprecated: false };
  }
  if (!response.ok) throw new Error(`npm returned HTTP ${response.status} for ${npmPackage}.`);
  const { repository, deprecated }: { repository?: string | { url?: string }; deprecated?: unknown } = await response.json();
  const address = typeof repository === "string" ? repository : repository?.url ?? "";
  return { repository: repositoryOf(address), deprecated: typeof deprecated === "string" && deprecated.trim() !== "" };
}

const { positionals } = parseArgs({ allowPositionals: true });
const token = process.env.GH_TOKEN;
if (!token) throw new Error("Set GH_TOKEN to a GitHub token. With the GitHub CLI: GH_TOKEN=$(gh auth token) pnpm run signals:refresh");
const categoryIds: string[] = categories.map(({ id }) => id);
const unknown = positionals.filter((category) => !categoryIds.includes(category));
if (unknown.length) throw new Error(`No category is called ${unknown.join(", ")}.`);

const packages = new Map(Object.entries(packageByLibrary));
const mainRepositoryById = new Map(Object.entries(mainRepositories));
const today = new Date().toISOString().slice(0, 10);
const oldest = new Date(Date.now() - maxAgeDays * 86_400_000).toISOString().slice(0, 10);
const saved: Record<string, EntrySignals> = JSON.parse(await readFile(signalsFile, "utf8").catch(() => "{}"));
// Entries that left the directory or the scope drop out.
const inScope = libraries.filter((entry) => isInScope(entry, packages.get(entry.id), mainRepositoryById.get(entry.id)));
const signals = new Map(inScope.flatMap(({ id }) => (saved[id] ? [[id, saved[id]] as const] : [])));

/** Saves one line per entry, so that Git shows which entries changed. A rename keeps the old file whole until the new one is complete. */
async function save() {
  const lines = [...signals].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, values]) => `${JSON.stringify(id)}: ${JSON.stringify(values)}`);
  const temporaryFile = new URL(`${signalsFile.href}.${process.pid}.tmp`);
  await writeFile(temporaryFile, `{\n${lines.join(",\n")}\n}\n`);
  await rename(temporaryFile, signalsFile);
}

// npm and GitHub limit clients separately, so GitHub reads one category while npm already reads the next.
let github = Promise.resolve();
let hasGitHubFailed = false;
for (const category of positionals.length ? positionals : categoryIds) {
  const due = inScope.filter((entry) => entry.category === category && (signals.get(entry.id)?.checked ?? "") < oldest);
  if (!due.length) continue;
  if (hasGitHubFailed) break;

  const entries: { id: string; repository: string | null; deprecated: boolean }[] = [];
  for (const { id, official } of due) {
    // Nothing gets saved after a failure, so more reads from npm would be lost.
    if (hasGitHubFailed) break;
    const npmPackage = packages.get(id);
    const fromNpm = npmPackage ? await readPackage(npmPackage) : { repository: null, deprecated: false };
    entries.push({ id, repository: mainRepositoryById.get(id) ?? repositoryOf(official) ?? fromNpm.repository, deprecated: fromNpm.deprecated });
  }

  const previous = github;
  github = (async () => {
    await previous;
    const names = [...new Set(entries.flatMap(({ repository }) => repository ?? []))];
    // These counts cost GitHub much more time than a date, and it counts the time of all answers together.
    const repositories = await queryRepositories(names, token, {
      fields: "nameWithOwner isArchived stargazerCount licenseInfo { spdxId } defaultBranchRef { target { ... on Commit { committedDate } } } open: issues(states: OPEN) { totalCount } closed: issues(states: CLOSED) { totalCount } merged: pullRequests(states: MERGED) { totalCount }",
      toValue: toRepository,
      repositoriesPerRequest: 25,
      parallelRequests: 1,
    });
    for (const { id, repository, deprecated } of entries) {
      signals.set(id, { checked: today, repository: repository ? repositories.get(repository) ?? null : null, deprecated });
    }
    await save();
    console.log(`${category}: read ${entries.length} entries.`);
  })();
  // The await after the loop throws the error. This handler stops the loop early and keeps Node.js from ending in the middle of a save.
  github.catch(() => {
    hasGitHubFailed = true;
  });
}
await github;
await save();
console.log(`${signals.size} of ${inScope.length} entries have signals.`);
