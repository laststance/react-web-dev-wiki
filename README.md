# React Web Dev Wiki

An English field guide for finding libraries and tools by what you want to build. Built with Blume, Astro MDX, and static Pagefind search.

Browse **8,382 libraries, tools, and resources in 84 categories**. Each name opens the project's documentation or original source in a new tab. A short bio explains when to use it. Category and task lists sort packages by weekly npm downloads. Cmd/Ctrl K finds tasks such as “Explore a large dataset” and jumps to matching rows by project name or npm package. For example, searching for `next-auth` opens the Auth.js entry.

The heart on a card or in Quick view saves a tool. [`/favorites`](https://react-web-dev-wiki.vercel.app/favorites) lists the saved tools, newest first. The list stays in the browser, under `react-web-dev-wiki:favorites` in `localStorage`, so it needs no account and does not move to other devices. It holds entry IDs, so an entry that gets a new `id` drops out of everyone's favorites.

## Decision Cards

See where each library fits, what to watch for, and when to choose another tool. Visit `/` to start. The complete category index is at `/categories`.

The guide reads reviewed decisions from `content/libraries.ts` and task aliases from `content/categories.ts`. Unreviewed entries use the category boundary for the counter-condition, and the site labels it "Category-wide advice". Unknown values do not count as free or unsupported. Package licenses and React peer ranges in `content/package-licenses.json` come from the versioned npm package manifests. They apply only to the package, independently of service plans. Weekly counts use the existing snapshot. Cypress has no count in that snapshot.

Set `PLAYWRIGHT_PORT` to a distinct local port for concurrent browser tests in different worktrees.

## Run locally

Requires Node.js 22.x (22.19 or later) and pnpm 12.30.1.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

The production search index is generated during the build. Preview it with:

```sh
pnpm run build
pnpm run preview --host 127.0.0.1 --port 8793
```

## Maintain the collection

Edit `content/libraries.ts` to add or revise an entry, and `content/categories.ts` to manage categories and task wording. These files are the canonical source. **Normal builds do not read or contact Notion.**

Each entry needs a stable `id`, category, name, short bio (`description`), use case (`goodFor`), and verified primary link (`official`). Write the bio so readers can distinguish neighboring options in the list. Prefer official documentation for a library and the original site or repository for a tool or resource. A new entry uses `sourceIds: []`. Keep existing source IDs so the migration remains auditable.

Set `aliases` to former names and other names. An exact search for one opens the entry. Set `keywords` to related terms. Set `caveat` when a project is archived, renamed, or in maintenance mode. Quick view shows it as a note.

`coverage/README.md` says which tools belong and lists the sources of the last review. `coverage/candidates.tsv` records the decision for each tool a source named. Add a row there when you list a tool or leave one out.

`sourceStatus` records link availability at editorial review, not a maintenance or security endorsement. `unavailable` means that the source is gone, so the site shows the name without a link; `unconfirmed` means a timeout, rate limit, or access restriction prevented verification. Recheck these fields when reviewing an entry.

`pnpm content` generates category lists and task guides in `docs/`. Each library has a stable anchor in its category, for example `/data-fetching#library-tanstack-query`. A bookmark to a retired overview redirects to the same row. Edit the catalog and regenerate the MDX. The generator tracks its output in `docs/.generated.json`.

### Refresh weekly downloads

Run `pnpm run downloads:refresh` to fetch a common seven-day UTC window from the official npm downloads API. Run `pnpm content` and commit the updated snapshot and generated lists together. Builds and searches read the committed data locally. npm limits the number of requests, so a full refresh takes about an hour.

Map a catalog ID to its published package in `content/npm-packages.json`. Use the React binding where a project publishes several packages. For example, TanStack Query uses `@tanstack/react-query`. RTK Query ships inside `@reduxjs/toolkit` and uses that package's total. Keep an entry unmapped when there is no applicable package. Hover over a count to see the package name and full number. Equal counts sort by name. Projects without a count appear after the ranked packages, alphabetically. A dash means no count is available.

- `scripts/build-content.ts`: page structure and shared guide copy.
- `components/`: presentation overrides for Blume.
- `blume.config.ts`: navigation, search, theme, and deployment metadata.
- `theme.css`: approved visual tokens and responsive styles.
- `coverage/`: which tools belong and which leave, the decision for every candidate, and what the weekly checks need to remember.
- `GLOSSARY.md`: the terms for how a tool gets into the directory and leaves it.
- `MIGRATION.md`: source coverage, editorial decisions, corrections, and limitations.
- `DESIGN.md`: selected themes and layout rules.
- `design/`: approved images, earlier directions, and reference links.
- `.serena/memories/`: working notes on the catalog, search, and releases.

## Validate changes

Install the Chromium test browser once with `pnpm exec playwright install chromium`. On Linux, use `pnpm exec playwright install --with-deps chromium` to install its system dependencies as well.

```sh
pnpm run check
pnpm run doctor
pnpm run validate
pnpm run build
pnpm test
```

To finish sooner, run `pnpm run build` once. Then start separate Playwright processes for different test files, each with its own `PLAYWRIGHT_PORT` and `--output test-results/<group>`. The `check`, `doctor`, and `test:catalog` scripts all regenerate `docs/`, so run them one at a time.

Catalog tests reconcile every original source occurrence and validate publishable entries. Playwright checks category browsing, persistent themes, task and name search, empty-result recovery, keyboard dismissal, and mobile navigation. Videos are recorded in `test-results/`; screenshots are written to `qa/`.

## Check for tools that ended or moved

Services close, repositories move, and domains change hands. GitHub Actions runs three checks every Monday. Each one keeps its result in one open issue, and closes it when nothing is left.

| Check | What it reads | What it lists | Time |
| --- | --- | --- | --- |
| `pnpm run pages:check` | Each official page and its documentation start page, except on npm, YouTube, and Reddit. A link to a folder, file, or product page on GitHub only has to open | A closing notice, a title that never names the tool, or an address that is gone | 10 minutes |
| `pnpm run repositories:check` | Each repository that an entry links to, and the repository behind each "Last commit" note | An archived, missing, or moved repository, a "Last commit" note that no longer matches, or 18 months without a commit and no note | 5 minutes |
| `pnpm run packages:check` | Each package in `content/npm-packages.json` | A deprecated or missing package | 25 minutes |

The repository check needs a GitHub token: `GH_TOKEN=$(gh auth token) pnpm run repositories:check`. The package check is slow on purpose, because npm blocks faster reads for minutes. Name packages or page addresses to check only those: `pnpm run packages:check plyr arctic` or `pnpm run pages:check https://testmail.app`.

Decide each finding by hand: remove the entry, add a `caveat`, or correct the link. When a page or an npm notice is fine, or the entry already explains it, run `pages:check` or `packages:check` with `--accept`. That saves a fingerprint of the text in `coverage/reviewed-pages.json` or `coverage/reviewed-packages.json`, and later runs report only new text.

### Rules for repository notes

- Write the note as `Last commit: April 2024.` The repository check compares only this form with GitHub. Any other note counts as an explanation, so the check skips that entry.
- Use the last commit on the default branch, not GitHub's "pushed at" date. A push to any branch updates that date.
- An archived repository does not mean that the tool ended. Read the README for a new address first.
- When npm has a newer version than the last commit, look for the current repository. When the releases come from another branch, write `Last release: May 2025.` instead.
- Use the tool's main repository. When npm names another one, or none, add the main one to `coverage/main-repositories.json` under the entry's `id`.

## Find entries that should leave

`/find-removal-candidates [category]` in Claude Code reviews one category and lists the entries that may leave, with evidence. `coverage/README.md` has the rules. The skill uses three commands:

| Command | What it does |
| --- | --- |
| `GH_TOKEN=$(gh auth token) pnpm run signals:refresh [category ...]` | Reads GitHub and npm for entries without signals from the last 30 days. One category takes seconds. All of them take about 25 minutes, because npm limits the speed. A stopped run continues where it ended |
| `pnpm run reviews:next [category]` | Lists the next entries to review, at most 10. `--compare` prints every entry of the category side by side |
| `GH_TOKEN=$(gh auth token) pnpm run reviews:facts <id> ...` | Judges the maintenance of an entry, its use, and its answers to issues and pull requests, and prints facts about its package |

## Source migration

The October 24, 2026 migration captured 201 public Notion pages and 612 saved-link occurrences. Those resolve to 577 distinct URLs and 561 distinct catalog entries. The previously approved MUI X Data Grid entry and the Cypress entry brought the total to 563. The ecosystem review in December 2026 added the rest. All source occurrences remain traceable in `migration/report.json`; nothing was deleted from Notion.

The `migration/` directory is a read-only historical record. The scripts `fetch-notion.ts`, `check-sources.ts`, and `import-notion.ts` document the one-time process and are not part of normal development or CI. Re-running the importer overwrites canonical catalog files; do so only when intentionally rebuilding the migration from its snapshots.

## Deployment

The static build is written to `dist/`. The `laststance/react-web-dev-wiki` GitHub repository deploys to the Laststance team on Vercel. See the release and verification steps in `DEPLOYMENT.md`.
