import { appendFile, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { libraries } from "../content/libraries.ts";
import packageByLibrary from "../content/npm-packages.json" with { type: "json" };
import { createNpmRequest } from "./npm-request.ts";
import { fingerprint, quote } from "./report-text.ts";

/** Fingerprints of the deprecation notices a person has read, by package. */
type ReviewedPackages = Record<string, string>;

const reviewedFile = new URL("../coverage/reviewed-packages.json", import.meta.url);
// Faster reads end in an HTTP 429 that lasts for minutes.
const requestNpm = createNpmRequest(250);

/**
 * Reads whether npm still offers a package, and the notice when its author deprecated the latest version.
 *
 * @returns
 * - the notice, when the latest version is deprecated
 * - "npm has no such package", when the package is gone
 * - null, when the package needs no attention
 * @throws When npm keeps refusing the request, because that must not look like a healthy package.
 */
async function findNotice(npmPackage: string): Promise<string | null> {
  const response = await requestNpm(`https://registry.npmjs.org/${encodeURIComponent(npmPackage)}/latest`);
  if (response.status === 404) {
    await response.body?.cancel();
    return "npm has no such package";
  }
  if (!response.ok) throw new Error(`npm returned HTTP ${response.status} for ${npmPackage}.`);
  const { deprecated }: { deprecated?: unknown } = await response.json();
  return typeof deprecated === "string" && deprecated.trim() ? deprecated.trim() : null;
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { accept: { type: "boolean" }, report: { type: "string" } } });
const mappedPackages = new Set(Object.values(packageByLibrary));
const unknown = positionals.filter((npmPackage) => !mappedPackages.has(npmPackage));
if (unknown.length) throw new Error(`No entry uses ${unknown.join(", ")}.`);

const packages = positionals.length ? positionals : [...mappedPackages].sort();
const notices = new Map<string, string>();
for (const npmPackage of packages) {
  const notice = await findNotice(npmPackage);
  if (notice) notices.set(npmPackage, notice);
}

if (values.accept) {
  // Packages without a notice drop out, so the file does not grow forever. Packages that this run did not ask about stay.
  // Read the file again, because another run can have saved notices since this one started.
  const saved: ReviewedPackages = JSON.parse(await readFile(reviewedFile, "utf8"));
  const others = Object.entries(saved).filter(([npmPackage]) => mappedPackages.has(npmPackage) && !packages.includes(npmPackage));
  const accepted = [...notices].map(([npmPackage, notice]) => [npmPackage, fingerprint(notice)]);
  const rows = [...others, ...accepted].sort(([a], [b]) => (a < b ? -1 : 1));
  await writeFile(reviewedFile, `${JSON.stringify(Object.fromEntries(rows), null, 2)}\n`);
  // npm can change a notice after someone read it, so show what this run accepts.
  for (const [npmPackage, notice] of notices) console.log(`${npmPackage}: ${quote(notice)}`);
  console.log(`Saved ${notices.size} reviewed notices.`);
} else {
  const reviewed: ReviewedPackages = JSON.parse(await readFile(reviewedFile, "utf8"));
  const packageById = new Map(Object.entries(packageByLibrary));
  const lines = [...notices].filter(([npmPackage, notice]) => reviewed[npmPackage] !== fingerprint(notice)).map(([npmPackage, notice]) => {
    const names = libraries.filter(({ id }) => packageById.get(id) === npmPackage).map(({ name }) => name);
    return `- [ ] **${names.join(", ")}** https://www.npmjs.com/package/${npmPackage}\n  - ${quote(notice)}`;
  });
  console.log(`Checked ${packages.length} packages. ${lines.length} need a look.\n${lines.join("\n")}`);
  if (values.report && lines.length) await appendFile(values.report, `${lines.join("\n")}\n`);
}
