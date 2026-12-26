import { describe, expect, it } from 'vitest'
import { scrollMoves } from './scrollMoves'

/** The suite has no DOM: a node that knows what it holds is all the rule reads. */
const node = (...held: unknown[]) => ({ contains: (other: unknown) => held.includes(other) }) as unknown as Node
const scroll = (target: unknown) => ({ target }) as Event

describe('scrollMoves', () => {
  const trigger = node()

  it('is true for a scroll of what holds the trigger, and of the window', () => {
    expect(scrollMoves(scroll(node(trigger)), trigger)).toBe(true)
    expect(scrollMoves(scroll({}), trigger)).toBe(true)
  })

  it('is false for a scroll elsewhere: the chat, a terminal, the panel itself', () => {
    expect(scrollMoves(scroll(node()), trigger)).toBe(false)
    expect(scrollMoves(scroll(node()), null)).toBe(false)
  })
})
