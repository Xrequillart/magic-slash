/**
 * PLACEHOLDER LINES FOR A TABLE STILL LOADING: the table's own grid, so each bar stands in
 * the column its value will land in, and a pulse that says the read is under way. Shared by
 * `PlanTable`, `RepositoryList` and `TaskTable`, which draw their real header above it: the
 * reader sees what the list will hold before it holds anything.
 *
 * `cells` is one entry per grid column: a width class for a bar (`w-24`, `w-3/4`), or `null`
 * for a column left empty. The rows vary their bars a little so the block does not read as
 * one repeated stripe.
 */
/** How much of its column each placeholder title takes, line after line. */
const TITLE_WIDTHS = [72, 54, 86, 61, 78, 48]

export function SkeletonRows({ grid, template, cells, count = 6 }: {
  grid: string
  /** The columns themselves, for a table whose caller chooses them (`DataTable`). */
  template?: string
  cells: (string | null)[]
  count?: number
}) {
  return (
    <>
      {Array.from({ length: count }, (_, row) => (
        <div
          key={row}
          aria-hidden
          className={`${grid} py-3.5 border-t border-line-subtle first:border-t-0 animate-pulse motion-reduce:animate-none`}
          style={{ animationDelay: `${row * 80}ms`, ...(template ? { gridTemplateColumns: template } : {}) }}
        >
          {cells.map((width, cell) => (
            <span key={cell} className="flex min-w-0">
              {width && (
                <span
                  className={`h-4 rounded-md bg-ink/10 ${width}`}
                  // A fractional width is a title's: it changes from line to line, as titles do.
                  style={width.includes('/') ? { width: `${TITLE_WIDTHS[row % TITLE_WIDTHS.length]}%` } : undefined}
                />
              )}
            </span>
          ))}
        </div>
      ))}
    </>
  )
}
