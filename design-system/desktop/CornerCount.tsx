/**
 * A count on the corner of a control, in the attention count's orange: how many things need
 * a look behind it. The parent is `relative`. Hidden from a screen reader, so the control's
 * own name has to say it (`withCount`).
 */
export function CornerCount({ count }: { count: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange px-1 text-[10px] font-medium tabular-nums leading-none text-on-brand"
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

/** The control's name with its count: "Status, things need your attention: 2". Alone at zero. */
export function withCount(title: string, badge?: { count: number; label: string }): string {
  return badge && badge.count > 0 ? `${title}, ${badge.label}: ${badge.count}` : title
}
