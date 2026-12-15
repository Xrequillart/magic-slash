import { describe, it, expect } from 'vitest'
import { ciFailure, primaryLock, resolveStage, type StageModelInput, type WorkflowStatus } from './stageModel'

const input = (status: WorkflowStatus, over: Partial<StageModelInput> = {}): StageModelInput => ({
  status,
  state: 'idle',
  uncommitted: 0,
  ciFailed: false,
  ...over,
})

describe('resolveStage', () => {
  it('reads an unknown runtime status as Prep instead of crashing', () => {
    const model = resolveStage(input('some future status' as unknown as WorkflowStatus))
    expect(model.stage).toBe('prep')
    expect(model.titleKey).toBe('agentInfo.stage.prep.title')
  })

  it('maps every status to its step and index', () => {
    const table: [WorkflowStatus, string, number | undefined][] = [
      ['', 'prep', 1],
      ['planning', 'plan', 2],
      ['planned', 'plan', 2],
      ['in progress', 'code', 3],
      ['committed', 'pr', 5],
      ['ready for PR', 'pr', 5],
      ['PR created', 'pr', 5],
      ['CI green', 'pr', 5],
      ['in review', 'review', 6],
      ['changes requested', 'review', 6],
      ['Review addressed', 'review', 6],
      ['PR merged', 'merged', 7],
      ['done', 'done', undefined],
    ]
    for (const [status, stage, index] of table) {
      const model = resolveStage(input(status))
      expect([status, model.stage, model.index]).toEqual([status, stage, index])
    }
  })

  it('offers a skill only where the boards do', () => {
    const skills = (status: WorkflowStatus, over?: Partial<StageModelInput>) => resolveStage(input(status, over)).action?.skill
    expect(skills('')).toBeUndefined()
    expect(skills('planned')).toBeUndefined()
    expect(skills('in progress', { uncommitted: 3 })).toBe('/magic:commit')
    expect(skills('committed')).toBe('/magic:pr')
    expect(skills('ready for PR')).toBe('/magic:pr')
    expect(skills('PR created')).toBeUndefined()
    expect(skills('PR created', { ciFailed: true })).toBeUndefined()
    expect(skills('CI green')).toBeUndefined()
    expect(skills('in review')).toBeUndefined()
    expect(skills('changes requested')).toBe('/magic:resolve')
    expect(skills('Review addressed')).toBeUndefined()
    expect(skills('PR merged')).toBe('/magic:done')
    expect(skills('done')).toBeUndefined()
  })

  it('keeps the button while the agent works, so the click queues the skill', () => {
    expect(resolveStage(input('committed', { state: 'working' })).action?.skill).toBe('/magic:pr')
  })

  describe('in progress', () => {
    it('is the code step, without a button, while the agent works', () => {
      const model = resolveStage(input('in progress', { state: 'working', uncommitted: 4 }))
      expect(model).toMatchObject({ stage: 'code', index: 3, tone: 'accent', eyebrowKey: 'agentInfo.stage.eyebrow.now' })
      expect(model.action).toBeUndefined()
    })

    it.each(['idle', 'completed', undefined] as const)(
      'is the commit step at rest (%s) with uncommitted changes',
      (state) => {
        const model = resolveStage(input('in progress', { state, uncommitted: 9 }))
        expect(model).toMatchObject({
          stage: 'commit',
          index: 4,
          eyebrowKey: 'agentInfo.stage.eyebrow.codeDone',
          action: { skill: '/magic:commit', labelKey: 'agentInfo.stage.action.commit' },
        })
      },
    )

    it.each([0, 5])('stays on the code step, waiting for an answer, on a prompt (%i uncommitted)', (uncommitted) => {
      const model = resolveStage(input('in progress', { state: 'waiting', uncommitted }))
      expect(model).toMatchObject({
        stage: 'code',
        index: 3,
        eyebrowKey: 'agentInfo.stage.eyebrow.waiting',
        titleKey: 'agentInfo.stage.code.idleTitle',
        bodyKey: 'agentInfo.stage.code.waitingBody',
      })
      expect(model.action).toBeUndefined()
      expect(model.promptAction).toBeUndefined()
    })

    it('stays on the code step at rest with nothing to commit', () => {
      const model = resolveStage(input('in progress', { state: 'completed' }))
      expect(model).toMatchObject({ stage: 'code', index: 3, titleKey: 'agentInfo.stage.code.idleTitle' })
      expect(model.action).toBeUndefined()
    })
  })

  it('reads plan approval in the warning tone', () => {
    expect(resolveStage(input('planned'))).toMatchObject({ tone: 'warning', eyebrowKey: 'agentInfo.stage.eyebrow.goAhead' })
  })

  it('turns the PR step red when CI fails, naming the check when known', () => {
    expect(resolveStage(input('PR created', { ciFailed: true }))).toMatchObject({
      tone: 'danger',
      titleKey: 'agentInfo.stage.pr.ciFailed',
    })
    expect(resolveStage(input('PR created', { ciFailed: true, failedCheck: 'Lint' }))).toMatchObject({
      tone: 'danger',
      titleKey: 'agentInfo.stage.pr.ciFailedOn',
    })
    expect(resolveStage(input('PR created')).tone).toBe('accent')
    expect(resolveStage(input('CI green')).tone).toBe('success')
  })

  it('offers to fix the CI, as a prompt rather than a skill, only when it is red', () => {
    expect(resolveStage(input('PR created', { ciFailed: true })).promptAction).toEqual({
      prompt: 'fixCi',
      labelKey: 'agentInfo.stage.action.fixCi',
    })
    expect(resolveStage(input('PR created')).promptAction).toBeUndefined()
    expect(resolveStage(input('CI green')).promptAction).toBeUndefined()
  })

  it('counts the review threads in the title when the watcher knows them', () => {
    expect(resolveStage(input('changes requested')).titleKey).toBe('agentInfo.stage.review.changesTitle')
    expect(resolveStage(input('changes requested', { unresolved: 1 })).titleKey).toBe('agentInfo.stage.review.changesCount.one')
    expect(resolveStage(input('changes requested', { unresolved: 3 })).titleKey).toBe('agentInfo.stage.review.changesCount.other')
    expect(resolveStage(input('changes requested')).tone).toBe('review')
  })

  it('wears the merged and done tones', () => {
    expect(resolveStage(input('PR merged')).tone).toBe('merged')
    expect(resolveStage(input('done'))).toMatchObject({ tone: 'success', eyebrowKey: 'agentInfo.stage.eyebrow.done' })
  })

  it('turns red on a terminal error but keeps the step', () => {
    const model = resolveStage(input('committed', { state: 'error' }))
    expect(model).toMatchObject({ stage: 'pr', index: 5, tone: 'danger', titleKey: 'agentInfo.stage.error.title' })
    expect(model.action?.skill).toBe('/magic:pr')
  })

  it('ignores a terminal error once done', () => {
    expect(resolveStage(input('done', { state: 'error' })).tone).toBe('success')
  })
})

describe('ciFailure', () => {
  it('is not red without a snapshot', () => {
    expect(ciFailure(undefined)).toEqual({ failed: false })
    expect(ciFailure({})).toEqual({ failed: false, check: undefined })
  })

  it('reads the summary and names the first failed check', () => {
    expect(
      ciFailure({
        prChecks: { total: 3, passed: 1, failed: 1, running: 1, skipped: 0 },
        prCheckList: [
          { name: 'Test', state: 'passed' },
          { name: 'Lint', state: 'failed' },
          { name: 'Build', state: 'running' },
        ],
      }),
    ).toEqual({ failed: true, check: 'Lint' })
  })

  it('falls back to the legacy name arrays', () => {
    expect(ciFailure({ prFailedChecks: ['Typecheck'] })).toEqual({ failed: true, check: 'Typecheck' })
    expect(ciFailure({ prRunningChecks: ['Typecheck'] })).toEqual({ failed: false, check: undefined })
  })
})

describe('primaryLock', () => {
  it('locks the primary button only while Claude Code waits on an answer', () => {
    expect(primaryLock('waiting')).toBe('agentInfo.stage.waitingLocked')
    for (const state of ['idle', 'working', 'completed', 'error', undefined] as const) {
      expect(primaryLock(state)).toBeUndefined()
    }
  })
})
