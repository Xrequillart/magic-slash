import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  answerHeld,
  holdAsk,
  isHeld,
  releaseHeld,
  buildPreview,
  clearAllPendingQuestions,
  clearPendingQuestion,
  getPendingQuestion,
  holdsTheTurn,
  ingestQuestionPayload,
  noteTerminalInput,
  setFromAskQuestion,
  setFromNotification,
} from './pending-questions'

const askPayload = (questions: unknown) =>
  JSON.stringify({
    hook_event_name: 'PreToolUse',
    tool_name: 'AskUserQuestion',
    tool_input: { questions },
  })

const ONE_QUESTION = [
  {
    question: 'Which database should the API use?',
    header: 'Database',
    options: [
      { label: 'Postgres', description: 'Managed on RDS' },
      { label: 'SQLite', description: 'Local only' },
    ],
  },
]

beforeEach(() => {
  clearAllPendingQuestions()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('setFromAskQuestion', () => {
  it('extracts the prompt and its options', () => {
    const question = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    expect(question).not.toBeNull()
    expect(question!.kind).toBe('ask')
    expect(question!.prompt).toBe('Which database should the API use?')
    expect(question!.options).toEqual([
      { label: 'Postgres', description: 'Managed on RDS' },
      { label: 'SQLite', description: 'Local only' },
    ])
    expect(question!.unsupported).toBeUndefined()
  })

  it('keeps the preview an option carries', () => {
    const question = setFromAskQuestion('term-1', {
      tool_input: { questions: [{ question: 'Apply?', options: [{ label: 'Yes', preview: '**Title**\n\nBody' }, { label: 'No' }] }] },
    })
    expect(question!.options).toEqual([{ label: 'Yes', preview: '**Title**\n\nBody' }, { label: 'No' }])
  })

  it('falls back to the header when the question text is missing', () => {
    const question = setFromAskQuestion('term-1', {
      tool_input: { questions: [{ header: 'Database', options: [{ label: 'Postgres' }] }] },
    })
    expect(question!.prompt).toBe('Database')
  })

  it('marks a multi-question call unsupported instead of dropping it', () => {
    const multi = setFromAskQuestion('term-1', {
      tool_input: { questions: [...ONE_QUESTION, { question: 'And the cache?', options: [{ label: 'Redis' }] }] },
    })
    expect(multi!.unsupported).toBe(true)
    expect(multi!.prompt).toBe('Which database should the API use?')
  })

  it('flags a multiSelect question as answerable, with its boxes to tick', () => {
    const multiSelect = setFromAskQuestion('term-2', {
      tool_input: { questions: [{ ...ONE_QUESTION[0], multiSelect: true }] },
    })
    expect(multiSelect!.multiSelect).toBe(true)
    expect(multiSelect!.unsupported).toBeUndefined()
    expect(multiSelect!.options).toHaveLength(2)
  })

  it('leaves multiSelect off a single-answer question rather than setting it false', () => {
    // The panel branches on its presence, and an absent flag is what keeps the
    // one-click rows on every question that came before this feature.
    const single = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    expect(single!.multiSelect).toBeUndefined()
  })

  it('still refuses a multiSelect call that carries several questions', () => {
    const both = setFromAskQuestion('term-1', {
      tool_input: {
        questions: [
          { ...ONE_QUESTION[0], multiSelect: true },
          { question: 'And the cache?', options: [{ label: 'Redis' }] },
        ],
      },
    })
    expect(both!.multiSelect).toBe(true)
    expect(both!.unsupported).toBe(true)
  })

  it('marks a question with no readable option unsupported', () => {
    const question = setFromAskQuestion('term-1', {
      tool_input: { questions: [{ question: 'Free text?', options: [{ description: 'no label' }] }] },
    })
    expect(question!.options).toEqual([])
    expect(question!.unsupported).toBe(true)
  })

  it('returns null for a payload with no question at all', () => {
    expect(setFromAskQuestion('term-1', { tool_input: { questions: [] } })).toBeNull()
    expect(setFromAskQuestion('term-1', { tool_input: {} })).toBeNull()
    expect(setFromAskQuestion('term-1', {})).toBeNull()
    expect(getPendingQuestion('term-1')).toBeUndefined()
  })
})

describe('setFromNotification', () => {
  it('stores a permission prompt with its preview, denial enabled', () => {
    const question = setFromNotification(
      'term-1',
      { message: 'Claude needs your permission to use Bash' },
      () => 'rm -rf build/',
    )
    expect(question!.kind).toBe('permission')
    expect(question!.prompt).toBe('Claude needs your permission to use Bash')
    expect(question!.preview).toBe('rm -rf build/')
    // The panel renders its own Allow / Deny for these.
    expect(question!.options).toEqual([])
    // Recognised as a permission request, so it may be answered from the panel.
    expect(question!.unsupported).toBeUndefined()
  })

  it('ignores the idle nudge, which is not a question', () => {
    expect(setFromNotification('term-1', { message: 'Claude is waiting for your input' })).toBeNull()
    expect(getPendingQuestion('term-1')).toBeUndefined()
  })

  it('shows an unrecognised notification but marks it unsupported, so nothing is written', () => {
    // Neither the idle nudge nor anything we can read as a permission request. Losing
    // it would cost the feature; offering an Allow button would send a bare Enter into
    // a terminal that may not be showing a prompt. It is shown, not driven.
    const question = setFromNotification('term-1', { message: 'Some future wording' }, () => 'tail')
    expect(question!.kind).toBe('permission')
    expect(question!.unsupported).toBe(true)
    expect(question!.preview).toBe('tail')
  })

  it('recognises a permission request whatever the surrounding wording', () => {
    for (const message of [
      'Claude needs your permission to use Bash',
      'Approve this edit?',
      'Allow Claude to run the command?',
      "Autoriser l'accès au fichier ?",
    ]) {
      expect(setFromNotification('term-1', { message })!.unsupported).toBeUndefined()
    }
  })

  it('returns null when there is no message', () => {
    expect(setFromNotification('term-1', {})).toBeNull()
    expect(setFromNotification('term-1', { message: '   ' })).toBeNull()
  })

  it('never replaces a pending ask, whatever the wording', () => {
    // The regression: Claude Code announces an AskUserQuestion with a permission
    // notification of its own, which used to overwrite the question and its options
    // with a bare Allow / Deny.
    const ask = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    const notification = setFromNotification(
      'term-1',
      { message: 'Claude needs your permission to use AskUserQuestion' },
      () => 'tail',
    )
    expect(notification).toBeNull()
    expect(getPendingQuestion('term-1')).toEqual(ask)
  })

  it('does not read the terminal buffer for a notification it drops', () => {
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    const bufferProvider = vi.fn(() => 'tail')
    setFromNotification('term-1', { message: 'Claude needs your permission to use Bash' }, bufferProvider)
    expect(bufferProvider).not.toHaveBeenCalled()
  })

  it('takes the slot back once the ask is gone', () => {
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    clearPendingQuestion('term-1')
    const question = setFromNotification('term-1', { message: 'Claude needs your permission to use Bash' })
    expect(question!.kind).toBe('permission')
  })

  it('takes the slot back once the ask has expired', () => {
    vi.useFakeTimers()
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    vi.advanceTimersByTime(31 * 60 * 1000)
    const question = setFromNotification('term-1', { message: 'Claude needs your permission to use Bash' })
    expect(question!.kind).toBe('permission')
  })

  it("leaves another agent's permission prompt alone", () => {
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    const question = setFromNotification('term-2', { message: 'Claude needs your permission to use Bash' })
    expect(question!.kind).toBe('permission')
    expect(getPendingQuestion('term-1')!.kind).toBe('ask')
  })
})

describe('noteTerminalInput', () => {
  const permission = () =>
    setFromNotification('term-1', { message: 'Claude needs your permission to use Bash' }, () => 'rm -rf build/')

  it('keeps the question intact when the terminal only reported a focus change', () => {
    // THE REGRESSION THIS FEATURE EXISTS FOR: Claude Code turns focus reporting on, so
    // clicking the menu bar icon blurs the main window and xterm sends `\x1b[O` down
    // the very channel keystrokes use. The question has to survive it, buttons and all
    // — the click that produced it is the click that opens the panel.
    const ask = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    for (const report of ['\x1b[O', '\x1b[I']) {
      noteTerminalInput('term-1', report)
      expect(getPendingQuestion('term-1')).toEqual(ask)
    }
  })

  it('keeps a permission prompt through a focus change too', () => {
    const question = permission()
    noteTerminalInput('term-1', '\x1b[O')
    expect(getPendingQuestion('term-1')).toEqual(question)
  })

  it('ignores the other reports a terminal sends on its own', () => {
    const ask = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    for (const report of [
      '\x1b[24;80R',      // cursor position, answering the agent's own query
      '\x1b[?1;2c',       // device attributes
      '\x1b[>0;276;0c',   // secondary device attributes
      '\x1b[<0;12;5M',    // a mouse press, on any build that enables tracking
      '\x1b[200~\x1b[201~', // a paste with nothing in it
      '',
    ]) {
      noteTerminalInput('term-1', report)
      expect(getPendingQuestion('term-1')).toEqual(ask)
    }
  })

  it('keeps an ask but drops its buttons once the user has typed', () => {
    // A real keystroke moves the TUI's own highlight, and the panel answers by
    // position — so the options can no longer be aimed. The question still shows: it
    // has not been answered, and `unsupported` is exactly "answer this one in the app".
    const ask = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    noteTerminalInput('term-1', '\x1b[B')

    const after = getPendingQuestion('term-1')!
    expect(after.unsupported).toBe(true)
    expect(after.prompt).toBe(ask!.prompt)
    expect(after.options).toEqual(ask!.options)
    // Same question, so the same token: a panel click must read as "cannot drive
    // this", never as an answer aimed at some other question.
    expect(after.token).toBe(ask!.token)
  })

  it('treats the content of a paste as typing, markers aside', () => {
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    noteTerminalInput('term-1', '\x1b[200~Postgres\x1b[201~')
    expect(getPendingQuestion('term-1')!.unsupported).toBe(true)
  })

  it('drops a permission prompt once the user has typed, since nothing else would', () => {
    // Its clear hooks are the end of the turn and AskUserQuestion's PostToolUse:
    // neither fires when a permission is allowed in the app, so the card would sit in
    // the panel for as long as the agent then works.
    permission()
    noteTerminalInput('term-1', '\r')
    expect(getPendingQuestion('term-1')).toBeUndefined()
  })

  it('leaves the other agents alone', () => {
    const ask = setFromAskQuestion('term-2', JSON.parse(askPayload(ONE_QUESTION)))
    noteTerminalInput('term-1', 'y')
    expect(getPendingQuestion('term-2')).toEqual(ask)
  })

  it('is a no-op when the agent has no pending question', () => {
    noteTerminalInput('term-1', 'y')
    expect(getPendingQuestion('term-1')).toBeUndefined()
  })
})

describe('ingestQuestionPayload', () => {
  it('routes PreToolUse to the AskUserQuestion parser', () => {
    const question = ingestQuestionPayload('term-1', askPayload(ONE_QUESTION))
    expect(question!.kind).toBe('ask')
    expect(getPendingQuestion('term-1')).toEqual(question)
  })

  it('routes Notification to the permission parser and only then reads the buffer', () => {
    const bufferProvider = vi.fn(() => 'npm run deploy')
    const question = ingestQuestionPayload(
      'term-1',
      JSON.stringify({ hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' }),
      bufferProvider,
    )
    expect(question!.preview).toBe('npm run deploy')
    expect(bufferProvider).toHaveBeenCalledTimes(1)
  })

  // The buffer runs to ~100KB and this hook is on the critical path of a blocked
  // agent, so the idle nudge — the most frequent Notification of all — must not pay
  // for a preview that is thrown away.
  it('never touches the buffer for a notification it discards', () => {
    const bufferProvider = vi.fn(() => 'npm run deploy')
    expect(
      ingestQuestionPayload(
        'term-1',
        JSON.stringify({ hook_event_name: 'Notification', message: 'Claude is waiting for your input' }),
        bufferProvider,
      ),
    ).toBeNull()
    expect(bufferProvider).not.toHaveBeenCalled()
  })

  it('swallows an unparseable body without storing anything', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(ingestQuestionPayload('term-1', 'not json')).toBeNull()
    expect(getPendingQuestion('term-1')).toBeUndefined()
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('ignores an event it does not handle', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(ingestQuestionPayload('term-1', JSON.stringify({ hook_event_name: 'Stop' }))).toBeNull()
    expect(getPendingQuestion('term-1')).toBeUndefined()
    spy.mockRestore()
  })
})

describe('the store itself', () => {
  it('mints a distinct token per question', () => {
    const first = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))!
    const second = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))!
    expect(second.token).not.toBe(first.token)
  })

  // The one exception is a notification landing on a pending ask, which is dropped
  // rather than stored — see setFromNotification.
  it('keeps one question per agent, the newest winning', () => {
    setFromNotification('term-1', { message: 'Claude needs your permission to use Bash' })
    const second = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))!
    expect(getPendingQuestion('term-1')).toEqual(second)
  })

  it('keeps agents independent', () => {
    const one = setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))!
    setFromAskQuestion('term-2', JSON.parse(askPayload(ONE_QUESTION)))
    clearPendingQuestion('term-2')
    expect(getPendingQuestion('term-1')).toEqual(one)
    expect(getPendingQuestion('term-2')).toBeUndefined()
  })

  it('expires a question after 30 minutes, on read', () => {
    vi.useFakeTimers()
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    vi.advanceTimersByTime(29 * 60 * 1000)
    expect(getPendingQuestion('term-1')).toBeDefined()
    vi.advanceTimersByTime(2 * 60 * 1000)
    expect(getPendingQuestion('term-1')).toBeUndefined()
  })

  it('clearAll empties every agent (app shutdown)', () => {
    setFromAskQuestion('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    setFromAskQuestion('term-2', JSON.parse(askPayload(ONE_QUESTION)))
    clearAllPendingQuestions()
    expect(getPendingQuestion('term-1')).toBeUndefined()
    expect(getPendingQuestion('term-2')).toBeUndefined()
  })
})

describe('buildPreview', () => {
  it('strips ANSI, trims trailing blank lines and keeps the last 15', () => {
    const buffer = `\x1b[2J\x1b[H${Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n')}\n\n\n`
    const preview = buildPreview(buffer)!
    const lines = preview.split('\n')
    expect(lines).toHaveLength(15)
    expect(lines[0]).toBe('line 6')
    expect(lines[14]).toBe('line 20')
    expect(preview).not.toContain('\x1b')
  })

  it('returns undefined for nothing worth showing', () => {
    expect(buildPreview(null)).toBeUndefined()
    expect(buildPreview('')).toBeUndefined()
    expect(buildPreview('\n\n  \n')).toBeUndefined()
  })

  it('keeps only the last frame of a line repainted with bare \\r', () => {
    const buffer = 'esc to interrupt (1s)\resc to interrupt (2s · ↓25 tokens)'
    expect(buildPreview(buffer)).toBe('esc to interrupt (2s · ↓25 tokens)')
  })

  it('does not leak a sequence cut in half by the scan window', () => {
    // A single line wider than the window, so there is no leading line to drop:
    // the cut has to land on the ESC or the fragment shows up next to the content.
    const buffer = `${'x'.repeat(20000)}\x1b[3;1H\x1b[?25lBash(sw_vers)`
    expect(buildPreview(buffer)).toBe('Bash(sw_vers)')
  })

  it('shows a permission prompt as the terminal draws it', () => {
    const buffer =
      '\x1b[?25l\x1b]0;⣿ Test askquestion avec toolbar\x07' +
      '\x1b[1mBash\x1b[0m(sw_vers)\n  Print macOS version info\n\x1b[?25h'
    expect(buildPreview(buffer)).toBe('Bash(sw_vers)\n  Print macOS version info')
  })
})

describe('setPendingQuestionListener', () => {
  it('hears a question arrive and leave', async () => {
    const { setPendingQuestionListener, setFromAskQuestion, clearPendingQuestion } = await import('./pending-questions')
    const heard: Array<string | undefined> = []
    setPendingQuestionListener((_id, q) => heard.push(q?.prompt))
    setFromAskQuestion('listen-1', { tool_input: { questions: [{ question: 'Which?', options: [{ label: 'A' }] }] } })
    clearPendingQuestion('listen-1')
    clearPendingQuestion('listen-1') // nothing left: not heard again
    setPendingQuestionListener(null)
    expect(heard).toEqual(['Which?', undefined])
  })

  it('hears a question expire, once, so no card keeps buttons that answer nothing', async () => {
    vi.useFakeTimers()
    const { setPendingQuestionListener, setFromAskQuestion, getPendingQuestion: read } = await import('./pending-questions')
    const heard: Array<string | undefined> = []
    setPendingQuestionListener((_id, q) => heard.push(q?.prompt))
    setFromAskQuestion('listen-2', { tool_input: { questions: [{ question: 'Which?', options: [{ label: 'A' }] }] } })
    vi.advanceTimersByTime(31 * 60 * 1000)
    read('listen-2')
    read('listen-2')
    setPendingQuestionListener(null)
    vi.useRealTimers()
    expect(heard).toEqual(['Which?', undefined])
  })
})

/**
 * The chat's way past the keystrokes: the AskUserQuestion hook held open, answered
 * through its own output. Verified against Claude Code 2.1.288: `permissionDecision:
 * allow` with the tool input and its `answers` is taken as the user's answer, and an
 * empty output shows the TUI's own dialog.
 */
describe('holding an ask', () => {
  const TWO = {
    tool_input: {
      questions: [
        { question: 'Which fruit?', options: [{ label: 'Apple' }, { label: 'Cherry' }] },
        { question: 'Which colours?', multiSelect: true, options: [{ label: 'Red' }, { label: 'Blue' }] },
      ],
    },
  }

  it('stores every question, answerable as held', () => {
    const { question } = holdAsk('term-1', TWO)
    expect(question!.held).toBe(true)
    expect(question!.unsupported).toBeUndefined()
    expect(question!.questions!.map((q) => q.prompt)).toEqual(['Which fruit?', 'Which colours?'])
    expect(question!.questions![1].multiSelect).toBe(true)
    expect(isHeld('term-1')).toBe(true)
  })

  it('answers through the hook, under each question\'s own text', async () => {
    const { question, reply } = holdAsk('term-1', TWO)
    expect(answerHeld('term-1', question!.token, ['Cherry', 'Red, Blue'])).toBe(true)
    const output = JSON.parse((await reply)!)
    expect(output.hookSpecificOutput.permissionDecision).toBe('allow')
    expect(output.hookSpecificOutput.updatedInput.questions).toEqual(TWO.tool_input.questions)
    expect(output.hookSpecificOutput.updatedInput.answers).toEqual({ 'Which fruit?': 'Cherry', 'Which colours?': 'Red, Blue' })
    expect(isHeld('term-1')).toBe(false)
  })

  it('refuses answers that do not fit, or a stale token', () => {
    const { question } = holdAsk('term-1', TWO)
    expect(answerHeld('term-1', question!.token, ['Cherry'])).toBe(false)
    expect(answerHeld('term-1', question!.token, ['Cherry', '  '])).toBe(false)
    expect(answerHeld('term-1', 'stale', ['Cherry', 'Red'])).toBe(false)
    expect(isHeld('term-1')).toBe(true)
  })

  it('releases to the terminal: no output, and what keystrokes cannot drive is unsupported again', async () => {
    const { reply } = holdAsk('term-1', TWO)
    releaseHeld('term-1')
    expect(await reply).toBeNull()
    const question = getPendingQuestion('term-1')!
    expect(question.held).toBeUndefined()
    expect(question.unsupported).toBe(true)
  })

  it('releases whatever ends the question: a clear, or a newer one', async () => {
    const first = holdAsk('term-1', TWO)
    clearPendingQuestion('term-1')
    expect(await first.reply).toBeNull()
    const second = holdAsk('term-1', TWO)
    setFromAskQuestion('term-1', TWO)
    expect(await second.reply).toBeNull()
  })

  it('does not hold a question with no text of its own to file the answer under', async () => {
    const { question, reply } = holdAsk('term-1', { tool_input: { questions: [{ header: 'Fruit', options: [{ label: 'Apple' }] }] } })
    expect(question!.held).toBeUndefined()
    expect(await reply).toBeNull()
  })
})

describe('holdsTheTurn', () => {
  it('holds while an asked question waits, and lets go once it is cleared', () => {
    expect(holdsTheTurn('term-1')).toBe(false)
    holdAsk('term-1', JSON.parse(askPayload(ONE_QUESTION)))
    expect(holdsTheTurn('term-1')).toBe(true)
    expect(holdsTheTurn('term-2')).toBe(false)
    clearPendingQuestion('term-1')
    expect(holdsTheTurn('term-1')).toBe(false)
  })

  it('does not hold on a permission prompt, whose granted tool reports the work', () => {
    setFromNotification('term-1', { message: 'Claude needs your permission to use Bash' })
    expect(holdsTheTurn('term-1')).toBe(false)
  })
})
