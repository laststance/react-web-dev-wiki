import { button, choice, compact, el, fact, Shortlist, type Visit } from './shortlist.ts'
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

/** Offers a second try when the list of tools does not arrive. {@link startCards} calls this. */
function showLoadError(root: HTMLElement, retry: () => Promise<void>) {
  const output = root.querySelector<HTMLElement>('[data-cards]')!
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

function setupCards(root: HTMLElement, data: Guide, visit: Visit) {
  const list = new Shortlist(root, data, visit)
  const { entries, period, topics } = list.data
  const fixed = root.dataset.category
  const toolbar = root.querySelector<HTMLElement>('[data-toolbar]')!
  const query = root.querySelector('input')!
  const output = root.querySelector<HTMLElement>('[data-cards]')!
  const status = root.querySelector<HTMLElement>('[role="status"]')!
  root.querySelector('[data-period]')!.textContent = 'Weekly npm downloads · ' + period
  const category = choice([], 'All categories')
  for (const t of topics.toSorted((a, b) => a.title.localeCompare(b.title)))
    category.add(new Option(t.title, t.id))
  if (!fixed) toolbar.append(category)
  const price = choice([...new Set(entries.map((e) => e.pricing))], 'All pricing')
  const sort = choice(
    ['Recommended', 'Most downloads', 'A–Z'],
    'Sort by',
    fixed ? 'Most downloads' : 'Recommended',
  )
  sort.remove(0)
  sort.setAttribute('aria-label', 'Sort by')
  toolbar.append(price, sort)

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
      el('div', 'guide-actions', list.quick(entry), list.pick(entry)),
    )
    cached.set(entry.id, node)
    return node
  }

  let tag = ''
  let limit = fixed ? Infinity : 12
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
    facets.hidden = !shown.length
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
    const ranked = order(
      filtered,
      sort.value === 'A–Z' ? 'name' : sort.value === 'Recommended' ? 'recommended' : 'popular',
    )
    status.textContent = ranked.length.toLocaleString('en-US') + (ranked.length === 1 ? ' result' : ' results')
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
  query.oninput = price.onchange = sort.onchange = render
  category.onchange = () => {
    tag = ''
    filters()
    render()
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
