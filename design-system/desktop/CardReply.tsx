import { Button } from './Button'
import { ArrowUp } from './icons'
import { Input } from './Input'

/**
 * The field that takes the place of a row's buttons to write to the agent, in the cards of the
 * coder's column (`ToVerifyCard`, `ToReviewCard`). The text is the caller's, so cancelling
 * loses nothing. Not exported: it is a part of those cards.
 */
export interface CardReplyProps {
  draft: string
  onDraft: (draft: string) => void
  onCancel: () => void
  onSend: () => void
  /** On its way to the agent. */
  sending?: boolean
  /** Why nothing can be sent right now, as the button's tooltip. */
  locked?: string
  labels: { placeholder: string; cancel: string; send: string }
}

export function CardReply({ draft, onDraft, onCancel, onSend, sending, locked, labels }: CardReplyProps) {
  const blocked = Boolean(locked) || !draft.trim()
  const send = () => { if (!blocked && !sending) onSend() }
  return (
    <div className="flex flex-col gap-2 pt-1">
      <Input
        multiline
        rows={3}
        size="lg"
        resize="none"
        autoFocus
        placeholder={labels.placeholder}
        value={draft}
        onChange={onDraft}
        className="w-full"
        onKeyDown={(event) => {
          // The chat's own keys: Enter sends, Shift+Enter is a new line.
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            send()
          } else if (event.key === 'Escape') {
            event.stopPropagation()
            onCancel()
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button size="md" still disabled={sending} onClick={onCancel}>{labels.cancel}</Button>
        <Button tone="accent" size="md" still icon={ArrowUp} disabled={blocked} busy={sending} title={locked} onClick={send}>
          {labels.send}
        </Button>
      </div>
    </div>
  )
}
