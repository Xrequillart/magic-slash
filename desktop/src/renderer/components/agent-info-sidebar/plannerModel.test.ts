import { describe, it, expect } from 'vitest'
import { plannerTickets, resolvePlannerStep, trackerOfKey, PLANNER_TOTAL, type PlannerModelInput } from './plannerModel'

const at = (input: Partial<PlannerModelInput>) =>
  resolvePlannerStep({ status: 'planning', specKnown: false, questionAnswerable: false, ...input })

describe('resolvePlannerStep', () => {
  it('counts seven steps, the last one reached on planned', () => {
    expect(PLANNER_TOTAL).toBe(7)
    const done = at({ status: 'planned' })
    expect(done).toMatchObject({ step: 'planned', index: 7, done: true, tone: 'success', approval: false })
  })

  it('follows the phase the skill announces', () => {
    expect(at({ phase: 'idea', state: 'working' })).toMatchObject({ step: 'idea', index: 1, tone: 'accent' })
    expect(at({ phase: 'explore', state: 'working' })).toMatchObject({ step: 'explore', index: 2 })
    expect(at({ phase: 'frame', state: 'working' })).toMatchObject({ step: 'frame', index: 3 })
    expect(at({ phase: 'split', state: 'working' })).toMatchObject({ step: 'split', index: 4 })
    expect(at({ phase: 'approve', state: 'working' })).toMatchObject({ step: 'approve', index: 5 })
    expect(at({ phase: 'create', state: 'working' })).toMatchObject({ step: 'create', index: 6 })
  })

  it('guesses from the spec path when no phase was sent (a skill from before the phases)', () => {
    expect(at({ state: 'working' }).step).toBe('idea')
    expect(at({ state: 'working', specKnown: true }).step).toBe('explore')
    // A coder phase is not a planner's: the guess stands.
    expect(at({ state: 'working', phase: 'code', specKnown: true }).step).toBe('explore')
  })

  it('hands the turn to the reader when the agent is not busy', () => {
    const framing = at({ phase: 'frame', state: 'waiting' })
    expect(framing).toMatchObject({ tone: 'warning', titleKey: 'agentInfo.planner.frame.waitingTitle', approval: false })
    const idle = at({ phase: 'explore', state: 'idle' })
    expect(idle).toMatchObject({ tone: 'warning', titleKey: 'agentInfo.planner.waitingTitle' })
  })

  it('answers the review only with a two-way question pending', () => {
    expect(at({ phase: 'approve', state: 'waiting', questionAnswerable: true }).approval).toBe(true)
    expect(at({ phase: 'approve', state: 'waiting', questionAnswerable: false })).toMatchObject({
      approval: false,
      bodyKey: 'agentInfo.planner.answerInChat',
    })
    // At rest, the question is no longer the pane's: no buttons.
    expect(at({ phase: 'approve', state: 'idle', questionAnswerable: true }).approval).toBe(false)
  })

  it('turns the card red on a terminal error, at the step it was at', () => {
    expect(at({ phase: 'split', state: 'error' })).toMatchObject({ step: 'split', tone: 'danger', approval: false })
  })
})

describe('trackerOfKey', () => {
  it('tells a GitHub issue from a Jira key', () => {
    expect(trackerOfKey('#412')).toBe('github')
    expect(trackerOfKey('PROJ-12')).toBe('jira')
  })
})

describe('plannerTickets', () => {
  const proposed = [
    { title: 'Epic', kind: 'epic' as const },
    { title: 'A', kind: 'story' as const },
    { title: 'B', kind: 'story' as const },
  ]

  it('lists nothing before the review, whatever was proposed', () => {
    expect(plannerTickets({ step: 'split', filed: [], proposed })).toBeUndefined()
  })

  it('lists the proposed tickets faded at the review', () => {
    const band = plannerTickets({ step: 'approve', filed: [], proposed })
    expect(band?.heading).toBe('toCreate')
    expect(band?.rows.every((row) => row.pending)).toBe(true)
    expect(band?.progress).toBeUndefined()
  })

  it('lights them up as they are filed', () => {
    const band = plannerTickets({ step: 'create', filed: [], proposed, created: 2 })
    expect(band?.heading).toBe('created')
    expect(band?.rows.map((row) => row.pending)).toEqual([false, false, true])
    expect(band?.progress).toEqual({ done: 2, total: 3 })
    // A count past the list is held to it.
    expect(plannerTickets({ step: 'create', filed: [], proposed, created: 9 })?.progress).toEqual({ done: 3, total: 3 })
  })

  it('shows the real tickets once filed', () => {
    const band = plannerTickets({ step: 'planned', filed: [{ key: 'MS-1', url: 'https://x', kind: 'epic' }], proposed })
    expect(band?.rows).toEqual([{ key: 'MS-1', url: 'https://x', title: 'MS-1', kind: 'epic', pending: false }])
  })
})
