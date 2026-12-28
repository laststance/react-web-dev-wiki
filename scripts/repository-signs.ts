/** What GitHub says about a repository. */
export interface Repository {
  nameWithOwner: string;
  isArchived: boolean;
  /** The last commit on the default branch. A push to another branch does not count. An empty repository has none. */
  lastCommit: Date | null;
}

/** An entry gets a "Last commit" note when its last commit is more than this many calendar months old. */
const quietMonths = 18;
// GitHub's own product pages have the same shape as a repository address.
const productPages = new Set(["apps", "features", "marketplace", "orgs", "security", "sponsors", "topics"]);
const repositoryAddress =
  /^(?:github:|git@github\.com:|(?:git\+)?(?:https?|ssh|git):\/\/(?:[\w-]+@)?(?:www\.)?github\.com\/)([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?]|$)/;

/**
 * Finds the GitHub repository in an official link or in the `repository` field of an npm package.
 *
 * `check-repositories.ts` calls this for each entry.
 *
 * @returns The owner and name, or null when the address is not a repository on GitHub.
 * @example
 * repositoryOf("https://github.com/pmndrs/jotai/blob/main/docs/index.mdx"); // "pmndrs/jotai"
 * repositoryOf("https://github.com/features/copilot"); // null
 */
export function repositoryOf(address: string): string | null {
  const [, owner, name] = repositoryAddress.exec(address) ?? [];
  return owner && name && !productPages.has(owner) ? `${owner}/${name}` : null;
}

/** Writes a date the way "Last commit" notes do. @example monthOf(new Date("2024-04-23")); // "April 2024" */
const monthOf = (date: Date) => date.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Reads the month from a "Last commit" note.
 *
 * @returns The month, or null for a missing note and for any other note.
 * @example notedMonth("Last commit: April 2024."); // "April 2024"
 */
export const notedMonth = (caveat = "") => /^Last commit: (\w+ \d{4})\.$/.exec(caveat)?.[1] ?? null;

/**
 * Lists what a person should look at in an entry whose repository changed.
 *
 * `check-repositories.ts` calls this for each entry. A note in words already explains the state of the tool,
 * so those entries have no findings. A "Last commit" note gives only a date, so it explains nothing else.
 *
 * @param linked - The repository in the official link, or null when the entry links to a website.
 * @param repository - What GitHub says, or null when the repository does not exist.
 * @param caveat - The note of the entry.
 * @param today - The day of the check.
 * @returns Sentences for the report. The list is empty when the entry needs no attention.
 * @example
 * repositoryProblems("facebook/react", { nameWithOwner: "react/react", isArchived: false, lastCommit: new Date() }, undefined, new Date());
 * // ["The repository is now react/react"]
 */
export function repositoryProblems(linked: string | null, repository: Repository | null, caveat: string | undefined, today: Date): string[] {
  const noted = notedMonth(caveat);
  if (caveat && !noted) return [];
  if (!repository) return ["The repository is gone"];

  const problems: string[] = [];
  const { nameWithOwner, isArchived, lastCommit } = repository;
  // GitHub ignores case in addresses.
  if (linked && linked.toLowerCase() !== nameWithOwner.toLowerCase()) problems.push(`The repository is now ${nameWithOwner}`);
  if (isArchived) return [...problems, "The repository is archived"];
  if (!lastCommit) return problems;

  // Notes name a month, so days do not count.
  const monthsWithoutCommit = (today.getUTCFullYear() - lastCommit.getUTCFullYear()) * 12 + today.getUTCMonth() - lastCommit.getUTCMonth();
  const month = monthOf(lastCommit);
  if (noted && noted !== month) problems.push(`The note says ${noted}, but the last commit is from ${month}`);
  if (!noted && monthsWithoutCommit > quietMonths) problems.push(`The last commit is from ${month}, and the entry has no note`);
  return problems;
}

/**
 * Tells whether npm got a version long after the last commit. The tool then lives in another repository or on another branch.
 *
 * `check-repositories.ts` calls this for entries with a "Last commit" note.
 *
 * @example isPublishedLater(new Date("2026-11-02"), new Date("2024-04-23")); // true
 */
export function isPublishedLater(published: Date, lastCommit: Date): boolean {
  // A release often follows its commit by a few days.
  const graceDays = 60;
  return published.getTime() - lastCommit.getTime() > graceDays * 86_400_000;
}
