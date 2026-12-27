import type { categories } from "./categories.ts";

export type CategoryId = (typeof categories)[number]["id"];

export interface Library {
  id: string;
  name: string;
  monogram: string;
  category: CategoryId;
  kind: string;
  description: string;
  goodFor: string;
  decision?: {
    focus: string;
    runtime: string;
    avoidWhen: string;
    tags: string[];
    pricing: "Open source" | "Free" | "Free + paid" | "Unknown";
    criteria?: Record<string, string>;
  };
  caveat?: string;
  implementation?: string;
  official: string;
  /** Related terms that help a search, such as "e2e" for a browser test tool. */
  keywords: string[];
  /** Former names and other names of this tool. An exact search for one opens the entry. */
  aliases?: string[];
  /** Original URL numbers in the immutable migration inventory. */
  sourceIds: number[];
  references: string[];
  sourceStatus: "available" | "unavailable" | "unconfirmed";
}
