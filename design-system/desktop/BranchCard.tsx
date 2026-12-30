import { ButtonIcon } from './ButtonIcon'
import { Icon } from './Icon'
import { Check, Copy, GitBranch } from './icons'
import { Text } from './Text'

/**
 * Where the work is: the branch you are on, and the one it will go back to.
 *
 * ONE PLATE IN TWO COLOURS, the first ending in a triangle that points into the second,
 * and the triangle is the component. Either half on its own is a name on a plate —
 * something `Label` already does. What this draws is a RELATION: `main ▶ feat/loader`
 * says at a glance that there is a branch beneath this one and a merge ahead, which is
 * the question anybody looking at an agent's repository card is actually asking.
 *
 * THE BASE IS OPTIONAL AND SO IS THE TRIANGLE WITH IT. A branch with no parent worth
 * naming is one plain plate — and
 * "no parent worth naming" includes being ON the base branch, where `main → main`
 * would spend a whole row saying the same word twice. Which of those the caller is
 * in is the caller's question; this one only draws what it is handed.
 *
 * GREEN IS THE CURRENT BRANCH, its plate with or without a base, and grey is the base.
 * That is not decoration. The
 * repository card spends green on where you are and red on deletions; a reader
 * scanning four of these cards down a sidebar picks their branch out by colour
 * before reading a single name.
 *
 * THE NAMES TRUNCATE, both of them. A branch name is as long as whoever typed it,
 * and the sidebar it lives in is 288px at its narrowest — so the chip gives way and
 * the `title` carries the whole thing. It is the one place here where a truncated
 * value is the right answer: unlike a ticket id, half a branch name still says which
 * branch it is.
 */

export interface BranchCardProps {
  /** The branch the work is on. Shown in green, because it is where you are. */
  branch: string
  /**
   * The branch this one goes back to. Omit it when there is none, or when it is the
   * same branch — see the note above on why `main → main` is not a row worth drawing.
   */
  base?: string
  /**
   * The copy control, or nothing at all.
   *
   * AN OBJECT AND NOT THREE PROPS, for the reason `Label`'s `avatar` is one: the
   * handler and the name it needs cannot be given separately without letting a
   * caller supply half of them. An icon-only control with no name is a control only
   * its author can use — `ButtonIcon` will not let you skip it, and neither will this.
   *
   * Absent, there is no button and the name simply fills the chip.
   */
  copy?: {
    /** The tooltip and the accessible name, translated. */
    label: string
    /** Whether the name is ON the clipboard right now — the tick instead of the mark. */
    copied?: boolean
    onCopy: () => void
  }
  /**
   * The size of both names: `xs` (12px) in a toolbar or a list, `sm` (14px) where the branch
   * is a line of its own. The plate is 32px tall either way.
   */
  size?: 'xs' | 'sm'
  /** Margins and width. Not the grounds, the radius or either colour. */
  className?: string
}

/** The triangle, 10px deep (`-ml-2.5` is the same 10px): out of the base, into the current. */
const POINT = 'polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)'
const NOTCH = 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 10px 50%)'

export function BranchCard({ branch, base, copy, size = 'xs', className = '' }: BranchCardProps) {
  // `rounded-xl` and 32px: `ButtonIcon`'s rung, because the toolbar sets this beside those
  // buttons. The two grounds are overlays, so each half is CUT to its side of the triangle
  // rather than laid over the other: two translucent tints on top of each other make a third.
  const half = 'flex items-center gap-1.5 py-1.5'

  return (
    <div className={`flex items-stretch min-h-8 rounded-xl overflow-hidden ${className}`.trim()}>
      {base && (
        // Whole while there is room, up to just under half; then it gives way before the current
        // branch does, down to that one's 90px: the branch you are on is the one worth reading.
        <div
          className={`${half} min-w-0 max-w-[45%] pl-2 pr-4 bg-ink/10 text-text-secondary`}
          style={{ clipPath: POINT }}
        >
          <Icon glyph={GitBranch} tone="inherit" className="flex-shrink-0" />
          <Text size={size} tone="inherit" className="truncate" title={base}>
            {base}
          </Text>
        </div>
      )}

      <div
        className={`${half} flex-1 pr-2 text-green bg-green/10 ${base ? '-ml-2.5 min-w-[90px] pl-[18px]' : 'min-w-0 pl-2'}`}
        style={base ? { clipPath: NOTCH } : undefined}
      >
        <Icon glyph={GitBranch} tone="inherit" className="flex-shrink-0" />
        <Text size={size} tone="inherit" className="truncate" title={branch}>
          {branch}
        </Text>
        {copy && (
          // `ghost` and `xs`: a plate inside a plate would be a permanent square in a
          // chip that is already one, and the 24px rung would be 24 of this row's 32.
          // Both are `ButtonIcon`'s own answers to being nested — see its notes.
          //
          // GREEN, THE MARK AND THE TICK ALIKE: it is the current branch's ink, on the
          // current branch's plate. A TONE and not a class in `className`: two colour
          // classes on one element are settled by the order Tailwind emitted them in,
          // which is how the tick once came out grey. `ButtonIcon` carries exactly one.
          <ButtonIcon
            icon={copy.copied ? Check : Copy}
            title={copy.label}
            onClick={copy.onCopy}
            tone="success"
            size="xs"
            className="ml-auto"
          />
        )}
      </div>
    </div>
  )
}
