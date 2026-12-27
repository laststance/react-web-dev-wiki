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

No review can prove that nothing is missing. Curated lists that no review had opened before give a measure. Each time, the living projects with at least 1,000 stars that fit the rules above were counted once, and compared with what the directory already had.

| When | Lists | Projects that fit | Already listed |
| --- | --- | --- | --- |
| After the first review | Five lists about React, React Native, Node.js, and Bun | 573 | 517 (90%) |
| After the second review | Twelve lists about Cloudflare, analytics, observability, databases, GraphQL, serverless, AI agents, command-line tools, Playwright, and progressive web apps | 225 | 163 (72%) |
| After adding those | Thirteen lists about headless CMS, Jamstack, LangChain, MCP servers, micro front-ends, i18n, Vitest, WebAssembly, web scraping, and code analysis | 141 | 120 (85%) |

Everything that these lists showed to be missing is listed now, so the directory holds every project that fits from all 30 lists. The next unread list will still show gaps. The second measure was lowest for database clients (27 of 44) and highest for command-line frameworks (11 of 11).

(Web searches had opened awesome-react-components, awesome-react-native, and awesome-graphql before, so those results may run a little high.)

New tools appear every week, most of all among coding agents, agent skills, and React Native modules. Expect those categories to fall behind first.

## How each new entry was checked

- The official page was opened. Pages that blocked the check were opened once in a browser or replaced with the project's repository. An entry whose page still could not be read has `sourceStatus: "unconfirmed"`.
- The page title was compared with the tool's name. This caught domains that now belong to someone else, such as `skeletonreact.com`, `gqty.dev`, and `danfo.jsdata.org`. These entries point to the repository instead.
- The npm package's repository was compared with the official page. Packages from third parties do not supply a product's download count.
- The repository's archive flag and last commit were read.
- Descriptions come from the npm manifest, the repository, or the official page. Afterwards each one was compared with those texts by script. About 1,970 were also read against the official page: those that shared few words with the texts, those that named a company the texts did not mention, the 480 most used tools, and a random sample. In the random sample of 240, two texts were wrong. The other texts, about 5,400, were not read one by one, so a small share of mistakes remains.
- The official pages and documentation start pages were searched for closing notices. Services that close are left out, or carry a note when the open-source project continues. `pnpm run pages:check` repeats this search.

## Repeat the review

1. Collect names from the sources above.
2. Add each new name to `candidates.tsv` with a decision: `listed`, `covered`, or `excluded`.
3. Add the entries to `content/libraries.ts`, map packages in `content/npm-packages.json`, and run `pnpm run downloads:refresh`.
4. Run `pnpm test`.
