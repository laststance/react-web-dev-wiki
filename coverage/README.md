# Coverage

The directory aims to list every tool that a React developer would look for by name. `candidates.tsv` shows how close it is: each row is a tool that a source named, with the decision made for it. `other-names.tsv` lists the rows whose tool has a different name in the directory. A person read each pair. A catalog test fails when a row has no decision, points to an entry that does not exist, or points to a differently named entry that is not in that list.

## What belongs

A tool belongs when people who build React apps choose it by name, for the web, native apps, desktop, or the terminal. That includes the JavaScript and TypeScript tools and the hosted services around React.

A tool stays out when one of these is true. The table records which one.

- Another entry covers it: a plugin, a sub-package, or a module of the same SDK.
- It works only with another UI framework.
- Other packages pull it in, and nobody picks it for an app.
- It is a template, a theme, or an end-user app.
- The repository is archived, the service is closing, or the domain now shows something else.
- It has little use so far. New work from the React, TanStack, Redux, Vercel, Cloudflare, Expo, and Vite teams is an exception.

Widely used projects that went quiet stay in, with a note in Quick view.

## Sources of the December 2026 review

| Source | What was taken |
| --- | --- |
| [State of JavaScript 2026](https://2026.stateofjs.com/en-US/) and [State of React 2025](https://2025.stateofreact.com/en-US/) | Every tool visible on the result pages |
| [Best of JS](https://bestofjs.org/projects) | All 1,497 active projects |
| [React Native Directory](https://reactnative.directory) | Packages with at least 100,000 weekly downloads, out of 2,944 |
| [TanStack libraries](https://tanstack.com/libraries), [Cloudflare docs index](https://developers.cloudflare.com/llms.txt), [Vercel open source](https://vercel.com/oss) | Product lists |
| [npm search](https://www.npmjs.com) | 32,945 packages under 167 keywords. The 900 most used names without an entry were read, and React packages down to 60,000 weekly downloads |
| Web search through four providers | Two rounds: five topics, then twelve themes that the first round covered poorly |
| GitHub search | 2,104 popular JavaScript and TypeScript repositories created since October 2025. Those above 9,000 stars were read, the rest only when they mentioned front-end work |
| Category review | All 84 categories, one by one, looking for tools that the other sources missed |
| Curated lists | [awesome-react](https://github.com/enaqx/awesome-react), [awesome-react-components](https://github.com/brillout/awesome-react-components), [awesome-nodejs](https://github.com/sindresorhus/awesome-nodejs), [awesome-react-native](https://github.com/jondot/awesome-react-native), and [awesome-bun](https://github.com/oven-sh/awesome-bun), used last, as a test |

A second review on December 28 used sources that the first one had not opened: newsletters and launch weeks from July to December 2026, MCP and agent skill directories, marketplaces of hosting and data services, the shadcn/ui registry index, about 30 more curated lists, and the dependencies of 287 open-source apps. It found about 520 more tools. It also showed that the first review had left out about 1,100 tools in one step, all with the same reason. Each of them was read again. About 790 are listed now, and the others have their own reason.

npm packages and GitHub search results are not listed one by one in `candidates.tsv`, because most are dependencies of other packages or unrelated apps.

## How complete it is

No review can prove that nothing is missing. The five curated lists give a measure, because they came last. (Web searches had already opened two of them, awesome-react-components and awesome-react-native, so the result may run a little high.) Counted once each, they name 573 living projects with at least 1,000 stars that fit the rules above. The directory already had 517 of them, or 90%. The other 56 are listed now. The second review came later and has no such measure.

New tools appear every week, most of all among coding agents, agent skills, and React Native modules. Expect those categories to fall behind first.

## How each new entry was checked

- The official page was opened. Pages that blocked the check were opened once in a browser or replaced with the project's repository. An entry whose page still could not be read has `sourceStatus: "unconfirmed"`.
- The page title was compared with the tool's name. This caught domains that now belong to someone else, such as `skeletonreact.com`, `gqty.dev`, and `danfo.jsdata.org`. These entries point to the repository instead.
- The npm package's repository was compared with the official page. Packages from third parties do not supply a product's download count.
- The repository's archive flag and last commit were read.
- Descriptions come from the npm manifest, the repository, or the official page. Afterwards each one was compared with those texts by script. About 1,250 that shared few words with them, or that named a company the texts did not mention, were read against the official page, and about 60 were corrected. The rest were not read one by one, so small mistakes may remain.
- The official pages and documentation start pages were searched for closing notices. Services that close are left out, or carry a note when the open-source project continues. `pnpm run pages:check` repeats this search.

## Repeat the review

1. Collect names from the sources above.
2. Add each new name to `candidates.tsv` with a decision: `listed`, `covered`, or `excluded`.
3. Add the entries to `content/libraries.ts`, map packages in `content/npm-packages.json`, and run `pnpm run downloads:refresh`.
4. Run `pnpm test`.
