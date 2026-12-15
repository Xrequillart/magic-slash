'use client'

import { useState } from 'react'
import { ChatCodeCopyContext, ReviewCommentCard, type CardAlert } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { REVIEW_THREADS } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'author', type: 'string', required: true, description: 'Who opened the thread: a login, and what the initials fallback is taken from.' },
  { name: 'avatarUrl', type: 'string', description: 'Their picture. Absent, the avatar draws the login’s initial on an accent plate.' },
  { name: 'age', type: 'string', description: 'When the note was written, already formatted and translated.' },
  {
    name: 'badge',
    type: '{ label: string; tone: PRTone }',
    description: 'A word on a tinted capsule after the age, “Blocking”. Given only when the data says so: the app derives it from the review’s verdict.',
  },
  {
    name: 'location / locationHref / onOpenLocation',
    type: 'string / string / () => void',
    description:
      'Where the thread hangs, TestChecklist.tsx:42, pushed right in the mono face. With an href it is a real link; with onOpenLocation too, the callback takes the click.',
  },
  {
    name: 'excerpt',
    type: 'ReviewCommentExcerptLine[]',
    description:
      'The lines the thread is about, already cut out of the diff and marked: { number?, text, kind: add | del | context, commented? }. Drawn with a gutter, the diff’s tints, and an orange edge on the commented line.',
  },
  { name: 'body', type: 'string', required: true, description: 'The note, as markdown, through ChatMarkdown at 13px.' },
  { name: 'replies', type: 'ReviewCommentReply[]', description: 'The answers, oldest first, indented under the note: { id, author, avatarUrl?, age?, body }.' },
  { name: 'resolved', type: 'boolean', fallback: 'false', description: 'Settled: the excerpt and the words dim and a green check follows the author.' },
  {
    name: 'actions',
    type: '{ fix?, reply?, resolve? }',
    description:
      'What can be done from here, each { label, onClick, busy? } and fix also disabled?. Absent, no row; each absent, no button. Fix is the one primary, it hands the thread to the agent.',
  },
  {
    name: 'composer',
    type: '{ value, placeholder, sendLabel, cancelLabel, busy?, onChange, onSend, onCancel }',
    description: 'The inline reply box while it is open. Controlled: the draft is the caller’s. ⌘/Ctrl+Enter sends, Escape cancels.',
  },
  { name: 'alert', type: 'CardAlert', description: 'A write GitHub refused, at the bottom of the card. The thread is left exactly as it was.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins and placement. Not the ground, the radius or the padding.' },
]

const COPY = { copy: 'Copy', copied: 'Copied' }

const REFUSED: CardAlert = {
  message: 'GitHub refused the reply',
  hint: 'Your token cannot write on this repository. Check its scopes, then try again.',
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The real thing: reply opens the box, sending it is refused (the alert), resolve settles the
 * thread, and fix reports its click.
 */
function Live({ theme }: { theme: DesktopTheme }) {
  const base = REVIEW_THREADS[1]
  const [replyOpen, setReplyOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState<'reply' | 'resolve' | null>(null)
  const [alert, setAlert] = useState<CardAlert | undefined>()
  const [resolved, setResolved] = useState(false)
  const [log, setLog] = useState('press a button')

  const send = async () => {
    setBusy('reply')
    setAlert(undefined)
    await wait(700)
    setBusy(null)
    setAlert(REFUSED)
    setLog('onSend → refused, the thread is unchanged')
  }
  const resolve = async () => {
    setBusy('resolve')
    setAlert(undefined)
    await wait(700)
    setBusy(null)
    setResolved(true)
    setReplyOpen(false)
    setLog('onClick → resolve, accepted')
  }

  return (
    <Stage theme={theme}>
      <ChatCodeCopyContext.Provider value={COPY}>
        <ul className="max-w-[480px]">
          <ReviewCommentCard
            {...base}
            resolved={resolved}
            actions={
              resolved
                ? undefined
                : {
                    fix: { label: 'Fix with the agent', onClick: () => setLog('onClick → fix') },
                    reply: { label: 'Reply', onClick: () => setReplyOpen(true) },
                    resolve: { label: 'Resolve', onClick: resolve, busy: busy === 'resolve' },
                  }
            }
            composer={
              replyOpen && !resolved
                ? {
                    value: draft,
                    placeholder: 'Write a reply',
                    sendLabel: 'Send',
                    cancelLabel: 'Cancel',
                    busy: busy === 'reply',
                    onChange: setDraft,
                    onSend: send,
                    onCancel: () => {
                      setReplyOpen(false)
                      setAlert(undefined)
                    },
                  }
                : undefined
            }
            alert={alert}
          />
        </ul>
      </ChatCodeCopyContext.Provider>
      <div className="mt-3 flex items-center gap-3 font-mono text-[10px] text-text-secondary">
        <span>{log}</span>
        {resolved && (
          <button
            type="button"
            className="underline"
            onClick={() => {
              setResolved(false)
              setLog('reset')
            }}
          >
            reopen
          </button>
        )}
      </div>
    </Stage>
  )
}

export function ReviewCommentCardEntry({
  theme,
  onOpen,
}: {
  theme: DesktopTheme
  onOpen?: (id: string) => void
}) {
  const [first, second, third] = REVIEW_THREADS
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ReviewCommentCard" uses={usesOf('reviewcommentcard')} onOpen={onOpen}>
        One review thread, read rather than scanned: who said it, where, the lines it is about,
        what was said, the answers, and what can be done about it from here. The other half of{' '}
        <code>ReviewThreadLine</code>, for the one step where the bodies are the work.
      </EntryHeader>

      <EntrySection
        title="The order a note is read in"
        note="The person and the place first, so the eye knows whose note and which file before a word of it; then the lines it hangs on, the note, the replies indented under it, and the actions. A refused write closes the card: it is about the button just pressed, and it sits under it."
      >
        <Live theme={theme} />
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          The card never changes its own state. Busy is the caller’s word for a write in flight,
          and a reply GitHub refused leaves the thread exactly as it was, with an alert. The
          draft is the caller’s too, so it survives a refetch.
        </p>
      </EntrySection>

      <EntrySection
        title="States"
        note="The excerpt is drawn here and the diff is not read here: the app cuts the lines and marks the commented one, which wears the Review step’s orange on its left edge."
      >
        <Stage theme={theme} className="flex flex-col gap-4">
          <ChatCodeCopyContext.Provider value={COPY}>
            <Specimen label="blocking, to handle">
              <ul className="max-w-[480px]">
                <ReviewCommentCard {...first} />
              </ul>
            </Specimen>
            <Specimen label="reply box open">
              <ul className="max-w-[480px]">
                <ReviewCommentCard
                  {...third}
                  composer={{
                    value: 'Good catch, the app says tu everywhere.',
                    placeholder: 'Write a reply',
                    sendLabel: 'Send',
                    cancelLabel: 'Cancel',
                    onChange: () => {},
                    onSend: () => {},
                    onCancel: () => {},
                  }}
                />
              </ul>
            </Specimen>
            <Specimen label="a refused write">
              <ul className="max-w-[480px]">
                <ReviewCommentCard {...second} alert={{ message: 'GitHub refused to resolve this thread', hint: 'Check that your token can write on this repository.' }} />
              </ul>
            </Specimen>
            <Specimen label="resolved, no actions">
              <ul className="max-w-[480px]">
                <ReviewCommentCard {...second} resolved actions={undefined} />
              </ul>
            </Specimen>
          </ChatCodeCopyContext.Provider>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ReviewCommentCard } from '@ds/desktop'

<ReviewCommentCard
  author={thread.author}
  avatarUrl={thread.avatarUrl}
  age={formatTimestamp(thread.createdAt, now, t)}
  badge={blocking ? { label: t('reviewComments.blocking'), tone: 'red' } : undefined}
  location={\`\${basename}:\${thread.line}\`}
  locationHref={thread.url}
  excerpt={excerptOf(thread.diffHunk, thread.line)}
  body={thread.body}
  replies={thread.replies}
  actions={{
    fix: { label: t('reviewComments.fix'), onClick: () => fix(thread.id), disabled: !terminal },
    reply: { label: t('reviewComments.reply'), onClick: () => openReply(thread.id) },
    resolve: { label: t('reviewComments.resolve'), onClick: () => resolve(thread.id), busy },
  }}
  alert={state.error}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
