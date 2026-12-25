import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CHAT_HEADER_HEIGHT, ChatHeader, ChatView, promptFill, type ChatCommand, type ChatContextOffer, type MenuBarAnswer, type SelectIconSetting } from '@ds/desktop'
import { Bot, FolderLock, MessageSquare, Palette, ShieldCheck } from '@ds/desktop/icons'
import { PROJECT_COLORS } from '@ds/desktop/palette'
import { DEFAULT_CODE_FONT_SIZE, CHAT_PROMPT_COLORS, DEFAULT_CHAT_PROMPT_COLOR, isValidChatPromptColor, type ChatSnapshot, type NumberedChatSnapshot, type TerminalInfo, type TerminalMetadata } from '../../types'
import { builtInCommands, mergeCommands, opensInTerminal, skillCommands } from './chatCommands'
import { useStore } from '../store'
import { useLocale, useT } from '../i18n'
import { TerminalView } from './TerminalView'
import { useCodeAppearance } from '../hooks/useCodeAppearance'
import { useModelPicker } from '../hooks/useModelPicker'
import { usePermissionMode, type PermissionModeControl } from '../hooks/usePermissionMode'
import { useSessionHistory } from '../hooks/useSessionHistory'
import { usePendingQuestion } from '../hooks/usePendingQuestion'
import { useClaudeEmojiCompletion } from '../hooks/useClaudeEmojiCompletion'
import { resolveDisplayMode } from '../utils/displayMode'
import { evictToBudget } from '../utils/boundedCache'
import { formatPaths } from '../utils/formatDroppedPaths'
import { promptBytes } from '../utils/chatPrompt'
import { CHAT_PROMPT_COLOR_LABEL } from '../pages/Config/AgentsPage'
import { showToast } from './Toast'

/**
 * One agent's pane: its terminal, and the chat view over it when that is the view chosen
 * (the switch is in the discussion's header, `ChatHeader`).
 *
 * THE TERMINAL STAYS MOUNTED UNDER THE CHAT, hidden. It is not a fallback: it is the
 * session. The chat types into it, and keeping it laid out means it keeps its size, so
 * the TUI the chat is driving never sees a resize when the view flips.
 */
import { onPromptPrefill } from '../utils/promptPrefill'

interface AgentPaneProps {
  terminal: TerminalInfo
  isVisible: boolean
  isFocused: boolean
}

/** How long the second ⌃C has to follow the first, as in Claude Code's own TUI. */
const DOUBLE_CTRL_C_MS = 1_000

/** How long a resume may keep the chat behind its loader before it is shown anyway. */
const RESUME_TIMEOUT_MS = 20_000

/**
 * What was being typed in each agent's chat, by terminal id. The chat unmounts when its
 * agent is left (or its view flipped to the terminal), and the draft has to outlive it.
 */
const drafts = new Map<string, string>()

export function AgentPane({ terminal, isVisible, isFocused }: AgentPaneProps) {
  const t = useT()
  const setDisplayMode = useStore((s) => s.setDisplayMode)
  const mode = useStore((s) => resolveDisplayMode(terminal, s.config))
  const { entries, queue, background, permissionMode, pushes, loaded } = useChat(terminal.id)
  const resuming = useResumeLoader(terminal.id, pushes)
  const waking = useWakeOnShow(terminal.id, isVisible)
  const question = usePendingQuestion(terminal.id)
  const [answering, setAnswering] = useState(false)
  const [restored, setRestored] = useState<string | null>(null)
  const [prefill, setPrefill] = useState<string | null>(null)

  const send = useCallback((text: string, attachments: string[]) => {
    // The text as the TUI takes it (see prompt-submit.ts), and the main process follows it
    // with the Enter that sends (`terminal:submit`, the sequence a paired iPhone's prompt
    // takes too). The attachments go after the text as paths, the way a file dropped on the
    // terminal arrives, which is what makes Claude Code read them (and attach an image).
    const id = terminal.id
    const message = [promptBytes(text), formatPaths(attachments)].filter(Boolean).join(' ')
    void window.electronAPI.terminal.submit(id, message)
    // `/mcp`, `/model`…: the answer is a dialog of the TUI, so that is what is shown.
    if (opensInTerminal(text)) setDisplayMode(id, 'terminal')
  }, [terminal.id, setDisplayMode])

  // The ESC byte, which is what the TUI reads as Escape: it interrupts the turn. Before
  // anything came back, Claude Code takes the prompt back instead, and so does the chat.
  const interrupt = useCallback(() => {
    window.electronAPI.terminal.interrupt(terminal.id)
      .then((text) => { if (text) setRestored(text) })
      .catch(() => {})
  }, [terminal.id])

  // A paired iPhone's Stop took the prompt back (main/index.ts): the composer gets it, as
  // with the Stop button here.
  useEffect(() => {
    const off = window.electronAPI.terminal.onRestoredDraft(({ id, text }) => {
      if (id === terminal.id && text) setRestored(text)
    })
    return () => { off() }
  }, [terminal.id])

  // The menu bar panel's own path: the same token check, the same paced keystrokes.
  const answer = useCallback((choice: MenuBarAnswer) => {
    if (!question) return
    setAnswering(true)
    window.electronAPI.tray.answerQuestion(terminal.id, question.token, choice)
      .catch(() => ({ ok: false }))
      .finally(() => setAnswering(false))
  }, [terminal.id, question])

  const commands = useChatCommands(t)

  // In the code theme the person chose, like every other block of code in the app.
  const { shikiTheme } = useCodeAppearance()
  // And in the size the person chose for code (Settings → Code & reviews).
  const codeFontSize = useStore((s) => s.config?.codeFontSize) ?? DEFAULT_CODE_FONT_SIZE
  // Off unless turned on (Settings → Chat).
  const stickyPrompt = useStore((s) => s.config?.chatStickyPrompt) === true
  // The fill of the user's prompts; absent is the send button's accent.
  const defaultPromptColor = useStore((s) => s.config?.chatPromptColor) ?? DEFAULT_CHAT_PROMPT_COLOR
  // The session's own first. Checked: it comes back from the cloud, maybe from a newer app.
  const ownPromptColor = terminal.metadata?.chatColor
  const promptColor = isValidChatPromptColor(ownPromptColor) ? ownPromptColor : defaultPromptColor
  // The chat view's settings (Settings → Sessions → Chat view); absent is the first value.
  const sendKey = useStore((s) => s.config?.chatSendKey) ?? 'enter'
  const toolDetail = useStore((s) => s.config?.chatToolDetail) ?? 'all'
  const diffs = useStore((s) => s.config?.chatDiffs) ?? 'collapsed'
  const timestamps = useStore((s) => s.config?.chatTimestamps) ?? 'never'
  // Claude Code's own setting, as this agent's session reads it: the chat mirrors its prompt.
  const [emojiCompletion] = useClaudeEmojiCompletion(terminal.id)
  const highlight = useCallback(
    (code: string, lang: string | undefined) => window.electronAPI.terminal.highlightCode(code, lang, shikiTheme),
    [shikiTheme]
  )
  const highlightLines = useCallback(
    (code: string, lang: string | undefined) => window.electronAPI.terminal.highlightLines(code, lang, shikiTheme),
    [shikiTheme]
  )

  const showChat = mode === 'chat'

  // A way to begin picked in the info sidebar: written in the prompt, never sent.
  useEffect(() => onPromptPrefill(terminal.id, (command) => {
    if (showChat) {
      setPrefill(command)
      return
    }
    // ⌃U first: it clears the TUI's line, so a second pick replaces the first.
    void window.electronAPI.terminal.wake(terminal.id)
      .then(() => window.electronAPI.terminal.write(terminal.id, `\x15${command} `))
      .catch(() => {})
  }), [terminal.id, showChat])

  const keptChat = useKeptChat(terminal.id, isVisible && showChat)
  useDoubleCtrlC(terminal.id, isVisible && isFocused && showChat)
  const contextOffer = useContextOffer(
    terminal.id,
    entries.length,
    isVisible && showChat && loaded && !resuming && terminal.state !== 'working',
    send,
  )

  // Claude Code's folder trust dialog, which only the terminal draws: asked in the chat
  // instead, while it stands. Before the context offer, which needs a session to send to.
  const trustOffer = useTrustOffer(
    terminal.id,
    isVisible && showChat && loaded && entries.length === 0 && terminal.state !== 'working',
    () => setDisplayMode(terminal.id, 'terminal'),
  )

  // When the conversation began: its first prompt's own time.
  const locale = useLocale()
  const startedAt = entries.find((e) => e.kind === 'user' && e.at !== undefined)
  const startedLabel = startedAt?.kind === 'user' && startedAt.at !== undefined
    ? t('chat.started', {
      date: new Date(startedAt.at).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
      time: new Date(startedAt.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    })
    : undefined

  const formatTime = useCallback(
    (at: number) => new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    [locale]
  )

  const history = useSessionHistory(terminal.id)
  const modes = usePermissionMode(terminal.id, permissionMode)
  const settings = useSessionSettings(terminal, modes, Boolean(question || resuming || waking))
  // What the header says the agent is doing, the blocking states first.
  const header = resuming || waking ? { status: t('chat.resuming') }
    : question || terminal.state === 'waiting' ? { status: t('chat.header.waiting'), tone: 'waiting' as const }
      : terminal.state === 'working' ? { status: t('chat.header.thinking'), working: true }
        : terminal.state === 'error' ? { status: t('agentState.error'), tone: 'error' as const }
          : { status: t('chat.header.ready') }

  const keepDraft = useCallback((draft: string) => {
    if (draft) drafts.set(terminal.id, draft)
    else drafts.delete(terminal.id)
  }, [terminal.id])

  return (
    <>
      {/* Over both views, the terminal included: it holds the way back to the chat. */}
      {isVisible && (
        <div className="absolute inset-x-0 top-0 z-[6]">
          <ChatHeader
            {...header}
            version={terminal.metadata?.usage?.version}
            model={terminal.metadata?.usage?.model}
            mode={modes.mode && t(`chat.header.mode.${modes.mode}`)}
            color={terminal.metadata?.color}
            history={{ ...history, settings }}
            view={showChat ? 'chat' : 'terminal'}
            onViewChange={(view) => setDisplayMode(terminal.id, view)}
            switchLabel={t(showChat ? 'chat.mode.toTerminal' : 'chat.mode.toChat')}
            switchHint="⌘E"
            menuLabel={t('chat.header.more')}
          />
        </div>
      )}
      {/* Hidden, not unmounted, under the chat: `visibility` keeps its box, so the TUI
          the chat types into never sees a resize, and the chat can wear the same
          translucent ground without the terminal's text showing through it. Under the
          chat, the terminal counts as hidden: it stops painting (see TerminalView). */}
      <div className={`absolute inset-x-0 bottom-0 ${showChat ? 'invisible' : ''}`} style={{ top: CHAT_HEADER_HEIGHT }}>
        <TerminalView
          terminal={terminal}
          isVisible={isVisible && !showChat}
          isFocused={isFocused && !showChat}
          onModeChange={modes.onModeChange}
          onModeReader={modes.bindReader}
        />
      </div>
      {(isVisible || keptChat) && showChat && (
        // A kept chat out of sight skips style and layout altogether: `invisible` alone still
        // lays out its whole history, and a few long ones (tens of thousands of nodes) cost
        // every restyle of the window most of a second. Scroll positions survive the skip.
        <div className={`absolute inset-x-0 bottom-0 z-[5] ${isVisible ? '' : 'invisible [content-visibility:hidden]'}`} style={{ top: CHAT_HEADER_HEIGHT }}>
          <ChatView
            headed
            entries={entries}
            queue={queue}
            background={background}
            // A resume under way, or the first read not back yet: either way the empty
            // view would claim a conversation that has simply not arrived.
            loading={resuming || !loaded}
            waking={waking}
            contextOffer={trustOffer ?? contextOffer}
            working={terminal.state === 'working'}
            waiting={terminal.state === 'waiting'}
            onSend={send}
            onInterrupt={interrupt}
            onShowTerminal={() => setDisplayMode(terminal.id, 'terminal')}
            autoFocus={isFocused}
            highlight={highlight}
            highlightLines={highlightLines}
            onPickFiles={pickFiles}
            resolveFile={resolveFile}
            previewFile={previewFile}
            question={question}
            onAnswer={answer}
            answering={answering}
            commands={commands}
            initialDraft={drafts.get(terminal.id)}
            onDraftChange={keepDraft}
            restoredDraft={restored}
            onDraftRestored={() => setRestored(null)}
            prefill={prefill}
            onPrefilled={() => setPrefill(null)}
            stickyPrompt={stickyPrompt}
            promptColor={promptColor}
            sendKey={sendKey}
            emojiCompletion={emojiCompletion}
            toolDetail={toolDetail}
            diffs={diffs}
            timestamps={timestamps}
            formatTime={formatTime}
            codeFontSize={codeFontSize}
            claudeCodeVersion={terminal.metadata?.usage?.version}
            startedLabel={startedLabel}
            labels={{
              placeholder: t(sendKey === 'mod-enter' ? 'chat.placeholder.modEnter' : 'chat.placeholder'),
              send: t('chat.send'),
              empty: t('chat.empty'),
              greeting: t('chat.greeting'),
              working: t('chat.working'),
              waking: t('chat.resuming'),
              signIn: { title: t('chat.signIn.title'), hint: t('chat.signIn.hint'), action: t('chat.signIn.action') },
              loading: t(resuming ? 'chat.resuming' : 'chat.loadingConversation'),
              waiting: t('chat.waiting'),
              showTerminal: t('chat.showTerminal'),
              interactiveCommand: t('chat.command.interactive'),
              diffTruncated: t('chat.diff.truncated'),
              diffShowAll: t('chat.diff.showAll'),
              diffClose: t('chat.diff.close'),
              copyCode: t('chat.code.copy'),
              codeCopied: t('common.copied'),
              toolGroup: t('chat.toolGroup'),
              filesGroup: { one: t('chat.filesGroup.one'), other: t('chat.filesGroup.other') },
              earlier: t('chat.earlier'),
              attach: t('chat.attach'),
              removeAttachment: t('chat.attach.remove'),
              pastedText: t('chat.pastedText'),
              dropFiles: t('chat.attach.drop'),
              queue: {
                open: t('chat.queue.open'),
                title: t('chat.queue.title'),
                hint: t('chat.queue.hint'),
              },
              background: {
                open: t('chat.background.open'),
                title: t('chat.background.title'),
                hint: t('chat.background.hint'),
              },
              question: {
                allow: t('tray.question.allow'),
                deny: t('tray.question.deny'),
                send: t('tray.question.send'),
                multiHint: t('tray.question.multiHint'),
                unsupported: t('chat.question.unsupported'),
                other: t('chat.question.other'),
              },
            }}
          />
        </div>
      )}
    </>
  )
}

const EMPTY_CHAT: NumberedChatSnapshot = { entries: [], queue: [], background: [], seq: 0 }

/**
 * THE CHATS KEPT MOUNTED WHILE HIDDEN, most recently shown last.
 *
 * A chat that mounts renders its whole conversation and asks the main process to colour
 * every code block and diff in it: switching agents with ⌘↑/⌘↓ paid that on every key.
 * The last few chats shown stay mounted and `invisible` instead, as the terminal under
 * them does: coming back to one is a style change, and since it keeps its layout it keeps
 * its scroll position and goes on following the end of the conversation while hidden. Bounded, because each one
 * holds a conversation's DOM: the one shown longest ago is let go first.
 */
const KEPT_CHATS = 5
const keptChats: string[] = []
const releaseKept = new Map<string, () => void>()

function keepChat(terminalId: string): void {
  const at = keptChats.indexOf(terminalId)
  if (at >= 0) keptChats.splice(at, 1)
  keptChats.push(terminalId)
  while (keptChats.length > KEPT_CHATS) {
    const dropped = keptChats.shift()!
    releaseKept.get(dropped)?.()
  }
}

/** Whether this agent's chat stays mounted while hidden (see `keptChats`). */
function useKeptChat(terminalId: string, shown: boolean): boolean {
  const [kept, setKept] = useState(false)
  useEffect(() => {
    releaseKept.set(terminalId, () => setKept(false))
    return () => {
      releaseKept.delete(terminalId)
      const at = keptChats.indexOf(terminalId)
      if (at >= 0) keptChats.splice(at, 1)
    }
  }, [terminalId])
  useEffect(() => {
    if (!shown) return
    keepChat(terminalId)
    setKept(true)
  }, [shown, terminalId])
  return kept
}

/** How often the trust card checks whether the folder was trusted, in the terminal or here. */
const TRUST_POLL_MS = 2_000

/**
 * THE FOLDER TRUST CARD: Claude Code asks whether to trust a folder it has never run in,
 * in a dialog of its TUI that no hook reports (main/pty/folder-trust.ts). While the agent's
 * folder is untrusted, the empty chat asks the same thing: "Trust" sends the Enter that
 * accepts the dialog, the other button shows the terminal and its two answers.
 *
 * Checked again every TRUST_POLL_MS while it stands, so it goes as soon as Claude Code has
 * recorded the answer, wherever it was given.
 */
function useTrustOffer(terminalId: string, active: boolean, showTerminal: () => void): ChatContextOffer | undefined {
  const t = useT()
  const [folder, setFolder] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!active) {
      setFolder(null)
      return
    }
    let live = true
    const check = () => {
      window.electronAPI.terminal.needsTrust(terminalId)
        .then((name) => {
          if (!live) return
          setFolder(name)
          if (!name) setBusy(false)
        })
        .catch(() => { if (live) setFolder(null) })
    }
    check()
    const timer = setInterval(check, TRUST_POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [active, terminalId])

  const accept = useCallback(() => {
    setBusy(true)
    window.electronAPI.terminal.acceptTrust(terminalId)
      .then((sent) => { if (!sent) setBusy(false) })
      .catch(() => setBusy(false))
  }, [terminalId])

  if (!folder) return undefined
  return {
    text: t('chat.trust.offer', { folder }),
    accept: t('chat.trust.accept'),
    decline: t('chat.trust.terminal'),
    onAccept: accept,
    onDecline: showTerminal,
    busy,
    icon: FolderLock,
  }
}

/** The agents whose context offer was answered, until their chat has something in it. */
const offerAnswered = new Set<string>()

/**
 * THE OFFER ON A NEW SESSION'S EMPTY CHAT: hand Claude what this agent's earlier
 * conversations said (`terminal:writeContextDigest`, main/chat/session-digest.ts). Asked
 * once per new session, never as a setting: it stands while the chat is empty and the
 * agent has earlier conversations on this machine, goes once answered, and comes back on
 * the next new session (the chat filling up is what clears the answer).
 *
 * Accepting sends a prompt that mentions the digest with `@`, which Claude Code attaches
 * to the message itself: nothing for Claude to go and read, no permission to ask.
 */
function useContextOffer(
  terminalId: string,
  entryCount: number,
  active: boolean,
  send: (text: string, attachments: string[]) => void,
): ChatContextOffer | undefined {
  const t = useT()
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [, setAnswered] = useState(0)
  const empty = entryCount === 0

  useEffect(() => {
    if (!empty) offerAnswered.delete(terminalId)
  }, [empty, terminalId])

  const shown = active && empty && !offerAnswered.has(terminalId)
  useEffect(() => {
    if (!shown) return
    let live = true
    window.electronAPI.terminal.contextSessions(terminalId)
      .then((n) => { if (live) setCount(n) })
      .catch(() => { if (live) setCount(0) })
    return () => { live = false }
  }, [shown, terminalId])

  const answer = useCallback(() => {
    offerAnswered.add(terminalId)
    setAnswered((n) => n + 1)
  }, [terminalId])

  const accept = useCallback(() => {
    setBusy(true)
    window.electronAPI.terminal.writeContextDigest(terminalId)
      .then((digest) => {
        if (!digest) {
          showToast(t('chat.context.failed'), 'error')
          return
        }
        send(t('chat.context.prompt', { count: String(digest.count), path: `@${digest.path}` }), [])
      })
      .catch(() => showToast(t('chat.context.failed'), 'error'))
      .finally(() => {
        setBusy(false)
        answer()
      })
  }, [terminalId, send, t, answer])

  if (!shown || count === 0) return undefined
  return {
    text: t(count === 1 ? 'chat.context.offer.one' : 'chat.context.offer.other', { count: String(count) }),
    accept: t('chat.context.accept'),
    decline: t('chat.context.decline'),
    onAccept: accept,
    onDecline: answer,
    busy,
  }
}

/**
 * ⌃C TWICE IN THE CHAT STARTS A NEW SESSION, what it does in the terminal view: there
 * Claude Code exits on the second one and the app starts it again. The chat has no TUI to
 * read the keys, so it asks for the new session itself, and says after the first press
 * what the second will do, as the TUI does.
 *
 * Not while text is selected: ⌃C is copy off the Mac, and a copy is not half a restart.
 */
function useDoubleCtrlC(terminalId: string, active: boolean): void {
  const t = useT()
  const firstAt = useRef(0)
  useEffect(() => {
    if (!active) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'c') return
      if (window.getSelection()?.toString()) return
      e.preventDefault()
      const now = Date.now()
      if (now - firstAt.current > DOUBLE_CTRL_C_MS) {
        firstAt.current = now
        showToast(t('chat.newSessionHint'), 'warning')
        return
      }
      firstAt.current = 0
      void window.electronAPI.terminal.newSession(terminalId).then((ok) => {
        if (!ok) showToast(t('sessions.newFailed'), 'error')
      })
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [terminalId, active, t])
}

/** How long a wake may take before the chat says so: a quick one shows nothing. */
const WAKE_LOADER_DELAY_MS = 150

/**
 * Tells the main process whether this agent is shown, and wakes it when it is: an agent
 * left alone long enough has its Claude Code stopped to free its memory (idle-sleep.ts in
 * the main process). Answers whether it is waking, for the chat's loader.
 */
function useWakeOnShow(terminalId: string, isVisible: boolean): boolean {
  const [waking, setWaking] = useState(false)

  useEffect(() => {
    void window.electronAPI.terminal.setVisible(terminalId, isVisible).catch(() => {})
    if (!isVisible) return
    let live = true
    const timer = setTimeout(() => { if (live) setWaking(true) }, WAKE_LOADER_DELAY_MS)
    window.electronAPI.terminal.wake(terminalId)
      .catch(() => false)
      .finally(() => {
        clearTimeout(timer)
        if (live) setWaking(false)
      })
    return () => {
      live = false
      clearTimeout(timer)
      setWaking(false)
    }
  }, [terminalId, isVisible])

  // Gone from the screen altogether: no longer shown, whatever it last said.
  useEffect(() => () => {
    void window.electronAPI.terminal.setVisible(terminalId, false).catch(() => {})
  }, [terminalId])

  return waking
}

/**
 * Whether the chat is waiting on a resumed session (see `resumingSessions` in the store).
 *
 * The main process starts reading the resumed conversation as soon as it relaunches
 * Claude Code on it (`resumeTerminalSession`), and pushes it a debounce later: the swap
 * is over with the first push after the click.
 */
function useResumeLoader(terminalId: string, pushes: number): boolean {
  const resuming = useStore((s) => Boolean(s.resumingSessions[terminalId]))
  const setResuming = useStore((s) => s.setResumingSession)
  const armedAt = useRef<number | null>(null)

  useEffect(() => {
    if (!resuming) {
      armedAt.current = null
      return
    }
    if (armedAt.current === null) armedAt.current = pushes
    else if (pushes > armedAt.current) setResuming(terminalId, false)
  }, [resuming, pushes, terminalId, setResuming])

  // A resume that never answers must not leave the chat behind a loader for good: the
  // terminal under it says what happened.
  useEffect(() => {
    if (!resuming) return
    const timer = setTimeout(() => setResuming(terminalId, false), RESUME_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [resuming, terminalId, setResuming])

  return resuming
}

/**
 * The agent's chat entries and queued prompts: what the main process has read so far,
 * then every update. The main process sends the whole of both each time (they are
 * small, and a list that is replaced cannot drift from the one it came from).
 */
function useChat(terminalId: string): ChatSnapshot & { pushes: number; loaded: boolean } {
  const [chat, setChat] = useState<NumberedChatSnapshot>(EMPTY_CHAT)
  // How many pushes have landed: the resume loader waits for one after the swap.
  const [pushes, setPushes] = useState(0)
  // Whether anything has been read yet: until then an empty list means "not known", and
  // the chat shows a loader rather than the empty session's greeting.
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let live = true
    // What the pushes apply to, read synchronously: they arrive faster than a render.
    let current: NumberedChatSnapshot = EMPTY_CHAT
    const show = (next: NumberedChatSnapshot) => {
      current = next
      setChat(next)
    }
    const read = () => window.electronAPI.terminal.getChat(terminalId).then((snapshot) => {
      // A push that landed first is as new as this read, or newer.
      if (live && snapshot.seq >= current.seq) show(snapshot)
    }).catch(() => {}).finally(() => { if (live) setLoaded(true) })
    // Each push is what changed since the one before it (main/chat/chat-push.ts): the
    // entries it does not resend keep their objects, so their turns are not drawn again.
    const unsubscribe = window.electronAPI.terminal.onChat(terminalId, (push) => {
      if (push.seq <= current.seq) return
      setPushes((n) => n + 1)
      // One was missed: this patch is not for what is held, so the whole is read again.
      if (push.base !== current.seq) return void read()
      show({
        seq: push.seq,
        entries: current.entries.slice(0, push.from).concat(push.tail),
        queue: push.queue,
        background: push.background,
        permissionMode: push.permissionMode,
      })
      setLoaded(true)
    })
    setChat(EMPTY_CHAT)
    setLoaded(false)
    void read()
    return () => {
      live = false
      unsubscribe()
    }
  }, [terminalId])
  return { entries: chat.entries, queue: chat.queue, background: chat.background, permissionMode: chat.permissionMode, pushes, loaded }
}

function useChatCommands(t: ReturnType<typeof useT>): ChatCommand[] {
  const builtIns = useMemo(() => builtInCommands((name) => t(`chat.command.${name}` as Parameters<typeof t>[0])), [t])
  const [skills, setSkills] = useState<ChatCommand[]>([])
  useEffect(() => {
    let live = true
    skillCommands().then((rows) => { if (live) setSkills(rows) })
    return () => { live = false }
  }, [])
  return useMemo(() => mergeCommands(builtIns, skills), [builtIns, skills])
}

const pickFiles = () => window.electronAPI.terminal.pickChatFiles()

/** The pictures already asked for: a thread is mounted again on every visit to its agent. */
const thumbnails = new Map<string, string>()
const THUMBNAILS_BUDGET = 20_000_000

async function previewFile(path: string): Promise<string | null> {
  const known = thumbnails.get(path)
  if (known) return known
  const image = await window.electronAPI.terminal.chatFileThumbnail(path)
  if (image) {
    thumbnails.set(path, image)
    evictToBudget(thumbnails, (value) => value.length, THUMBNAILS_BUDGET)
  }
  return image
}

/**
 * A dropped or pasted file as a path: its own when it has one (anything dropped from the
 * Finder), a saved copy for an image pasted from the clipboard, which has none.
 */
async function resolveFile(file: File): Promise<string | null> {
  const own = window.electronAPI.terminal.pathForFile(file)
  if (own) return own
  if (!file.type.startsWith('image/')) return null
  return window.electronAPI.terminal.savePastedImage(new Uint8Array(await file.arrayBuffer()), file.type)
}

/** The eight first, those a repository is given on its own: with "none", one row of the menu. */
const SESSION_COLORS = PROJECT_COLORS.slice(0, 8)

/**
 * WHAT THE MENU SETS ON THE SESSION: its model, its permission mode, its colour in the lists
 * and the colour of its chat.
 *
 * The first two are typed into Claude Code, so they are refused while something else has its
 * keyboard: a question or a permission it is asking, or a session still coming back.
 */
function useSessionSettings(terminal: TerminalInfo, modes: PermissionModeControl, busy: boolean): SelectIconSetting[] {
  const t = useT()
  const updateTerminalMetadata = useStore((s) => s.updateTerminalMetadata)
  const models = useModelPicker(terminal.id, terminal.metadata?.usage?.modelId)
  const disabled = busy || terminal.state === 'waiting' || Boolean(terminal.asleep)
  const save = (metadata: Partial<TerminalMetadata>) => {
    updateTerminalMetadata(terminal.id, metadata)
    void window.electronAPI.terminal.updateMetadata(terminal.id, metadata)
  }
  const chatColor = terminal.metadata?.chatColor
  const names = SESSION_COLORS.map((_, index) => t(`chat.color.${index}` as Parameters<typeof t>[0]))

  return [
    {
      kind: 'choice',
      id: 'model',
      label: t('chat.header.model'),
      icon: Bot,
      value: terminal.metadata?.usage?.model,
      items: models.options,
      onOpen: models.onOpen,
      loading: models.loading,
      loadingLabel: models.labels.loading,
      emptyLabel: models.labels.empty,
      disabled,
      onSelect: (item) => { if (!item.selected) models.onSelect(item.id) },
    },
    {
      kind: 'choice',
      id: 'mode',
      label: t('chat.header.permissions'),
      icon: ShieldCheck,
      value: modes.mode && t(`chat.header.mode.${modes.mode}`),
      items: modes.offered.map((mode) => ({ id: mode, label: t(`chat.header.mode.${mode}`), selected: mode === modes.mode })),
      disabled,
      onSelect: (item) => {
        const wanted = modes.offered.find((mode) => mode === item.id)
        if (!wanted) return
        void modes.change(wanted).then((ok) => {
          if (!ok) showToast(t('chat.header.modeFailed'), 'error')
        })
      },
    },
    {
      kind: 'colors',
      id: 'color',
      label: t('chat.header.color'),
      icon: Palette,
      colors: SESSION_COLORS,
      names,
      noneLabel: t('chat.header.noColor'),
      value: terminal.metadata?.color,
      onChange: (color) => save({ color: color || undefined }),
    },
    {
      kind: 'colors',
      id: 'chatColor',
      label: t('chat.header.chatColor'),
      icon: MessageSquare,
      colors: CHAT_PROMPT_COLORS.map(promptFill),
      names: CHAT_PROMPT_COLORS.map((id) => t(CHAT_PROMPT_COLOR_LABEL[id])),
      noneLabel: t('chat.header.defaultChatColor'),
      value: isValidChatPromptColor(chatColor) ? promptFill(chatColor) : undefined,
      onChange: (fill) => save({ chatColor: CHAT_PROMPT_COLORS.find((id) => promptFill(id) === fill) }),
    },
  ]
}
