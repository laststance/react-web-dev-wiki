const storageKey = 'react-web-dev-wiki:favorites'

/**
 * Reads the stored list. Other code, extensions, and visitors can change the value, so a broken one counts as empty.
 *
 * {@link readFavorites} calls this.
 *
 * @param text - The stored JSON, or null when nothing is stored.
 * @returns Entry ids without repeats, newest first.
 *
 * @example
 * ```ts
 * parseFavorites('["zod","swr"]') // ['zod', 'swr']
 * parseFavorites('{"zod":true}') // []
 * ```
 */
export function parseFavorites(text: string | null): string[] {
  try {
    const value: unknown = JSON.parse(text ?? '[]')
    const isList = Array.isArray(value) && value.every((id) => typeof id === 'string')
    return isList ? [...new Set<string>(value)] : []
  } catch {
    return []
  }
}

/**
 * Tells whether this browser keeps what the site stores. Some privacy settings make every access throw.
 *
 * The cards call this once per page, so they never offer a heart that cannot save.
 */
export function canSaveFavorites(): boolean {
  const probeKey = storageKey + ':probe'
  try {
    localStorage.setItem(probeKey, '')
    localStorage.removeItem(probeKey)
    return true
  } catch {
    return false
  }
}

/** Reads the ids of the visitor's favorites, newest first. An id can belong to a tool that the site no longer lists. */
export function readFavorites(): string[] {
  try {
    return parseFavorites(localStorage.getItem(storageKey))
  } catch {
    return []
  }
}

/**
 * Adds a favorite as the newest one, or removes it.
 *
 * A heart button calls this. It reads the stored list first, because another tab can have changed it.
 *
 * @returns False when the browser refused the change, for example because its storage is full.
 *
 * @example
 * ```ts
 * setFavorite('zod', true) // true
 * readFavorites() // ['zod', ...]
 * ```
 */
export function setFavorite(id: string, isFavorite: boolean): boolean {
  const others = readFavorites().filter((other) => other !== id)
  try {
    localStorage.setItem(storageKey, JSON.stringify(isFavorite ? [id, ...others] : others))
    return true
  } catch {
    return false
  }
}

/**
 * Reports favorites that changed outside this page, until Astro swaps in the next page.
 *
 * The cards call this once per page. Without an end, every visited page would stay in memory with its list of tools.
 *
 * @param onChange - Runs after another tab changed the list, and when the browser brings back a page it had put aside.
 */
export function watchFavorites(onChange: () => void) {
  const watch = new AbortController()
  document.addEventListener('astro:before-swap', () => watch.abort(), { once: true })
  window.addEventListener(
    'storage',
    ({ key }) => {
      // The key is null when another tab cleared the whole storage.
      if (key === storageKey || key === null) onChange()
    },
    { signal: watch.signal },
  )
  window.addEventListener('pageshow', ({ persisted }) => persisted && onChange(), { signal: watch.signal })
}
