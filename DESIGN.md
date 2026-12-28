# React Web Dev Wiki design

## Approved direction

The user selected both themes in round 02 on October 24, 2026:

- Light: **L2 / Option C — Soft Panels**, rated 5/5, “This is the light theme.” (translated)
- Dark: **D1 / Option B — Familiar Docs**, rated 5/5, “This is the dark theme.” (translated)

Source board: `b-20261023-193239-movhwy`.
Approval record: `design/react-library-directions-20261024/round-02/approved.json`.

On December 27, 2026 the user compared four working builds, `decision-cards`, `stack-finder`, `compare-workspace`, and `integrated`, and chose `decision-cards`. Pull request #6 shipped it. Do not add the task finder or the editable comparison table from the other builds unless the user asks.

## Layout

- English interface and editorial content.
- Persistent category navigation on desktop; accessible drawer on mobile.
- The homepage and category pages use decision cards. Each card contains the linked name, a one-sentence bio, weekly npm downloads, “Best for”, “Avoid if”, and the price, license, and runtime. Cards sit 14px apart in both directions. Cards in one row share subgrid tracks, so their rules, facts, and buttons line up when text lengths differ. Blume's prose styles add margins to `li`, `dt`, and `dd`, so reset them inside `.guide` and measure the gap on screen.
- Quick view opens the full facts in a drawer. Compare holds up to three tools from one category; the tray names that category and the next step. A chosen card has a 2px accent edge; a card under the pointer has a softer 1px edge.
- A heart next to Compare saves a tool in this browser, and `/favorites` lists the saved tools as cards, newest first. A saved tool has a filled heart in the accent color. Its card keeps the plain edge, because the accent edge means chosen for comparison. A notice with a link to the list shows for five seconds above the tray. A tool that loses its heart on `/favorites` stays until the list is drawn again, so a wrong press can be undone. The sidebar links to the list; the header does not.
- On narrow screens a two-tool comparison fits both columns when their words allow it. A three-tool comparison cuts off a column on purpose to show that the table scrolls.
- Task pages use a single list. Each row contains the linked name, a one-sentence bio, and weekly npm downloads. The list header gives the dates for those counts.
- The name opens the project's primary source in a new tab. A small drawn arrow marks external links. A fine rule separates rows, and the hover and focus treatments use the theme accent.
- Wide screens align the names, bios, and right-aligned counts of a list in columns. On narrow screens the bio wraps below the name and count.
- Pagefind supports Cmd/Ctrl K, keyboard result navigation, and Escape. A name result scrolls to its row. A task result opens the related guide.
- The homepage and sidebar expose category navigation. The `/categories` page groups category links by the kind of work the developer is doing.

## Tokens

| Token | Light | Dark |
|---|---|---|
| Background | `#ffffff` | `#0d1110` |
| Reading canvas | `#f5f9f8` | `#0d1110` |
| Card | `#ffffff` | `#111715` |
| Text | `#102022` | `#f5f7fa` |
| Secondary text | `#5d6b70` | `#bec7d2` |
| Accent | `#08795a` | `#6ce8bd` |
| Border | `#dfe7e4` | `#2c3535` |

Dark colors were calibrated against the approved D1 image after the user's October 24 feedback. Median samples from empty areas give `#0d1110` for the canvas, header, and sidebar; `#111715` for cards; `#141a18` for the purpose note; and `#162720` for the selected category. The reference contains slight texture, so use these flat surface colors rather than a brighter green approximation. Supporting text and borders use neutral gray tones; the mint accent remains distinct.

Use Blume's Inter font, 15px linked names, 14px bios, and tabular numerals for counts. Keep desktop page titles at 40px and preserve visible keyboard focus and reduced-motion settings.

### Finish

On December 27, 2026 a polish pass set one value per role. It kept the approved colors, layout, and features. `theme.css` holds these as `--library-*` properties.

| Role | Value |
|---|---|
| Radius | 4px marks, 8px controls and rows, 12px cards and panels, 16px dialogs, pills for filters |
| Shadow | A 1px lift on light cards and none on dark ones. Only the tray and dialogs cast a visible shadow. |
| Text size | 12px notes, 13px labels and buttons, 14px body, 15px list names, 18px card names, 21px section titles, 40px page titles |
| Text weight | 400 body, 500 controls, 600 labels, 650 names and titles |
| Page column | 66rem on every page, so titles keep their left edge. Paragraphs stop at 42rem. |
| Page gutter | 32px or more on desktop, 24px on tablets, 16px on phones. Header icons and drawer text meet the same line. |

Draw icons from Lucide, the set Blume uses. `theme.css` cuts them from a text glyph with a mask, so exported Markdown keeps its arrow. Card labels use sentence case, as the approved light design does. The mark lives in `public/logo.svg`; the header and the not-found page share it.

## Design records

`design/README.md` shows the ten original directions, the second round, and the two approved images. It also lists the source of every reference screen.

The category directory follows the name-and-bio structure of Awesome React. Raycast and the Canva and v0 app directories on Mobbin informed the category navigation and alignment of rows.
