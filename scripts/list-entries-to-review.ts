import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { categories } from "../content/categories.ts";
import { getRankedLibraries } from "../content/downloads.ts";
import comparedCategories from "../coverage/compared-categories.json" with { type: "json" };
import mainRepositories from "../coverage/main-repositories.json" with { type: "json" };
import { isInScope, isSettled, monthsBefore, needsReview, parseReviews, reviewsPerRun, weakSignals, wideUseDownloads, type EntrySignals } from "./entry-signals.ts";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { compare: { type: "boolean" } } });
const [requested] = positionals;
if (requested && !categories.some(({ id }) => id === requested)) throw new Error(`No category is called ${requested}.`);

const signals: Record<string, EntrySignals> = JSON.parse(await readFile(new URL("../coverage/entry-signals.json", import.meta.url), "utf8"));
const reviews = new Map(parseReviews(await readFile(new URL("../coverage/removal-reviews.tsv", import.meta.url), "utf8")).map((review) => [review.id, review]));
const comparedOn = new Map(Object.entries(comparedCategories));
const mainRepositoryById = new Map(Object.entries(mainRepositories));
const today = new Date();
const oldestComparison = monthsBefore(today, 12).toISOString().slice(0, 10);

const queues = categories.map(({ id: category }) => {
  const entries = getRankedLibraries(category).filter(({ library, npmPackage }) => isInScope(library, npmPackage ?? undefined, mainRepositoryById.get(library.id)));
  const due = entries.flatMap(({ library, downloads }) => {
    const entry = signals[library.id];
    const review = reviews.get(library.id);
    if (isSettled(review, entry, today)) return [];
    const isWaiting = review?.verdict === "waiting";
    if (!isWaiting && !(entry && needsReview(entry, downloads, today))) return [];
    return [{ library, downloads, facts: entry ? weakSignals(entry, downloads, today) : [], isWaiting }];
  });
  return { category, entries, due, needsComparison: (comparedOn.get(category) ?? "") < oldestComparison };
});

// Without a category, take the one with the most entries to review.
const queue = requested ? queues.find(({ category }) => category === requested) : queues.toSorted((a, b) => b.due.length - a.due.length)[0];
if (!queue) throw new Error("The directory has no categories.");
const unread = queue.entries.filter(({ library }) => !signals[library.id]).length;

if (values.compare) {
  // Everything that the comparison of a category needs, the most used entries first. Entries that always stay can still replace others.
  console.log("id\tname\tweekly downloads\tstars\tcan leave\tdescription\tgood for");
  const inScope = new Set(queue.entries.map(({ library }) => library.id));
  const stars = (id: string) => signals[id]?.repository?.stars ?? 0;
  // Array sorting keeps the download order for equal values, and entries without a package follow by stars.
  for (const { library, downloads } of getRankedLibraries(queue.category).toSorted((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1) || stars(b.library.id) - stars(a.library.id))) {
    console.log([library.id, library.name, downloads ?? "-", stars(library.id) || "-", inScope.has(library.id) && (downloads ?? 0) < wideUseDownloads ? "yes" : "no", library.description, library.goodFor].join("\t"));
  }
} else {
  console.log(`Category: ${queue.category}. In scope: ${queue.entries.length} of ${getRankedLibraries(queue.category).length} entries. To review: ${queue.due.length}.`);
  if (unread) console.log(`${unread} entries have no signals yet. Run: GH_TOKEN=$(gh auth token) pnpm run signals:refresh ${queue.category}`);
  if (queue.needsComparison) console.log(`This category was not compared in the last 12 months. Run: pnpm run reviews:next ${queue.category} --compare`);
  for (const { library, downloads, facts, isWaiting } of queue.due.slice(0, reviewsPerRun)) {
    console.log(`- ${library.id} (${library.name}, ${downloads ?? "no"} weekly downloads): ${[...facts, ...(isWaiting ? ["picked by the category comparison"] : [])].join(", ")}`);
  }
  if (queue.due.length > reviewsPerRun) console.log(`${queue.due.length - reviewsPerRun} more wait for the next run.`);
}
