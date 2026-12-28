import { appendFile, readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { libraries } from "../content/libraries.ts";
import { findNotices, mentionsTool } from "./official-page-signs.ts";
import { fingerprint, quote } from "./report-text.ts";
import { repositoryOf } from "./repository-signs.ts";

interface Finding {
  name: string;
  url: string;
  title?: string;
  notices?: string[];
  problem?: string;
}

/** Fingerprints of the texts a person has read, by page address. The texts belong to other sites, so they stay out of the repository. */
type ReviewedPages = Record<string, string[]>;

const reviewedFile = new URL("../coverage/reviewed-pages.json", import.meta.url);
const requestTimeoutMs = 15_000;
const parallelRequests = 16;
const maxLookups = 3;
const lookupRetryMs = 20_000;
const maxPageCharacters = 600_000;
// These hosts keep a page for every project, so a title or notice says little about one tool.
const sharedHosts = /(^|\.)(github\.com|npmjs\.com|youtube\.com|reddit\.com)$/;
// A bot check answers instead of the site, so its title is not the site's title.
const botCheckTitle = /security checkpoint|just a moment|attention required|access denied|verify you are|forbidden|too many requests/i;

/** Tells whether a link leads into GitHub, but not to the start of a repository. `check-repositories.ts` covers those. */
function isInsideGitHub(url: string) {
  const { host, pathname } = new URL(url);
  const isRepositoryStart = repositoryOf(url) !== null && pathname.split("/").filter(Boolean).length === 2;
  return host === "github.com" && !isRepositoryStart;
}

/** Lists each official page once, and `/docs` for sites whose entry links to the start page. A source that is known to be gone is left out. */
function pagesToCheck() {
  const pages = new Map<string, string>();
  for (const { name, official, sourceStatus } of libraries) {
    if (sourceStatus === "unavailable") continue;
    const { host, origin, pathname } = new URL(official);
    if (isInsideGitHub(official)) pages.set(official, name);
    if (sharedHosts.test(host)) continue;
    pages.set(official, name);
    // Services often announce their end in the documentation before the start page.
    if (pathname === "/" && !pages.has(`${origin}/docs`)) pages.set(`${origin}/docs`, name);
  }
  return [...pages].map(([url, name]) => ({ url, name, isStartPage: libraries.some(({ official }) => official === url) }));
}

/** Tells whether a request failed because the domain has no address. */
const isUnknownDomain = (error: unknown) =>
  error instanceof Error && error.cause instanceof Error && "code" in error.cause && error.cause.code === "ENOTFOUND";

/**
 * Requests a page, and asks again when the domain has no address.
 *
 * {@link checkPage} calls this. A busy name server fails now and then, which must not look like a lost domain.
 *
 * @throws The last error when every lookup fails, or at once for any other network error.
 */
async function openPage(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(url, {
        signal: AbortSignal.timeout(requestTimeoutMs),
        headers: { accept: "text/html", "accept-language": "en", "user-agent": "Mozilla/5.0 (compatible; link-check)" },
      });
    } catch (error) {
      if (!isUnknownDomain(error) || attempt === maxLookups) throw error;
      await delay(lookupRetryMs);
    }
  }
}

/**
 * Opens one page and returns what a person should look at.
 *
 * `main` calls this for every page. A page that only fails to load is reported for the
 * official address, not for a guessed `/docs` address.
 *
 * @returns A finding, or null when the page needs no attention.
 */
async function checkPage({ url, name, isStartPage }: ReturnType<typeof pagesToCheck>[number]): Promise<Finding | null> {
  try {
    const response = await openPage(url);
    if (!response.ok) {
      await response.body?.cancel();
      const isGone = response.status === 404 || response.status === 410;
      return isGone && isStartPage ? { name, url, problem: `HTTP ${response.status}` } : null;
    }
    // The title and text of a GitHub page say little about one tool. It only has to open.
    if (isInsideGitHub(url)) {
      await response.body?.cancel();
      return null;
    }
    const html = (await response.text()).slice(0, maxPageCharacters);
    const title = html.match(/<title[^>]*>([^<]*)/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    const hasOtherTitle = isStartPage && title !== "" && !botCheckTitle.test(title) && !mentionsTool(title, name);
    const notices = findNotices(html);
    if (!hasOtherTitle && !notices.length) return null;
    return { name, url, ...(hasOtherTitle ? { title } : {}), ...(notices.length ? { notices } : {}) };
  } catch (error) {
    // A domain that no longer exists is a finding. A slow or busy server is not.
    return isUnknownDomain(error) && isStartPage ? { name, url, problem: "The domain does not resolve" } : null;
  }
}

/** Removes what a person has read before. {@link checkPage} finds the same text on every run. */
function withoutReviewed(finding: Finding, reviewed: string[] = []): Finding | null {
  const { title, notices = [], problem, ...page } = finding;
  const newTitle = title && !reviewed.includes(fingerprint(title)) ? title : undefined;
  const newNotices = notices.filter((notice) => !reviewed.includes(fingerprint(notice)));
  if (!newTitle && !newNotices.length && !problem) return null;
  return { ...page, ...(newTitle ? { title: newTitle } : {}), ...(newNotices.length ? { notices: newNotices } : {}), ...(problem ? { problem } : {}) };
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { accept: { type: "boolean" }, report: { type: "string" } } });
const allPages = pagesToCheck();
const unknown = positionals.filter((url) => !allPages.some((page) => page.url === url));
if (unknown.length) throw new Error(`No entry has the page ${unknown.join(", ")}.`);
const pages = positionals.length ? allPages.filter(({ url }) => positionals.includes(url)) : allPages;
const findings: Finding[] = [];
let nextPage = 0;
await Promise.all(Array.from({ length: parallelRequests }, async () => {
  while (nextPage < pages.length) {
    const page = pages[nextPage];
    nextPage += 1;
    const finding = await checkPage(page);
    if (finding) findings.push(finding);
  }
}));

if (values.accept) {
  // Pages that no longer show the text drop out, so the file does not grow forever. Pages that this run did not open stay.
  // Read the file again, because another run can have saved pages since this one started.
  const saved: ReviewedPages = JSON.parse(await readFile(reviewedFile, "utf8"));
  const others = Object.entries(saved).filter(([url]) => allPages.some((page) => page.url === url) && !pages.some((page) => page.url === url));
  const accepted = findings.filter(({ title, notices }) => title || notices).sort((a, b) => a.url.localeCompare(b.url, "en"));
  const rows = accepted.map(({ url, title, notices = [] }) => [url, [...(title ? [title] : []), ...notices].map(fingerprint)]);
  const allRows = [...others, ...rows].sort(([a], [b]) => String(a).localeCompare(String(b), "en"));
  await writeFile(reviewedFile, `${JSON.stringify(Object.fromEntries(allRows), null, 2)}\n`);
  // A page can change after someone read it, so show what this run accepts.
  for (const { url, title, notices = [] } of accepted) console.log([url, ...(title ? [`  Title: ${quote(title)}`] : []), ...notices.map((notice) => `  ${quote(notice)}`)].join("\n"));
  console.log(`Saved ${accepted.length} reviewed pages.`);
} else {
  const reviewed: ReviewedPages = JSON.parse(await readFile(reviewedFile, "utf8"));
  const open = findings.flatMap((finding) => withoutReviewed(finding, reviewed[finding.url]) ?? []).sort((a, b) => a.name.localeCompare(b.name, "en"));
  const lines = open.map(({ name, url, title, notices = [], problem }) =>
    [`- [ ] **${name}** ${url}`, ...(problem ? [`  - ${problem}`] : []), ...(title ? [`  - Title: ${quote(title)}`] : []), ...notices.map((notice) => `  - ${quote(notice)}`)].join("\n"));
  console.log(`Checked ${pages.length} pages. ${open.length} need a look.\n${lines.join("\n")}`);
  if (values.report && open.length) await appendFile(values.report, `${lines.join("\n")}\n`);
}
