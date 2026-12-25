import { categories, type CategoryId } from './catalog.ts'
import { downloadPeriod, getRankedLibraries } from './downloads.ts'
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
        caveat,
        decision,
        kind,
        references,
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
        keywords,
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
