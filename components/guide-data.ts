import type { Guide, PackedGuide } from '../content/guide.ts'
import { unpack } from './guide-model.ts'

let fullGuide: Promise<Guide> | undefined

/** Downloads the complete guide. A failed request is forgotten, so the next call tries again. */
async function fetchGuide(address: string): Promise<Guide> {
  const response = await fetch(address)
  if (!response.ok) throw new Error(`The guide returned HTTP ${response.status}.`)
  const packed: PackedGuide = await response.json()
  return unpack(packed)
}

/**
 * Finds the data for a cards page.
 *
 * `<decision-cards>` calls this when it starts. Category pages embed their own entries.
 * The homepage shares one download across in-site visits.
 *
 * @param root - The element that holds embedded data or names its address in `data-source`.
 * @returns The guide for this page.
 * @throws When the download fails.
 *
 * @example
 * ```ts
 * const data = await loadGuide(document.querySelector('decision-cards')!)
 * ```
 */
export async function loadGuide(root: HTMLElement): Promise<Guide> {
  const embedded = root.querySelector('[data-guide]')?.textContent
  if (embedded) return unpack(JSON.parse(embedded))
  const address = root.dataset.source
  if (!address) throw new Error('This page has no guide data.')
  fullGuide ??= fetchGuide(address).catch((error: unknown) => {
    fullGuide = undefined
    throw error
  })
  return fullGuide
}
