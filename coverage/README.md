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

Widely used projects that went quiet stay in. A project whose repository had no commit for 18 months gets a note in Quick view.

## What leaves

A listed tool leaves when it is weak in several ways and another entry does the same job. `/find-removal-candidates [category]` in Claude Code finds these tools, one category per run. The owner decides about each one, so nothing leaves by a script.

- It becomes a removal candidate when more used entries for the same job have all its features, and at least two of these are weak too: maintenance, answers to issues and pull requests, use, reputation, community, code. Use is weak below 1,000 weekly downloads, or below 300 stars without an npm package.
- An archived or deprecated tool is always reviewed. Other widely used tools are not.
- The 561 entries that came from Notion always stay.
- An entry without a GitHub repository and an npm package is not reviewed, because these checks have nothing to read.

`GLOSSARY.md` defines the terms, and `.claude/skills/find-removal-candidates/` holds the steps.

| File | What it holds |
| --- | --- |
| `entry-signals.json` | What GitHub and npm said about each entry, with the day of the reading. The numbers select entries for a review |
| `compared-categories.json` | The day when the entries of a category were last compared with each other |
| `removal-reviews.tsv` | Each review: the result per axis, the evidence with links, the replacement, and what the owner decided. A removed entry keeps its row |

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

A third review, also on December 28, opened 88 more curated lists and searched again through four providers, theme by theme. It found 426 more tools, most of them coding agents and agent skills. In `candidates.tsv` its rows carry the source `Third review` or `Web search`.

npm packages and GitHub search results are not listed one by one in `candidates.tsv`, because most are dependencies of other packages or unrelated apps.

## How complete it is

No review can prove that nothing is missing. Curated lists that no review had opened before give a measure. Each time, the living projects with at least 1,000 stars that fit the rules above were counted once, and compared with what the directory already had.

| When | Lists | Projects that fit | Already listed |
| --- | --- | --- | --- |
| After the first review | Five lists about React, React Native, Node.js, and Bun | 573 | 517 (90%) |
| After the second review | Twelve lists about Cloudflare, analytics, observability, databases, GraphQL, serverless, AI agents, command-line tools, Playwright, and progressive web apps | 225 | 163 (72%) |
| After adding those | Thirteen lists about headless CMS, Jamstack, LangChain, MCP servers, micro front-ends, i18n, Vitest, WebAssembly, web scraping, and code analysis | 141 | 120 (85%) |
| Before the third review | 32 lists about coding agents, agent skills, LLM operations, charts, WebRTC, NestJS, Prisma, Firebase, Ionic, Expo, accessibility, and other themes | 583 | 471 (81%) |
| After adding most of those | 26 lists, most of them about coding agents, agent harnesses, agent skills, and MCP | 528 | 485 (92%) |

Everything that these lists showed to be missing is listed now, so the directory holds every project that fits from all of them. The next unread list will still show gaps. In the 32 lists before the third review, the directory had 93% of the projects on lists about other themes, but only 63% on lists about coding agents and agent skills. In the last 26 lists that second figure was 92%.

(Web searches had opened awesome-react-components, awesome-react-native, awesome-graphql, and two of the last 26 lists before, so those results may run a little high. The third review also read 30 lists that earlier searches had opened. They are not in the table.)

New tools appear every week, most of all among coding agents, agent skills, and React Native modules. Expect those categories to fall behind first.

## How each new entry was checked

- The official page was opened. Pages that blocked the check were opened once in a browser or replaced with the project's repository. An entry whose page still could not be read has `sourceStatus: "unconfirmed"`.
- The page title was compared with the tool's name. This caught domains that now belong to someone else, such as `skeletonreact.com`, `gqty.dev`, and `danfo.jsdata.org`. These entries point to the repository instead.
- The npm package's repository was compared with the official page. Packages from third parties do not supply a product's download count.
- The repository's archive flag and last commit were read. `pnpm run repositories:check` repeats this for entries that link to GitHub.
- Descriptions come from the npm manifest, the repository, or the official page. Afterwards each one was compared with those texts by script. About 1,970 were also read against the official page: those that shared few words with the texts, those that named a company the texts did not mention, the 480 most used tools, and a random sample. In the random sample of 240, two texts were wrong. The other texts of the first two reviews, about 5,400, were not read one by one, so a small share of mistakes remains. The texts of the third review were written from the README, the repository description, or the official page of each project.
- The official pages and documentation start pages were searched for closing notices. Services that close are left out, or carry a note when the open-source project continues. `pnpm run pages:check` repeats this search.

## Repeat the review

1. Collect names from the sources above.
2. Add each new name to `candidates.tsv` with a decision: `listed`, `covered`, or `excluded`.
3. Add the entries to `content/libraries.ts`, map packages in `content/npm-packages.json`, and run `pnpm run downloads:refresh`.
4. Run `pnpm test`.
