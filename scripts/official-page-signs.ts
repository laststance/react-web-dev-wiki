/** Phrases that announce the end of a product, a closed sign-up, or a new owner. */
const noticePattern = new RegExp(
  "[^.!?]{0,100}\\b(" +
    [
      "is (closing|shutting down|sunsetting|winding down)",
      "(will|are|is) (be )?(shut(ting)? down|sunset|discontinued|retired)",
      "(has|have) (been )?(shut down|sunset|discontinued)",
      "no longer (actively )?maintained",
      "sign-?ups? (are|is) (now )?closed",
      "is in maintenance mode",
      "has been acquired by",
      "is now part of",
      "(is|has) join(ing|ed) (?!us\\b|our\\b|the\\b|for\\b)",
    ].join("|") +
    ")\\b[^.!?]{0,120}",
  "gi",
);
// Words that many tool names share say nothing about one tool.
const commonWords = new Set(["the", "for", "and", "react", "native", "sdk", "api", "cli", "app", "apps", "web", "javascript"]);

/**
 * Finds sentences on a page that announce a closing or a new owner.
 *
 * `check-official-pages.ts` calls this for each page. A person decides what a sentence means,
 * because the same words can describe an old feature.
 *
 * @param html - The page source.
 * @returns Up to three different sentences, without markup.
 * @example findNotices("<p>Val Town is shutting down on January 10, 2027.</p>"); // ["Val Town is shutting down on January 10, 2027"]
 */
export function findNotices(html: string): string[] {
  const text = html
    .replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;|&#39;|&rsquo;|’/g, "'")
    .replace(/&\w+;/g, " ")
    .replace(/\s+/g, " ");
  return [...new Set([...text.matchAll(noticePattern)].map(([sentence]) => sentence.trim()))].slice(0, 3);
}

/**
 * Tells whether a title belongs to a bot check that answered instead of the site.
 *
 * `check-official-pages.ts` calls this, because such a title says nothing about the owner of the site.
 *
 * @example isBotCheck("One moment, please..."); // true
 */
export const isBotCheck = (title: string) =>
  /security checkpoint|just a moment|one moment, please|attention required|access denied|verify you are|forbidden|too many requests/i.test(title);

/**
 * Tells whether a page title names the tool.
 *
 * `check-official-pages.ts` calls this to notice a domain that someone else took over.
 *
 * @returns
 * - true when the title contains the name or one of its distinctive words
 * - false when nothing in the title points to the tool
 * @example
 * mentionsTool("Danfo.js Documentation", "Danfo.js"); // true
 * mentionsTool("Best online slots", "Danfo.js"); // false
 */
export function mentionsTool(title: string, name: string): boolean {
  const plain = (text: string) => text.toLowerCase().replace(/&amp;/g, "&").replace(/[^\p{L}\p{N}]/gu, "");
  const plainTitle = plain(title);
  if (plainTitle.includes(plain(name)) || plain(name).includes(plainTitle)) return true;
  const words = name.toLowerCase().replace(/\(.*?\)/g, "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !commonWords.has(word));
  return words.some((word) => plainTitle.includes(word));
}
