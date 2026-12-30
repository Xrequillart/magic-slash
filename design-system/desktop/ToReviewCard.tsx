import { Button } from './Button'
import { Card } from './Card'
import { CardHeading, type CardCollapse } from './CardHeading'
import { CardReply } from './CardReply'
import { Icon } from './Icon'
import { Check, ChevronDown, Code, MessageCircle, Split } from './icons'
import { Reveal } from './Reveal'
import { Text } from './Text'

/**
 * WHAT DESERVES A SECOND LOOK BEFORE THE PULL REQUEST: the choices the agent made without
 * asking, and the points it knows to be fragile, in one list with the riskiest first.
 *
 * A row opens on why, on the lines of code concerned, and on three ways on: read the code,
 * talk about it with the agent, or say it has been seen. « Talk » swaps the buttons for the
 * field `ToVerifyCard` uses. A row that has been seen steps back but stays readable.
 *
 * THE ORDER IS THE CALLER'S, and so is all the state: the open row, the text being written.
 * Nothing when empty, as in `ToVerifyCard`: an absent list is not a clean bill of health.
 */

export interface ToReviewCardItem {
  text: string
  kind: 'fragile' | 'choice'
  /** Why it was done this way, or what can go wrong. */
  why?: string
  /** Where it is, as shown above the extract: "ChatView.tsx:412". The full path is its tooltip. */
  file?: { label: string; path: string }
  /** The lines concerned. */
  code?: string
  seen: boolean
}

/** The card's words, already translated. */
export interface ToReviewLabels {
  fragile: string
  choice: string
  viewCode: string
  talk: string
  seen: string
  /** On a row already seen, in place of `seen`: puts it back. */
  unsee: string
  placeholder: string
  cancel: string
  send: string
}

export interface ToReviewActions {
  onSeen: (index: number, seen: boolean) => void
  onViewCode: (index: number) => void
  /** The field is out, in place of the buttons of the open row. */
  talking: boolean
  draft: string
  onTalking: (talking: boolean) => void
  onDraft: (draft: string) => void
  onSend: (index: number) => void
  sending?: boolean
  /** Why nothing can be sent right now, as the button's tooltip. */
  locked?: string
}

export interface ToReviewCardProps {
  title: string
  /** At the far end of the heading: how many, or how many are seen. */
  progress: string
  items: ToReviewCardItem[]
  labels: ToReviewLabels
  /** The row that is open, one at a time, and the press that opens or shuts one. */
  openIndex?: number
  onOpen?: (index: number) => void
  /** Absent, the rows are read-only. */
  actions?: ToReviewActions
  collapse?: CardCollapse
  className?: string
}

export function ToReviewCard({ title, progress, items, labels, openIndex, onOpen, actions, collapse, className = '' }: ToReviewCardProps) {
  if (items.length === 0) return null
  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 ${className}`.trim()}>
      <CardHeading
        icon={Split}
        title={title}
        value={progress}
        tone={items.every((item) => item.seen) ? 'green' : 'neutral'}
        collapse={collapse}
      />
      <Reveal open={collapse?.open ?? true}>
        <div className="pt-4">
          <ul className="list-none m-0 p-0 rounded-xl bg-ink/5 overflow-hidden divide-y divide-line-subtle">
            {items.map((item, index) => (
              <Row
                key={index}
                item={item}
                index={index}
                open={openIndex === index}
                onOpen={onOpen && (() => onOpen(index))}
                labels={labels}
                actions={actions}
              />
            ))}
          </ul>
        </div>
      </Reveal>
    </Card>
  )
}

const TAG = { fragile: 'bg-orange/15 text-orange', choice: 'bg-ink/10 text-text-secondary' }

function Row({ item, index, open, onOpen, labels, actions }: {
  item: ToReviewCardItem
  index: number
  open: boolean
  onOpen?: () => void
  labels: ToReviewLabels
  actions?: ToReviewActions
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        aria-expanded={open}
        className="group flex w-full items-start gap-3 border-none bg-transparent px-3 py-3 text-left enabled:cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
      >
        <Text size="sm" tone="inherit" className={`min-w-0 flex-1 break-words leading-snug transition-colors duration-200 ${item.seen ? 'text-text-secondary' : 'text-ink'}`}>
          {item.text}
        </Text>
        {item.seen && <Icon glyph={Check} size="sm" tone="inherit" className="mt-0.5 flex-shrink-0 text-green" />}
        <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${item.seen ? TAG.choice : TAG[item.kind]}`}>{labels[item.kind]}</span>
        {onOpen && (
          <Icon
            glyph={ChevronDown}
            size="sm"
            tone="inherit"
            className={`mt-0.5 flex-shrink-0 text-icon transition-transform duration-300 group-hover:text-ink motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>
      <Reveal open={open}>
        <div className="flex flex-col gap-2 px-3 pb-3">
          {item.why && <p className="m-0 whitespace-pre-line break-words text-[13px] leading-relaxed text-text-secondary">{item.why}</p>}
          {(item.code || item.file) && (
            <div className="rounded-lg bg-surface-sunken border border-line-subtle px-3 py-2 font-mono text-[13px] leading-5 select-text">
              {item.file && <div className="truncate text-text-secondary" title={item.file.path}>{item.file.label}</div>}
              {item.code && <pre className="m-0 font-mono text-ink whitespace-pre-wrap [overflow-wrap:anywhere]">{item.code}</pre>}
            </div>
          )}
          {/* Only on the open row: the field takes the focus as it appears. */}
          {actions && open && (actions.talking ? (
            <CardReply
              draft={actions.draft}
              onDraft={actions.onDraft}
              onCancel={() => actions.onTalking(false)}
              onSend={() => actions.onSend(index)}
              sending={actions.sending}
              locked={actions.locked}
              labels={labels}
            />
          ) : (
            <div className="flex flex-wrap gap-2 pt-1">
              {item.file && <Button size="md" still icon={Code} onClick={() => actions.onViewCode(index)}>{labels.viewCode}</Button>}
              <Button size="md" still icon={MessageCircle} onClick={() => actions.onTalking(true)}>{labels.talk}</Button>
              <Button tone="ghost" size="md" still icon={item.seen ? undefined : Check} onClick={() => actions.onSeen(index, !item.seen)}>
                {item.seen ? labels.unsee : labels.seen}
              </Button>
            </div>
          ))}
        </div>
      </Reveal>
    </li>
  )
}
