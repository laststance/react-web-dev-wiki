import type { Entry, Guide, PackedGuide, Topic } from '../content/guide.ts'

type SharedValues = Pick<
  Entry,
  'sourceStatus' | 'keywords' | 'packageName' | 'downloads' | 'license' | 'runtime' | 'focus' | 'tags' | 'criteria' | 'pricing' | 'avoidWhen'
>

/**
 * Gives the values an entry has until someone reviews it.
 *
 * `pack` leaves them out of page data and {@link unpack} puts them back.
 *
 * @param topic - The category that supplies the general advice.
 */
export function defaults(topic: Topic): SharedValues {
  return {
    sourceStatus: 'available',
    keywords: [],
    packageName: null,
    downloads: null,
    license: 'Unknown',
    runtime: 'Unknown',
    focus: topic.title,
    tags: [],
    criteria: {},
    pricing: 'Unknown',
    avoidWhen: topic.avoidWhen,
  }
}

/**
 * Restores the full guide from the data a page embeds.
 *
 * `loadGuide` calls this once when a cards page starts.
 *
 * @param data - The output of `pack`.
 * @returns The guide with every value filled in.
 *
 * @example
 * ```ts
 * const { entries } = unpack(JSON.parse(script.textContent!))
 * ```
 */
export function unpack(data: PackedGuide): Guide {
  const topics = new Map(data.topics.map((topic) => [topic.id, topic]))
  const entries = data.entries.map((entry) => {
    const topic = topics.get(entry.category)
    if (!topic) throw new Error(`Unknown category ${entry.category}`)
    return { ...defaults(topic), ...entry }
  })
  return { ...data, entries }
}

/**
 * Folds case and punctuation so {@link matches} can compare a query with the words of a card.
 *
 * It keeps the letters of every script. A Japanese query would otherwise become empty and match every card.
 *
 * @param text - A search query or the joined text of a card.
 * @returns Lowercase words with one space between them, or an empty string when the text has no letter or number.
 *
 * @example
 * ```ts
 * normalize('@tanstack/react-query') // 'tanstack react query'
 * normalize('フォーム') // 'フォーム'
 * ```
 */
export function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function matches(entry: Entry, topic: Topic, query: string) {
  const haystack = normalize(
    [
      entry.name,
      entry.packageName,
      entry.description,
      entry.goodFor,
      entry.focus,
      entry.runtime,
      ...entry.tags,
      ...entry.keywords,
      topic.title,
      topic.task,
      ...topic.aliases,
    ].join(' '),
  )
  return normalize(query)
    .split(' ')
    .every((word) => haystack.includes(word))
}

export function order(entries: Entry[], sort: string) {
  return entries.toSorted((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'en')
    const priority = sort === 'popular' ? 0 : a.priority - b.priority
    return priority || (b.downloads ?? -1) - (a.downloads ?? -1) || a.name.localeCompare(b.name, 'en')
  })
}

export function restore(entries: Entry[], ids: string | null) {
  const selected: Entry[] = []
  for (const id of new Set(ids?.split(','))) {
    const entry = entries.find((item) => item.id === id)
    if (entry && (!selected.length || selected[0].category === entry.category)) selected.push(entry)
    if (selected.length === 3) break
  }
  return selected
}
