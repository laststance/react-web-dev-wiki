import { button, choice, compact, el, fact, link, Shortlist, type Visit } from './shortlist.ts'
import { canSaveFavorites, readFavorites } from './favorites.ts'
import { matches, order } from './guide-model.ts'
import type { Entry, Guide } from '../content/guide.ts'
import { loadGuide } from './guide-data.ts'

/**
 * Builds the tool name that category pages render on the server. A tool whose source is gone has no link.
 *
 * `card` calls this on the homepage, where no server-rendered row exists.
 */
function sourceName(entry: Entry) {
  if (entry.sourceStatus === 'unavailable') {
    return el('h2', 'library-name', entry.name + ' ', el('span', 'library-source-unavailable', 'Source unavailable'))
  }
  const arrow = el('span', 'library-external-arrow', '↗')
  arrow.setAttribute('aria-hidden', 'true')
  const source = el('a', '', entry.name, arrow)
  source.href = entry.official
  source.target = '_blank'
  source.rel = 'noopener noreferrer'
  source.setAttribute('aria-describedby', 'new-tab-hint')
  return el('h2', 'library-name', source)
}

/**
 * Builds the weekly npm count that category pages render on the server.
 *
 * `card` calls this on the homepage, where no server-rendered row exists.
 */
function weeklyCount(entry: Entry) {
  const label =
    entry.downloads === null
      ? 'Weekly npm downloads unavailable'
      : entry.downloads.toLocaleString('en-US') + ' weekly npm downloads'
  const full = entry.packageName ? label + ' for ' + entry.packageName : label
  const value = el('span', '', entry.downloads === null ? '—' : compact.format(entry.downloads))
  value.setAttribute('aria-hidden', 'true')
  const node = el('span', 'library-downloads', value, el('span', 'sr-only', full))
  node.title = full
  return node
}

/**
 * Loads the entries and then builds the cards, filters, and comparison.
 *
 * `<decision-cards>` calls this each time a page with cards opens.
 *
 * @param root - The `<decision-cards>` element.
 * @param visit - The address and page load of this visit. A second try passes on the first one, so picks survive.
 *
 * @example
 * ```ts
 * void startCards(document.querySelector('decision-cards')!)
 * ```
 */
export async function startCards(root: HTMLElement, visit: Visit = { search: location.search, pageLoad: nextPageLoad() }) {
  // An empty list needs no download, and a visitor with favorites must not take the wait for a lost list.
  if (isFavoritesPage(root)) {
    if (!readFavorites().length) return showNoFavorites(root)
    root.querySelector('[role="status"]')!.textContent = 'Loading your favorites…'
  }
  try {
    const data = await loadGuide(root)
    if (root.isConnected) setupCards(root, data, visit)
  } catch {
    if (root.isConnected) showLoadError(root, () => startCards(root, visit))
  }
}

/** Settles on Astro's next `astro:page-load`. The download can finish before or after it. */
function nextPageLoad() {
  return new Promise((resolve) => document.addEventListener('astro:page-load', resolve, { once: true }))
}

/** Tells the page that lists the visitor's favorites from the home page and the category pages. */
const isFavoritesPage = (root: HTMLElement) => 'favorites' in root.dataset

/** Explains an empty favorites page. {@link startCards} calls this, and so does a new drawing of the list after the last heart is gone. */
function showNoFavorites(root: HTMLElement) {
  root.querySelector<HTMLElement>('.filters')!.hidden = true
  const [title, text] = canSaveFavorites()
    ? ['No favorites yet', 'Press the heart on a tool to keep it here.']
    : ['Your browser blocks saving', 'Allow storage for this site to keep favorites here.']
  root
    .querySelector('[data-cards]')!
    .replaceChildren(el('div', 'empty', el('h3', '', title), el('p', 'muted', text), link('Browse tools', '/')))
}

/** Offers a second try when the list of tools does not arrive. {@link startCards} calls this. */
function showLoadError(root: HTMLElement, retry: () => Promise<void>) {
  const output = root.querySelector<HTMLElement>('[data-cards]')!
  root.querySelector('[role="status"]')!.textContent = ''
  output.replaceChildren(
    el(
      'div',
      'empty',
      el('h3', '', 'The list did not load'),
      el('p', 'muted', 'Check your connection, then try again.'),
      button('Try again', () => {
        output.replaceChildren()
        void retry()
      }),
    ),
  )
}

/** Replaces the options below the first one, "All …". A selected option that is gone falls back to it. */
function renewOptions(select: HTMLSelectElement, options: HTMLOptionElement[]) {
  const { value } = select
  select.replaceChildren(select.options[0], ...options)
  select.value = options.some((option) => option.value === value) ? value : ''
}

function setupCards(root: HTMLElement, data: Guide, visit: Visit) {
  const list = new Shortlist(root, data, visit)
  const { period } = list.data
  const fixed = root.dataset.category
  const isFavorites = isFavoritesPage(root)
  const entryById = new Map(list.data.entries.map((entry) => [entry.id, entry]))
  // A favorite can belong to a tool that the site no longer lists.
  const favoriteEntries = () => readFavorites().flatMap((id) => entryById.get(id) ?? [])
  let entries = isFavorites ? favoriteEntries() : list.data.entries
  if (isFavorites && !entries.length) return showNoFavorites(root)
  const toolbar = root.querySelector<HTMLElement>('[data-toolbar]')!
  const query = root.querySelector('input')!
  const output = root.querySelector<HTMLElement>('[data-cards]')!
  const status = root.querySelector<HTMLElement>('[role="status"]')!
  root.querySelector('[data-period]')!.textContent = 'Weekly npm downloads · ' + period
  const category = choice([], 'All categories')
  if (!fixed) toolbar.append(category)
  const price = choice([], 'All pricing')
  /** Offers only the categories and prices that the tools have. Favorites change, so {@link redraw} calls this again. */
  function offerChoices() {
    const used = new Set(entries.map((entry) => entry.category))
    const topics = list.data.topics.filter((topic) => used.has(topic.id))
    topics.sort((a, b) => a.title.localeCompare(b.title))
    const prices = [...new Set(entries.map((entry) => entry.pricing))]
    renewOptions(category, topics.map((topic) => new Option(topic.title, topic.id)))
    renewOptions(price, prices.map((name) => new Option(name, name)))
  }
  offerChoices()
  const firstSort = isFavorites ? 'Recently added' : 'Recommended'
  const sort = choice([firstSort, 'Most downloads', 'A–Z'], 'Sort by', fixed ? 'Most downloads' : firstSort)
  sort.remove(0)
  sort.setAttribute('aria-label', 'Sort by')
  toolbar.append(price, sort)
  toolbar.hidden = false

  // Preserve the server-rendered anchors and npm cells for category and Pagefind links.
  const staticList = root.querySelector('.library-list')
  const cached = new Map<string, HTMLElement>()
  for (const row of root.querySelectorAll<HTMLElement>('.library-row')) {
    const id = row.querySelector('h2')!.id.slice('library-'.length)
    cached.set(id, row)
  }
  const hint = staticList?.querySelector('#new-tab-hint') ?? el('span', 'sr-only', 'Opens in a new tab')
  hint.id = 'new-tab-hint'
  root.append(hint)
  staticList?.remove()

  function card(entry: Entry) {
    const node = cached.get(entry.id) ?? el('li', 'library-row')
    if (node.dataset.ready) return node
    const name = node.querySelector('h2') ?? sourceName(entry)
    const bio = node.querySelector('.library-bio') ?? el('p', 'library-bio', entry.description)
    const count = node.querySelector('.library-downloads') ?? weeklyCount(entry)
    node.dataset.ready = 'true'
    node.replaceChildren(
      el('div', 'guide-line', el('span', 'eyebrow', fixed ? entry.focus : list.topic(entry).title), count),
      name,
      bio,
      el('dl', 'guide-facts', fact('Best for', entry.goodFor), fact('Avoid if', list.avoidWhen(entry))),
      el(
        'div',
        'fine',
        [
          entry.pricing === 'Unknown' ? 'Price unknown' : entry.pricing,
          entry.license === 'Unknown' ? 'License unknown' : entry.license,
          entry.runtime === 'Unknown' ? 'Runtime unknown' : entry.runtime,
        ].join(' · '),
      ),
      el('div', 'guide-actions', list.quick(entry), list.keep(entry)),
    )
    cached.set(entry.id, node)
    return node
  }

  let tag = ''
  let limit = fixed || isFavorites ? Infinity : 12
  const facets = root.querySelector<HTMLElement>('[data-facets]')!
  function filters() {
    const pool = entries.filter((e) => !category.value || e.category === category.value)
    for (const option of price.options) {
      option.disabled = !!option.value && !pool.some((entry) => entry.pricing === option.value)
    }
    if (price.selectedOptions[0]?.disabled) price.value = ''
    const tags = new Set(order(pool, 'recommended').flatMap((e) => e.tags))
    const shown =
      fixed || category.value
        ? [...tags]
        : ['Server state', 'Headless', 'Ready-made', 'Managed', 'Lightweight', 'TypeScript'].filter((t) =>
            tags.has(t),
          )
    facets.hidden = isFavorites || !shown.length
    facets.replaceChildren(
      ...['', ...shown].map((value) => {
        const chip = button(
          value || 'All uses',
          () => {
            tag = tag === value ? '' : value
            filters()
            render()
            Array.from(facets.querySelectorAll('button'))
              .find((b) => b.textContent === chip.textContent)
              ?.focus({ preventScroll: true })
          },
          'control chip',
        )
        chip.setAttribute('aria-pressed', String(tag === value))
        return chip
      }),
    )
  }

  function reset() {
    query.value = category.value = tag = price.value = ''
    filters()
    redraw()
  }
  /** Draws the list after a new search, filter, or order. Tools that lost their heart leave the favorites here. */
  function redraw() {
    if (isFavorites) {
      entries = favoriteEntries()
      if (!entries.length) {
        showNoFavorites(root)
        // The toolbar is gone and took the focus with it, so continue from the way back to the tools.
        return root.querySelector<HTMLElement>('[data-cards] a')!.focus()
      }
      offerChoices()
      filters()
    }
    render()
  }
  function render() {
    const filtered = entries.filter(
      (e) =>
        (!category.value || e.category === category.value) &&
        (!price.value || e.pricing === price.value) &&
        (!tag || e.tags.includes(tag)) &&
        matches(e, list.topic(e), query.value),
    )
    // Favorites are stored newest first.
    const ranked =
      sort.value === 'Recently added'
        ? filtered
        : order(filtered, sort.value === 'A–Z' ? 'name' : sort.value === 'Recommended' ? 'recommended' : 'popular')
    const noun = isFavorites ? 'favorite' : 'result'
    status.textContent = ranked.length.toLocaleString('en-US') + ' ' + noun + (ranked.length === 1 ? '' : 's')
    if (!ranked.length) {
      output.replaceChildren(
        el(
          'div',
          'empty',
          el('h3', '', 'No matching tools'),
          el('p', 'muted', 'Try a shorter phrase or remove a filter.'),
          button('Clear filters', reset),
        ),
      )
      return
    }
    const cards = el('ul', 'cards')
    for (const [i, e] of ranked.slice(0, limit).entries()) {
      if (sort.value === 'Most downloads' && e.downloads === null && i && ranked[i - 1].downloads !== null) {
        cards.append(el('li', 'library-list-divider', 'Without npm counts'))
      }
      cards.append(card(e))
    }
    output.replaceChildren(cards)
    list.refresh()
    if (limit < ranked.length)
      output.append(
        button(
          'Show more tools',
          () => {
            const firstNew = limit
            limit += 24
            render()
            // The pressed button is gone, so continue from the first tool it revealed.
            output.querySelectorAll('.library-row')[firstNew]?.querySelector<HTMLElement>('a, button')?.focus()
          },
          'control more',
        ),
      )
  }
  query.oninput = price.onchange = sort.onchange = redraw
  category.onchange = () => {
    tag = ''
    filters()
    redraw()
  }
  filters()
  render()
  if (fixed) {
    const reveal = () => {
      const id = location.hash.slice('#library-'.length)
      const row = cached.get(id)
      if (!row) return
      if (!row.isConnected) reset()
      row.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    window.addEventListener('hashchange', reveal)
    // Opening the same search result twice keeps the hash, so Astro only sends popstate.
    window.addEventListener('popstate', reveal)
    reveal()
  }
}
