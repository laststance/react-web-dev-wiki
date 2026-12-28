import { setTimeout as delay } from "node:timers/promises";

const requestTimeoutMs = 15_000;
const maxAttempts = 6;
const lostConnectionRetryMs = 1_000;

/**
 * Creates a function that spaces npm requests and retries after a lost connection, a 429, or a server error.
 *
 * The scripts that read every mapped package use it. npm limits clients that ask too fast, then makes them wait for minutes.
 *
 * @param minRequestIntervalMs - The shortest time between the start of two requests.
 * @returns A fetch function. Its response can still be an error after every attempt, and it throws when the connection fails every time.
 * Call it again only after the last call settled.
 * @example
 * ```ts
 * const request = createNpmRequest(1_000);
 * await request("https://api.npmjs.org/downloads/point/last-week");
 * ```
 */
export function createNpmRequest(minRequestIntervalMs: number): (url: string) => Promise<Response> {
  let lastRequest = -Infinity;
  return async (url) => {
    for (let attempt = 1; ; attempt += 1) {
      const waitMs = lastRequest + minRequestIntervalMs - performance.now();
      if (waitMs > 0) await delay(waitMs);

      lastRequest = performance.now();
      let response: Response;
      try {
        response = await fetch(url, { signal: AbortSignal.timeout(requestTimeoutMs) });
      } catch (error) {
        if (attempt === maxAttempts) throw error;
        console.warn(`npm did not answer. Retrying in ${lostConnectionRetryMs / 1_000} seconds.`);
        await delay(lostConnectionRetryMs);
        continue;
      }
      const canRetry = response.status === 429 || response.status >= 500;
      if (!canRetry || attempt === maxAttempts) return response;

      // Retry-After can be a delay in seconds or an HTTP date.
      const retryAfter = response.headers.get("retry-after") ?? "";
      const requestedMs = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1_000 : Date.parse(retryAfter) - Date.now();
      const fallbackMs = response.status === 429 ? 60_000 : 1_000;
      const retryMs = Number.isFinite(requestedMs) ? Math.max(fallbackMs, requestedMs) : fallbackMs;
      await response.body?.cancel();
      console.warn(`npm returned HTTP ${response.status}. Retrying in ${Math.ceil(retryMs / 1_000)} seconds.`);
      await delay(retryMs);
    }
  };
}
