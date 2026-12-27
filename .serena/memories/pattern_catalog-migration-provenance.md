## Pattern: Reconcile every bookmark in a static catalog migration

**Context**: A curated source may contain repeated projects, stale URLs, and separate bookmarks for the same resource.

**Solution**: Keep the original URL and each occurrence in a read-only migration inventory. Map every occurrence to a canonical entry and assert full reconciliation in CI. Store the current curated description and official destination in the canonical catalog. Verify that a replacement URL belongs to the intended project even when the original fetch returns HTTP 200. Record the reason and checked destination separately. Keep unavailable and unconfirmed references distinct.

**Example**: The React Libraries launch accounted for 612 Notion occurrences and 577 distinct source URLs, resulting in 561 migrated entries plus one approved starter. Cal-Heatmap and React Chrono moved to their official repositories after their saved domains redirected to unrelated content.

**When to Use**: Importing a large catalog or correcting primary links while preserving editorial provenance.