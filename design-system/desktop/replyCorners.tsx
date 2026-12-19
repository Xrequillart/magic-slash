import { Children, createContext, Fragment, isValidElement, useContext, type ReactNode } from 'react'

/**
 * WHERE A SHAPE SITS IN CLAUDE'S RUN OF REPLIES, as a messaging app stacks a run of bubbles:
 * the corners that face a neighbour tighten, and the bottom-left one always does, the tail
 * pointing at the avatar at the foot of the run.
 *
 * - alone: the bottom-left corner only;
 * - first: both bottom corners;
 * - in the middle: all four;
 * - last: both top corners and the bottom-left one.
 *
 * A shape of the run takes a radius of at most half its height, never `rounded-full`: a 9999px
 * corner beside these 6px ones makes the browser scale every corner of the box down, and
 * the small ones vanish.
 *
 * Null outside a run (a diff card opened inside a pill, a sample): the shape keeps its own
 * corners.
 */
export interface ReplyPosition {
  /** Something of the run sits above. */
  above: boolean
  /** Something of the run sits below. */
  below: boolean
}

const ReplyPositionContext = createContext<ReplyPosition | null>(null)

/** The corner classes of a shape of the run, to put after its own `rounded-*`. */
export function useReplyCorners(): string {
  const position = useContext(ReplyPositionContext)
  if (!position) return ''
  return [
    'rounded-bl-md',
    position.above ? 'rounded-tl-md rounded-tr-md' : '',
    position.below ? 'rounded-br-md' : '',
  ].filter(Boolean).join(' ')
}

/**
 * Gives each child its place in the run, nested in the place of the run it is itself in
 * (the parts of one message are a run inside the larger one). `null`, `false` and
 * fragments are looked through, so only what draws counts.
 */
export function ReplyRun({ children }: { children: ReactNode }) {
  const outer = useContext(ReplyPositionContext)
  const items = flatten(children)
  return (
    <>
      {items.map((child, i) => (
        <ReplyPositionContext.Provider
          key={isValidElement(child) && child.key != null ? child.key : i}
          value={{ above: i > 0 || Boolean(outer?.above), below: i < items.length - 1 || Boolean(outer?.below) }}
        >
          {child}
        </ReplyPositionContext.Provider>
      ))}
    </>
  )
}

/** Out of a run: what is drawn inside a shape of it keeps its own corners. */
/**
 * WHAT A PILL OPENS ON: its cards hang under it, so the first has the pill above it and
 * each takes its place in the run the way the thread's bubbles do. Whether the last has
 * something below is the pill's own position, since what follows the pill follows them.
 */
export function ReplyRunUnder({ children }: { children: ReactNode }) {
  const outer = useContext(ReplyPositionContext)
  return (
    <ReplyPositionContext.Provider value={{ above: true, below: Boolean(outer?.below) }}>
      <ReplyRun>{children}</ReplyRun>
    </ReplyPositionContext.Provider>
  )
}

export function ReplyRunReset({ children }: { children: ReactNode }) {
  return <ReplyPositionContext.Provider value={null}>{children}</ReplyPositionContext.Provider>
}

function flatten(children: ReactNode): ReactNode[] {
  const out: ReactNode[] = []
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === 'boolean') return
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) out.push(...flatten(child.props.children))
    else out.push(child)
  })
  return out
}
