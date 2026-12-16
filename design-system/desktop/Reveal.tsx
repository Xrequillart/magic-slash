import type { ReactNode } from 'react'

/**
 * A fold that slides open to its content's own height, and shut again.
 *
 * The track goes from 0fr to 1fr, so nothing is measured. The content stays mounted, hence
 * `inert` while it is shut: nothing in it can be reached with the keyboard.
 *
 * A CONTAINER, so it takes `children`, as `Card` does.
 */
export interface RevealProps {
  open: boolean
  children: ReactNode
}

/** Spread rather than written: React 18 does not type `inert`. */
const SHUT = { inert: '' } as object

export function Reveal({ open, children }: RevealProps) {
  return (
    <div
      aria-hidden={!open}
      {...(open ? {} : SHUT)}
      className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
        open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div
        className={`min-h-0 overflow-hidden transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {children}
      </div>
    </div>
  )
}
