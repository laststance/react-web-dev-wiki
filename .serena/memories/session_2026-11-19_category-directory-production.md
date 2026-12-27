## Session: 2026-11-19 — Category directory published to production

Agent: Codex

### Accomplished
- PR #4 shipped the approved English category directory on November 18 JST. Every one of the 612 original Notion bookmark occurrences maps to the catalog. After deduplication there are 561 migrated entries plus the approved MUI X Data Grid, totaling 562 entries in 59 categories. The sitemap contains 121 canonical pages: 59 category lists, 59 task guides, and three index/guide pages.
- All 562 production rows were checked against the source for name, bio, destination, new-tab attributes and ranking. All 562 retired HTML URLs returned HTTP 308 to their category row. The catalog tests cover all 1,686 HTML and Markdown redirect rules. Production spot checks also followed the TanStack Query Markdown and MDX redirects.
- In production, clicking TanStack Query opened its official React overview in a new tab. Cmd/Ctrl+K with `sortable filterable table` opened `/tasks/explore-a-large-dataset`, with options including TanStack Table, AG Grid, and MUI X Data Grid. The npm handle `next-auth` opened `/auth#library-auth-js`. Verified mobile WebKit navigation, search focus, hover and theme persistence.
- The release passed 10 catalog tests and 29 browser tests on each of Chromium, Firefox and WebKit. CodeRabbit CLI's four reviews produced 18 addressed findings. The application-code gate passed on `ed2a851`; subsequent changes addressed a test case and documented the reference gallery. GitHub reports PR #4 merged, with matching local and remote main at `67ab86e738eec3b3650e9b7aa303e2e838ec6f88` on November 19. The previous individual-page proposal, PR #3, was closed unmerged.
- Laststance Vercel production alias `react-web-dev-wiki.vercel.app` served Ready deployment `dpl_GM8B62cVdQWT6KqDromxTjTUSCd4` for that merge SHA. Main CI run 44314428073 passed. On November 18, 22:31–22:41 JST, the six-route canary was HEALTHY: 66/66 HTTP 200 navigations, 759 internal link checks across 69 destinations, zero browser errors, zero internal 404s, and zero confirmed alerts. Three isolated load-time spikes recovered on the next check. These measurements belong to PR #4. The October PR #1 release is documented in `mem:session_2026-11-18_react-web-dev-wiki-launch-handoff`.

### Decisions Made
- Use an Awesome-style category list. Each row has a linked project name, a short English bio covering what it helps build, and a weekly npm count where available. The name opens the project's documentation or primary source in a new tab. Stable row anchors preserve old bookmarks. Keep category navigation and task search available together.
- Keep the approved L2 light and D1 dark themes, including the near-black `#0d1110` canvas and mint hover/focus accent. The original directions, the approved images, and the reference links are in `design/`.
- Git owns the editorial catalog and a shared seven-day UTC npm download snapshot. For November 11–17, 465 entries had counts and 97 appeared after the ranked entries. See `mem:pattern_ranked-directory-rows-and-search` for the update procedure.
- (Codex) Used CodeRabbit CLI for review. Checked the production alias's deployment ID and Git SHA, compared all public rows with the catalog, and used Playwright on the public origin for the journeys, motion recording and canary. See `mem:pattern_production-revision-and-canary-evidence`.

### Files Changed
- `content/libraries.ts`, `content/categories.ts`, `content/downloads.ts`, `content/npm-packages.json`, and `content/npm-downloads.json` supply the editorial data and weekly ordering.
- `scripts/build-content.ts`, `scripts/refresh-downloads.ts`, and `scripts/directory-search*.ts` generate category/task pages, refresh the snapshot, and resolve searches. `components/Search.astro`, `components/Sidebar.astro`, and `theme.css` implement discovery and layout. `vercel.ts` publishes the redirects. Update canonical content and regenerate `docs/`.
- `tests/`, `DESIGN.md`, `MIGRATION.md`, `README.md`, and `DEPLOYMENT.md` cover regression tests, approved visuals, source provenance, editorial updates, and delivery.

### Evidence and next session
- Production: https://react-web-dev-wiki.vercel.app/data-fetching. Merged PR with five media attachments: https://github.com/laststance/react-web-dev-wiki/pull/4. Main CI: https://github.com/laststance/react-web-dev-wiki/actions/runs/44314428073.
- PR #4 holds the release report, the canary summary, and the production video.
- Release work is complete.

### Blockers
- None for the released directory.