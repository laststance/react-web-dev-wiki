# Remove entries

Do this only for entries with `remove` in the `decision` column of `coverage/removal-reviews.tsv`.

1. Delete the entry from `content/libraries.ts`.
2. Delete its `id` from `content/npm-packages.json`, `coverage/main-repositories.json`, and `coverage/entry-signals.json`. When no other entry uses the npm package, delete the package from `content/npm-downloads.json`, `content/package-licenses.json`, and `coverage/reviewed-packages.json` too.
3. In `coverage/candidates.tsv`, find every row whose last column is the name of the entry. Change `listed` to `excluded` with a short reason, such as `little use, and Ink does the same job`. Give each `covered` row a new decision: another entry that covers it, or `excluded` with a reason. Delete its pairs from `coverage/other-names.tsv`.
4. Correct the number of entries in `README.md` and `tests/catalog.node.ts`.
5. Run `pnpm content`, then `node --test tests/*.node.ts`, then the other checks in `CLAUDE.md`.
6. Open a pull request with one line per entry: the weak axes, the evidence links, and the replacement. Say that removed entries also leave the favorites of visitors.
7. Ask the owner before the merge. A merge to `main` deploys to production, and the standing permission covers only pull requests that add tools.
