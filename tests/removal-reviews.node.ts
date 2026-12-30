import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { categories, libraries } from "../content/catalog.ts";
import comparedCategories from "../coverage/compared-categories.json" with { type: "json" };
import { axes, isInScope, isSettled, needsReview, parseReviews, responseResult, reviewColumns, useResult, verdictOf, weakSignals, type EntrySignals, type RemovalReview } from "../scripts/entry-signals.ts";

const today = new Date("2026-12-30T00:00:00Z");
const healthy: EntrySignals = {
  checked: "2026-12-30",
  repository: { name: "vadimdemedes/ink", archived: false, lastCommit: "2026-12-20", stars: 40_434, openIssues: 30, closedIssues: 400, mergedPullRequests: 350, license: "MIT" },
  deprecated: false,
};
const withRepository = (changes: Partial<NonNullable<EntrySignals["repository"]>>): EntrySignals => ({ ...healthy, repository: { ...healthy.repository!, ...changes } });
const keptReview: RemovalReview = {
  id: "ink",
  name: "Ink",
  reviewed: "2026-06-30",
  results: { maintenance: "fine", responses: "fine", use: "fine", strength: "fine", reputation: "unchecked", community: "fine", code: "fine" },
  replacement: "",
  verdict: "keep",
  decision: "",
  evidence: "strength: React renderer for terminals https://github.com/vadimdemedes/ink",
};
const reviews = parseReviews(await readFile(new URL("../coverage/removal-reviews.tsv", import.meta.url), "utf8"));

test("two weak numbers call for a review, and one does not", () => {
  // Act
  const oneWeakNumber = needsReview(withRepository({ stars: 40 }), 5_000, today);
  const twoWeakNumbers = needsReview(withRepository({ stars: 40, license: null }), 5_000, today);

  // Assert
  assert.equal(oneWeakNumber, false);
  assert.equal(twoWeakNumbers, true);
  assert.deepEqual(weakSignals(withRepository({ stars: 40, license: null }), 5_000, today), ["40 stars", "no license found"]);
});

test("a widely used tool that went quiet is not reviewed, but an archived or deprecated one is", () => {
  // Arrange
  const quiet = { lastCommit: "2024-01-10", stars: 27 };

  // Act
  const widelyUsed = needsReview(withRepository(quiet), 41_655_914, today);
  const archived = needsReview(withRepository({ ...quiet, archived: true }), 41_655_914, today);
  const deprecated = needsReview({ ...healthy, deprecated: true }, 41_655_914, today);

  // Assert
  assert.equal(widelyUsed, false);
  assert.equal(archived, true);
  assert.equal(deprecated, true);
});

test("a kept entry rests for 12 months unless its author ends it", () => {
  // Act
  const afterSixMonths = isSettled(keptReview, healthy, today);
  const afterThirteenMonths = isSettled({ ...keptReview, reviewed: "2025-11-30" }, healthy, today);
  const archivedSince = isSettled(keptReview, withRepository({ archived: true }), today);
  const neverReviewed = isSettled(undefined, healthy, today);

  // Assert
  assert.equal(afterSixMonths, true);
  assert.equal(afterThirteenMonths, false);
  assert.equal(archivedSince, false);
  assert.equal(neverReviewed, false);
});

test("a project that ignores most outside issues is weak, and too few issues say nothing", () => {
  // Arrange
  const thread = (isIgnored: boolean, createdAt = "2026-06-01") => ({ url: "https://github.com/laststance/example/issues/1", createdAt: new Date(createdAt), isIgnored });

  // Act
  const eightOfTen = responseResult([...Array.from({ length: 8 }, () => thread(true)), thread(false), thread(false)], today);
  const sevenOfTen = responseResult([...Array.from({ length: 7 }, () => thread(true)), thread(false), thread(false), thread(false)], today);
  const fourIssues = responseResult(Array.from({ length: 4 }, () => thread(true)), today);
  const newIssues = responseResult(Array.from({ length: 8 }, () => thread(true, "2026-12-20")), today);

  // Assert
  assert.equal(eightOfTen.result, "weak");
  assert.equal(sevenOfTen.result, "fine");
  assert.equal(fourIssues.result, "unknown");
  assert.equal(newIssues.result, "unknown");
});

test("a review without a real date is reported, so it cannot stay valid forever", () => {
  // Arrange
  const table = (reviewed: string, verdict: string) => [reviewColumns.join("\t"), ["ink", "Ink", reviewed, ...Array.from({ length: 7 }, () => "unchecked"), "", verdict, "", ""].join("\t")].join("\n");

  // Assert
  assert.throws(() => parseReviews(table("", "keep")), /:2: "" is not a date/);
  assert.throws(() => parseReviews(table("2026-13-40", "keep")), /:2: "2026-13-40" is not a date/);
  assert.equal(parseReviews(table("", "waiting")).length, 1);
});

test("an entry with a known main repository can be reviewed, and one from Notion cannot", () => {
  // Arrange
  const hypercolor = libraries.find(({ id }) => id === "hypercolor")!;
  const fromNotion = libraries.find(({ id }) => id === "hello-pangea-dnd")!;

  // Act
  const withMainRepository = isInScope(hypercolor, undefined, "jordihales/hypercolor");
  const withoutAnySource = isInScope(hypercolor, undefined, undefined);
  const notion = isInScope(fromNotion, "@hello-pangea/dnd", undefined);

  // Assert
  assert.equal(withMainRepository, true);
  assert.equal(withoutAnySource, false);
  assert.equal(notion, false);
});

test("few downloads show little use, and stars count only for a tool without an npm package", () => {
  // Act
  const results = {
    fewDownloadsManyStars: useResult("terminui", 21, 533),
    manyDownloadsFewStars: useResult("is-reference", 41_655_914, 27),
    packageWithoutCount: useResult("new-package", null, 10_112),
    noPackageFewStars: useResult(null, null, 120),
    noPackageManyStars: useResult(null, null, 10_112),
    noNumbers: useResult(null, null, null),
  };

  // Assert
  assert.deepEqual(results, { fewDownloadsManyStars: "weak", manyDownloadsFewStars: "fine", packageWithoutCount: "unknown", noPackageFewStars: "weak", noPackageManyStars: "fine", noNumbers: "unknown" });
});

test("only a tool without its own strength, with two more weak axes and a replacement, becomes a removal candidate", () => {
  // Arrange
  const weakInThree = { ...keptReview.results, strength: "weak", maintenance: "weak", community: "weak" } as const;

  // Act
  const verdicts = {
    weakInThree: verdictOf(weakInThree, "ink"),
    withoutReplacement: verdictOf(weakInThree, ""),
    withOwnStrength: verdictOf({ ...weakInThree, strength: "fine", code: "weak" }, "ink"),
    unknownAxis: verdictOf({ ...weakInThree, community: "unknown" }, "ink"),
  };

  // Assert
  assert.deepEqual(verdicts, { weakInThree: "removal candidate", withoutReplacement: "keep", withOwnStrength: "keep", unknownAxis: "keep" });
});

test("a typing mistake in the table of reviews is reported with its line", () => {
  // Arrange
  const row = ["ink", "Ink", "2026-12-30", "fine", "fine", "fine", "weka", "unchecked", "fine", "fine", "", "keep", "", ""];

  // Act
  const read = () => parseReviews([reviewColumns.join("\t"), row.join("\t")].join("\n"));

  // Assert
  assert.throws(read, /removal-reviews\.tsv:2: "weka" is not one of/);
});

test("every saved verdict follows the rule and shows its evidence", () => {
  // Arrange
  const entryById = new Map(libraries.map((entry) => [entry.id, entry]));
  const leaving = new Set(reviews.filter(({ verdict, decision }) => verdict === "removal candidate" && decision !== "keep").map(({ id }) => id));

  // Act
  const problems = reviews.flatMap(({ id, results, replacement, verdict, decision, evidence }) => {
    const entry = entryById.get(id);
    const found: string[] = [];
    // A removed entry keeps its row, so that the reason stays known.
    if (!entry && decision !== "remove") found.push("no such entry");
    if (entry?.sourceIds.length) found.push("came from Notion, so it always stays");
    // The row of a removed entry is history. Its replacement may leave later.
    if (entry && replacement && !entryById.has(replacement)) found.push(`the replacement ${replacement} is not listed`);
    if (entry && replacement && leaving.has(replacement)) found.push(`the replacement ${replacement} may leave too`);
    if (verdict === "waiting") return found.map((problem) => `${id}: ${problem}`);
    if (verdict !== verdictOf(results, replacement)) found.push(`the rule says ${verdictOf(results, replacement)}`);
    if (decision && verdict !== "removal candidate") found.push("a decision without a removal candidate");
    const parts = evidence.split(" | ");
    for (const axis of axes) {
      if (["weak", "fine"].includes(results[axis]) && !parts.some((part) => part.startsWith(`${axis}: `) && part.includes("https://"))) found.push(`${axis} has no evidence with a link`);
    }
    return found.map((problem) => `${id}: ${problem}`);
  });

  // Assert
  assert.deepEqual(problems, []);
  assert.equal(new Set(reviews.map(({ id }) => id)).size, reviews.length);
});

test("the comparison dates belong to categories of the directory", () => {
  // Arrange
  const categoryIds = new Set<string>(categories.map(({ id }) => id));

  // Act
  const unknown = Object.keys(comparedCategories).filter((category) => !categoryIds.has(category));

  // Assert
  assert.deepEqual(unknown, []);
});
