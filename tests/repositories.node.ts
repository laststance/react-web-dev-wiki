import assert from "node:assert/strict";
import { test } from "node:test";
import { libraries } from "../content/libraries.ts";
import mainRepositories from "../coverage/main-repositories.json" with { type: "json" };
import { isPublishedLater, repositoryOf, repositoryProblems } from "../scripts/repository-signs.ts";

const today = new Date("2026-12-28T00:00:00Z");
const activeRepository = { nameWithOwner: "lukeed/clsx", isArchived: false, lastCommit: new Date("2026-12-01T00:00:00Z") };

test("official links and npm fields lead to the same repository, and GitHub product pages do not", () => {
  // Act
  const names = [
    "https://github.com/lukeed/clsx",
    "https://github.com/lukeed/clsx#readme",
    "https://github.com/lukeed/clsx/tree/master/docs",
    "git+https://github.com/lukeed/clsx.git",
    "git+ssh://git@github.com/lukeed/clsx.git",
    "git@github.com:lukeed/clsx.git",
    "github:lukeed/clsx",
  ].map(repositoryOf);
  const others = ["https://github.com/features/copilot", "https://github.com/react-native-community", "https://docs.github.com/en/rest", "https://lukeed.github.io/clsx/docs"].map(repositoryOf);

  // Assert
  assert.deepEqual(new Set(names), new Set(["lukeed/clsx"]));
  assert.deepEqual(others, [null, null, null, null]);
  assert.equal(repositoryOf("https://github.com/vercel/next.js"), "vercel/next.js");
});

test("an archived, missing, or moved repository is reported", () => {
  // Act
  const archived = repositoryProblems("lukeed/clsx", { ...activeRepository, isArchived: true }, undefined, today);
  const missing = repositoryProblems("lukeed/clsx", null, undefined, today);
  const moved = repositoryProblems("facebook/react", { ...activeRepository, nameWithOwner: "react/react" }, undefined, today);

  // Assert
  assert.deepEqual(archived, ["The repository is archived"]);
  assert.deepEqual(missing, ["The repository is gone"]);
  assert.deepEqual(moved, ["The repository is now react/react"]);
});

test("an active repository needs no attention, even when the link uses other capitals", () => {
  // Act
  const problems = repositoryProblems("Lukeed/CLSX", activeRepository, undefined, today);

  // Assert
  assert.deepEqual(problems, []);
});

test("a note in words silences the report, and a note with only a date does not hide an archive", () => {
  // Arrange
  const archived = { ...activeRepository, isArchived: true };

  // Act
  const explained = repositoryProblems("lukeed/clsx", archived, "The repository is archived.", today);
  const dated = repositoryProblems("lukeed/clsx", archived, "Last commit: April 2024.", today);

  // Assert
  assert.deepEqual(explained, []);
  assert.deepEqual(dated, ["The repository is archived"]);
});

test("a last commit note is reported when the repository has a newer commit", () => {
  // Act
  const outdated = repositoryProblems("lukeed/clsx", activeRepository, "Last commit: April 2024.", today);
  const correct = repositoryProblems("lukeed/clsx", { ...activeRepository, lastCommit: new Date("2024-04-30T23:30:00Z") }, "Last commit: April 2024.", today);

  // Assert
  assert.deepEqual(outdated, ["The note says April 2024, but the last commit is from December 2026"]);
  assert.deepEqual(correct, []);
});

test("a repository without a commit for 18 months needs a note", () => {
  // Act
  const quiet = repositoryProblems("lukeed/clsx", { ...activeRepository, lastCommit: new Date("2025-05-31T00:00:00Z") }, undefined, today);
  const recent = repositoryProblems("lukeed/clsx", { ...activeRepository, lastCommit: new Date("2025-06-01T00:00:00Z") }, undefined, today);

  // Assert
  assert.deepEqual(quiet, ["The last commit is from May 2025, and the entry has no note"]);
  assert.deepEqual(recent, []);
});

test("the last day of a long month does not make a repository quiet too early", () => {
  // Arrange
  const lastDayOfAugust = new Date("2026-08-31T00:00:00Z");

  // Act
  const problems = repositoryProblems("lukeed/clsx", { ...activeRepository, lastCommit: new Date("2025-03-02T00:00:00Z") }, undefined, lastDayOfAugust);

  // Assert
  assert.deepEqual(problems, []);
});

test("an npm version long after the last commit shows that the note is wrong", () => {
  // Arrange
  const lastCommit = new Date("2024-04-23T00:00:00Z");

  // Act
  const releasedNextWeek = isPublishedLater(new Date("2024-04-30T00:00:00Z"), lastCommit);
  const releasedYearsLater = isPublishedLater(new Date("2026-11-02T00:00:00Z"), lastCommit);

  // Assert
  assert.equal(releasedNextWeek, false);
  assert.equal(releasedYearsLater, true);
});

test("every main repository in the list belongs to an entry", () => {
  // Arrange
  const ids = new Set(libraries.map(({ id }) => id));

  // Act
  const unknown = Object.keys(mainRepositories).filter((id) => !ids.has(id));

  // Assert
  assert.deepEqual(unknown, []);
});
