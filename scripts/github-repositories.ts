import { setTimeout as delay } from "node:timers/promises";
import type { Repository } from "./repository-signs.ts";

interface RepositoryNode {
  nameWithOwner: string;
  isArchived: boolean;
  defaultBranchRef: { target: { committedDate?: string } } | null;
}

interface GraphQlResponse<Node> {
  data?: Record<string, Node | null>;
  errors?: { type?: string; path?: string[] }[];
}

/** What to ask GitHub about each repository, and how to read the answer. */
export interface RepositoryQuery<Node, Value> {
  /** The GraphQL fields of a repository, without the outer braces. */
  fields: string;
  toValue: (node: Node) => Value;
  /** Ask for fewer repositories at once when the fields need more work from GitHub. */
  repositoriesPerRequest: number;
  parallelRequests: number;
}

const requestTimeoutMs = 60_000;
const maxAttempts = 5;

/** Turns an answer from GitHub into the values that the checks compare. */
function toRepository({ nameWithOwner, isArchived, defaultBranchRef }: RepositoryNode): Repository {
  const committed = defaultBranchRef?.target.committedDate;
  return { nameWithOwner, isArchived, lastCommit: committed ? new Date(committed) : null };
}

/**
 * Asks GitHub about several repositories at once.
 *
 * {@link queryRepositories} calls this. A lost connection, a limit, or an incomplete answer starts another attempt after a pause.
 *
 * @returns One value per name. It is null when the repository does not exist, and undefined when its owner blocks the token.
 * @throws When GitHub gives no complete answer after every attempt, because missing data must not look like missing repositories.
 */
async function requestRepositories<Node, Value>(names: string[], token: string, { fields, toValue }: RepositoryQuery<Node, Value>, defaultRetryMs: number): Promise<(Value | null | undefined)[]> {
  const parts = names.map((fullName, index) => {
    const [owner, name] = fullName.split("/");
    return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${fields} }`;
  });
  for (let attempt = 1; ; attempt += 1) {
    let problem: string;
    let retryMs = defaultRetryMs;
    try {
      const response = await fetch("https://api.github.com/graphql", {
        method: "POST",
        signal: AbortSignal.timeout(requestTimeoutMs),
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: `{ ${parts.join(" ")} }` }),
      });
      const { data, errors = [] }: GraphQlResponse<Node> = response.ok ? await response.json() : {};
      const errorOf = (index: number) => errors.find(({ path }) => path?.[0] === `r${index}`)?.type;
      // A null without a clear reason comes from a limit or a fault, not from the repository.
      const isComplete = names.every((_, index) => data?.[`r${index}`] || ["NOT_FOUND", "FORBIDDEN"].includes(errorOf(index) ?? ""));
      if (data && isComplete) {
        return names.map((_, index) => {
          const node = data[`r${index}`];
          if (node) return toValue(node);
          return errorOf(index) === "NOT_FOUND" ? null : undefined;
        });
      }
      problem = data ? "an incomplete answer" : `HTTP ${response.status}`;
      retryMs = Number(response.headers.get("retry-after")) * 1_000 || defaultRetryMs;
      // A wrong token does not get better with time.
      if (response.status === 401) attempt = maxAttempts;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    if (attempt >= maxAttempts) throw new Error(`GitHub did not answer. The last problem was: ${problem}.`);
    console.warn(`GitHub gave ${problem}. Retrying in ${retryMs / 1_000} seconds.`);
    await delay(retryMs);
  }
}

/**
 * Asks GitHub the same question about many repositories.
 *
 * {@link readRepositories} and `refresh-entry-signals.ts` call this.
 *
 * @param names - Owners and names, such as "react/react".
 * @param token - A GitHub token. It needs no permission for public repositories.
 * @param query - The fields to read. GitHub limits the computing time of a client per minute, so more parallel requests only cause waits.
 * @param defaultRetryMs - The pause before another attempt when GitHub names none.
 * @returns The value by name, or null for a repository that does not exist. Names whose owner blocks the token are missing.
 * @throws When GitHub does not give a complete answer.
 * @example
 * ```ts
 * const stars = await queryRepositories(["facebook/react"], token, {
 *   fields: "stargazerCount",
 *   toValue: (node: { stargazerCount: number }) => node.stargazerCount,
 *   repositoriesPerRequest: 60,
 *   parallelRequests: 2,
 * });
 * ```
 */
export async function queryRepositories<Node, Value>(names: string[], token: string, query: RepositoryQuery<Node, Value>, defaultRetryMs = 60_000): Promise<Map<string, Value | null>> {
  const { repositoriesPerRequest, parallelRequests } = query;
  const batches: string[][] = [];
  for (let index = 0; index < names.length; index += repositoriesPerRequest) batches.push(names.slice(index, index + repositoriesPerRequest));
  const values = new Map<string, Value | null>();
  await Promise.all(Array.from({ length: parallelRequests }, async () => {
    for (let batch = batches.pop(); batch; batch = batches.pop()) {
      const answers = await requestRepositories(batch, token, query, defaultRetryMs);
      for (const [index, name] of batch.entries()) {
        const answer = answers[index];
        if (answer === undefined) console.warn(`The owner of ${name} blocks this token.`);
        else values.set(name, answer);
      }
    }
  }));
  return values;
}

/**
 * Reads the state of GitHub repositories.
 *
 * `check-repositories.ts` calls this once with every repository of the catalog.
 *
 * @returns The state by name. {@link queryRepositories} explains the other values and errors.
 * @example
 * ```ts
 * const repositories = await readRepositories(["facebook/react"], token);
 * repositories.get("facebook/react")?.nameWithOwner; // "react/react"
 * ```
 */
export const readRepositories = (names: string[], token: string, defaultRetryMs?: number): Promise<Map<string, Repository | null>> =>
  queryRepositories(names, token, {
    fields: "nameWithOwner isArchived defaultBranchRef { target { ... on Commit { committedDate } } }",
    toValue: toRepository,
    repositoriesPerRequest: 60,
    parallelRequests: 2,
  }, defaultRetryMs);
