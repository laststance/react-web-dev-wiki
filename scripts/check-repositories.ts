import { appendFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { libraries } from "../content/libraries.ts";
import packageByLibrary from "../content/npm-packages.json" with { type: "json" };
import mainRepositories from "../coverage/main-repositories.json" with { type: "json" };
import { readRepositories } from "./github-repositories.ts";
import { createNpmRequest } from "./npm-request.ts";
import { isPublishedLater, notedMonth, repositoryOf, repositoryProblems } from "./repository-signs.ts";

/** What the check needs from npm for an entry with a "Last commit" note. */
interface PackageHistory {
  repository: string | null;
  published: Date | null;
}

// Faster reads end in an HTTP 429 that lasts for minutes.
const requestNpm = createNpmRequest(250);

/**
 * Reads where a package is developed and when its latest version came out.
 *
 * @returns The repository and date, or null for each one that npm does not give.
 */
async function readPackageHistory(npmPackage: string): Promise<PackageHistory> {
  const response = await requestNpm(`https://registry.npmjs.org/${encodeURIComponent(npmPackage)}`);
  if (response.status === 404) return { repository: null, published: null };
  if (!response.ok) throw new Error(`npm returned HTTP ${response.status} for ${npmPackage}.`);
  const body: { repository?: { url?: string }; time?: Record<string, string>; "dist-tags"?: { latest?: string } } = await response.json();
  const published = body.time?.[body["dist-tags"]?.latest ?? ""];
  return { repository: repositoryOf(body.repository?.url ?? ""), published: published ? new Date(published) : null };
}

const { values } = parseArgs({ options: { report: { type: "string" } } });
const token = process.env.GH_TOKEN;
if (!token) throw new Error("Set GH_TOKEN to a GitHub token. With the GitHub CLI: GH_TOKEN=$(gh auth token) pnpm run repositories:check");

const packages = new Map(Object.entries(packageByLibrary));
const mainRepositoryById = new Map(Object.entries(mainRepositories));
const today = new Date();
let npmProblem: string | null = null;
const entries = [];
for (const { id, name, official, caveat } of libraries) {
  const linked = repositoryOf(official);
  const npmPackage = packages.get(id);
  const isNoted = notedMonth(caveat) !== null;
  // Only a note with a date depends on the repository of an entry that links to a website.
  if (!linked && !isNoted) continue;
  let history: PackageHistory | null = null;
  if (isNoted && npmPackage && !npmProblem) {
    try {
      history = await readPackageHistory(npmPackage);
    } catch (error) {
      // The answers from GitHub are still worth a report without npm.
      npmProblem = error instanceof Error ? error.message : String(error);
      console.warn(`npm did not answer: ${npmProblem}`);
    }
  }
  const repository = mainRepositoryById.get(id) ?? linked ?? history?.repository;
  // Without npm, nobody can tell which repository this note is about.
  if (!repository && npmProblem) continue;
  entries.push({ name, official, caveat, linked, repository, published: history?.published });
}

const repositories = await readRepositories([...new Set(entries.flatMap(({ repository }) => repository ?? []))], token);
const lines = entries.sort((a, b) => a.name.localeCompare(b.name, "en")).flatMap(({ name, official, caveat, linked, repository, published }) => {
  if (!repository) return [`- [ ] **${name}** ${official}\n  - No repository is known for its "Last commit" note. Add it to \`coverage/main-repositories.json\``];
  const state = repositories.get(repository);
  if (state === undefined) return [];
  const problems = repositoryProblems(linked, state, caveat, today);
  if (published && state?.lastCommit && isPublishedLater(published, state.lastCommit)) {
    problems.push(`npm got a version on ${published.toISOString().slice(0, 10)}, long after the last commit in ${repository}. The tool moved, or its releases come from another branch`);
  }
  return problems.length ? [[`- [ ] **${name}** ${official}`, ...problems.map((problem) => `  - ${problem}`)].join("\n")] : [];
});
if (npmProblem) lines.push('- [ ] npm did not answer, so this run left out some "Last commit" notes. Run the workflow again');
console.log(`Checked ${repositories.size} repositories. ${lines.length} entries need a look.\n${lines.join("\n")}`);
if (values.report && lines.length) await appendFile(values.report, `${lines.join("\n")}\n`);
