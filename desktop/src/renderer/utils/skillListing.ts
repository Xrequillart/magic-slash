/**
 * One skill as Claude Code lists it, from `skills:listingEntries`: the renderer's view of
 * `ListingEntry` in `main/skills-listing.ts`, limited to what the workflow tab reads.
 */
export interface ListingEntry {
  name: string
  /** `description` and `when_to_use` joined, as the listing appends them. */
  text: string
  /** The frontmatter's `description` alone, when it has one. */
  description?: string
  source: 'built-in' | 'custom' | 'repo' | 'plugin'
  mode: 'full' | 'name-only' | 'hidden'
  /** The repository or plugin it comes from, when there is one. */
  origin?: string
  /** What the skill says it can end on: a workflow step added on it starts with these. */
  outcomes?: string[]
}
