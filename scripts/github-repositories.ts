import { setTimeout as delay } from "node:timers/promises";
import type { Repository } from "./repository-signs.ts";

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

/** Turns an answer from GitHub into the values that the checks compare. */
function toRepository({ nameWithOwner, isArchived, defaultBranchRef }: RepositoryNode): Repository {
  const committed = defaultBranchRef?.target.committedDate;
  return { nameWithOwner, isArchived, lastCommit: committed ? new Date(committed) : null };
}

/**
 * Asks GitHub about up to {@link repositoriesPerRequest} repositories at once.
 *
 * {@link readRepositories} calls this. A lost connection, a limit, or an incomplete answer starts another attempt after a pause.
 *
 * @returns One value per name. It is null when the repository does not exist, and undefined when its owner blocks the token.
 * @throws When GitHub gives no complete answer after every attempt, because missing data must not look like missing repositories.
 */
async function requestRepositories(names: string[], token: string, defaultRetryMs: number): Promise<(Repository | null | undefined)[]> {
  const fields = "{ nameWithOwner isArchived defaultBranchRef { target { ... on Commit { committedDate } } } }";
  const parts = names.map((fullName, index) => {
    const [owner, name] = fullName.split("/");
    return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) ${fields}`;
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
      const { data, errors = [] }: GraphQlResponse = response.ok ? await response.json() : {};
      const errorOf = (index: number) => errors.find(({ path }) => path?.[0] === `r${index}`)?.type;
      // A null without a clear reason comes from a limit or a fault, not from the repository.
      const isComplete = names.every((_, index) => data?.[`r${index}`] || ["NOT_FOUND", "FORBIDDEN"].includes(errorOf(index) ?? ""));
      if (data && isComplete) {
        return names.map((_, index) => {
          const node = data[`r${index}`];
          if (node) return toRepository(node);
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
 * Reads the state of GitHub repositories.
 *
 * `check-repositories.ts` calls this once with every repository of the catalog.
 *
 * @param names - Owners and names, such as "react/react".
 * @param token - A GitHub token. It needs no permission for public repositories.
 * @param defaultRetryMs - The pause before another attempt when GitHub names none.
 * @returns The state by name, or null for a repository that does not exist. Names whose owner blocks the token are missing.
 * @throws When GitHub does not give a complete answer.
 * @example
 * ```ts
 * const repositories = await readRepositories(["facebook/react"], token);
 * repositories.get("facebook/react")?.nameWithOwner; // "react/react"
 * ```
 */
export async function readRepositories(names: string[], token: string, defaultRetryMs = 60_000): Promise<Map<string, Repository | null>> {
  const batches: string[][] = [];
  for (let index = 0; index < names.length; index += repositoriesPerRequest) batches.push(names.slice(index, index + repositoriesPerRequest));
  const repositories = new Map<string, Repository | null>();
  await Promise.all(Array.from({ length: parallelRequests }, async () => {
    for (let batch = batches.pop(); batch; batch = batches.pop()) {
      const answers = await requestRepositories(batch, token, defaultRetryMs);
      for (const [index, name] of batch.entries()) {
        const answer = answers[index];
        if (answer === undefined) console.warn(`The owner of ${name} blocks this token.`);
        else repositories.set(name, answer);
      }
    }
  }));
  return repositories;
}
