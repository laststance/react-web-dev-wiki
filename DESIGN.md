# React Libraries design

## Approved direction

The user selected both themes in round 02 on October 24, 2026:

- Light: **L2 / Option C — Soft Panels**, rated 5/5, “This is the light theme.” (translated)
- Dark: **D1 / Option B — Familiar Docs**, rated 5/5, “This is the dark theme.” (translated)

Source board: `b-20261023-193239-movhwy`.
Approval record: `design/react-library-directions-20261024/round-02/approved.json`.

On December 27, 2026 the user compared four working builds, `decision-cards`, `stack-finder`, `compare-workspace`, and `integrated`, and chose `decision-cards`. Pull request #6 shipped it. Do not add the task finder or the editable comparison table from the other builds unless the user asks.

On December 27, 2026 the user changed the base color from green to dark blue. Only the colors changed. The layout, type, spacing, and the places that use color still follow L2 and D1, so the approved images show the earlier green palette.

## Layout

- English interface and editorial content.
- Persistent category navigation on desktop; accessible drawer on mobile.
- The homepage and category pages use decision cards. Each card contains the linked name, a one-sentence bio, weekly npm downloads, “Best for”, “Avoid if”, and the price, license, and runtime. Cards sit 14px apart in both directions. Blume's prose styles add margins to `li`, `dt`, and `dd`, so reset them inside `.guide` and measure the gap on screen.
- Quick view opens the full facts in a drawer. Compare holds up to three tools from one category; the tray names that category and the next step.
- On narrow screens a two-tool comparison fits both columns when their words allow it. A three-tool comparison cuts off a column on purpose to show that the table scrolls.
- Task pages use a single list. Each row contains the linked name, a one-sentence bio, and weekly npm downloads. The list header gives the dates for those counts.
- The name opens the project's primary source in a new tab. A small arrow marks external links. A fine rule separates rows, and the hover and focus treatments use the theme accent.
- Wide screens align the names, bios, and right-aligned counts of a list in columns. On narrow screens the bio wraps below the name and count.
- Pagefind supports Cmd/Ctrl K, keyboard result navigation, and Escape. A name result scrolls to its row. A task result opens the related guide.
- The homepage and sidebar expose category navigation. The `/categories` page groups category links by the kind of work the developer is doing.

## Tokens

| Token | Light | Dark |
|---|---|---|
| Background | `#ffffff` | `#0b1322` |
| Reading canvas | `#f4f7fb` | `#0b1322` |
| Card | `#ffffff` | `#111c30` |
| Muted surface | `#eef2f8` | `#18233a` |
| Selected surface | `#e6eefa` | `#1a2c4d` |
| Text | `#101c2e` | `#f3f6fb` |
| Secondary text | `#586579` | `#b7c3d6` |
| Accent | `#1d4b8f` | `#8db8f8` |
| Border | `#dbe2ec` | `#283650` |

The accent is a dark blue in the light theme and a pale blue in the dark theme. Do not move it toward cyan. The dark theme uses navy surfaces: `#0b1322` for the canvas, header, and sidebar, `#111c30` for cards, and `#1a2c4d` for the selected category. Supporting text and borders take a muted tone of the same blue, and the accent stays distinct from them. All text keeps a contrast of at least 4.5:1.

Use Blume's Inter font, 15px linked names, 14px bios, and tabular numerals for counts. Keep desktop page titles at 40px and preserve visible keyboard focus and reduced-motion settings.

## Design records

`design/README.md` shows the ten original directions, the second round, and the two approved images. It also lists the source of every reference screen.

The category directory follows the name-and-bio structure of Awesome React. Raycast and the Canva and v0 app directories on Mobbin informed the category navigation and alignment of rows.
