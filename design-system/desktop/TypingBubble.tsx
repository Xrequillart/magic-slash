import { useInsertionEffect } from 'react'
import { useReplyCorners } from './replyCorners'

/**
 * SOMEBODY IS TYPING: three dots hopping in turn inside a bubble, as a messenger draws the
 * other side of a conversation. The chat shows it while Claude Code works.
 *
 * THE BUBBLE IS A ONE-LINE PROMPT'S, 36px and fully round (`PromptBubble` in `ChatView`),
 * so both sides of the chat speak in the same shape. Neutral where the prompt is coloured:
 * the colour is the reader's own voice.
 *
 * Under `prefers-reduced-motion` the three dots hold still, which still reads as a reply on
 * its way.
 */

export interface TypingBubbleProps {
  /** What it says to a screen reader, translated: "Claude is working". */
  label: string
  className?: string
}

const STYLE_ID = 'ds-typing-bubble-styles'

const TYPING_CSS = `
@keyframes ds-typing-hop {
  0%, 60%, 100% { transform: none; opacity: .45 }
  30% { transform: translateY(-4px); opacity: 1 }
}
.ds-typing-dot { animation: ds-typing-hop 1.2s ease-in-out infinite; opacity: .45 }
.ds-typing-dot:nth-child(2) { animation-delay: .15s }
.ds-typing-dot:nth-child(3) { animation-delay: .3s }
@media (prefers-reduced-motion: reduce) {
  .ds-typing-dot { animation: none; opacity: .7 }
}
`

/** The keyframes, put in the document once: `Loader`'s arrangement, for its reasons. */
function useTypingStyles() {
  useInsertionEffect(() => {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = TYPING_CSS
    document.head.appendChild(style)
  }, [])
}

export function TypingBubble({ label, className = '' }: TypingBubbleProps) {
  useTypingStyles()
  const corners = useReplyCorners()
  return (
    <div
      role="status"
      className={`inline-flex h-9 items-center gap-1 rounded-[18px] ${corners} bg-ink/10 px-4 text-ink ${className}`.trim()}
    >
      {[0, 1, 2].map((dot) => (
        <span key={dot} aria-hidden="true" className="ds-typing-dot h-1.5 w-1.5 rounded-full bg-current" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}
