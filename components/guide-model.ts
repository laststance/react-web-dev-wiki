import type { Entry, Topic } from '../content/guide.ts'

export function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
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
