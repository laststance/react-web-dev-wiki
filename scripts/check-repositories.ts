import { appendFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { libraries } from "../content/libraries.ts";
import packageByLibrary from "../content/npm-packages.json" with { type: "json" };
import mainRepositories from "../coverage/main-repositories.json" with { type: "json" };
import { createNpmRequest } from "./npm-request.ts";
import { isPublishedLater, notedMonth, repositoryOf, repositoryProblems, type Repository } from "./repository-signs.ts";

/** What the check needs from npm for an entry with a "Last commit" note. */
interface PackageHistory {
  repository: string | null;
  published: Date | null;
}

interface RepositoryNode {
  nameWithOwner: string;
  isArchived: boolean;
  defaultBranchRef: { target: { committedDate?: string } } | null;
}

interface GraphQlResponse {
  data?: Record<string, RepositoryNode | null>;
  errors?: { type?: string; path?: string[] }[];
}

const requestTimeoutMs = 60_000;
// GitHub limits the computing time of a client per minute, so more parallel requests only cause waits.
const parallelRequests = 2;
const repositoriesPerRequest = 60;
const maxAttempts = 5;
const defaultRetryMs = 60_000;
// Faster reads end in an HTTP 429 that lasts for minutes.
const requestNpm = createNpmRequest(250);

/**
 * Asks GitHub about up to {@link repositoriesPerRequest} repositories at once.
 *
 * {@link readRepositories} calls this. A limit or a server error starts another attempt after a pause.
 *
 * @returns One value per name. It is null when the repository does not exist, and undefined when GitHub refuses to show it.
 * @throws When GitHub gives no data after every attempt, because missing data must not look like missing repositories.
 */
async function requestRepositories(names: string[], token: string): Promise<(Repository | null | undefined)[]> {
  const fields = "{ nameWithOwner isArchived defaultBranchRef { target { ... on Commit { committedDate } } } }";
  const parts = names.map((fullName, index) => {
    const [owner, name] = fullName.split("/");
    return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) ${fields}`;
  });
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch("https://api.github.com/graphql", {
      method: "POST",
      signal: AbortSignal.timeout(requestTimeoutMs),
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: `{ ${parts.join(" ")} }` }),
    });
    const { data, errors = [] }: GraphQlResponse = response.ok ? await response.json() : {};
    if (data) {
      return names.map((_, index) => {
        const node = data[`r${index}`];
        if (!node) return errors.some(({ type, path }) => type === "NOT_FOUND" && path?.[0] === `r${index}`) ? null : undefined;
        const committed = node.defaultBranchRef?.target.committedDate;
        return { nameWithOwner: node.nameWithOwner, isArchived: node.isArchived, lastCommit: committed ? new Date(committed) : null };
      });
    }
    // A wrong token does not get better with time.
    if (response.status === 401 || attempt === maxAttempts) throw new Error(`GitHub gave no data. The last answer was HTTP ${response.status}.`);
    const retryMs = Number(response.headers.get("retry-after")) * 1_000 || defaultRetryMs;
    console.warn(`GitHub returned HTTP ${response.status}. Retrying in ${retryMs / 1_000} seconds.`);
    await delay(retryMs);
  }
}

/** Reads the state of each repository. Names that GitHub refuses to show are left out of the result. */
async function readRepositories(names: string[], token: string): Promise<Map<string, Repository | null>> {
  const batches: string[][] = [];
  for (let index = 0; index < names.length; index += repositoriesPerRequest) batches.push(names.slice(index, index + repositoriesPerRequest));
  const repositories = new Map<string, Repository | null>();
  await Promise.all(Array.from({ length: parallelRequests }, async () => {
    for (let batch = batches.pop(); batch; batch = batches.pop()) {
      const answers = await requestRepositories(batch, token);
      for (const [index, name] of batch.entries()) {
        const answer = answers[index];
        if (answer === undefined) console.warn(`GitHub did not show ${name}.`);
        else repositories.set(name, answer);
      }
    }
  }));
  return repositories;
}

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
const entries = [];
for (const { id, name, official, caveat } of libraries) {
  const linked = repositoryOf(official);
  const npmPackage = packages.get(id);
  const isNoted = notedMonth(caveat) !== null;
  // Only a note with a date depends on the repository of an entry that links to a website.
  if (!linked && !isNoted) continue;
  const history = isNoted && npmPackage ? await readPackageHistory(npmPackage) : null;
  const repository = mainRepositoryById.get(id) ?? linked ?? history?.repository;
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
console.log(`Checked ${repositories.size} repositories. ${lines.length} entries need a look.\n${lines.join("\n")}`);
if (values.report && lines.length) await appendFile(values.report, `${lines.join("\n")}\n`);
