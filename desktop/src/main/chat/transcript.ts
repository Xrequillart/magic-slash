import type { ChatBackgroundAgent, ChatDiff, ChatEntry, ChatQueuedPrompt, LaunchMode } from '../../types'
import { stripAnsi } from '../../strip-ansi'

/**
 * Turns a Claude Code transcript (the session's JSONL) into the chat view's entries.
 *
 * WHY THE TRANSCRIPT AND NOT THE PTY
 * ---------------------------------------------------------------------------
 * The chat view is a second way of looking at the SAME `claude` process the terminal
 * shows, so the connection, the hooks and the permissions are untouched. The PTY
 * stream is a screen, redrawn in place, with nothing in it that says where a message
 * starts; the transcript is the conversation itself, appended one JSON object per
 * line. Claude Code writes it whatever is watching.
 *
 * Fed line by line (see transcript-watcher.ts, which tails the file), so the state is
 * a class: a tool result lands lines after its call and has to find it.
 *
 * What is dropped: every line that is not a `user` or `assistant` message (titles,
 * snapshots, attachments, mode changes), meta and sidechain messages (injected
 * context, subagents), thinking blocks, and the system reminders Claude Code wraps
 * around a prompt. The format is Claude Code's, not ours, so every read is defensive:
 * a line it does not understand is skipped, never thrown on.
 *
 * THE QUEUE. A prompt typed while the agent works is held by Claude Code, and each move
 * of that queue is a `queue-operation` line: `enqueue` with the text, `dequeue` when the
 * turn ends and the head goes in as the next prompt, `remove` with the text when it is
 * taken mid-turn (it then lands as a `queued_command` attachment) or pulled back to the
 * input box. Replayed in order, they leave what is still waiting. What Claude Code queues
 * for itself (task notifications, subagent hand-backs) comes wrapped in a tag and is not
 * shown: it is not the user's.
 *
 * THE BACKGROUND AGENTS. An Agent call with `run_in_background` returns at once, its
 * result saying `async_launched`; the subagent goes on, out of the conversation, until a
 * `<task-notification>` naming the call says it ended. Between the two it is running,
 * which nothing else in the transcript shows. Unless the process that launched it is
 * gone: a subagent lives inside its `claude`, and dies with it without a notification
 * (see `liveBackground`).
 */

/** Long tool outputs are clipped: the chat shows a glimpse, the terminal has the rest. */
const MAX_OUTPUT = 4000
/** A diff card past this many lines is cut, and says so. */
const MAX_DIFF_LINES = 400

/**
 * What Claude Code writes, as a user line, when Escape stops a turn ("…by user", or
 * "…by user for tool use" when a tool was running). Its, not the user's.
 */
const INTERRUPTED = /^\[Request interrupted by user[^\]]*\]$/
/**
 * CLAUDE CODE'S SIGN-IN RAN OUT. It writes the failure as an assistant line flagged
 * `isApiErrorMessage` ("Login expired · Please run /login", "Session expired. Please run
 * /login to sign in again.", "OAuth refresh token is no longer valid; run /login…"). Read
 * as a reply it left the chat with no way out but the terminal.
 */
export const SIGN_IN_EXPIRED = /\brun \/login\b|login expired|session expired|sign in again/i

type Block = { type?: string; text?: string; name?: string; id?: string; input?: Record<string, unknown>; tool_use_id?: string; content?: unknown; is_error?: boolean }

const PERMISSION_MODES: Record<string, LaunchMode> = {
  plan: 'plan', default: 'default', manual: 'default', acceptEdits: 'acceptEdits', auto: 'auto', bypassPermissions: 'bypassPermissions',
}

/** The mode a transcript names, `manual` being the other name of `default`. One the app has no word for is none. */
function permissionModeOf(raw: unknown): LaunchMode | undefined {
  return typeof raw === 'string' && Object.hasOwn(PERMISSION_MODES, raw) ? PERMISSION_MODES[raw] : undefined
}

export class ChatTranscript {
  readonly entries: ChatEntry[] = []
  /**
   * When the turn the transcript ends on was interrupted (epoch ms), or null when it
   * ends on anything else. An interrupt fires no Stop hook, so this line is the only
   * trace of it: see `settleInterruptedTurn` in terminal-manager.ts.
   */
  interruptedAt: number | null = null
  /**
   * The prompt the transcript ends on while nothing has come back for it yet, or null.
   * Escape at that point leaves no line at all: Claude Code takes the prompt back into
   * its input box, as if it had never been sent. See `dropUnanswered`.
   */
  unanswered: { ids: string[]; text: string } | null = null
  /** The prompts still waiting, oldest first. Replaced on every change, never mutated. */
  queue: ChatQueuedPrompt[] = []
  /** The background agents still running, oldest first. Replaced on every change, never mutated. */
  background: ChatBackgroundAgent[] = []
  /**
   * The session's permission mode. Claude Code writes it down at each prompt, so a change
   * made between two (Shift+Tab) is read with the next one.
   */
  permissionMode: LaunchMode | undefined
  private readonly tools = new Map<string, Extract<ChatEntry, { kind: 'tool' }>>()
  /**
   * The AskUserQuestion calls not answered yet, by their call's id. No tool line is drawn
   * for one while it waits: the chat shows the question itself (ChatQuestion). Once
   * answered it is one entry carrying each question and its answer, which the chat draws
   * as Claude's bubble; refused, a plain tool line in error.
   */
  private readonly questions = new Map<string, { blockId: string; questions: AskedQuestion[] }>()
  /** What a command changed, measured by the app (see command-diff.ts), for a call not read yet. */
  private readonly commandDiffs = new Map<string, ChatDiff[]>()

  /**
   * What a shell command changed on disk, onto its tool entry. The hook may land before
   * the transcript line of the call is read, so it waits for it then. Returns whether
   * the entries changed.
   */
  attachDiffs(toolUseId: string, diffs: ChatDiff[]): boolean {
    const entry = this.tools.get(toolUseId)
    if (!entry) {
      this.commandDiffs.set(toolUseId, diffs)
      return false
    }
    const updated = { ...entry, diffs }
    const index = this.entries.indexOf(entry)
    if (index >= 0) this.entries[index] = updated
    this.tools.set(toolUseId, updated)
    return true
  }

  /** Returns whether the entries changed. */
  push(line: string): boolean {
    let data: { type?: string; permissionMode?: unknown; subtype?: string; uuid?: string; timestamp?: unknown; isMeta?: boolean; isSidechain?: boolean; isVisibleInTranscriptOnly?: boolean; isApiErrorMessage?: boolean; content?: unknown; message?: { content?: unknown }; toolUseResult?: unknown; operation?: unknown; attachment?: QueuedAttachment; origin?: { kind?: string } }
    try {
      data = JSON.parse(line)
    } catch {
      return false
    }
    if (!data || data.isMeta || data.isSidechain) return false
    // A compaction writes the summary it starts again from as a `user` line, marked as
    // shown only in the transcript view (`isCompactSummary` too): Claude Code's own prompt
    // never shows it, and the chat must not show it as something the user typed. The
    // `compact_boundary` line just before it is what says it happened, below.
    if (data.isVisibleInTranscriptOnly) return false
    if (data.type === 'permission-mode') {
      this.permissionMode = permissionModeOf(data.permissionMode)
      return false
    }
    if (data.type === 'queue-operation') {
      // A notification is queued before it is read in as a turn: the first word of an end.
      const ended = data.operation === 'enqueue' && this.endBackground(data.content)
      return this.moveQueue(data.operation, data.content, data.timestamp) || ended
    }
    const id = data.uuid ?? String(this.entries.length)

    // A queued prompt taken in mid-turn is not written as a user message but as an
    // attachment: it is still what the user said, at that point of the turn.
    if (data.type === 'attachment') {
      const a = data.attachment
      const human = a?.type === 'queued_command' && a.commandMode === 'prompt' && (!a.origin || a.origin.kind === 'human')
      const text = human && typeof a.prompt === 'string' ? userText(a.prompt) : ''
      if (!text) return false
      const at = typeof data.timestamp === 'string' ? Date.parse(data.timestamp) : NaN
      this.entries.push({ kind: 'user', id, text, ...(Number.isFinite(at) ? { at } : {}) })
      return true
    }

    // A local command's output is written two ways, as a user message or as a
    // `system` line of its own; either way it is the command answering, not the user.
    const raw = typeof data.message?.content === 'string' ? data.message.content : typeof data.content === 'string' ? data.content : null
    const output = raw !== null && (data.type === 'user' || data.type === 'system') ? localCommandOutput(raw) : null
    if (output !== null) {
      // A local command answered its prompt: there is nothing left for Escape to take back.
      this.unanswered = null
      if (!output) return false
      this.entries.push({ kind: 'notice', id, text: output })
      return true
    }
    if (data.type === 'system' && data.subtype === 'compact_boundary') {
      // Nothing before it is answered any more: Claude goes on from the summary.
      this.unanswered = null
      this.entries.push({ kind: 'notice', id, text: typeof data.content === 'string' && data.content.trim() ? data.content.trim() : 'Conversation compacted' })
      return true
    }
    if (data.type !== 'user' && data.type !== 'assistant') return false
    // A prompt Claude Code wrote for itself — a background task's `<task-notification>`,
    // a coordinator's turn — is a `user` line too, and only its origin says nobody typed
    // it. Lines with no origin (tool results, older versions) are read as they always were.
    if (data.type === 'user' && data.origin && data.origin.kind !== 'human') {
      return data.origin.kind === 'task-notification' && this.endBackground(data.message?.content)
    }

    const content = data.message?.content
    const blocks: Block[] = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []

    const interrupt = data.type === 'user' && blocks.find((b) => b?.type === 'text' && typeof b.text === 'string' && INTERRUPTED.test(b.text.trim()))
    if (interrupt) {
      const at = typeof data.timestamp === 'string' ? Date.parse(data.timestamp) : NaN
      this.interruptedAt = Number.isFinite(at) ? at : Date.now()
      this.unanswered = null
      this.entries.push({ kind: 'notice', id, text: interrupt.text!.trim().slice(1, -1) })
      return true
    }
    // Anything else said after it means the session moved on.
    this.interruptedAt = null
    // A thinking block counts: the turn has begun answering, even if nothing is shown.
    if (data.type === 'assistant') this.unanswered = null
    const prompt: { ids: string[]; texts: string[] } = { ids: [], texts: [] }

    let changed = false
    blocks.forEach((block, i) => {
      const blockId = `${id}:${i}`
      if (block?.type === 'text' && typeof block.text === 'string') {
        const text = data.type === 'user' ? userText(block.text) : block.text.trim()
        if (!text) return
        if (data.type === 'user') {
          const at = typeof data.timestamp === 'string' ? Date.parse(data.timestamp) : NaN
          this.entries.push({ kind: 'user', id: blockId, text, ...(Number.isFinite(at) ? { at } : {}) })
          prompt.ids.push(blockId)
          prompt.texts.push(text)
        } else {
          const at = typeof data.timestamp === 'string' ? Date.parse(data.timestamp) : NaN
          if (data.isApiErrorMessage && SIGN_IN_EXPIRED.test(text)) this.entries.push({ kind: 'signin', id: blockId, text })
          else this.entries.push({ kind: 'assistant', id: blockId, text, ...(Number.isFinite(at) ? { at } : {}) })
        }
        changed = true
      } else if (block?.type === 'tool_use' && data.type === 'assistant' && block.name === 'AskUserQuestion' && block.id && askedQuestions(block.input).length) {
        this.questions.set(block.id, { blockId, questions: askedQuestions(block.input) })
      } else if (block?.type === 'tool_result' && block.tool_use_id && this.questions.has(block.tool_use_id)) {
        const asked = this.questions.get(block.tool_use_id)!
        this.questions.delete(block.tool_use_id)
        const answers = block.is_error ? [] : questionAnswers(asked.questions, data.toolUseResult, resultText(block.content))
        this.entries.push({
          kind: 'tool',
          id: asked.blockId,
          name: 'AskUserQuestion',
          summary: asked.questions[0].question.split('\n')[0],
          status: block.is_error ? 'error' : 'done',
          ...(block.is_error ? { output: resultText(block.content) } : {}),
          ...(answers.some(Boolean)
            ? { answers: asked.questions.map((q, i) => ({ ...q, answer: answers[i] })).filter((a) => a.answer) }
            : {}),
        })
        changed = true
      } else if (block?.type === 'tool_use' && data.type === 'assistant') {
        const entry: Extract<ChatEntry, { kind: 'tool' }> = {
          kind: 'tool',
          id: blockId,
          name: block.name ?? 'Tool',
          summary: toolSummary(block.input),
          status: 'running',
        }
        const diffs = block.id ? this.commandDiffs.get(block.id) : undefined
        if (diffs && block.id) {
          entry.diffs = diffs
          this.commandDiffs.delete(block.id)
        }
        this.entries.push(entry)
        if (block.id) this.tools.set(block.id, entry)
        changed = true
      } else if (block?.type === 'tool_result' && block.tool_use_id) {
        const entry = this.tools.get(block.tool_use_id)
        if (!entry) return
        // Replaced, not mutated: the renderer memoises on identity.
        const diff = block.is_error ? null : diffFrom(data.toolUseResult)
        const updated = {
          ...entry,
          status: block.is_error ? 'error' as const : 'done' as const,
          output: resultText(block.content),
          ...(diff ? { diff } : {}),
        }
        const index = this.entries.indexOf(entry)
        if (index >= 0) this.entries[index] = updated
        this.tools.set(block.tool_use_id, updated)
        this.startBackground(block.tool_use_id, data.toolUseResult, entry.summary, data.timestamp)
        changed = true
      }
    })
    if (prompt.ids.length) this.unanswered = { ids: prompt.ids, text: prompt.texts.join('\n') }
    return changed
  }

  /**
   * Takes the unanswered prompt out of the entries, the way Claude Code took it back into
   * its input box, and answers its text (null when there is none).
   */
  dropUnanswered(): string | null {
    const prompt = this.unanswered
    if (!prompt) return null
    this.unanswered = null
    for (const id of prompt.ids) {
      const index = this.entries.findIndex((e) => e.id === id)
      if (index >= 0) this.entries.splice(index, 1)
    }
    return prompt.text
  }

  /**
   * The call that launched each background agent, by the agent's own id: newer notifications
   * name the task by that id alone, with no `<tool-use-id>`.
   */
  private taskCalls = new Map<string, string>()

  /** An Agent call's result that says it went on in the background. */
  private startBackground(toolUseId: string, result: unknown, summary: string, timestamp: unknown): void {
    const r = result as { status?: unknown; description?: unknown; agentId?: unknown } | null
    if (r?.status !== 'async_launched' || this.background.some((a) => a.id === toolUseId)) return
    if (typeof r.agentId === 'string' && r.agentId) this.taskCalls.set(r.agentId, toolUseId)
    const at = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN
    const description = typeof r.description === 'string' && r.description.trim() ? r.description.trim() : summary
    this.background = [...this.background, { id: toolUseId, description, ...(Number.isFinite(at) ? { at } : {}) }]
  }

  /** A `<task-notification>` that says a background agent ended. Returns whether one did. */
  private endBackground(content: unknown): boolean {
    const ended = typeof content === 'string' ? endedTask(content) : null
    const id = ended && (ended.toolUseId ?? (ended.taskId ? this.taskCalls.get(ended.taskId) : undefined))
    if (!id || !this.background.some((a) => a.id === id)) return false
    this.background = this.background.filter((a) => a.id !== id)
    return true
  }

  /**
   * Every prompt held, Claude Code's own included: a `dequeue` names none and takes the
   * head, which may be one of those.
   */
  private held: (ChatQueuedPrompt & { own: boolean })[] = []
  private queued = 0

  private moveQueue(operation: unknown, content: unknown, timestamp: unknown): boolean {
    if (operation === 'enqueue') {
      if (typeof content !== 'string' || !content.trim()) return false
      const at = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN
      const own = content.trimStart().startsWith('<')
      this.held = [...this.held, { id: `q${this.queued++}`, text: content.trim(), own, ...(Number.isFinite(at) ? { at } : {}) }]
    } else if (operation === 'dequeue' && typeof content !== 'string') {
      this.held = this.held.slice(1)
    } else if (typeof content === 'string') {
      const index = this.held.findIndex((q) => q.text === content.trim())
      if (index >= 0) this.held = [...this.held.slice(0, index), ...this.held.slice(index + 1)]
    } else {
      // An operation this does not know, with nothing to say which: whatever was held
      // went somewhere, and an empty queue is the safer guess than a stale one.
      this.held = []
    }
    const next = this.held.filter((q) => !q.own).map(({ own: _own, ...q }) => q)
    if (next.length === this.queue.length && next.every((q, i) => q.id === this.queue[i].id)) return false
    this.queue = next
    return true
  }
}

/**
 * The background agents that can still be running, given when the agent's current
 * `claude` process started: a subagent lives inside the process that launched it, so one
 * launched before it (a session resumed after a crash, a restart of the app) is gone,
 * and none is left once the process has exited (`null`). One with no launch time cannot
 * be placed and is dropped: a ghost is worse than a miss. `undefined`: the process is not
 * known, and the transcript is taken at its word.
 */
export function liveBackground(agents: ChatBackgroundAgent[], processStart: number | null | undefined): ChatBackgroundAgent[] {
  if (processStart === undefined) return agents
  if (processStart === null) return []
  return agents.filter((a) => a.at !== undefined && a.at >= processStart)
}

/**
 * The task a `<task-notification>` says has ended, by its tool call and, when it has one,
 * its own id (all a newer notification gives), or null: not a notification, or one that
 * says the task still runs.
 */
export function endedTask(raw: string): { toolUseId?: string; taskId?: string } | null {
  if (!raw.trimStart().startsWith('<task-notification>')) return null
  const toolUseId = raw.match(/<tool-use-id>([^<]+)<\/tool-use-id>/)?.[1]?.trim()
  const taskId = raw.match(/<task-id>([^<]+)<\/task-id>/)?.[1]?.trim()
  const status = raw.match(/<status>([^<]+)<\/status>/)?.[1]?.trim()
  if ((!toolUseId && !taskId) || status === 'running') return null
  return { ...(toolUseId ? { toolUseId } : {}), ...(taskId ? { taskId } : {}) }
}

type QueuedAttachment = { type?: string; prompt?: unknown; commandMode?: string; origin?: { kind?: string } }

/**
 * What the user typed, as they typed it. A slash command is stored expanded into
 * `<command-name>` tags; its local output (`/mcp`, `/cost`) and the reminders around a
 * prompt are Claude Code's, not the user's, and are dropped.
 */
export function userText(raw: string): string {
  if (raw.includes('<local-command-stdout>') || raw.includes('<local-command-stderr>')) return ''
  const command = raw.match(/<command-name>([^<]*)<\/command-name>/)
  if (command) {
    const args = raw.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1]?.trim()
    return [command[1].trim(), args].filter(Boolean).join(' ')
  }
  return raw.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
}

/**
 * The text inside `<local-command-stdout>` / `<local-command-stderr>`, ANSI stripped, or
 * null when the line is not a local command's output at all.
 */
export function localCommandOutput(raw: string): string | null {
  const match = raw.match(/<local-command-std(?:out|err)>([\s\S]*?)<\/local-command-std(?:out|err)>/)
  if (!match) return null
  return stripAnsi(match[1]).trim()
}

interface AskedQuestion {
  question: string
  header?: string
}

/** The questions of an AskUserQuestion call, in order. */
function askedQuestions(input: Record<string, unknown> | undefined): AskedQuestion[] {
  const list = input?.questions
  if (!Array.isArray(list)) return []
  return list
    .filter((q): q is { question: string; header?: unknown } => typeof q?.question === 'string' && q.question.trim() !== '')
    .map((q) => ({ question: q.question.trim(), ...(typeof q.header === 'string' && q.header.trim() ? { header: q.header.trim() } : {}) }))
}

/**
 * What the person answered, one per question ('' where none): from the `answers` Claude
 * Code records beside the result, keyed by the question's text, else read back from the
 * result's own sentence, `…answered: "question"="answer", "question"="answer". …`.
 */
export function questionAnswers(questions: AskedQuestion[], result: unknown, content: string): string[] {
  const recorded = (result as { answers?: unknown } | null)?.answers
  if (recorded && typeof recorded === 'object') {
    const map = recorded as Record<string, unknown>
    const answers = questions.map((q) => (typeof map[q.question] === 'string' ? (map[q.question] as string).trim() : ''))
    if (answers.some(Boolean)) return answers
  }
  return questions.map((q) => {
    const at = content.indexOf(`"${q.question}"="`)
    if (at < 0) return ''
    const rest = content.slice(at + q.question.length + 4)
    const end = rest.search(/"(?:, "|\.\s|\.?$)/)
    return (end < 0 ? rest : rest.slice(0, end)).trim()
  })
}

/** The argument that says what a tool call is doing. */
export function toolSummary(input: Record<string, unknown> | undefined): string {
  if (!input || typeof input !== 'object') return ''
  for (const key of ['command', 'file_path', 'notebook_path', 'pattern', 'skill', 'description', 'url', 'query', 'prompt']) {
    const value = input[key]
    if (typeof value === 'string' && value.trim()) return value.trim().split('\n')[0]
  }
  const first = Object.values(input).find((v): v is string => typeof v === 'string')
  return first?.split('\n')[0] ?? ''
}

function resultText(content: unknown): string {
  const text = typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((c: Block) => (c?.type === 'text' && typeof c.text === 'string' ? c.text : '')).join('\n')
      : ''
  return text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}…` : text
}

/**
 * The change a file tool made, from the result Claude Code records beside the tool
 * result: `structuredPatch` (hunks with their line numbers and three lines of context)
 * for an edit, the written `content` for a new file, whose patch is empty. Anything
 * else, a read or a failed edit, is not a diff.
 */
export function diffFrom(result: unknown): ChatDiff | null {
  const r = result as { filePath?: unknown; structuredPatch?: unknown; type?: unknown; content?: unknown } | null
  if (!r || typeof r.filePath !== 'string') return null

  let hunks: ChatDiff['hunks'] = []
  if (Array.isArray(r.structuredPatch) && r.structuredPatch.length > 0) {
    hunks = r.structuredPatch
      .filter((h): h is { oldStart: number; newStart: number; lines: string[] } =>
        h && typeof h.oldStart === 'number' && typeof h.newStart === 'number' && Array.isArray(h.lines))
      .map((h) => ({ oldStart: h.oldStart, newStart: h.newStart, lines: h.lines.filter((l) => typeof l === 'string') }))
  } else if (r.type === 'create' && typeof r.content === 'string') {
    const lines = r.content.replace(/\n$/, '').split('\n')
    hunks = [{ oldStart: 0, newStart: 1, lines: lines.map((l) => `+${l}`) }]
  }
  return toChatDiff(r.filePath, hunks)
}

/** Hunks as a diff card: counted on the whole change, cut for drawing. Null when empty. */
export function toChatDiff(filePath: string, hunks: ChatDiff['hunks']): ChatDiff | null {
  if (hunks.length === 0) return null

  let added = 0
  let removed = 0
  for (const h of hunks) for (const l of h.lines) {
    if (l.startsWith('+')) added++
    else if (l.startsWith('-')) removed++
  }

  // Counted on the whole change, cut for drawing only.
  let budget = MAX_DIFF_LINES
  let truncated = false
  const kept: ChatDiff['hunks'] = []
  for (const h of hunks) {
    if (budget <= 0) { truncated = true; break }
    const lines = h.lines.slice(0, budget)
    if (lines.length < h.lines.length) truncated = true
    budget -= lines.length
    kept.push({ ...h, lines })
  }
  return { path: filePath, added, removed, hunks: kept, ...(truncated ? { truncated } : {}) }
}
