import assert from "node:assert/strict";
import { test } from "node:test";
import { findNotices, isBotCheck, mentionsTool } from "../scripts/official-page-signs.ts";
import { quote } from "../scripts/report-text.ts";

test("a closing notice on an official page is found", () => {
  // Arrange
  const page = "<style>p{}</style><header><p>Val Town is shutting down on January 10, 2027. <a href='/x'>Read the announcement</a></p></header>";

  // Act
  const notices = findNotices(page);

  // Assert
  assert.deepEqual(notices, ["Val Town is shutting down on January 10, 2027"]);
});

test("a closed sign-up and a new owner are found", () => {
  // Act
  const notices = findNotices("<p>New customer signup is closed.</p><p>Lumigo is now part of Dash0.</p>");

  // Assert
  assert.deepEqual(notices, ["New customer signup is closed", "Lumigo is now part of Dash0"]);
});

test("ordinary page text and scripts do not count as a closing notice", () => {
  // Arrange
  const page = "<script>const text = 'the service is shutting down'</script><p>This browser is no longer supported.</p><p>Join our community.</p>";

  // Act
  const notices = findNotices(page);

  // Assert
  assert.deepEqual(notices, []);
});

test("a page title that never names the tool is noticed", () => {
  // Act
  const takenOver = mentionsTool("AGEN89 : Pusat Insight Data dan Perkembangan Teknologi Digital", "Danfo.js");
  const official = mentionsTool("React Flow: Node-Based UIs in React", "React Flow");
  const shortened = mentionsTool("Next.js by Vercel - The React Framework", "Next.js");

  // Assert
  assert.equal(takenOver, false);
  assert.equal(official, true);
  assert.equal(shortened, true);
});

test("text from another site cannot add Markdown to the weekly issue or control a terminal", () => {
  // Act
  const text = quote("Use `next`\n- [ ] @someone \u001b[2Jnow\u202e");

  // Assert
  assert.equal(text, "`Use 'next' - [ ] @someone [2Jnow`");
});

test("a bot check in front of a site is not reported as a new owner", () => {
  // Act
  const botChecks = ["One moment, please...", "Just a moment...", "Vercel Security Checkpoint"].map(isBotCheck);
  const website = isBotCheck("GSAP | Animation library for the modern web");

  // Assert
  assert.deepEqual(botChecks, [true, true, true]);
  assert.equal(website, false);
});
