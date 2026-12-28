import type { Entry, Guide, Topic } from '../content/guide.ts'
import { canSaveFavorites, readFavorites, setFavorite, watchFavorites } from './favorites.ts'
import { restore } from './guide-model.ts'

type Child = Node | string
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, style = '', ...children: Child[]) {
  const node = document.createElement(tag)
  if (style) node.className = style
  node.append(...children)
  return node
}

/**
 * Builds one of the drawn icons from theme.css.
 *
 * Buttons and links in the cards, drawer, tray, and table call this instead of typing an arrow or a cross.
 *
 * @param name - The `library-icon-*` class that picks the outline.
 * @param glyph - Text the mask hides. It shows only when the stylesheet is missing.
 */
export function icon(name: 'external' | 'add' | 'check' | 'remove' | 'heart' | 'heart-filled', glyph: string) {
  const node = el('span', 'library-icon library-icon-' + name, glyph)
  node.setAttribute('aria-hidden', 'true')
  return node
}

export function button(label: string, click: () => void, style = 'control') {
  const node = el('button', style, label)
  node.type = 'button'
  node.onclick = click
  return node
}

export function link(label: string, url: string, external = false) {
  const node = el('a', 'guide-link', label)
  node.href = url
  if (external) {
    node.target = '_blank'
    node.rel = 'noopener noreferrer'
    node.append(' ', icon('external', '↗'))
  }
  return node
}

/**
 * Links to a tool's official source, or says that the source is gone.
 *
 * Quick view and the comparison table call this.
 */
function sourceLink(entry: Entry, label: string) {
  if (entry.sourceStatus === 'unavailable') return el('span', 'muted', 'Source unavailable')
  return link(label, entry.official, true)
}

export function choice(values: string[], label: string, current = '') {
  const select = el('select', 'control', new Option(label, ''), ...values.map((v) => new Option(v, v)))
  select.setAttribute('aria-label', label)
  select.value = current
  return select
}

export function sync(params: Record<string, string>) {
  const url = new URL(location.href)
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  history.replaceState(history.state, '', url)
}

export const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 })
export function usage(entry: Entry) {
  const count = entry.downloads
  const value = el('span', 'usage', count === null ? 'Unknown' : compact.format(count))
  value.title =
    count === null
      ? 'No weekly npm count'
      : count.toLocaleString('en-US') + ' weekly downloads of ' + entry.packageName
  return value
}

export function fact(label: string, value: Child) {
  return el('div', 'fact', el('dt', '', label), el('dd', '', value))
}

/** How long the notice after saving stays. The pointer or the focus on it holds it longer. */
const noticeMs = 5_000

/** What the page knew when the visit began. The data can arrive after the address has changed. */
export interface Visit {
  /** The address query at that moment. During an in-site navigation it still holds the last page's picks. */
  search: string
  /** Settles after Astro finishes the visit. */
  pageLoad: Promise<unknown>
}

export class Shortlist {
  data: Guide
  selected: Entry[]
  private key: string
  private root: HTMLElement
  private drawer: HTMLDialogElement
  private modal: HTMLDialogElement
  private tray: HTMLElement | null
  private favorites = new Set(readFavorites())
  private canSave = canSaveFavorites()
  onChange = () => {}

  /**
   * @param root - The cards element.
   * @param data - The entries this page can pick from.
   * @param visit - The address and page load recorded when the visit began.
   * @param key - The address parameter that holds the picks.
   */
  constructor(root: HTMLElement, data: Guide, visit: Visit, key = 'compare') {
    this.root = root
    this.key = key
    this.data = data
    this.selected = restore(this.data.entries, new URLSearchParams(visit.search).get(key))
    this.drawer = root.querySelector('.details')!
    this.modal = root.querySelector('.compare-dialog')!
    this.tray = root.querySelector('[data-tray]')
    for (const dialog of [this.drawer, this.modal]) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return
        const r = dialog.getBoundingClientRect()
        if (
          event.clientX < r.left ||
          event.clientX > r.right ||
          event.clientY < r.top ||
          event.clientY > r.bottom
        )
          dialog.close()
      })
    }
    watchFavorites(() => this.refreshFavorites())
    // The address names the open table, so a copied link opens the same one.
    this.modal.addEventListener('close', () => sync({ view: '' }))
    // Astro swaps the page before it updates the address, so wait until the address belongs to this page.
    void visit.pageLoad.then(() => root.isConnected && this.arrive())
  }

  /**
   * Matches the page to its address once a visit or an in-site navigation has finished.
   *
   * The constructor schedules this for Astro's first `astro:page-load`. It writes picks carried
   * over from the last page back to the address, and opens the table for a copied comparison link.
   */
  private arrive() {
    if (this.selected.length) sync({ [this.key]: this.selected.map((entry) => entry.id).join(',') })
    const isShared = new URLSearchParams(location.search).get('view') === 'compare'
    if (isShared && this.selected.length > 1) this.compare()
  }

  /**
   * Opens the comparison table and records that in the address.
   *
   * The tray's Compare button and `arrive` call this.
   */
  private compare() {
    this.modal.replaceChildren(button('Close', () => this.modal.close(), 'control close'), this.matrix())
    this.modal.showModal()
    sync({ view: 'compare' })
  }

  /**
   * Builds the "Avoid if" text and labels advice that covers the whole category.
   *
   * Cards, Quick view, and the comparison table call this. Entries without a reviewed
   * decision share their category's text, which is not a verdict on that one tool.
   *
   * @param entry - The tool the advice appears on.
   */
  avoidWhen(entry: Entry) {
    const node = el('span', '', entry.avoidWhen)
    if (entry.avoidWhen === this.topic(entry).avoidWhen) node.append(' ', el('span', 'fine', 'Category-wide advice'))
    return node
  }

  topic(entry: Entry): Topic {
    return this.data.topics.find((t) => t.id === entry.category)!
  }

  toggle(entry: Entry) {
    if (this.selected.includes(entry)) this.set(this.selected.filter((item) => item !== entry))
    else if (
      this.selected.length < 3 &&
      (!this.selected.length || this.selected[0].category === entry.category)
    ) {
      this.set([...this.selected, entry])
    }
  }

  set(entries: Entry[]) {
    this.selected = restore(this.data.entries, entries.map((e) => e.id).join(','))
    sync({ [this.key]: this.selected.map((e) => e.id).join(',') })
    this.refresh()
    this.onChange()
  }

  pick(entry: Entry) {
    const node = button('Compare', () => this.toggle(entry), 'control pick')
    node.dataset.pick = entry.id
    node.setAttribute('aria-label', 'Compare ' + entry.name)
    this.updateButton(node, entry)
    return node
  }

  /**
   * Builds the heart that saves a tool in this browser.
   *
   * @returns Nothing when the browser does not keep the list.
   */
  private favorite(entry: Entry) {
    if (!this.canSave) return null
    const node = button('', () => this.toggleFavorite(entry), 'control favorite')
    node.dataset.favorite = entry.id
    node.setAttribute('aria-label', 'Favorite ' + entry.name)
    this.updateFavorite(node)
    return node
  }

  /**
   * Builds the buttons that keep a tool: the heart and Compare.
   *
   * Cards and Quick view call this.
   *
   * @param pick - The Compare button. Quick view leaves it out when the comparison is open behind it.
   */
  keep(entry: Entry, pick: HTMLButtonElement | null = this.pick(entry)) {
    return el('div', 'keep', ...[this.favorite(entry), pick].filter((node) => node !== null))
  }

  private toggleFavorite(entry: Entry) {
    const isFavorite = !this.favorites.has(entry.id)
    const isStored = setFavorite(entry.id, isFavorite)
    this.refreshFavorites()
    if (!isStored) return this.showNotice('Your browser did not store the change')
    // A removal needs no notice, and the list itself needs no way to the list.
    if (!isFavorite || 'favorites' in this.root.dataset) return this.showNotice()
    // Phones hide the sidebar, so the heart alone would not lead to the list.
    const view = link('View', '/favorites')
    view.setAttribute('aria-label', 'View favorites')
    this.showNotice('Saved to Favorites', view)
  }

  /** Reads the stored favorites again and matches every heart on the page, so a card and Quick view agree. */
  private refreshFavorites() {
    this.favorites = new Set(readFavorites())
    this.root.querySelectorAll<HTMLButtonElement>('[data-favorite]').forEach((node) => this.updateFavorite(node))
  }

  private updateFavorite(node: HTMLButtonElement) {
    const isFavorite = this.favorites.has(node.dataset.favorite!)
    node.setAttribute('aria-pressed', String(isFavorite))
    node.replaceChildren(isFavorite ? icon('heart-filled', '♥') : icon('heart', '♡'))
  }

  /**
   * Tells the result of pressing a heart for a few seconds.
   *
   * @param content - Without content, only the last notice goes away.
   */
  private showNotice(...content: Child[]) {
    // The last notice can be wrong by now, on the page as well as in the drawer.
    this.root.querySelectorAll('[data-notice]').forEach((area) => area.replaceChildren())
    if (!content.length) return
    const notice = el('p', 'notice', ...content)
    // An open drawer blocks the page behind it, so the notice has to be inside.
    this.root.querySelector(this.drawer.open ? '.details [data-notice]' : '.dock [data-notice]')!.append(notice)
    // On a phone the drawer's buttons can sit at the lower edge, with the notice below it.
    if (this.drawer.open) notice.scrollIntoView({ block: 'nearest' })
    const hide = () => {
      if (notice.matches(':hover, :focus-within')) setTimeout(hide, noticeMs)
      else notice.remove()
    }
    setTimeout(hide, noticeMs)
  }

  private updateButton(node: HTMLButtonElement, entry: Entry) {
    const active = this.selected.includes(entry)
    const wrongGroup = this.selected.length && this.selected[0].category !== entry.category
    node.disabled = !active && (!!wrongGroup || this.selected.length === 3)
    node.title = node.disabled
      ? wrongGroup
        ? 'Clear your comparison to switch categories'
        : 'Remove a tool to select another'
      : ''
    // Touch and screen reader users cannot reach the title, so point to the visible hint too.
    if (node.disabled) node.setAttribute('aria-describedby', 'compare-hint')
    else node.removeAttribute('aria-describedby')
    node.setAttribute('aria-pressed', String(active))
    node.replaceChildren(...(active ? [icon('check', '✓'), ' Selected'] : [icon('add', '+'), ' Compare']))
  }

  /**
   * Matches the hearts, the Compare buttons, and the tray to what the visitor chose.
   *
   * A new selection calls this, and so does each drawing of the cards: a card that a search had hidden can be out of date.
   */
  refresh() {
    this.refreshFavorites()
    this.root.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((node) => {
      const entry = this.data.entries.find((e) => e.id === node.dataset.pick)
      if (entry) this.updateButton(node, entry)
    })
    if (!this.tray) return
    const compare = button(
      'Compare (' + this.selected.length + '/3)',
      () => this.compare(),
      'control solid',
    )
    compare.disabled = this.selected.length < 2
    this.tray.hidden = this.selected.length === 0
    // Rebuilding the tray drops keyboard focus, so note which control had it.
    const focused = [...this.tray.querySelectorAll('button')].findIndex((node) => node === document.activeElement)
    const hint = el('p', 'fine', this.nextStep())
    hint.id = 'compare-hint'
    this.tray.replaceChildren(
      el('div', 'tray-picks', ...this.selected.map((entry) => this.remove(entry)), hint),
      button('Clear', () => this.set([]), 'text-action'),
      compare,
    )
    if (focused >= 0) this.restoreFocus(focused)
  }

  /**
   * Moves focus to a nearby control after a tray button removes itself.
   *
   * `refresh` calls this only when a tray button had focus before the rebuild.
   *
   * @param index - Position of the button that had focus among the old tray buttons.
   */
  private restoreFocus(index: number) {
    const tokens = [...this.tray!.querySelectorAll<HTMLButtonElement>('.token')]
    // With an empty tray, stay on screen: use the first Compare button in view.
    const inView = [...this.root.querySelectorAll<HTMLButtonElement>('[data-pick]')].find((node) => {
      const { left, top, width, height } = node.getBoundingClientRect()
      return node.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    })
    const next = tokens[Math.min(index, tokens.length - 1)] ?? inView ?? this.root.querySelector('input')
    next?.focus({ preventScroll: true })
  }

  /**
   * Says what the visitor can add next, and why other Compare buttons are off.
   *
   * `refresh` calls this each time the selection changes and shows the text in the tray.
   *
   * @returns An empty string when nothing is selected, because the tray is hidden.
   */
  private nextStep() {
    if (!this.selected.length) return ''
    const category = this.topic(this.selected[0]).title
    if (this.selected.length === 3) return category + ' only · Remove a tool to add another'
    return category + ' only · Add 1 more' + (this.selected.length === 1 ? ' to compare' : ' or compare now')
  }

  remove(entry: Entry) {
    const node = button(entry.name + ' ', () => this.toggle(entry), 'control token')
    node.append(icon('remove', '×'))
    node.setAttribute('aria-label', 'Remove ' + entry.name)
    return node
  }

  quick(entry: Entry, label = 'Quick view') {
    const node = button(label, () => this.inspect(entry), 'text-action')
    node.setAttribute(
      'aria-label',
      label === entry.name ? 'Details for ' + entry.name : label + ' ' + entry.name,
    )
    return node
  }

  private inspect(entry: Entry) {
    const {
      name,
      description,
      focus,
      goodFor,
      pricing,
      license,
      runtime,
      packageName,
      version,
    } = entry
    const title = el('h2', '', name)
    title.id = 'inspect-title'
    const topic = this.topic(entry)
    const facts = el(
      'dl',
      'guide-facts',
      fact('Best for', goodFor),
      fact('Avoid if', this.avoidWhen(entry)),
      fact(topic.criterion, focus),
      ...Object.entries(entry.criteria).map(([k, v]) => fact(k, v)),
      fact('Pricing', pricing),
      fact('Runtime', runtime),
      fact('Package', packageName ? packageName + (version ? '@' + version : '') : 'Unknown'),
      fact('Package license', license),
      fact('Weekly npm', usage(entry)),
    )
    if (entry.caveat) facts.append(fact('Note', entry.caveat))
    const pick = this.modal.open ? null : this.pick(entry)
    const notice = el('div')
    notice.dataset.notice = ''
    notice.setAttribute('aria-live', 'polite')
    this.drawer.replaceChildren(
      el(
        'div',
        'guide-line',
        el('span', 'eyebrow', topic.title),
        button('Close', () => this.drawer.close(), 'control close'),
      ),
      title,
      el('p', 'muted', description),
      facts,
      el('p', 'fine', this.data.period + ' · A package license does not cover hosted service fees.'),
      el(
        'div',
        'guide-actions',
        sourceLink(entry, 'Official source'),
        ...(entry.pricingUrl ? [link('Pricing and plans', entry.pricingUrl, true)] : []),
        this.keep(entry, pick),
      ),
      notice,
      // The drawer covers the tray, so repeat the reason here.
      ...(pick?.disabled ? [el('p', 'fine', pick.title)] : []),
    )
    this.drawer.showModal()
    this.drawer.scrollTop = 0
  }

  matrix() {
    const entries = this.selected
    const topic = this.topic(entries[0])
    const copy = button('Copy link', async () => {
      try {
        await navigator.clipboard.writeText(location.href)
        copy.textContent = 'Copied'
      } catch {
        const input = el('input', 'control')
        input.value = location.href
        input.readOnly = true
        input.setAttribute('aria-label', 'Comparison link')
        copy.replaceWith(input)
        input.select()
      }
    })
    const table = el('table', 'guide-table')
    const header = el('tr', '', el('th', '', 'Criteria'))
    for (const e of entries) header.append(el('th', '', this.quick(e, e.name)))
    table.append(el('thead', '', header))
    const body = el('tbody')
    const row = (label: string, read: (e: Entry) => Child) => {
      const heading = el('th', '', label)
      heading.scope = 'row'
      body.append(el('tr', '', heading, ...entries.map((e) => el('td', '', read(e)))))
    }
    row(topic.criterion, (e) => e.focus)
    row('Best for', (e) => e.goodFor)
    row('Avoid if', (e) => this.avoidWhen(e))
    for (const key of new Set(entries.flatMap((e) => Object.keys(e.criteria))))
      row(key, (e) => e.criteria[key] ?? 'Unknown')
    row('Pricing', (e) => (e.pricingUrl ? link(e.pricing, e.pricingUrl, true) : e.pricing))
    row('Package license', (e) => e.license)
    row('Runtime', (e) => e.runtime)
    row('Weekly npm', usage)
    row('Source', (e) => sourceLink(e, 'Official docs'))
    table.append(body)
    const scroll = el('div', 'matrix-scroll', table)
    scroll.tabIndex = 0
    return el(
      'section',
      'matrix',
      el('div', 'guide-line', el('h2', '', topic.title), copy),
      scroll,
      el(
        'p',
        'fine',
        'Weekly downloads · ' + this.data.period + ' · Unknown means the catalog has no verified value.',
      ),
    )
  }
}
