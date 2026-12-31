import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { ReplyRun, ReplyRunUnder, useReplyCorners } from './replyCorners'
import { ArrowUp, ChevronRight, CircleAlert, Check, FilePen, History, Info, ListOrdered, MessageCircleQuestion, Paperclip, SquareTerminal, X } from './icons'
import { FileTypeIcon } from './FileTypeIcon'
import { fileNameOf, splitPromptPictures } from './chatAttachments'
import { Button } from './Button'
import { ButtonIcon } from './ButtonIcon'
import { Loader } from './Loader'
import { ToolMarkStack } from './ToolMarkStack'
import { RAISED_PLATE } from './plate'
import { CLAUDE_CORAL, ClaudeCode, Claude } from './brand'
import { ClaudeCodeTitle } from './ChatHeader'
import { ClaudeCodeMascot } from './ClaudeCodeMascot'
import { TypingBubble } from './TypingBubble'
import { ChatCodeCopyContext, ChatMarkdown, type ChatHighlighter } from './ChatMarkdown'
import { ChatDiffCard, type ChatDiffData, type ChatDiffDisplay, type ChatLineHighlighter } from './ChatDiffCard'
import { ChatInsightCard } from './ChatInsightCard'
import { ChatBannerCard } from './ChatBannerCard'
import { splitInsights } from './chatInsights'
import { ChatQuestion, type ChatQuestionData, type ChatQuestionLabels, type ChatQuestionTint } from './ChatQuestion'
import { ChatCommandMenu } from './ChatCommandMenu'
import { ChatEmojiMenu } from './ChatEmojiMenu'
import { commandSpans, matchCommands, slashTokenAt, type ChatCommand } from './chatCommandMatch'
import { prefillDraft } from './chatPrefill'
import { completeTrailingShortcode, emojiTokenAt, matchEmoji, type EmojiMatch } from './chatEmoji'
import { expandPastes, pasteSpans, pasteToken, shouldFold, type ChatPaste } from './chatPaste'
import { ChatQueueCard, type ChatQueuedPromptData } from './ChatQueueCard'
import { ChatBackgroundCard, type ChatBackgroundAgentData } from './ChatBackgroundCard'
import type { IconComponent } from './types'
import type { MenuBarAnswer } from './MenuBarQuestion'

/**
 * AN AGENT'S SESSION AS A CONVERSATION — the same `claude` process the terminal shows,
 * read back from its transcript instead of its screen.
 *
 * It owns no session: the entries come from the caller (who tails the transcript), and
 * what is typed here goes back out through `onSend`, which types it into the very TUI
 * the terminal view draws. So the two views can be swapped at any moment and neither
 * loses anything: they are two windows on one process.
 *
 * A QUESTION THE AGENT IS BLOCKED ON (an AskUserQuestion, a permission prompt) takes the
 * composer's place, answerable here (see `ChatQuestion`). Without one, `waiting` still
 * says the agent is blocked, and offers the terminal: something the hooks did not catch.
 *
 * `/` opens the commands Claude Code would offer (see `ChatCommandMenu`).
 *
 * What was typed while the agent worked waits in Claude Code's queue: a button beside
 * Send says how many, and opens the list (see `ChatQueueCard`).
 *
 * The subagents running in the background get a wave left of the paperclip, which opens
 * their names (see `ChatBackgroundCard`).
 *
 * Claude's text is rendered as the Markdown it is (see `ChatMarkdown`); what the user
 * typed is shown as typed.
 */

export type ChatViewEntry =
  | { kind: 'user'; id: string; text: string; at?: number }
  | { kind: 'assistant'; id: string; text: string; at?: number }
  | { kind: 'notice'; id: string; text: string }
  /** Claude Code's sign-in ran out: drawn as a card whose button sends `/login`. */
  | { kind: 'signin'; id: string; text: string }
  | {
      kind: 'tool'; id: string; name: string; summary: string; status: 'running' | 'done' | 'error'; output?: string
      /** The file an editing tool changed: the card stands in for the tool's line. */
      diff?: ChatDiffData
      /** What a command changed on disk (a script, a `sed -i`): drawn under its line. */
      diffs?: ChatDiffData[]
      /** An answered AskUserQuestion: drawn as Claude's bubble, each question over its answer. */
      answers?: { question: string; header?: string; answer: string }[]
    }

export interface ChatViewLabels {
  /** The card drawn when Claude Code's sign-in ran out: its title, its line, its button. */
  signIn?: { title: string; hint: string; action: string }
  placeholder: string
  send: string
  empty: string
  /** What the empty session's robot says in its speech bubble. */
  greeting: string
  working: string
  /** Beside the wave while `waking`. */
  waking?: string
  /** Under the loader while `loading`. */
  loading?: string
  waiting: string
  showTerminal: string
  /** On a command that opens in the terminal, in the `/` menu. */
  interactiveCommand: string
  /** Under a diff card cut short. */
  diffTruncated: string
  /** A diff card's foot, past its first lines. `{count}`: the diff's line count. */
  diffShowAll: string
  /** The close button of a diff card grown into a dialog. */
  diffClose: string
  /** A run of tool calls folded into one line (`toolDetail: 'grouped'`). `{count}`: how many. */
  toolGroup: string
  /** A run of edited files folded into one line, opened on their diff cards. `{count}`: how many. */
  filesGroup: { one: string; other: string }
  /** Over the thread, while earlier turns are not mounted. */
  earlier: string
  /** A fenced block's copy button, at rest and for the two seconds after. */
  copyCode: string
  codeCopied: string
  attach: string
  removeAttachment: string
  dropFiles: string
  /** What a long paste shows in the field until it is sent. `{n}`: its number; `{lines}`: its line count. */
  pastedText: string
  queue: {
    /** The button's name, its tooltip. */
    open: string
    title: string
    hint: string
  }
  background: {
    /** The button's name, its tooltip. */
    open: string
    title: string
    hint: string
  }
  question: Omit<ChatQuestionLabels, 'showTerminal'>
}

export interface ChatViewProps {
  entries: ChatViewEntry[]
  /** The agent is at work: the composer stays open (Claude Code queues), a wave shows. */
  working?: boolean
  /**
   * The agent's Claude Code is starting again on this conversation, after it was put to
   * sleep. The thread stays as it is, a wave says so at its end, and the composer stays
   * open: what is sent meanwhile goes once it is up.
   */
  waking?: boolean
  /** The agent is blocked on something only the terminal can answer. */
  waiting?: boolean
  /** `attachments` are file paths, in the order they were added. */
  onSend: (text: string, attachments: string[]) => void
  /** Escape while `working`: stops the turn, as Escape does in the terminal. */
  onInterrupt?: () => void
  /** Opens the system's file picker; answers the chosen paths. Absent: no paperclip. */
  onPickFiles?: () => Promise<string[]>
  /**
   * A dropped or pasted file, as a path `claude` can read: its own path when it has one,
   * a saved copy for a pasted image, null to refuse it. Absent: no drop, no paste.
   */
  resolveFile?: (file: File) => Promise<string | null>
  /** A small picture of an attached file, as a data URL, or null for one with none. Stable. */
  previewFile?: (path: string) => Promise<string | null>
  onShowTerminal: () => void
  /** A `ChatHeader` stands over the view and names Claude Code: the thread then opens on its date alone. */
  headed?: boolean
  labels: ChatViewLabels
  /** Focus the composer when the view is shown. */
  autoFocus?: boolean
  /** Colours the fenced blocks. Absent, they are drawn plain. See `ChatMarkdown`. */
  highlight?: ChatHighlighter
  /** Colours the diff cards, line by line. See `ChatDiffCard`. */
  highlightLines?: ChatLineHighlighter
  /** What the agent is blocked on, with a token that changes with each new question. */
  question?: (ChatQuestionData & { token: string }) | null
  onAnswer?: (answer: MenuBarAnswer) => void
  /** An answer is being typed into the terminal. */
  answering?: boolean
  /**
   * What the composer opens with, and each change to it: the view forgets its draft when
   * it unmounts, so a caller that wants it back (another agent, then this one) keeps it.
   */
  initialDraft?: string
  onDraftChange?: (draft: string) => void
  /**
   * A prompt handed back to the composer, as Claude Code hands one back to its input box
   * when Escape stops a turn before anything came back. Put before what is being typed,
   * then `onDraftRestored`, after which the caller sets it back to null.
   */
  restoredDraft?: string | null
  onDraftRestored?: () => void
  /**
   * A command to put at the head of the prompt, for the person to complete: it takes the place
   * of one already there and keeps the rest of what was typed. Applied once, then
   * `onPrefilled`, after which the caller sets it back to null.
   */
  prefill?: string | null
  onPrefilled?: () => void
  /** Pin the prompt of the turn being read at the top while scrolling. Off unless true. */
  stickyPrompt?: boolean
  /** The fill of the user's prompts, one of the theme's colours. `accent` (the send button's) by default. */
  promptColor?: ChatPromptColor
  /**
   * The size code is set in, in px: the diff cards and the fenced blocks, as the file
   * preview sets it. Handed down as `--chat-code-size`, which both read.
   */
  codeFontSize?: number
  /** The Claude Code running the session, shown under its mark while nothing is said. */
  claudeCodeVersion?: string
  /** "Conversation started on…", under the header. Translated and dated by the caller. */
  startedLabel?: string
  /** What the `/` menu offers. */
  commands?: ChatCommand[]
  /** The prompts Claude Code holds until the turn lets them in, oldest first. */
  queue?: ChatQueuedPromptData[]
  /** The subagents running in the background, oldest first. None: no button. */
  background?: ChatBackgroundAgentData[]
  /**
   * THE CONVERSATION IS BEING SWAPPED — another session resumed in this pane — and what
   * is on screen is the one being left. The thread gives way to a loader centred where
   * the empty view stands, until the caller has the new session's entries.
   */
  loading?: boolean
  /**
   * WHICH KEY SENDS. `enter` (the default, as in the terminal): Enter sends and Shift+Enter
   * breaks the line. `mod-enter`: ⌘Enter (Ctrl+Enter) sends and Enter breaks the line, for
   * prompts written over several paragraphs. The placeholder that says so is the caller's.
   */
  sendKey?: 'enter' | 'mod-enter'
  /**
   * Whether the terminal's prompt completes `:emoji:` shortcodes (Claude Code's
   * `emojiCompletionEnabled`, on by default). On, Enter on a trailing `:+1` swaps it for 👍
   * here as it would there; off, it is sent as typed. See chatEmoji.ts.
   */
  emojiCompletion?: boolean
  /**
   * WHICH TOOL CALLS GET A LINE. `all` (the default): every one. `changes`: only what
   * changed something (an edit, a write, a command) or failed; reading and searching are
   * the agent finding its way, and a long task drowned its answers in them. `grouped`:
   * every run of calls folded into one line that opens on the run. Diff cards always show.
   */
  toolDetail?: 'all' | 'changes' | 'grouped'
  /** How a diff card opens. See `ChatDiffCard`'s `display`. */
  diffs?: ChatDiffDisplay
  /**
   * WHEN A MESSAGE SHOWS ITS TIME: `never` (the default), `hover`, or `always`. Only the
   * prompts and Claude's text carry one; it is `formatTime` that writes it, in the
   * caller's locale.
   */
  timestamps?: 'never' | 'hover' | 'always'
  formatTime?: (at: number) => string
  /**
   * AN OFFER UNDER THE EMPTY VIEW: hand the new session what the earlier ones said. The
   * caller decides when it stands (a new session, earlier ones to read) and what accepting
   * does; this draws the question and its two answers, and nothing once a word is said.
   */
  contextOffer?: ChatContextOffer
}

export interface ChatContextOffer {
  /** The question, translated, with the number of conversations in it. */
  text: string
  accept: string
  decline: string
  onAccept: () => void
  onDecline: () => void
  /** The digest is being written: the accept button waits. */
  busy?: boolean
  /** The card's mark. Absent: the history mark of the context offer. */
  icon?: IconComponent
}

/** The tools whose line `toolDetail: 'changes'` keeps: they change files or run commands. */
const CHANGE_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Bash'])

type ChatToolEntry = Extract<ChatViewEntry, { kind: 'tool' }>

/** A tool call drawn as a card of its own (a diff), which no filter or group swallows. */
const hasCard = (entry: ChatToolEntry) => Boolean(entry.diff || entry.diffs?.length || entry.answers?.length)

type ShapedEntry = ChatViewEntry | { kind: 'group'; id: string; tools: ChatToolEntry[] } | { kind: 'files'; id: string; tools: ChatToolEntry[] }

/**
 * THE EDITED FILES FOLD TOO, whatever `toolDetail` says: a run of editing calls in a row
 * becomes one line that opens on their diff cards, as the other tools' run does.
 */
function foldFiles(entries: ShapedEntry[]): ShapedEntry[] {
  const out: ShapedEntry[] = []
  let run: ChatToolEntry[] = []
  const flush = () => {
    if (run.length > 0) out.push({ kind: 'files', id: `files-${run[0].id}`, tools: run })
    run = []
  }
  for (const entry of entries) {
    if (entry.kind === 'tool' && entry.diff) {
      run.push(entry)
      continue
    }
    flush()
    out.push(entry)
  }
  flush()
  return out
}

/** A turn's entries, the tool calls kept or folded as `toolDetail` says. */
function shapeEntries(entries: ChatViewEntry[], toolDetail: 'all' | 'changes' | 'grouped'): ShapedEntry[] {
  return foldFiles(shapeTools(entries, toolDetail))
}

function shapeTools(entries: ChatViewEntry[], toolDetail: 'all' | 'changes' | 'grouped'): ShapedEntry[] {
  if (toolDetail === 'changes') {
    return entries.filter((e) => e.kind !== 'tool' || hasCard(e) || CHANGE_TOOLS.has(e.name) || e.status === 'error')
  }
  if (toolDetail === 'all') return entries
  const out: ShapedEntry[] = []
  let run: ChatToolEntry[] = []
  const flush = () => {
    // A lone call is a run too: one action wears the same pill as three.
    if (run.length > 0) out.push({ kind: 'group', id: `group-${run[0].id}`, tools: run })
    run = []
  }
  for (const entry of entries) {
    if (entry.kind === 'tool' && !hasCard(entry)) {
      run.push(entry)
      continue
    }
    flush()
    out.push(entry)
  }
  flush()
  return out
}

/** What the textarea and its mirror share: anything that moves a glyph must be here. */
const FIELD_TEXT = 'py-1 text-sm leading-5 whitespace-pre-wrap break-words'

/** Between the thread's last line and the top of the floating composer. */
const DOCK_GAP_PX = 24

/** How far above the composer the thread starts fading out, and how far under its top
    edge it is gone: a gradient, never a cut. Kept inside DOCK_GAP_PX, so the last line
    of the thread, resting at the bottom of its padding, is never dimmed. */
const FADE_ABOVE_PX = 16
const FADE_UNDER_PX = 12

/** The same fade at the pane's top edge. The pinned prompt reminder sits just below it. */
const FADE_TOP_PX = 24

/** The background button's mark: the wave that says an agent is at work, not a glyph. */
const WaveMark: IconComponent = ({ className }) => <Loader variant="wave" size="sm" tone="accent" className={className} />

interface ChatAttachment {
  path: string
  name: string
}

function hasFiles(e: DragEvent): boolean {
  return e.dataTransfer.types.includes('Files')
}

/** Within this many pixels of the bottom, new entries keep the view pinned there. */
const STICK_PX = 48

/**
 * A QUESTION IS ORANGE, the colour the sidebar marks a session waiting on its person with:
 * the bubble washed with it, every answer ringed in it, the one chosen filled with it.
 */
const QUESTION_TINT: ChatQuestionTint = { fill: 'rgb(var(--c-orange))', ink: 'rgb(255 255 255)', hue: 'rgb(var(--c-orange))' }

/** The longest the typing bubble waits for a sent prompt to reach the thread. */
const ECHO_WAIT_MS = 3000

/** How many entries one page of the thread's window holds. */
const WINDOW_ENTRIES = 120
/** Within this many pixels of the top, the next page of earlier turns is mounted. */
const EARLIER_PX = 400

export function ChatView({
  entries, working, waking = false, waiting, onSend, onInterrupt, onShowTerminal, headed = false, labels, autoFocus, highlight,
  question, onAnswer, answering, commands = [], highlightLines, onPickFiles, resolveFile, previewFile,
  initialDraft, onDraftChange, restoredDraft, onDraftRestored, prefill, onPrefilled, stickyPrompt = false, promptColor = 'accent', codeFontSize, claudeCodeVersion, startedLabel, queue = [], background = [], loading = false,
  sendKey = 'enter', emojiCompletion = true, toolDetail = 'all', diffs = 'preview', timestamps = 'never', formatTime, contextOffer,
}: ChatViewProps) {
  // One object for as long as the words hold, so the blocks under it do not redraw with
  // every render of the thread.
  const codeCopy = useMemo(() => ({ copy: labels.copyCode, copied: labels.codeCopied }), [labels.copyCode, labels.codeCopied])
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const mirrorRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)
  const [draft, setDraft] = useState(initialDraft ?? '')
  // The long pastes folded behind a token in the draft (see chatPaste.ts).
  const [pastes, setPastes] = useState<ChatPaste[]>([])
  const pasteCount = useRef(0)
  const onDraftChangeRef = useRef(onDraftChange)
  onDraftChangeRef.current = onDraftChange
  // Kept unfolded: the pastes live in this component, and the draft has to outlive it.
  useEffect(() => onDraftChangeRef.current?.(expandPastes(draft, pastes)), [draft, pastes])
  const onDraftRestoredRef = useRef(onDraftRestored)
  onDraftRestoredRef.current = onDraftRestored
  // Applied once per hand-back, even under StrictMode's doubled mount effects.
  const restoredRef = useRef<string | null>(null)
  useEffect(() => {
    if (restoredRef.current === (restoredDraft ?? null)) return
    restoredRef.current = restoredDraft ?? null
    if (!restoredDraft) return
    setDraft((current) => (current ? `${restoredDraft}\n${current}` : restoredDraft))
    onDraftRestoredRef.current?.()
    inputRef.current?.focus()
  }, [restoredDraft])

  const onPrefilledRef = useRef(onPrefilled)
  onPrefilledRef.current = onPrefilled
  useEffect(() => {
    if (!prefill) return
    setDraft((current) => prefillDraft(current, prefill))
    onPrefilledRef.current?.()
    inputRef.current?.focus()
  }, [prefill])

  // THE `/` MENU is open while the caret is in a word that starts with a slash, anywhere
  // in the prompt (`slashTokenAt`), and until Escape closes it for this draft. The caret
  // is followed through every change and every move of the selection.
  const [caret, setCaret] = useState(draft.length)
  const [menuClosedFor, setMenuClosedFor] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState(0)
  const token = useMemo(() => slashTokenAt(draft, caret), [draft, caret])
  const query = token?.query
  const matches = useMemo(() => (query === undefined ? [] : matchCommands(commands, query)), [commands, query])
  const menuOpen = matches.length > 0 && menuClosedFor !== draft
  useEffect(() => setHighlighted(0), [query])

  // THE `:` LIST opens as Claude Code's does, on a colon and two shortcode characters right
  // before the caret, and closes the same ways as the `/` menu. Never both at once: a
  // slash word is not a shortcode.
  const emojiToken = useMemo(
    () => (emojiCompletion && !token ? emojiTokenAt(draft, caret) : null),
    [emojiCompletion, token, draft, caret],
  )
  const emojiQuery = emojiToken?.query
  const emojis = useMemo(() => (emojiQuery === undefined ? [] : matchEmoji(emojiQuery)), [emojiQuery])
  const emojiOpen = emojis.length > 0 && menuClosedFor !== draft
  const [emojiHighlighted, setEmojiHighlighted] = useState(0)
  useEffect(() => setEmojiHighlighted(0), [emojiQuery])
  const listOpen = menuOpen || emojiOpen

  // THE QUEUE CARD AND THE BACKGROUND CARD open on their buttons and close on them, on
  // Escape, on a click anywhere else, and by themselves once their list is empty. The `/`
  // menu takes their place while it is open: one card over the composer at a time.
  const [openCard, setOpenCard] = useState<'queue' | 'background' | null>(null)
  const queueShown = openCard === 'queue' && queue.length > 0 && !listOpen
  const backgroundShown = openCard === 'background' && background.length > 0 && !listOpen
  const cardShown = queueShown || backgroundShown
  useEffect(() => { if (queue.length === 0) setOpenCard((c) => (c === 'queue' ? null : c)) }, [queue.length])
  useEffect(() => { if (background.length === 0) setOpenCard((c) => (c === 'background' ? null : c)) }, [background.length])
  const toggleCard = (card: 'queue' | 'background') => {
    setOpenCard((c) => (c === card ? null : card))
    inputRef.current?.focus()
  }
  const composerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!cardShown) return
    const onPointerDown = (e: PointerEvent) => {
      if (!composerRef.current?.contains(e.target as Node)) setOpenCard(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [cardShown])

  // Every `/name` the menu knows, wherever it stands: what the mirror colours.
  const commandNames = useMemo(() => new Set(commands.map((c) => c.name)), [commands])
  const spans = useMemo(() => commandSpans(draft, commandNames), [draft, commandNames])
  // The rest of the highlighted command's name, after what was typed, when it extends it.
  // Only at the very end of the prompt: drawn anywhere else, it would push the text after
  // it out from under the textarea's own.
  const chosen = menuOpen ? matches[highlighted] : undefined
  const ghost = chosen && token && token.end === draft.length && caret === draft.length && chosen.name.startsWith(token.query)
    ? chosen.name.slice(token.query.length)
    : ''
  // THE PROMPT HISTORY, as in the CLI: ↑ in an empty box brings back what was sent
  // before, newest first, ↓ walks back down to the empty box. Read off the conversation
  // itself, so it is this session's prompts whichever view they were typed in.
  const history = useMemo(() => {
    const out: string[] = []
    for (const e of entries) if (e.kind === 'user' && e.text !== out[out.length - 1]) out.push(e.text)
    return out
  }, [entries])
  // Steps back from the newest; null while not walking it.
  const [historyStep, setHistoryStep] = useState<number | null>(null)
  const recall = (step: number | null) => {
    setHistoryStep(step)
    const recalled = step === null ? '' : history[history.length - 1 - step]
    setDraft(recalled)
    setCaret(recalled.length)
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (el) el.selectionStart = el.selectionEnd = el.value.length
    })
  }

  const [attachments, setAttachments] = useState<ChatAttachment[]>([])
  const ready = draft.trim().length > 0 || attachments.length > 0

  const addPaths = (paths: (string | null)[]) => {
    const fresh = paths.filter((p): p is string => Boolean(p))
    if (fresh.length === 0) return
    setAttachments((current) => [
      ...current,
      ...fresh.filter((p) => !current.some((a) => a.path === p)).map((p) => ({ path: p, name: p.slice(p.lastIndexOf('/') + 1) })),
    ])
    inputRef.current?.focus()
  }
  const removeAttachment = (path: string) => setAttachments((current) => current.filter((a) => a.path !== path))
  const pickFiles = () => { onPickFiles?.().then(addPaths).catch(() => {}) }
  const attachFiles = (files: File[]) => {
    if (!resolveFile || files.length === 0) return
    Promise.all(files.map((f) => resolveFile(f).catch(() => null))).then(addPaths)
  }

  // A pasted image (a screenshot) is attached rather than pasted as nothing; a long text
  // is folded behind a token, as the terminal folds it; a short one pastes as text.
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files)
    if (files.length > 0 && resolveFile) {
      event.preventDefault()
      attachFiles(files)
      return
    }
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
    if (!shouldFold(text)) return
    event.preventDefault()
    const el = event.currentTarget
    const token = pasteToken(labels.pastedText, ++pasteCount.current, text)
    const position = el.selectionStart + token.length
    setDraft(`${draft.slice(0, el.selectionStart)}${token}${draft.slice(el.selectionEnd)}`)
    setPastes((current) => [...current, { token, text }])
    setCaret(position)
    requestAnimationFrame(() => {
      const input = inputRef.current
      if (input) input.selectionStart = input.selectionEnd = position
    })
  }

  // The drop target is the whole view, counted in and out because every child the
  // pointer crosses fires its own enter and leave.
  const [dragOver, setDragOver] = useState(false)
  const dragDepth = useRef(0)
  const onDragEnter = (e: DragEvent) => {
    if (!hasFiles(e) || !resolveFile) return
    e.preventDefault()
    dragDepth.current++
    setDragOver(true)
  }
  const onDragLeave = (e: DragEvent) => {
    if (!hasFiles(e)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragOver(false)
  }
  const onDrop = (e: DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragDepth.current = 0
    setDragOver(false)
    attachFiles(Array.from(e.dataTransfer.files))
  }

  // The floating dock's height, which the thread is padded by so it scrolls clear of it.
  const dockRef = useRef<HTMLDivElement>(null)
  // Whether the composer card holds one line: its height is the two 28px buttons and
  // the 8px inset around them. Re-read whenever the text wraps or a file is attached.
  const fieldCardRef = useRef<HTMLDivElement>(null)
  const [composerOneLine, setComposerOneLine] = useState(true)
  useLayoutEffect(() => {
    const el = fieldCardRef.current
    if (!el) return
    const measure = () => setComposerOneLine(el.offsetHeight <= 48)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const [dockHeight, setDockHeight] = useState(0)
  useLayoutEffect(() => {
    const el = dockRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setDockHeight(el.offsetHeight))
    observer.observe(el)
    setDockHeight(el.offsetHeight)
    return () => observer.disconnect()
  }, [])

  // The slash word becomes the command and a space, in place: what was before and after
  // it stays, and the caret lands after the space.
  const pick = (command: ChatCommand) => {
    const at = token ?? { start: 0, end: 0 }
    const after = draft.slice(at.end)
    const inserted = `/${command.name}${after.startsWith(' ') ? '' : ' '}`
    const next = `${draft.slice(0, at.start)}${inserted}${after}`
    const position = at.start + inserted.length + (after.startsWith(' ') ? 1 : 0)
    setDraft(next)
    setCaret(position)
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      el.focus()
      el.selectionStart = el.selectionEnd = position
    })
  }

  // The shortcode becomes the emoji and a space, in place, as the terminal's Enter would.
  const pickEmoji = (match: EmojiMatch) => {
    const at = emojiToken ?? { start: caret, end: caret }
    const after = draft.slice(at.end)
    const inserted = `${match.emoji}${after.startsWith(' ') ? '' : ' '}`
    const position = at.start + inserted.length + (after.startsWith(' ') ? 1 : 0)
    setDraft(`${draft.slice(0, at.start)}${inserted}${after}`)
    setCaret(position)
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      el.focus()
      el.selectionStart = el.selectionEnd = position
    })
  }

  const turns = useMemo(() => groupTurns(entries), [entries])

  // ONLY THE LAST TURNS ARE MOUNTED: a long session drew thousands of nodes, and every
  // line the agent wrote re-rendered them all. The window opens from the end, a page of
  // entries at a time, as the top of the thread is reached. Its start is fixed when the
  // session or the page count changes, never as entries arrive: what is above a reader
  // who scrolled up is not taken away under them. A new session closes it again.
  const [pages, setPages] = useState(1)
  const firstId = entries[0]?.id
  useEffect(() => setPages(1), [firstId])
  const windowRef = useRef<{ session: string | undefined; pages: number; start: number } | null>(null)
  if (!windowRef.current || windowRef.current.session !== firstId || windowRef.current.pages !== pages) {
    let budget = pages * WINDOW_ENTRIES
    let start = turns.length
    while (start > 0 && budget > 0) budget -= turns[--start].entries.length + 1
    windowRef.current = { session: firstId, pages, start }
  }
  const firstShown = Math.min(windowRef.current.start, turns.length)
  const hiddenTurns = firstShown
  const shownTurns = useMemo(() => turns.slice(firstShown), [turns, firstShown])
  // THE PROMPT BEFORE THE LOADER: the hook says Claude works a moment before the prompt
  // reaches the transcript, and the bubble drew above a thread still missing it. A prompt
  // sent from an idle thread holds the bubble back until it is in, or for ECHO_WAIT_MS at
  // most, for a prompt the transcript never shows (a slash command).
  const userCount = useMemo(() => entries.reduce((n, e) => n + (e.kind === 'user' ? 1 : 0), 0), [entries])
  const [echoFrom, setEchoFrom] = useState<number | null>(null)
  useEffect(() => {
    if (echoFrom === null) return
    if (userCount > echoFrom) { setEchoFrom(null); return }
    const timer = setTimeout(() => setEchoFrom(null), ECHO_WAIT_MS)
    return () => clearTimeout(timer)
  }, [echoFrom, userCount])
  // THE PROMPTS ALREADY ON SCREEN, so only one that arrives afterwards rises in. Everything
  // there when the thread opens, or while a session's history loads, counts as seen; a
  // different session (its first entry changes) is seen afresh. A brand new session's first
  // prompt is the one exception: its thread was open and empty when it came.
  const seenRef = useRef<{ first: string | undefined; ids: Set<string> } | null>(null)
  const promptIds = entries.flatMap((e) => (e.kind === 'user' ? [e.id] : []))
  const head = entries[0]?.id
  if (!seenRef.current || loading || (seenRef.current.first !== head && seenRef.current.first !== undefined)) {
    seenRef.current = { first: head, ids: new Set(promptIds) }
  } else seenRef.current.first = head
  const seenPrompts = seenRef.current.ids
  useEffect(() => { for (const id of promptIds) seenPrompts.add(id) })

  // One object while the words hold, so the turns under it are not redrawn for it: keyed on
  // the strings, since a caller rebuilds `labels` on every render.
  const { title: signInTitle, hint: signInHint, action: signInAction } = labels.signIn ?? {}
  const signIn = useMemo(() => ({
    labels: signInTitle !== undefined && signInHint !== undefined && signInAction !== undefined
      ? { title: signInTitle, hint: signInHint, action: signInAction } : undefined,
    onSignIn: () => onSend('/login', []),
  }), [signInTitle, signInHint, signInAction, onSend])
  // The typing bubble, under the thread while Claude works and nothing waits on the reader.
  const typing = waking || (working && !waiting && !question && echoFrom === null)
  // What grows above the reader is paid back in scroll, so the line they were on stays put.
  const anchorRef = useRef<number | null>(null)
  const showEarlier = useCallback(() => {
    if (anchorRef.current !== null) return
    anchorRef.current = scrollRef.current?.scrollHeight ?? null
    setPages((n) => n + 1)
  }, [])
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || anchorRef.current === null) return
    el.scrollTop += el.scrollHeight - anchorRef.current
    anchorRef.current = null
  }, [pages])

  // `typing`, not only `working`: the bubble now shows a beat after the prompt lands
  // (echoFrom), and a bubble grown with nothing following it stayed under the composer.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [entries, working, typing, waiting, question, dockHeight])

  // The caret goes after a draft brought back, to carry on typing it, not before it.
  useLayoutEffect(() => {
    const el = inputRef.current
    if (el) el.selectionStart = el.selectionEnd = el.value.length
  }, [])

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  // The box grows with what is typed, up to a third of the view.
  const fitHeight = useCallback(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [])
  useLayoutEffect(fitHeight, [draft, fitHeight])
  // AND WITH ITS OWN WIDTH, AND THE FONT: at launch the view mounts before the pane has
  // its final width and before the font is in, and the placeholder measured then wraps
  // to a second line that would stay until the next keystroke. Only a width change
  // re-measures, since setting the height fires the observer too.
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    let width = el.offsetWidth
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return
      width = el.offsetWidth
      fitHeight()
    })
    observer.observe(el)
    document.fonts?.ready.then(fitHeight).catch(() => {})
    return () => observer.disconnect()
  }, [fitHeight])

  const send = () => {
    const text = draft.trim()
    if (!text && attachments.length === 0) return
    // `:+1` at the very end: the terminal's Enter would only pick the emoji, so this one
    // does too (see chatEmoji.ts). Attachments go after the text, so they move the end.
    const completed = emojiCompletion && attachments.length === 0 ? completeTrailingShortcode(text) : null
    if (completed !== null) {
      setDraft(completed)
      setCaret(completed.length)
      requestAnimationFrame(() => {
        const el = inputRef.current
        if (el) el.selectionStart = el.selectionEnd = el.value.length
      })
      return
    }
    if (!working) setEchoFrom(userCount)
    onSend(expandPastes(text, pastes).trim(), attachments.map((a) => a.path))
    setDraft('')
    setPastes([])
    pasteCount.current = 0
    setCaret(0)
    setHistoryStep(null)
    setAttachments([])
    stickRef.current = true
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Cmd/Ctrl+arrow switches agents and Alt+arrow jumps the caret: only a bare arrow
    // is the box's own, for the menu as for the history.
    const bareArrow = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey
    if (emojiOpen && !event.nativeEvent.isComposing) {
      const step = !bareArrow ? 0 : event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
      if (step) {
        event.preventDefault()
        setEmojiHighlighted((emojiHighlighted + step + emojis.length) % emojis.length)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenuClosedFor(draft)
        return
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault()
        pickEmoji(emojis[emojiHighlighted] ?? emojis[0])
        return
      }
    }
    if (menuOpen) {
      const step = !bareArrow ? 0 : event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
      if (step) {
        event.preventDefault()
        setHighlighted((highlighted + step + matches.length) % matches.length)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenuClosedFor(draft)
        return
      }
      // Tab always takes the row. Enter takes it too, unless the name is already typed
      // in full: then it is the Enter that runs it.
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey && chosen && draft.slice(token?.start ?? 0, token?.end ?? 0) !== `/${chosen.name}`)) {
        event.preventDefault()
        if (chosen) pick(chosen)
        return
      }
    }
    if (event.key === 'Escape' && cardShown) {
      event.preventDefault()
      setOpenCard(null)
      return
    }
    // Escape stops the agent at work, as in the terminal. Only once the menu (or a
    // card) has had its Escape: the one that closes it must not also cut the turn short.
    if (event.key === 'Escape' && working && onInterrupt) {
      event.preventDefault()
      onInterrupt()
      return
    }
    // The history walks only from an empty box or from a prompt it brought back
    // untouched: an arrow in text being written moves the caret, as it should.
    const walking = historyStep !== null && draft === history[history.length - 1 - historyStep]
    if (event.key === 'ArrowUp' && (draft === '' || walking) && bareArrow) {
      const next = historyStep === null ? 0 : historyStep + 1
      if (next < history.length) {
        event.preventDefault()
        recall(next)
      }
      return
    }
    if (event.key === 'ArrowDown' && walking && bareArrow) {
      event.preventDefault()
      recall(historyStep === 0 ? null : historyStep - 1)
      return
    }
    // A Tab with no menu to take from stays in the box rather than walking the focus
    // out of it, as it would in the terminal.
    if (event.key === 'Tab' && token) {
      event.preventDefault()
      return
    }
    // Enter sends and Shift+Enter is a new line, as in the terminal; with `mod-enter` it is
    // ⌘Enter that sends and a bare Enter is left to the box. Not while an IME is
    // composing: that Enter picks the candidate.
    const sends = sendKey === 'mod-enter' ? event.metaKey || event.ctrlKey : !event.shiftKey
    if (event.key === 'Enter' && sends && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  // THE TERMINAL'S OWN GROUND, the same sunken veil over the window's ground: the
  // caller hides the terminal underneath (see the app's AgentPane), so nothing of it
  // shows through.
  //
  // THE COMPOSER FLOATS over the conversation rather than sitting under it: the thread
  // scrolls the full height of the pane, under the card, and is padded at the bottom by
  // the card's own measured height so its last line always clears it.
  //
  // THE THREAD FADES OUT as it nears the card, margins included, so nothing reads beside
  // or under it, and at the pane's top edge the same way. A mask rather than a painted gradient: the pane's ground is a translucent
  // veil, and no colour laid on top would match it in every theme.
  const threadFade = `linear-gradient(to bottom, transparent, black ${FADE_TOP_PX}px, black calc(100% - ${dockHeight + FADE_ABOVE_PX}px), transparent calc(100% - ${Math.max(dockHeight - FADE_UNDER_PX, 0)}px))`
  return (
    <ChatCodeCopyContext.Provider value={codeCopy}>
    <FilePreviewContext.Provider value={previewFile}>
    <PromptColorContext.Provider value={promptColor}>
    <div
      className="relative h-full bg-surface-sunken"
      style={codeFontSize ? ({ '--chat-code-size': `${codeFontSize}px` } as CSSProperties) : undefined}
      onDragEnter={onDragEnter}
      onDragOver={(e) => { if (hasFiles(e)) e.preventDefault() }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX
          if (hiddenTurns > 0 && el.scrollTop < EARLIER_PX) showEarlier()
        }}
        className={`h-full overflow-y-auto ${loading ? 'invisible' : ''}`}
        style={{ maskImage: threadFade, WebkitMaskImage: threadFade }}
      >
        <div className="px-5 pt-5 flex flex-col gap-3" style={{ paddingBottom: dockHeight + DOCK_GAP_PX }}>
          {/* THE CONVERSATION OPENS ON WHO IS IN IT, once there is one: the empty view says
              it larger, in the middle, instead. */}
          {entries.length > 0 && headed && startedLabel && (
            <p className="pb-3 text-center text-xs text-text-secondary/70">{startedLabel}</p>
          )}
          {entries.length > 0 && !headed && (
            <div className="flex items-center gap-2.5 pb-3">
              <ClaudeCode className="h-6 w-6 flex-shrink-0" style={{ color: CLAUDE_CORAL }} />
              <div className="min-w-0">
                <ClaudeCodeTitle version={claudeCodeVersion} className="text-sm" />
                {startedLabel && <p className="text-xs text-text-secondary/70">{startedLabel}</p>}
              </div>
            </div>
          )}
          {hiddenTurns > 0 && (
            <div className="flex justify-center pb-2">
              <Button size="xs" tone="ghost" onClick={showEarlier}>{labels.earlier}</Button>
            </div>
          )}
          {shownTurns.map((turn, i) => (
            <TurnBlock
              signIn={signIn}
              arriving={turn.prompt ? !seenPrompts.has(turn.prompt.id) : false}
              avatar={!(typing && i === shownTurns.length - 1)}
              key={turn.prompt?.id ?? `head-${turn.entries[0]?.id}`}
              turn={turn}
              toolDetail={toolDetail}
              diffs={diffs}
              highlight={highlight}
              highlightLines={highlightLines}
              stickyPrompt={stickyPrompt}
              scrollRef={scrollRef}
              timestamps={timestamps}
              formatTime={formatTime}
              toolGroupLabel={labels.toolGroup}
              filesGroupLabel={labels.filesGroup}
              diffTruncatedLabel={labels.diffTruncated}
              diffShowAllLabel={labels.diffShowAll}
              diffCloseLabel={labels.diffClose}
            />
          ))}
          {question && onAnswer && (
            <ChatQuestion
              key={question.token}
              question={question}
              labels={{ ...labels.question, showTerminal: labels.showTerminal }}
              onAnswer={onAnswer}
              onShowTerminal={onShowTerminal}
              busy={answering}
              tint={QUESTION_TINT}
            />
          )}
          {typing && (
            <div className="animate-fade-in motion-reduce:animate-none">
              <ReplyRow>
                <div className="flex"><TypingBubble label={waking ? labels.waking ?? labels.working : labels.working} /></div>
              </ReplyRow>
            </div>
          )}
        </div>
      </div>

      {/* AN EMPTY SESSION shows Claude Code's mark, centred in what the composer leaves
          of the pane, not in the pane itself. */}
      {loading && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center justify-center gap-3 px-5 text-center"
          style={{ bottom: dockHeight }}
        >
          <Loader variant="wave" size="md" tone="accent" label={labels.loading} />
          {labels.loading && <p className="text-sm text-text-secondary/60">{labels.loading}</p>}
        </div>
      )}
      {!loading && entries.length === 0 && !working && !question && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center justify-center gap-5 px-5 text-center"
          style={{ bottom: dockHeight }}
        >
          <ClaudeCodeMascot greeting={labels.greeting} className="h-24 w-24" />
          <div className="flex flex-col items-center gap-1.5">
            <ClaudeCodeTitle version={claudeCodeVersion} className="text-base" />
            <p className="text-sm text-text-secondary/60">{labels.empty}</p>
          </div>
          {/* The overlay lets clicks through; the offer is the one thing on it to press. */}
          {contextOffer && (
            <div className={`pointer-events-auto flex max-w-sm flex-col items-center gap-3 rounded-xl border border-line ${RAISED_PLATE} px-4 py-3 animate-fade-in motion-reduce:animate-none`}>
              <div className="flex items-start gap-2 text-left">
                {(() => {
                  const Mark = contextOffer.icon ?? History
                  return <Mark className="mt-0.5 h-4 w-4 flex-shrink-0 text-accent" />
                })()}
                <p className="text-sm text-ink">{contextOffer.text}</p>
              </div>
              <div className="flex gap-2">
                <Button size="xs" tone="ghost" onClick={contextOffer.onDecline} disabled={contextOffer.busy}>{contextOffer.decline}</Button>
                <Button size="xs" tone="accent" onClick={contextOffer.onAccept} busy={contextOffer.busy}>{contextOffer.accept}</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* The dock lets clicks through everywhere but on what it holds, so the thread under
          its empty margins stays scrollable and selectable. */}
      <div ref={dockRef} className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-5">
        <div className="pointer-events-auto relative mx-auto flex max-w-3xl flex-col gap-2">
          {waiting && !question && (
            <div className={`overflow-hidden rounded-xl ${RAISED_PLATE} animate-fade-in motion-reduce:animate-none`}>
              <div className="flex items-center gap-3 border border-orange/30 bg-orange/10 rounded-xl px-3 py-2">
                <CircleAlert className="w-4 h-4 flex-shrink-0 text-orange" />
                <span className="flex-1 text-xs text-ink">{labels.waiting}</span>
                <Button size="xs" tone="solid" icon={SquareTerminal} onClick={onShowTerminal}>{labels.showTerminal}</Button>
              </div>
            </div>
          )}

          <div ref={composerRef} className="relative">
            {queueShown && (
              // The `/` menu's place and motion: it rises from the card it belongs to.
              <div className="absolute inset-x-0 bottom-full z-20 pb-2 animate-fade-in motion-reduce:animate-none">
                <ChatQueueCard prompts={queue} labels={labels.queue} />
              </div>
            )}
            {backgroundShown && (
              <div className="absolute inset-x-0 bottom-full z-20 pb-2 animate-fade-in motion-reduce:animate-none">
                <ChatBackgroundCard agents={background} labels={labels.background} />
              </div>
            )}
            {emojiOpen && (
              <div className="absolute inset-x-0 bottom-full z-20 pb-2 animate-fade-in motion-reduce:animate-none">
                <ChatEmojiMenu emojis={emojis} highlighted={emojiHighlighted} onPick={pickEmoji} onHover={setEmojiHighlighted} />
              </div>
            )}
            {menuOpen && (
              // Rises into place from the card it belongs to, on opening only: filtering
              // as the name is typed keeps it mounted, so it does not replay.
              <div className="absolute inset-x-0 bottom-full z-20 pb-2 animate-fade-in motion-reduce:animate-none">
                <ChatCommandMenu
                  commands={matches}
                  highlighted={highlighted}
                  onPick={pick}
                  onHover={setHighlighted}
                  interactiveHint={labels.interactiveCommand}
                />
              </div>
            )}
            {/* THE CARD IS THE FIELD: the textarea draws no outline of its own, and focus
                lights the card's border instead. Opaque and raised, because it floats
                over the thread; no shadow, the plate and the frost around it are enough. The attachments sit inside it, above the text. The
                two buttons sit in an 8px inset from the card's edges, and the textarea's
                padding is sized to their 28px so a single line sits centred between them. */}
            {/* WHAT SCROLLS UNDER THE CARD IS BLURRED as it nears it: a frost 10px wider than
                the card on every side and down to the pane's foot, fading in over its first
                10px so the thread goes soft rather than hitting an edge. */}
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-2.5 -top-2.5 -bottom-5 backdrop-blur-md [mask-image:linear-gradient(to_bottom,transparent,black_10px)]"
            />
            {/* THE BORDER WEARS THE PLATE'S OWN COLOUR at rest, so the card reads as one
                surface, and only the focus draws its edge. */}
            {/* ONE LINE IS A PILL, as the prompts it sends are: the card is fully round while
                it holds a single line, its round buttons at either end, and takes the softer
                card corners back once the text wraps or a file is attached. */}
            <div
              ref={fieldCardRef}
              className={`relative ${composerOneLine && attachments.length === 0 ? 'rounded-full' : 'rounded-2xl'} border ${RAISED_PLATE} [border-color:color-mix(in_srgb,rgb(var(--c-bg-tertiary)),rgb(var(--c-ink))_var(--c-plate-lift,9%))] p-2 transition-colors focus-within:[border-color:var(--prompt-focus)]`}
              style={{ '--prompt-focus': promptFill(promptColor) } as CSSProperties}
            >
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2.5 px-1 pb-2.5 pt-1.5">
                  {attachments.map((a) => (
                    <AttachmentTile key={a.path} attachment={a} removeLabel={labels.removeAttachment} onRemove={() => removeAttachment(a.path)} />
                  ))}
                </div>
              )}
              <div className="flex items-end gap-1.5">
                {/* THE AGENTS AT WORK IN THE BACKGROUND, first in the row: a wave rather
                    than a glyph, since what it says is that something is running. How
                    many, on its corner, as the queue's button says it. */}
                {background.length > 0 && (
                  <span className="relative flex-shrink-0 animate-fade-in motion-reduce:animate-none">
                    <ButtonIcon
                      icon={WaveMark}
                      title={labels.background.open}
                      onClick={() => toggleCard('background')}
                      tone="ghost"
                      size="md"
                      active={backgroundShown}
                      round
                    />
                    {background.length > 1 && (
                      <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-medium tabular-nums leading-none text-on-brand">
                        {background.length}
                      </span>
                    )}
                  </span>
                )}
                {onPickFiles && (
                  <ButtonIcon icon={Paperclip} title={labels.attach} onClick={pickFiles} tone="ghost" size="md" round />
                )}
                {/* THE TEXT IS DRAWN BY THE MIRROR UNDER THE TEXTAREA, which is transparent
                    but for its caret: a textarea cannot colour part of its value, and a known
                    `/command` is drawn in the accent, with the rest of the highlighted
                    completion greyed after it for Tab to take. Both share every class that
                    decides where a glyph lands. */}
                <div className={`relative min-w-0 flex-1 ${onPickFiles || background.length > 0 ? '' : 'pl-2'}`}>
                  <div
                    ref={mirrorRef}
                    aria-hidden
                    className={`pointer-events-none absolute inset-0 overflow-hidden ${FIELD_TEXT} text-ink`}
                  >
                    {spans.map((span, i) => (span.command
                      ? <span key={i} style={{ color: promptHue(promptColor) }}>{span.text}</span>
                      : pasteSpans(span.text, pastes).map((part, j) => (part.paste ? <span key={`${i}.${j}`} style={{ color: promptHue(promptColor) }}>{part.text}</span> : part.text))))}
                    {ghost && <span className="text-text-secondary/40">{ghost}</span>}
                    {/* A trailing newline would collapse in the mirror and not in the textarea. */}
                    {draft.endsWith('\n') && '\u200b'}
                  </div>
                  <textarea
                    ref={inputRef}
                    value={draft}
                    rows={1}
                    onChange={(e) => { setDraft(e.target.value); setCaret(e.target.selectionStart) }}
                    onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
                    onKeyDown={onKeyDown}
                    onPaste={onPaste}
                    onScroll={(e) => { if (mirrorRef.current) mirrorRef.current.scrollTop = e.currentTarget.scrollTop }}
                    placeholder={labels.placeholder}
                    spellCheck={!draft.startsWith('/')}
                    className={`relative block w-full resize-none bg-transparent ${FIELD_TEXT} text-transparent caret-ink outline-none focus:outline-none focus-visible:outline-none focus:ring-0 placeholder:text-text-secondary/50`}
                  />
                </div>
                {/* The prompt's colour: what is sent here is drawn in it. */}
                <ButtonIcon icon={ArrowUp} title={labels.send} onClick={send} tone={ready ? 'accent' : 'solid'} fill={ready && promptColor !== 'accent' ? { color: promptFill(promptColor), ink: promptInk(promptColor) } : undefined} size="md" disabled={!ready} round />
                {queue.length > 0 && (
                  <span className="relative flex-shrink-0 animate-fade-in motion-reduce:animate-none">
                    <ButtonIcon
                      icon={ListOrdered}
                      title={labels.queue.open}
                      onClick={() => toggleCard('queue')}
                      tone="solid"
                      size="md"
                      active={queueShown}
                      round
                    />
                    {/* How many, on the button's corner: it says there is a queue before it
                        is opened. */}
                    <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-medium tabular-nums leading-none text-on-brand">
                      {queue.length}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {dragOver && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent/60 bg-accent/5">
          <span className="rounded-lg bg-bg-tertiary px-3 py-1.5 text-sm font-medium text-ink shadow-lg">{labels.dropFiles}</span>
        </div>
      )}
    </div>
    </PromptColorContext.Provider>
    </FilePreviewContext.Provider>
    </ChatCodeCopyContext.Provider>
  )
}

/** How a file of a given path is pictured (`ChatViewProps.previewFile`), so no turn passes it down. */
const FilePreviewContext = createContext<ChatViewProps['previewFile']>(undefined)

/**
 * A FILE, as a small picture in its own proportions. Every one has the same height, and only
 * a very long or very narrow picture is cropped. One nothing can preview, or not yet, is a
 * square with its type. The name is in the tooltip.
 */
function FilePicture({ path, bare = false }: { path: string; /** On a prompt's fill: no border, whose grey is the thread's. */ bare?: boolean }) {
  const preview = useContext(FilePreviewContext)
  const [src, setSrc] = useState<string | null>(null)
  const name = fileNameOf(path)
  useEffect(() => {
    let live = true
    setSrc(null)
    preview?.(path).then((image) => { if (live) setSrc(image) }).catch(() => {})
    return () => { live = false }
  }, [path, preview])
  return (
    <span
      title={name}
      className={`flex h-14 max-w-full flex-shrink-0 items-center justify-center overflow-hidden rounded-xl ${bare ? 'bg-black/15' : 'border border-line bg-surface'} ${src ? '' : 'w-14'}`}
    >
      {src
        ? <img src={src} alt={name} draggable={false} onError={() => setSrc(null)} className="h-full w-auto min-w-10 max-w-56 object-cover" />
        : <span role="img" aria-label={name}><FileTypeIcon name={name} size={32} /></span>}
    </span>
  )
}

/** A file waiting to go with the next message, inside the composer. */
function AttachmentTile({ attachment, removeLabel, onRemove }: { attachment: ChatAttachment; removeLabel: string; onRemove: () => void }) {
  return (
    <span className="relative max-w-full flex-shrink-0">
      <FilePicture path={attachment.path} />
      <ButtonIcon icon={X} title={`${removeLabel} : ${attachment.name}`} onClick={onRemove} tone="solid" size="2xs" round className="absolute -right-1.5 -top-1.5 shadow" />
    </span>
  )
}

/**
 * AN EVENT OF THE CONVERSATION, not a reply: the conversation compacted, a request
 * interrupted, a local command answering (`/cost`, `/model`). Neither side said it, so it
 * sits between them, as a messaging app marks a day: one line is a pill centred on a
 * rule, a longer output a card of its own, across both sides.
 */
/**
 * A PROMPT JUST SENT RISES INTO PLACE: faded in, a few pixels up, a touch small, grown
 * from its own corner by the composer. Once, when it mounts, and only for a prompt that
 * arrived while the thread was open (`arriving` in ChatView), never for the history. The
 * Web Animations API rather than a keyframe, so both Tailwind builds draw it alike.
 */
const PROMPT_ARRIVAL: Keyframe[] = [
  { opacity: 0, transform: 'translateY(12px) scale(0.96)' },
  { opacity: 1, transform: 'none' },
]

function ArrivingPrompt({ arrive, children }: { arrive: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!arrive || !el || typeof el.animate !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    el.animate(PROMPT_ARRIVAL, { duration: 260, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
    // Mount only: a prompt that has landed does not rise again on a later render.
  }, [])
  return <div ref={ref} className="flex origin-bottom-right justify-end">{children}</div>
}

/**
 * CLAUDE CODE'S SIGN-IN RAN OUT. Its own words said "run /login" and nothing in the chat
 * could: the reader had to find the terminal. The button sends `/login`, which opens in
 * the terminal (prompt-submit's INTERACTIVE_COMMANDS), where the sign-in itself happens.
 */
function SignInCard({ text, labels, onSignIn }: { text: string; labels?: ChatViewLabels['signIn']; onSignIn: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-[22px] bg-orange/10 px-5 py-4" role="alert">
      <CircleAlert className="h-5 w-5 flex-shrink-0 text-orange" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{labels?.title ?? text}</p>
        {labels && <p className="mt-0.5 text-xs text-text-secondary">{labels.hint}</p>}
      </div>
      <Button onClick={onSignIn}>{labels?.action ?? '/login'}</Button>
    </div>
  )
}

function NoticeLine({ text }: { text: string }) {
  const oneLine = !text.includes('\n') && text.length <= 80
  if (oneLine) {
    return (
      <div className="flex items-center gap-3 py-1" role="note">
        <span aria-hidden className="h-px flex-1 bg-line-subtle" />
        <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full bg-ink/5 px-3 py-1 text-xs text-text-secondary">
          <Info className="h-3.5 w-3.5 flex-shrink-0 text-icon" />
          <span className="min-w-0 truncate" title={text}>{text}</span>
        </span>
        <span aria-hidden className="h-px flex-1 bg-line-subtle" />
      </div>
    )
  }
  return (
    <div className="flex items-start gap-2.5 rounded-[22px] border border-line-subtle px-5 py-4" role="note">
      <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-icon" />
      <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[11px] leading-[1.6] text-text-secondary">{text}</pre>
    </div>
  )
}

type ChatUserEntry = Extract<ChatViewEntry, { kind: 'user' }>

/**
 * The conversation as turns: each prompt with everything that answered it, up to the
 * next. What came before the first prompt (a notice, a resumed session's tail) has none.
 */
function groupTurns(entries: ChatViewEntry[]): { prompt: ChatUserEntry | null; entries: ChatViewEntry[] }[] {
  const turns: { prompt: ChatUserEntry | null; entries: ChatViewEntry[] }[] = []
  for (const entry of entries) {
    if (entry.kind === 'user') turns.push({ prompt: entry, entries: [] })
    else if (turns.length) turns[turns.length - 1].entries.push(entry)
    else turns.push({ prompt: null, entries: [entry] })
  }
  return turns
}

/**
 * One turn, and THE PROMPT THAT STARTED IT KEPT IN SIGHT: once its bubble has scrolled
 * out at the top, a two-line reminder of it stays pinned there for as long as the turn
 * fills the view, and the next turn's own pushes it out. Scrolling back up brings the
 * earlier ones back the same way. A click on it goes back to the bubble, to read it whole.
 *
 * The reminder is sticky inside the turn's own box, which is what makes the next turn
 * push it out rather than slide under it. It takes no room in the flow (a negative margin
 * of its own measured height, on what follows it): it shows and hides as the bubble goes out and comes back,
 * and the thread under it must not move when it does.
 */
function ChatTurn({ prompt, scrollRef, stamp, arrive, children }: { prompt: ChatUserEntry; scrollRef: RefObject<HTMLDivElement | null>; stamp?: Stamp; arrive: boolean; children: ReactNode }) {
  const bubbleRef = useRef<HTMLDivElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const [pinned, setPinned] = useState(false)
  const [pinHeight, setPinHeight] = useState(0)
  // The clamp marks a long wrapped line with an ellipsis, but a cut on a line break may
  // show none: the reminder keeps the prompt's first two lines and marks the rest itself.
  // Of pictures alone, their names: the reminder is two lines of text.
  const { text, pictures } = splitPromptPictures(prompt.text)
  const lines = (text.trim() || pictures.map(fileNameOf).join(', ')).split('\n')
  const reminder = lines.length > 2 ? `${lines.slice(0, 2).join('\n')}…` : lines.join('\n')

  // Read off the geometry on every scroll rather than from an IntersectionObserver: one
  // only speaks when its target crosses the edge, and a jump (the thread opening at its
  // end, a click on a reminder) carries a bubble from above the view to below it without
  // ever crossing, leaving the reminder of a turn not even on screen marked as shown.
  useEffect(() => {
    const bubble = bubbleRef.current
    const root = scrollRef.current
    if (!bubble || !root) return
    const update = () => setPinned(bubble.getBoundingClientRect().bottom < root.getBoundingClientRect().top)
    update()
    root.addEventListener('scroll', update, { passive: true })
    return () => root.removeEventListener('scroll', update)
  }, [scrollRef])

  useLayoutEffect(() => {
    const el = pinRef.current
    if (!el) return
    setPinHeight(el.offsetHeight)
    const observer = new ResizeObserver(() => setPinHeight(el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="relative">
      <div
        ref={pinRef}
        aria-hidden={!pinned}
        className={`pointer-events-none sticky top-0 z-10 flex justify-end pt-5 pb-4 transition-opacity duration-150 motion-reduce:transition-none ${pinned ? 'opacity-100' : 'opacity-0'}`}
      >
        {/* The thread blurs under it, fading out below, as it does under the composer. */}
        <div
          aria-hidden
          className="absolute -inset-x-2.5 inset-y-0 backdrop-blur-md [mask-image:linear-gradient(to_top,transparent,black_16px)]"
        />
        {/* The prompt's own bubble, the same plate and the same shape as in the thread: no
            border, no shadow, only clamped to two lines. */}
        <PromptBubble
          as="button"
          clamp
          tabIndex={pinned ? 0 : -1}
          onClick={() => bubbleRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
          className={`relative text-left ${pinned ? 'pointer-events-auto' : ''}`}
        >
          {reminder}
        </PromptBubble>
      </div>
      {/* The turn's content is pulled up under the reminder, not the reminder given a
          negative margin: sticky is held inside the turn by its margin box, and a margin
          box of no height would ride over the next turn's prompt before leaving. */}
      <div className="flex flex-col gap-3" style={{ marginTop: -pinHeight }}>
        <div ref={bubbleRef} className="scroll-mt-3">
          <MessageLine entry={prompt} stamp={stamp} arrive={arrive} />
        </div>
        {children}
      </div>
    </section>
  )
}

/** A message's time, written by the caller, and whether it waits for the pointer. */
interface Stamp {
  text: string
  hover: boolean
}

type ChatTurnData = ReturnType<typeof groupTurns>[number]

interface TurnBlockProps {
  turn: ChatTurnData
  toolDetail: 'all' | 'changes' | 'grouped'
  diffs: ChatDiffDisplay
  highlight?: ChatHighlighter
  highlightLines?: ChatLineHighlighter
  stickyPrompt: boolean
  scrollRef: RefObject<HTMLDivElement | null>
  timestamps: 'never' | 'hover' | 'always'
  formatTime?: (at: number) => string
  toolGroupLabel: string
  filesGroupLabel: ChatViewLabels['filesGroup']
  diffTruncatedLabel: string
  diffShowAllLabel: string
  diffCloseLabel: string
  /** False on the last turn while the typing bubble shows: one avatar, at the foot. */
  avatar: boolean
  /** The sign-in card's words and its button's act (sends `/login`). */
  signIn: { labels?: ChatViewLabels['signIn']; onSignIn: () => void }
  /** Its prompt arrived while the thread was open: it rises in (`ArrivingPrompt`). */
  arriving: boolean
}

/**
 * ONE TURN, RE-RENDERED ONLY WHEN IT CHANGED. Every push hands the view a new list,
 * regrouped into new turn objects: a turn is the same when its prompt and each of its
 * entries are the same objects (the transcript replaces an entry, never mutates it),
 * and the turns before the one being written are, so they are skipped.
 */
const TurnBlock = memo(function TurnBlock({
  turn, toolDetail, diffs, highlight, highlightLines, stickyPrompt, scrollRef, timestamps, formatTime,
  toolGroupLabel, filesGroupLabel, diffTruncatedLabel, diffShowAllLabel, diffCloseLabel, avatar, signIn, arriving,
}: TurnBlockProps) {
  // A message's time, as `timestamps` says, or nothing.
  const stamp = (at: number | undefined): Stamp | undefined =>
    timestamps === 'never' || at === undefined || !formatTime ? undefined : { text: formatTime(at), hover: timestamps === 'hover' }
  const card = (diff: ChatDiffData, key?: string) => (
    <ChatDiffCard key={key} diff={diff} highlightLines={highlightLines} truncatedLabel={diffTruncatedLabel} showAllLabel={diffShowAllLabel} closeLabel={diffCloseLabel} display={diffs} />
  )
  const lines = shapeEntries(turn.entries, toolDetail).map((entry) =>
    entry.kind === 'notice' || entry.kind === 'signin' ? null :
    entry.kind === 'group' ? <ToolGroup key={entry.id} tools={entry.tools} label={toolGroupLabel} />
    : entry.kind === 'files' ? <FilesGroup key={entry.id} tools={entry.tools} label={filesGroupLabel}>{entry.tools.map((tool) => card(tool.diff!, tool.id))}</FilesGroup>
    : entry.kind === 'tool' && entry.answers?.length ? <AnsweredQuestion key={entry.id} answers={entry.answers} />
    : entry.kind === 'tool' && entry.diff ? card(entry.diff, entry.id)
    : entry.kind === 'tool' && entry.diffs?.length ? (
      <CommandFilesGroup key={entry.id} entry={entry} label={filesGroupLabel}>{entry.diffs.map((diff) => card(diff, diff.path))}</CommandFilesGroup>
    )
    : entry.kind === 'tool' ? <ToolLine key={entry.id} entry={entry} />
      : <MessageLine key={entry.id} entry={entry} highlight={highlight} stamp={stamp(entry.at)} />
  )
  // An event of the conversation (`NoticeLine`) is no reply of Claude's: it leaves the
  // avatar's row and spans both sides, and what Claude says after it starts a new row.
  // Only the last row may give its avatar to the typing bubble below it.
  const shaped = shapeEntries(turn.entries, toolDetail)
  const blocks: ReactNode[] = []
  let row: ReactNode[] = []
  const closeRow = (last: boolean) => {
    if (row.length > 0) blocks.push(<ReplyRow key={`row-${blocks.length}`} avatar={last ? avatar : true}>{row}</ReplyRow>)
    row = []
  }
  shaped.forEach((entry, i) => {
    if (entry.kind === 'notice') {
      closeRow(false)
      blocks.push(<NoticeLine key={entry.id} text={entry.text} />)
    } else if (entry.kind === 'signin') {
      closeRow(false)
      blocks.push(<SignInCard key={entry.id} text={entry.text} labels={signIn.labels} onSignIn={signIn.onSignIn} />)
    } else row.push(lines[i])
  })
  closeRow(true)
  const reply = blocks.length === 0 ? null : blocks.length === 1 ? blocks[0] : <div className="flex flex-col gap-1.5">{blocks}</div>
  if (!turn.prompt) return reply
  return stickyPrompt
    ? <ChatTurn prompt={turn.prompt} scrollRef={scrollRef} stamp={stamp(turn.prompt.at)} arrive={arriving}>{reply}</ChatTurn>
    : <><MessageLine entry={turn.prompt} stamp={stamp(turn.prompt.at)} arrive={arriving} />{reply}</>
}, (a, b) => {
  for (const key of Object.keys(a) as (keyof TurnBlockProps)[]) {
    if (key === 'turn') continue
    if (a[key] !== b[key]) return false
  }
  if (a.turn.prompt !== b.turn.prompt || a.turn.entries.length !== b.turn.entries.length) return false
  return a.turn.entries.every((e, i) => e === b.turn.entries[i])
})

/** The time under a message, on its side of the thread. */
function StampLine({ stamp, align }: { stamp: Stamp; align: 'start' | 'end' }) {
  return (
    <span
      className={`text-[10px] tabular-nums text-text-secondary/50 ${align === 'end' ? 'self-end' : 'self-start'} ${
        stamp.hover ? 'opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none' : ''
      }`}
    >
      {stamp.text}
    </span>
  )
}

/**
 * The colours a prompt can be filled with: the theme's own, so every theme recolours them.
 * Solid, with the text the theme puts on a brand fill: `accent` is exactly the composer's
 * send button (`ButtonIcon`'s `accent` tone), which is what makes it the default.
 */
export type ChatPromptColor = 'accent' | 'blue' | 'purple' | 'green' | 'orange' | 'teal' | 'cyan' | 'red'

/**
 * A PROMPT'S FILL, AS THE THEME WANTS IT: the hue mixed toward black on a dark theme, so
 * white text reads on it, and toward white on a light one, so dark text does. The mix,
 * the base and the ink are three variables the app sets with the theme
 * (`--prompt-mix`, `--prompt-base`, `--prompt-ink`); the fallbacks are the dark theme's.
 */
export function promptFill(color: ChatPromptColor): string {
  // THE ACCENT STAYS THE ACCENT: it is the send button's colour, and the default.
  if (color === 'accent') return 'rgb(var(--c-accent))'
  return `color-mix(in srgb, rgb(var(--c-${color})), rgb(var(--prompt-base, 0 0 0)) var(--prompt-mix, 0%))`
}

/**
 * The prompt's colour as INK, on the composer's own ground: a command or a paste in the text
 * box. The hue itself and not `promptFill`, which a light theme mixes toward white for a
 * bubble's ground and would leave pale as text.
 */
export function promptHue(color: ChatPromptColor): string {
  return `rgb(var(--c-${color}))`
}

/** The text on a prompt's fill: the brand's own over the accent, the theme's over the others. */
export function promptInk(color: ChatPromptColor): string {
  return color === 'accent' ? 'rgb(var(--c-on-brand))' : 'rgb(var(--prompt-ink, 255 255 255))'
}

/** Read by every prompt bubble, the pinned reminder's included, so no turn passes it down. */
const PromptColorContext = createContext<ChatPromptColor>('accent')

/**
 * A human prompt's bubble. ONE LINE IS A PILL: a prompt that fits on a single line is
 * fully round, and only a prompt that wraps or breaks keeps the softer card corners,
 * which a pill's would eat into. Measured rather than guessed from the text, since the
 * column's width decides where a line wraps: a ResizeObserver re-reads it when the pane
 * is resized.
 */
function PromptBubble({
  as = 'div',
  clamp = false,
  className = '',
  children,
  ...rest
}: {
  as?: 'div' | 'button'
  /** Two lines at most, ellipsed: the pinned reminder. */
  clamp?: boolean
  className?: string
  children: ReactNode
  tabIndex?: number
  onClick?: () => void
}) {
  const ref = useRef<HTMLElement | null>(null)
  const [oneLine, setOneLine] = useState(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const style = getComputedStyle(el)
      const line = parseFloat(style.lineHeight) || 20
      const inner = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      setOneLine(inner < line * 1.5)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const color = useContext(PromptColorContext)
  const fill = { backgroundColor: promptFill(color), color: promptInk(color) }
  const classes = `max-w-[80%] break-words px-3.5 py-2 text-sm leading-5 ${
    // 18px and not `rounded-full`: half of the line's 36px. A 9999px corner beside a small
    // one makes the browser scale every corner of the box down, the small one to nothing.
    // Wrapped, Claude's bubbles' own 22px: the two sides of the thread round alike.
    oneLine ? 'rounded-[18px]' : 'rounded-[22px]'
  } rounded-br-md ${clamp ? 'overflow-hidden' : 'whitespace-pre-wrap'} ${className}`.trim()
  const content = clamp ? <span className="line-clamp-2 whitespace-pre-wrap">{children}</span> : children
  return as === 'button' ? (
    <button type="button" ref={(el) => { ref.current = el }} className={classes} style={fill} {...rest}>{content}</button>
  ) : (
    <div ref={(el) => { ref.current = el }} className={classes} style={fill}>{content}</div>
  )
}

/**
 * CLAUDE'S SIDE OF THE CONVERSATION, as a messaging app draws it: its bubbles, cards and
 * actions in one column, with its avatar at the foot, facing the prompts on the right.
 * The bubbles take the column's whole width: they hold code and lists, not one-liners.
 */
const REPLY_BUBBLE = 'min-w-0 rounded-[22px] bg-ink/[0.07] px-5 py-4'

/** A bubble of Claude's, its corners as its place in the run says (`useReplyCorners`). */
function ReplyBubble({ children, className = '' }: { children: ReactNode; className?: string }) {
  const corners = useReplyCorners()
  return <div className={`${REPLY_BUBBLE} ${corners} ${className}`.trim()}>{children}</div>
}

/**
 * A QUESTION CLAUDE ASKED AND THE PERSON ANSWERED, once it is behind them: one of
 * Claude's bubbles, washed orange like the question it was (QUESTION_TINT), each question summed up on one line over the answer it got. The
 * question in full is the line's tooltip.
 */
function AnsweredQuestion({ answers }: { answers: NonNullable<ChatToolEntry['answers']> }) {
  return (
    <ReplyBubble className="flex flex-col gap-3 !bg-orange/10">
      {answers.map((a, i) => (
        <div key={i} className="min-w-0">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-orange" title={a.question}>
            <MessageCircleQuestion className="h-3.5 w-3.5 flex-shrink-0 text-orange" />
            <span className="truncate">{a.question}</span>
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-ink">{a.answer}</p>
        </div>
      ))}
    </ReplyBubble>
  )
}

/** `avatar: false` keeps its place empty: the typing bubble under it wears the avatar. */
function ReplyRow({ children, avatar = true }: { children: ReactNode; avatar?: boolean }) {
  return (
    <div className="flex items-end gap-2">
      <span aria-hidden className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${avatar ? 'bg-ink/10' : ''}`}>
        {avatar && <Claude className="h-[18px] w-[18px]" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5"><ReplyRun>{children}</ReplyRun></div>
    </div>
  )
}

function MessageLine({ entry, highlight, stamp, arrive = false }: { entry: Extract<ChatViewEntry, { kind: 'user' | 'assistant' }>; highlight?: ChatHighlighter; stamp?: Stamp; arrive?: boolean }) {
  if (entry.kind === 'user') {
    const { text, pictures } = splitPromptPictures(entry.text)
    return (
      <div className="group flex flex-col gap-1">
        <ArrivingPrompt arrive={arrive}>
          <PromptBubble>
            {/* In the bubble, over the words. Drawn out a little into its padding, so the
                space around them is the same on every side. */}
            {pictures.length > 0 && (
              <span className={`-mx-1 flex flex-wrap gap-1.5 pt-0.5 ${text ? 'pb-2' : 'pb-0.5'}`}>
                {pictures.map((path, i) => <FilePicture key={`${i}:${path}`} path={path} bare />)}
              </span>
            )}
            {text}
          </PromptBubble>
        </ArrivingPrompt>
        {stamp && <StampLine stamp={stamp} align="end" />}
      </div>
    )
  }
  // The `★ Insight` asides Claude frames in its text, and the documents a skill frames
  // in `━━━` rules, are cards of their own.
  const parts = splitInsights(entry.text)
  const body = parts.length === 1 && parts[0].kind === 'text'
    ? <ReplyBubble className="break-words"><ChatMarkdown text={entry.text} highlight={highlight} /></ReplyBubble>
    : (
      <div className="flex min-w-0 flex-col gap-1.5 break-words">
        <ReplyRun>{parts.map((part, i) => part.kind === 'insight'
          ? <ChatInsightCard key={i} text={part.text} highlight={highlight} />
          : part.kind === 'banner'
            ? <ChatBannerCard key={i} title={part.title} text={part.text} highlight={highlight} />
            : <ReplyBubble key={i}><ChatMarkdown text={part.text} highlight={highlight} /></ReplyBubble>)}</ReplyRun>
      </div>
    )
  if (!stamp) return body
  return (
    <div className="group flex min-w-0 flex-col gap-1">
      {body}
      <StampLine stamp={stamp} align="start" />
    </div>
  )
}

/**
 * THE FILES CLAUDE EDITED, ON ONE PILL: how many, their names, the lines added and
 * removed, and the run's mark (the last call's, as `ToolGroup`). It opens on their diff
 * cards, each drawn as the diff setting says.
 */
function FilesGroup({ tools, label, children }: { tools: ChatToolEntry[]; label: ChatViewLabels['filesGroup']; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const running = tools.some((t) => t.status === 'running')
  const failed = tools[tools.length - 1]?.status === 'error'
  const paths = [...new Set(tools.map((t) => t.diff!.path))]
  const names = paths.map((p) => p.split('/').pop()).join(', ')
  const added = tools.reduce((n, t) => n + t.diff!.added, 0)
  const removed = tools.reduce((n, t) => n + t.diff!.removed, 0)
  const corners = useReplyCorners()
  return (
    <div className="text-[13px]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`flex w-full h-8 min-w-0 items-center gap-2 rounded-2xl ${corners} ${open ? 'rounded-br-md' : ''} bg-ink/5 pl-2.5 pr-3 text-left text-text-secondary hover:bg-ink/10`}
      >
        {running ? (
          <Loader variant="spin" size="xs" tone="muted" className="flex-shrink-0" />
        ) : failed ? (
          <CircleAlert className="w-3.5 h-3.5 flex-shrink-0 text-red" />
        ) : (
          <FilePen className="w-3.5 h-3.5 flex-shrink-0 text-icon" />
        )}
        <span className="flex-shrink-0 font-medium text-ink">{(paths.length === 1 ? label.one : label.other).replace('{count}', String(paths.length))}</span>
        <span className="min-w-0 truncate font-mono text-text-secondary/70" title={paths.join('\n')}>{names}</span>
        <span className="flex-shrink-0 font-mono tabular-nums"><span className="text-green">+{added}</span> <span className="text-red">-{removed}</span></span>
        <ChevronRight className={`ml-auto w-3.5 h-3.5 flex-shrink-0 text-icon transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="mt-1.5 flex flex-col gap-1.5"><ReplyRunUnder>{children}</ReplyRunUnder></div>}
    </div>
  )
}

/**
 * A COMMAND THAT CHANGED FILES (a formatter, a codemod, a script), on the same pill as the
 * files Claude edited: its mark, the command, the lines it added and removed. It opens on
 * the diff cards of the files it touched.
 */
function CommandFilesGroup({ entry, label, children }: { entry: ChatToolEntry; label: ChatViewLabels['filesGroup']; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const diffs = entry.diffs ?? []
  const added = diffs.reduce((n, d) => n + d.added, 0)
  const removed = diffs.reduce((n, d) => n + d.removed, 0)
  const paths = [...new Set(diffs.map((d) => d.path))]
  const names = paths.map((p) => p.split('/').pop()).join(', ')
  const corners = useReplyCorners()
  return (
    <div className="text-[13px]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        // Named for what it did to the files, as `FilesGroup` is: the command that did it
        // ("Bash python3 - <<'PY'") said nothing a reader wanted, and stays in the tooltip.
        className={`flex w-full h-8 min-w-0 items-center gap-2 rounded-2xl ${corners} ${open ? 'rounded-br-md' : ''} bg-ink/5 pl-2.5 pr-3 text-left text-text-secondary hover:bg-ink/10`}
        title={[`${entry.name} ${entry.summary}`, ...paths].join('\n')}
      >
        {entry.status === 'running' ? (
          <Loader variant="spin" size="xs" tone="muted" className="flex-shrink-0" />
        ) : entry.status === 'error' ? (
          <CircleAlert className="w-3.5 h-3.5 flex-shrink-0 text-red" />
        ) : (
          <FilePen className="w-3.5 h-3.5 flex-shrink-0 text-icon" />
        )}
        <span className="flex-shrink-0 font-medium text-ink">{(paths.length === 1 ? label.one : label.other).replace('{count}', String(paths.length))}</span>
        <span className="min-w-0 truncate font-mono text-text-secondary/70">{names}</span>
        <span className="flex-shrink-0 font-mono tabular-nums"><span className="text-green">+{added}</span> <span className="text-red">-{removed}</span></span>
        <ChevronRight className={`ml-auto w-3.5 h-3.5 flex-shrink-0 text-icon transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="mt-1.5 flex flex-col gap-1.5"><ReplyRunUnder>{children}</ReplyRunUnder></div>}
    </div>
  )
}

/**
 * A RUN OF TOOL CALLS ON ONE LINE (`toolDetail: 'grouped'`): how many, which tools, and
 * how the run is going: a spinner while one runs, then the mark of the LAST call. A call
 * that failed and was retried with success is settled: the run reads green, and the error
 * stays on that call's own line, once the run is opened. It opens on the run's own lines,
 * each as `ToolLine` draws it.
 */
function ToolGroup({ tools, label }: { tools: ChatToolEntry[]; label: string }) {
  const [open, setOpen] = useState(false)
  const running = tools.some((t) => t.status === 'running')
  const failed = tools[tools.length - 1]?.status === 'error'
  const errors = tools.filter((t) => t.status === 'error').length
  // Alone, the call says itself: its tool, then what it ran on, instead of "1 actions".
  const single = tools.length === 1 ? tools[0] : null
  const names = single ? single.summary : [...new Set(tools.map((t) => t.name))].join(', ')
  const corners = useReplyCorners()
  const head = (
    <>
      {running ? (
        <Loader variant="spin" size="xs" tone="muted" className="flex-shrink-0" />
      ) : failed ? (
        <CircleAlert className="w-3.5 h-3.5 flex-shrink-0 text-red" />
      ) : (
        <Check className="w-3.5 h-3.5 flex-shrink-0 text-green" />
      )}
      <ToolMarkStack names={tools.map((t) => t.name)} />
      <span className="flex-shrink-0 font-medium text-ink">{single ? single.name : label.replace('{count}', String(tools.length))}</span>
      <span className="min-w-0 truncate font-mono text-text-secondary/70" title={names}>{names}</span>
      {open && errors > 0 && (
        <span className="ml-auto flex flex-shrink-0 items-center gap-1 text-xs text-red"><CircleAlert className="h-3 w-3" />{errors}</span>
      )}
      <ChevronRight className={`${open && errors > 0 ? '' : 'ml-auto'} w-3.5 h-3.5 flex-shrink-0 text-icon transition-transform ${open ? 'rotate-90' : ''}`} />
    </>
  )
  if (!open) {
    return (
      <div className="text-[13px]">
        {/* A PILL UNDER THE BUBBLES: the run is a footnote to what Claude says, opened on demand. */}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          // THE COLUMN'S WIDTH, for one call as for several: a row like the bubbles around it.
          className={`flex h-8 w-full min-w-0 items-center gap-2 rounded-2xl ${corners} bg-ink/5 pl-2.5 pr-3 text-left text-text-secondary hover:bg-ink/10`}
        >
          {head}
        </button>
      </div>
    )
  }
  // OPENED, THE PILL BECOMES A PANEL: its own line is the head, each call a row under a
  // hairline. One surface rather than a list hanging off the pill: the run reads as one
  // thing, and a long one stays compact.
  return (
    <div className={`overflow-hidden rounded-2xl ${corners} bg-ink/[0.07] text-[13px]`}>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-expanded
        // The closed pill's own box, to the pixel: opening moves nothing.
        className="flex h-8 w-full min-w-0 items-center gap-2 pl-2.5 pr-3 text-left text-text-secondary hover:bg-ink/5"
      >
        {head}
      </button>
      {tools.map((tool) => <ToolRow key={tool.id} entry={tool} />)}
    </div>
  )
}

/**
 * One call of an opened run: how it ended, the tool, the argument it ran on. A failed one
 * says why under its line; a finished one opens on its output, sunk in the panel.
 */
function ToolRow({ entry }: { entry: ChatToolEntry }) {
  const [open, setOpen] = useState(false)
  const canOpen = Boolean(entry.output)
  const why = entry.status === 'error' ? entry.output?.trim().split('\n')[0] : undefined
  return (
    <div className="border-t border-ink/[0.06]">
      <button
        type="button"
        onClick={() => canOpen && setOpen(!open)}
        aria-expanded={canOpen ? open : undefined}
        className={`flex w-full min-w-0 items-center gap-2 py-2 pl-2.5 pr-3 text-left ${canOpen ? 'hover:bg-ink/5' : 'cursor-default'}`}
      >
        {entry.status === 'running' ? (
          <Loader variant="spin" size="xs" tone="muted" className="flex-shrink-0" />
        ) : entry.status === 'error' ? (
          <CircleAlert className="w-3.5 h-3.5 flex-shrink-0 text-red" />
        ) : (
          <Check className="w-3.5 h-3.5 flex-shrink-0 text-green" />
        )}
        <span className="flex-shrink-0 font-medium text-ink">{entry.name}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-text-secondary" title={entry.summary}>{entry.summary}</span>
        {canOpen ? <ChevronRight className={`w-3.5 h-3.5 flex-shrink-0 text-icon transition-transform ${open ? 'rotate-90' : ''}`} /> : <span className="w-3.5 flex-shrink-0" />}
      </button>
      {why && !open && <p className="truncate pb-2 pl-8 pr-3 font-mono text-xs text-red" title={why}>{why}</p>}
      {open && entry.output && (
        <pre className="mb-2 ml-8 mr-1.5 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-surface-sunken px-3.5 py-2.5 font-mono text-xs leading-relaxed text-text-secondary">
          {entry.output}
        </pre>
      )}
    </div>
  )
}

/**
 * One tool call, on one line: what it was, the argument that says what it did, and how
 * it ended. The output is folded away — it is the terminal's business, and a chat that
 * printed every file it read would be a terminal with more padding.
 */
function ToolLine({ entry }: { entry: Extract<ChatViewEntry, { kind: 'tool' }> }) {
  const [open, setOpen] = useState(false)
  const canOpen = Boolean(entry.output)
  return (
    <div className="text-xs">
      <button
        type="button"
        onClick={() => canOpen && setOpen(!open)}
        aria-expanded={canOpen ? open : undefined}
        className={`flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left text-text-secondary ${canOpen ? 'hover:bg-ink/5' : 'cursor-default'}`}
      >
        {entry.status === 'running' ? (
          <Loader variant="spin" size="xs" tone="muted" className="flex-shrink-0" />
        ) : entry.status === 'error' ? (
          <CircleAlert className="w-3.5 h-3.5 flex-shrink-0 text-red" />
        ) : (
          <Check className="w-3.5 h-3.5 flex-shrink-0 text-green" />
        )}
        <ToolMarkStack names={[entry.name]} />
        <span className="flex-shrink-0 font-medium text-ink">{entry.name}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-text-secondary/70" title={entry.summary}>{entry.summary}</span>
        {canOpen && <ChevronRight className={`w-3.5 h-3.5 flex-shrink-0 text-icon transition-transform ${open ? 'rotate-90' : ''}`} />}
      </button>
      {open && entry.output && (
        <pre className="ml-7 mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-sunken px-3 py-2 font-mono text-[11px] text-text-secondary">
          {entry.output}
        </pre>
      )}
    </div>
  )
}

/**
 * A SAMPLE TURN, drawn by the chat's own pieces (the prompt bubble, the tool pill, the
 * reply row), so a settings preview cannot drift from what the chat actually shows.
 * Static: the tool pill opens like the real one, nothing else answers.
 */
export interface ChatSampleProps {
  promptColor: ChatPromptColor
  prompt: string
  /** The tool calls between the prompt and the reply, as the chat names them. */
  tools: readonly { name: string; summary: string }[]
  /** The group pill's label, `{count}` replaced: the chat's own `toolGroupLabel`. */
  toolsLabel: string
  /** Markdown, as a reply is. */
  reply: string
  className?: string
}

export function ChatSample({ promptColor, prompt, tools, toolsLabel, reply, className = '' }: ChatSampleProps) {
  const entries: ChatToolEntry[] = tools.map((tool, index) => ({
    kind: 'tool', id: `sample-${index}`, name: tool.name, summary: tool.summary, status: 'done',
  }))
  return (
    <PromptColorContext.Provider value={promptColor}>
      <div className={`flex flex-col gap-4 ${className}`.trim()}>
        <div className="flex justify-end">
          <PromptBubble>{prompt}</PromptBubble>
        </div>
        <ReplyRow>
          <ToolGroup tools={entries} label={toolsLabel} />
          <ReplyBubble className="break-words"><ChatMarkdown text={reply} /></ReplyBubble>
        </ReplyRow>
      </div>
    </PromptColorContext.Provider>
  )
}
