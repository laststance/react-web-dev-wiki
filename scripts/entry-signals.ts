import type { Library } from "../content/catalog-types.ts";
import { repositoryOf } from "./repository-signs.ts";

/** What GitHub and npm say about an entry. `coverage/entry-signals.json` keeps one per entry. */
export interface EntrySignals {
  /** The UTC day of the reading. */
  checked: string;
  /** Null when no GitHub repository is known, or when it is gone. */
  repository: {
    name: string;
    archived: boolean;
    lastCommit: string | null;
    stars: number;
    openIssues: number;
    closedIssues: number;
    mergedPullRequests: number;
    /** Null when GitHub finds no license file. */
    license: string | null;
  } | null;
  /** True when npm marks the latest version as deprecated. */
  deprecated: boolean;
}

/** The axes of a review, in the order of the columns in `coverage/removal-reviews.tsv`. */
export const axes = ["maintenance", "responses", "use", "strength", "reputation", "community", "code"] as const;
export type Axis = (typeof axes)[number];
/** `unchecked` means that a fine or unknown strength already settled the verdict. */
export type AxisResult = "weak" | "fine" | "unknown" | "unchecked";
/** `waiting` marks an entry that the category comparison picked and nobody has reviewed yet. */
export type Verdict = "waiting" | "keep" | "removal candidate";

export interface RemovalReview {
  id: string;
  name: string;
  /** The UTC day of the review. */
  reviewed: string;
  results: Record<Axis, AxisResult>;
  /** The `id` of the entry that does the same job. Empty when none does. */
  replacement: string;
  verdict: Verdict;
  /** What the owner decided about a removal candidate. Empty until then. */
  decision: "" | "keep" | "remove";
  evidence: string;
}

/** An entry with at least this many weekly downloads is widely used and stays listed, even when it is quiet. */
export const wideUseDownloads = 100_000;
/** Below this many weekly downloads an entry has little use. */
const littleUseDownloads = 1_000;
/** Below this many stars an entry without an npm package has little use. */
const littleUseStars = 300;
/** One run reviews at most this many entries. */
export const reviewsPerRun = 10;
/** An entry that stays listed is not reviewed again for this many months. */
const keptMonths = 12;
const quietMonths = 18;

/** Moves a date by whole calendar months. @example monthsBefore(new Date("2026-12-30"), 12); // 2025-12-30 */
export function monthsBefore(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() - months);
  return result;
}

/**
 * Tells whether an entry can become a removal candidate at all.
 *
 * Entries that came from Notion always stay, and an entry without a repository and a package has nothing to measure.
 *
 * @param mainRepository - The repository from `coverage/main-repositories.json`, for an entry that links to a website.
 * @example isInScope(entry, "clsx", undefined); // true
 */
export const isInScope = ({ sourceIds, official }: Library, npmPackage: string | undefined, mainRepository: string | undefined) =>
  sourceIds.length === 0 && (mainRepository !== undefined || repositoryOf(official) !== null || npmPackage !== undefined);

/** Tells whether a repository had no commit for 18 months. An empty repository counts as quiet. */
export const isQuiet = (lastCommit: string | null, today: Date) => !lastCommit || new Date(lastCommit) < monthsBefore(today, quietMonths);

/**
 * Lists the weak signals of an entry. They only select entries for a review and never decide about one.
 *
 * {@link needsReview} and `list-entries-to-review.ts` call this.
 *
 * @param downloads - Weekly npm downloads, or null when the entry has no package.
 * @returns Short facts, such as "212 stars".
 */
export function weakSignals({ repository, deprecated }: EntrySignals, downloads: number | null, today: Date): string[] {
  const facts: string[] = [];
  if (deprecated) facts.push("deprecated on npm");
  if (downloads !== null && downloads < littleUseDownloads) facts.push(`${downloads} weekly downloads`);
  if (!repository) return facts;

  const { archived, lastCommit, stars, openIssues, closedIssues, mergedPullRequests, license } = repository;
  if (archived) facts.push("archived");
  if (isQuiet(lastCommit, today)) facts.push(`last commit ${lastCommit?.slice(0, 7) ?? "never"}`);
  if (stars < littleUseStars) facts.push(`${stars} stars`);
  // A few open issues say nothing about a small project.
  if (openIssues >= 20 && openIssues > closedIssues) facts.push(`${openIssues} of ${openIssues + closedIssues} issues open`);
  if (mergedPullRequests < 5) facts.push(`${mergedPullRequests} merged pull requests`);
  if (!license) facts.push("no license found");
  return facts;
}

/** Tells whether the author ended the tool. That starts a review even when the tool is widely used. */
export const isEnded = ({ repository, deprecated }: EntrySignals) => deprecated || repository?.archived === true;

/**
 * Tells whether the numbers of an entry call for a review.
 *
 * @returns True for an ended tool, and for two or more weak signals in a tool that is not widely used.
 */
export function needsReview(signals: EntrySignals, downloads: number | null, today: Date): boolean {
  if (isEnded(signals)) return true;
  return (downloads ?? 0) < wideUseDownloads && weakSignals(signals, downloads, today).length >= 2;
}

/**
 * Tells whether an earlier review still answers for an entry, so a run can skip it.
 *
 * `list-entries-to-review.ts` calls this for each entry.
 *
 * @returns False for an entry that waits for its first review, that was kept more than 12 months ago, or that ended after the review.
 */
export function isSettled(review: RemovalReview | undefined, signals: EntrySignals | undefined, today: Date): boolean {
  if (!review || review.verdict === "waiting") return false;
  // The owner has not answered yet, so another review adds nothing.
  if (review.verdict === "removal candidate" && !review.decision) return true;
  if (new Date(review.reviewed) < monthsBefore(today, keptMonths)) return false;
  // A review that already knew about the end counts it as weak maintenance.
  return !signals || !isEnded(signals) || review.results.maintenance === "weak";
}

/** An issue or a pull request from someone outside the project. */
export interface OutsideThread {
  url: string;
  createdAt: Date;
  /** True when it is open and nobody from the project wrote in it. */
  isIgnored: boolean;
}

/**
 * Judges how a project answers other people.
 *
 * `read-review-facts.ts` calls this with the 20 latest issues and the 20 latest pull requests.
 *
 * @returns "weak" when more than 70% are ignored, and "unknown" for fewer than five. The last 30 days do not count, because maintainers need time.
 */
export function responseResult(threads: OutsideThread[], today: Date): { result: AxisResult; answered: number; ignored: OutsideThread[] } {
  const due = threads.filter(({ createdAt }) => today.getTime() - createdAt.getTime() > 30 * 86_400_000);
  const ignored = due.filter(({ isIgnored }) => isIgnored);
  const result = due.length < 5 ? "unknown" : ignored.length / due.length > 0.7 ? "weak" : "fine";
  return { result, answered: due.length - ignored.length, ignored };
}

/**
 * Judges how much a tool is used.
 *
 * `read-review-facts.ts` calls this. Stars count only without downloads, because an official package can have few stars and many users.
 *
 * @param npmPackage - The package of the entry, or null when it has none.
 * @returns "unknown" when npm has no count for the package, or when an entry without a package has no stars to read.
 */
export function useResult(npmPackage: string | null, downloads: number | null, stars: number | null): AxisResult {
  if (npmPackage !== null) return downloads === null ? "unknown" : downloads < littleUseDownloads ? "weak" : "fine";
  if (stars !== null) return stars < littleUseStars ? "weak" : "fine";
  return "unknown";
}

/**
 * Applies the rule for removal candidates to the results of a review.
 *
 * `removal-reviews.node.ts` compares it with every saved verdict.
 *
 * @returns "removal candidate" only for a weak strength, two more weak axes, and an entry that can replace it.
 */
export function verdictOf(results: Record<Axis, AxisResult>, replacement: string): Exclude<Verdict, "waiting"> {
  const otherWeakAxes = axes.filter((axis) => axis !== "strength" && results[axis] === "weak").length;
  return results.strength === "weak" && otherWeakAxes >= 2 && replacement ? "removal candidate" : "keep";
}

/** The first line of `coverage/removal-reviews.tsv`. */
export const reviewColumns = ["id", "name", "reviewed", ...axes, "replacement", "verdict", "decision", "evidence"];

/** Returns the value when it is one of the allowed ones, so a typing mistake in the table cannot pass as a result. */
function oneOf<const Value extends string>(value: string, allowed: readonly Value[], place: string): Value {
  const match = allowed.find((option) => option === value);
  if (match === undefined) throw new Error(`${place}: "${value}" is not one of ${allowed.map((option) => `"${option}"`).join(", ")}.`);
  return match;
}

/**
 * Reads the table of reviews.
 *
 * `list-entries-to-review.ts` and `removal-reviews.node.ts` call this.
 *
 * @throws When a line has a missing, extra, or unknown value, because that would change a verdict.
 */
export function parseReviews(table: string): RemovalReview[] {
  // Only the last line break goes. Tabs at the end of a line are empty values.
  const [header, ...lines] = table.replace(/\n$/u, "").split("\n");
  if (header !== reviewColumns.join("\t")) throw new Error("The columns of coverage/removal-reviews.tsv differ from scripts/entry-signals.ts.");
  return lines.map((line, index) => {
    const place = `coverage/removal-reviews.tsv:${index + 2}`;
    const values = line.split("\t");
    if (values.length !== reviewColumns.length) throw new Error(`${place}: ${values.length} values instead of ${reviewColumns.length}.`);
    const [id, name, reviewed, maintenance, responses, use, strength, reputation, community, code, replacement, verdict, decision, evidence] = values;
    // Without a real date, an old review would never expire.
    if (verdict !== "waiting" && (!/^\d{4}-\d{2}-\d{2}$/u.test(reviewed) || Number.isNaN(Date.parse(reviewed)))) throw new Error(`${place}: "${reviewed}" is not a date like 2026-12-30.`);
    const result = (value: string) => oneOf(value, ["weak", "fine", "unknown", "unchecked"], place);
    return {
      id,
      name,
      reviewed,
      results: {
        maintenance: result(maintenance),
        responses: result(responses),
        use: result(use),
        strength: result(strength),
        reputation: result(reputation),
        community: result(community),
        code: result(code),
      },
      replacement,
      verdict: oneOf(verdict, ["waiting", "keep", "removal candidate"], place),
      decision: oneOf(decision, ["", "keep", "remove"], place),
      evidence,
    };
  });
}
