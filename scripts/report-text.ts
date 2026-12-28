import { createHash } from "node:crypto";

/**
 * Shortens a text from another site, so the repository can remember that a person read it without storing it.
 *
 * The weekly checks use it to report only new texts.
 *
 * @example fingerprint("Setup").length; // 12
 */
export const fingerprint = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12);

/**
 * Writes a text from another site as code, so that Markdown and mentions in it have no effect in the weekly issue.
 * Control characters drop out, because a terminal would obey them.
 *
 * @example quote("Use `next` instead"); // "`Use 'next' instead`"
 */
export const quote = (text: string) => `\`${text.replaceAll("`", "'").replace(/\s+/g, " ").replace(/\p{C}/gu, "").slice(0, 200)}\``;
