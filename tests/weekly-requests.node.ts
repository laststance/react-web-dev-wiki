import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { readRepositories } from "../scripts/github-repositories.ts";
import { createNpmRequest } from "../scripts/npm-request.ts";

const react = { nameWithOwner: "react/react", isArchived: false, defaultBranchRef: { target: { committedDate: "2026-12-24T10:00:00Z" } } };

/** Answers each request with the next item. An error stands for a lost connection. */
function answerWith(context: TestContext, answers: (Error | { status?: number; body?: unknown })[]) {
  context.mock.method(console, "warn", () => undefined);
  let request = 0;
  return context.mock.method(globalThis, "fetch", async () => {
    const answer = answers[Math.min(request, answers.length - 1)];
    request += 1;
    if (answer instanceof Error) throw answer;
    return Response.json(answer.body ?? {}, { status: answer.status ?? 200 });
  });
}

test("a lost connection to GitHub or an incomplete answer is tried again", async (context) => {
  // Arrange
  const requests = answerWith(context, [
    new TypeError("fetch failed"),
    { body: { data: { r0: react, r1: null }, errors: [{ type: "RESOURCE_LIMITS_EXCEEDED", path: ["r1"] }] } },
    { body: { data: { r0: react, r1: null }, errors: [{ type: "NOT_FOUND", path: ["r1"] }] } },
  ]);

  // Act
  const repositories = await readRepositories(["facebook/react", "laststance/gone"], "token", 1);

  // Assert
  assert.equal(requests.mock.callCount(), 3);
  assert.equal(repositories.get("facebook/react")?.nameWithOwner, "react/react");
  assert.equal(repositories.get("laststance/gone"), null);
});

test("a GitHub limit that does not end stops the check instead of reporting missing repositories", async (context) => {
  // Arrange
  answerWith(context, [{ status: 403 }]);

  // Act
  const check = readRepositories(["facebook/react"], "token", 1);

  // Assert
  await assert.rejects(check, /GitHub did not answer. The last problem was: HTTP 403/);
});

test("a wrong GitHub token stops the check at once", async (context) => {
  // Arrange
  const requests = answerWith(context, [{ status: 401 }]);

  // Act
  const check = readRepositories(["facebook/react"], "token", 1);

  // Assert
  await assert.rejects(check, /HTTP 401/);
  assert.equal(requests.mock.callCount(), 1);
});

test("a lost connection to npm is tried again", async (context) => {
  // Arrange
  const requests = answerWith(context, [new TypeError("fetch failed"), { body: { version: "2.1.1" } }]);

  // Act
  const response = await createNpmRequest(0)("https://registry.npmjs.org/clsx/latest");

  // Assert
  assert.equal(requests.mock.callCount(), 2);
  assert.deepEqual(await response.json(), { version: "2.1.1" });
});
