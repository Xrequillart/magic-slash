import { AlertTriangle, ExternalLink, Loader2 } from './icons'
import { Icon } from './Icon'
import { PRFact } from './PRFact'

/**
 * The pull request's preview deployment, as boards 7 and 8 draw it: under the checks on
 * the full card, at the end of the facts line on the compact one.
 *
 * A LINK WHEN THERE IS SOMEWHERE TO GO, a quiet fact when there is not — a deployment
 * still without a URL turns its mark, and one that failed is said once, in red, and never
 * linked: the URL of a failed deployment is the previous build or nothing at all.
 *
 * THE WORDS AND THE CLICK ARE THE CALLER'S: "Preview", "Preview deploying" need a
 * catalogue, and opening a URL is the app's. Which of the three shapes is ours.
 */
export interface PRPreviewProps {
  /** Where the deployment is. `ready` without a `url` draws as `deploying`. */
  state: 'ready' | 'deploying' | 'failed'
  /** The sentence, already translated and already picked for the state. */
  label: string
  /** Where it was published. Absent means nothing to open yet. */
  url?: string
  /** Opening `url` somewhere else. Only called when there is a `url`. */
  onOpen?: (url: string) => void
  /** Margins and placement. Not the shape, the mark or the tones. */
  className?: string
}

export function PRPreview({ state, label, url, onOpen, className = '' }: PRPreviewProps) {
  if (state === 'failed') return <PRFact icon={AlertTriangle} tone="red" label={label} className={className} />
  if (!url) return <PRFact icon={Loader2} tone="blue" spin label={label} className={className} />
  // A LINK, AS BOTH BOARDS DRAW IT: the external mark and the words in the link blue
  // (`accent-hover`, the boards' #3395FD), no plate. A `<button>` and not an `<a>`,
  // because opening a URL is the app's (`onOpen`), not the renderer's navigation —
  // which also keeps it in the tab order and on Enter/Space for free.
  return (
    <button
      type="button"
      onClick={() => onOpen?.(url)}
      title={url}
      className={`inline-flex items-center gap-1.5 min-w-0 p-0 border-none bg-transparent cursor-pointer text-xs text-accent-hover hover:underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${className}`.trim()}
    >
      <Icon glyph={ExternalLink} size="sm" tone="inherit" className="flex-shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  )
}
