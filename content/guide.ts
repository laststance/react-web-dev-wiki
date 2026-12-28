import { categories, type CategoryId } from './catalog.ts'
import { downloadPeriod, getRankedLibraries } from './downloads.ts'
import { defaults } from '../components/guide-model.ts'
import licenses from './package-licenses.json' with { type: 'json' }

type PackageInfo = { license: string; version: string; react?: string }
const packages = new Map<string, PackageInfo>(Object.entries(licenses))
const date = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
const period = date.formatRange(new Date(downloadPeriod.start), new Date(downloadPeriod.end))

// Editorial starting points precede the remaining entries in download order.
const starters = [
  'tanstack-query',
  'swr',
  'axios',
  'clerk',
  'auth0',
  'better-auth',
  'tanstack-table',
  'ag-grid',
  'mui-data-grid',
  'zustand',
  'redux-toolkit',
  'jotai',
  'playwright',
  'cypress',
  'react-hook-form',
  'shadcn-ui',
  'radix-ui',
  'dnd-kit',
  'date-fns',
  'prisma',
  'drizzle-orm',
  'zod',
  'react-router',
  'recharts',
  'lexical',
  'next-js',
]

export function guide(category?: CategoryId) {
  const topics = categories.filter((c) => !category || c.id === category)
  const entries = topics.flatMap((topic) =>
    getRankedLibraries(topic.id).map(({ library, npmPackage, downloads }) => {
      const {
        id,
        category,
        name,
        description,
        goodFor,
        official,
        keywords,
        aliases = [],
        caveat,
        decision,
        kind,
        references,
        sourceStatus,
      } = library
      const packageName = npmPackage ?? (id === 'cypress' ? 'cypress' : null)
      const info = packageName ? packages.get(packageName) : undefined
      const rank = starters.indexOf(id)
      return {
        id,
        category,
        name,
        description,
        goodFor,
        official,
        sourceStatus,
        keywords: [...keywords, ...aliases],
        caveat,
        pricingUrl:
          decision && (decision.pricing === 'Free + paid' || decision.pricing === 'Free')
            ? references[0]
            : undefined,
        packageName,
        downloads,
        version: info?.version,
        license: info?.license ?? 'Unknown',
        runtime: decision?.runtime ?? (info?.react ? 'React ' + info.react : 'Unknown'),
        focus: decision?.focus ?? (kind === 'Library / tool' ? topic.title : kind),
        tags: decision?.tags ?? [],
        criteria: decision?.criteria ?? {},
        pricing: decision?.pricing ?? 'Unknown',
        avoidWhen: decision?.avoidWhen ?? topic.avoidWhen,
        priority: rank >= 0 ? rank : decision ? starters.length : starters.length + 1,
      }
    }),
  )
  return { topics, entries, period }
}

export type Guide = ReturnType<typeof guide>
export type Entry = Guide['entries'][number]
export type Topic = Guide['topics'][number]

type SharedKey = keyof ReturnType<typeof defaults>

/** The guide as pages embed it: entries leave out every value that {@link defaults} can supply. */
export type PackedGuide = Omit<Guide, 'entries'> & {
  entries: (Omit<Entry, SharedKey> & Partial<Pick<Entry, SharedKey>>)[]
}

/**
 * Drops values that most entries share, so pages with every entry stay small.
 *
 * GuideData.astro calls this at build time. `unpack` in guide-model.ts restores the values.
 *
 * @param data - The complete guide for one category or the whole site.
 * @returns The same guide without the values that match a category's defaults.
 *
 * @example
 * ```ts
 * JSON.stringify(pack(guide('dates')))
 * ```
 */
export function pack(data: Guide): PackedGuide {
  const sharedByCategory = new Map(data.topics.map((topic) => [topic.id, defaults(topic)]))
  const entries = data.entries.map((entry) => {
    const packed: PackedGuide['entries'][number] = { ...entry }
    const shared = sharedByCategory.get(entry.category)
    if (!shared) return packed
    if (entry.sourceStatus === shared.sourceStatus) delete packed.sourceStatus
    if (!entry.keywords.length) delete packed.keywords
    if (!entry.tags.length) delete packed.tags
    if (!Object.keys(entry.criteria).length) delete packed.criteria
    if (entry.packageName === shared.packageName) delete packed.packageName
    if (entry.downloads === shared.downloads) delete packed.downloads
    if (entry.license === shared.license) delete packed.license
    if (entry.runtime === shared.runtime) delete packed.runtime
    if (entry.focus === shared.focus) delete packed.focus
    if (entry.pricing === shared.pricing) delete packed.pricing
    if (entry.avoidWhen === shared.avoidWhen) delete packed.avoidWhen
    return packed
  })
  return { ...data, entries }
}
