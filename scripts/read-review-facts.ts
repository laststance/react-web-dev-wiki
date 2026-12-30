import { parseArgs } from "node:util";
import { libraries } from "../content/libraries.ts";
import snapshot from "../content/npm-downloads.json" with { type: "json" };
import packageByLibrary from "../content/npm-packages.json" with { type: "json" };
import mainRepositories from "../coverage/main-repositories.json" with { type: "json" };
import { isQuiet, responseResult, useResult, type AxisResult, type OutsideThread } from "./entry-signals.ts";
import { queryRepositories } from "./github-repositories.ts";
import { createNpmRequest } from "./npm-request.ts";
import { isPublishedLater, repositoryOf } from "./repository-signs.ts";

interface ThreadNode {
  url: string;
  createdAt: string;
  closedAt: string | null;
  authorAssociation: string;
  author: { __typename: string } | null;
  comments: { totalCount: number; nodes: { authorAssociation: string }[] };
  /** Only pull requests have reviews. */
  reviews?: { nodes: { authorAssociation: string }[] };
}

interface RepositoryNode {
  nameWithOwner: string;
  isArchived: boolean;
  stargazerCount: number;
  defaultBranchRef: { name: string; target: { committedDate?: string; statusCheckRollup?: { state: string } | null } } | null;
  issues: { nodes: ThreadNode[] };
  pullRequests: { nodes: ThreadNode[] };
  hasDiscussionsEnabled: boolean;
  discussions: { nodes: { createdAt: string }[] };
}

/** The part of the full npm answer that a review needs. */
interface PackageDocument {
  "dist-tags"?: { latest?: string };
  time?: Record<string, string>;
  versions?: Record<string, { types?: string; typings?: string; exports?: unknown; peerDependencies?: Record<string, string>; deprecated?: unknown; repository?: string | { url?: string } }>;
}

const team = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
const requestNpm = createNpmRequest(250);

/**
 * Keeps what people outside the project opened, and tells which of it nobody from the project answered.
 *
 * Bots open pull requests that nobody has to answer. A thread with more comments than one request returns drops out when no answer is among them, because the rest could hold one.
 */
const outsideThreads = (nodes: ThreadNode[]): OutsideThread[] =>
  nodes
    .filter(({ author, authorAssociation }) => author?.__typename !== "Bot" && !team.has(authorAssociation))
    .flatMap(({ url, createdAt, closedAt, comments, reviews }) => {
      const isAnswered = [...comments.nodes, ...(reviews?.nodes ?? [])].some(({ authorAssociation }) => team.has(authorAssociation));
      if (!closedAt && !isAnswered && comments.totalCount > comments.nodes.length) return [];
      return [{ url, createdAt: new Date(createdAt), isIgnored: !closedAt && !isAnswered }];
    });

/** Reads the latest version of a package, or null when npm has none. */
async function readPackage(npmPackage: string) {
  const response = await requestNpm(`https://registry.npmjs.org/${encodeURIComponent(npmPackage)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`npm returned HTTP ${response.status} for ${npmPackage}.`);
  const body: PackageDocument = await response.json();
  const version = body["dist-tags"]?.latest ?? "";
  const manifest = body.versions?.[version];
  if (!manifest) return null;
  const { types, typings, exports, peerDependencies, deprecated, repository } = manifest;
  return {
    page: `https://www.npmjs.com/package/${npmPackage}`,
    version,
    published: body.time?.[version]?.slice(0, 10) ?? null,
    deprecated: typeof deprecated === "string" && deprecated.trim() ? deprecated : null,
    // A package can also ship type files that its manifest does not name, so false needs a look at the files.
    namesTypes: Boolean(types ?? typings) || JSON.stringify(exports ?? "").includes('"types"'),
    react: peerDependencies?.react ?? null,
    repository: repositoryOf(typeof repository === "string" ? repository : repository?.url ?? ""),
  };
}

const { positionals } = parseArgs({ allowPositionals: true });
const token = process.env.GH_TOKEN;
if (!token || !positionals.length) throw new Error("Name the entries to read: GH_TOKEN=$(gh auth token) pnpm run reviews:facts <id> [<id> ...]");
const packages = new Map(Object.entries(packageByLibrary));
const downloads = new Map(Object.entries(snapshot.downloads));
const mainRepositoryById = new Map(Object.entries(mainRepositories));
const today = new Date();

const entries = [];
for (const id of positionals) {
  const library = libraries.find((entry) => entry.id === id);
  if (!library) throw new Error(`No entry has the id ${id}.`);
  const npmPackage = packages.get(id);
  const npm = npmPackage ? await readPackage(npmPackage) : null;
  entries.push({ library, npmPackage, npm, repository: mainRepositoryById.get(id) ?? repositoryOf(library.official) ?? npm?.repository ?? null });
}

const thread = "url createdAt closedAt authorAssociation author { __typename } comments(first: 100) { totalCount nodes { authorAssociation } }";
const repositories = await queryRepositories([...new Set(entries.flatMap(({ repository }) => repository ?? []))], token, {
  fields: `nameWithOwner isArchived stargazerCount hasDiscussionsEnabled discussions(last: 1) { nodes { createdAt } } defaultBranchRef { name target { ... on Commit { committedDate statusCheckRollup { state } } } } issues(last: 20) { nodes { ${thread} } } pullRequests(last: 20) { nodes { ${thread} reviews(first: 50) { nodes { authorAssociation } } } }`,
  toValue: (node: RepositoryNode) => node,
  repositoriesPerRequest: 5,
  parallelRequests: 1,
});

const facts = entries.map(({ library: { id, name, category, official, caveat }, npmPackage, npm, repository }) => {
  const node = repository ? repositories.get(repository) ?? null : null;
  const lastCommit = node?.defaultBranchRef?.target.committedDate?.slice(0, 10) ?? null;
  // npm got a version long after the last commit, so the tool lives in another repository or branch.
  const livesElsewhere = Boolean(npm?.published && lastCommit && isPublishedLater(new Date(npm.published), new Date(lastCommit)));
  const isEnded = Boolean(npm?.deprecated) || node?.isArchived === true;
  const maintenance: AxisResult = isEnded ? "weak" : !node || livesElsewhere ? "unknown" : isQuiet(lastCommit, today) ? "weak" : "fine";
  const threads = node ? outsideThreads([...node.issues.nodes, ...node.pullRequests.nodes]) : [];
  const { result, answered, ignored } = responseResult(threads, today);
  const weeklyDownloads = npmPackage ? downloads.get(npmPackage) ?? null : null;
  const stars = node?.stargazerCount ?? null;
  return {
    id,
    name,
    category,
    official,
    note: caveat ?? null,
    repository: node ? `https://github.com/${node.nameWithOwner}` : null,
    maintenance: { result: maintenance, lastCommit, archived: node?.isArchived ?? null, livesElsewhere, deprecated: npm?.deprecated ?? null, published: npm?.published ?? null },
    responses: { result, answeredOrClosed: answered, ignored: ignored.length, examples: ignored.slice(-3).map(({ url }) => url) },
    use: { result: useResult(npmPackage ?? null, weeklyDownloads, stars), weeklyDownloads, stars },
    community: { discussions: node?.hasDiscussionsEnabled ? node.discussions.nodes[0]?.createdAt.slice(0, 10) ?? "none yet" : "off" },
    code: { checksOnDefaultBranch: node?.defaultBranchRef?.target.statusCheckRollup?.state ?? "none", npm: npm ? { page: npm.page, version: npm.version, namesTypes: npm.namesTypes, reactPeerRange: npm.react } : null },
  };
});
console.log(JSON.stringify(facts, null, 1));
