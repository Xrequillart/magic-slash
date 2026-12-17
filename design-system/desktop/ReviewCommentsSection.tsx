import { Banner } from './Banner'
import { Card } from './Card'
import { CardHeading, type CardCollapse } from './CardHeading'
import type { CardAlert } from './cardAlert'
import { ChatCodeCopyContext } from './ChatMarkdown'
import { EmptyState } from './EmptyState'
import { CheckCircle2, MessageSquare, MessagesSquare } from './icons'
import { Loader } from './Loader'
import { Reveal } from './Reveal'
import { ReviewCommentCard, type ReviewCommentCardProps } from './ReviewCommentCard'
import { TabStrip } from './TabStrip'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * THE REVIEW'S COMMENTS, OUT OF THE FOLD: the section under the pull request card (#396,
 * board 8 "In review: the comments up front").
 *
 * Until then the threads lived as one-line rows in a fold of the pull request card, which
 * is right at every other step and wrong at this one: on Review the comments ARE the work,
 * and a reader had to open a fold to find out what to do next. So the step draws this
 * section of its own, right under the pull request card.
 *
 * THE MOCKUP'S STRUCTURE: a heading (a speech-bubble mark, the title, the count stepped back),
 * three tabs, and a list of `ReviewCommentCard`. The tabs are `TabStrip`, the app's one tab
 * row, rather than the mockup's segmented control drawn by hand: the design system has one
 * answer to "pick one of three views" and a second would be one more thing to keep in step.
 *
 * THE TABS ARE CONTROLLED and their contents are the caller's: this file draws the threads
 * it is handed for the active tab and never filters. Which thread is "to handle", which is
 * "resolved" and which is "general" is a reading of GitHub's data, and it is the app's.
 *
 * THE STATES, in the order they win: a first load with nothing to show yet draws the loader
 * and its words; no threads draws an `EmptyState`; otherwise the list. A failed fetch is an
 * alert under the tabs and does not hide the threads already drawn: stale comments beat a
 * blank section.
 *
 * IT PROVIDES `ChatCodeCopyContext` for the cards under it, so a fenced block in a comment
 * gets a copy button in the app's words. The section is the one place those two strings can
 * arrive without every card carrying them.
 */

/** Which of the three lists is shown. */
export type ReviewCommentsTab = 'toHandle' | 'resolved' | 'general'

/** What kind of absence each tab's is: work done for the first, nothing said for the others. */
const EMPTY_ICONS: Record<ReviewCommentsTab, IconComponent> = {
  toHandle: CheckCircle2,
  resolved: MessagesSquare,
  general: MessageSquare,
}

export interface ReviewCommentsSectionProps {
  /** The heading: "Review comments". Translated. */
  title: string
  /** At the far end of the heading: "3 to handle", or "All handled". Counted and translated. */
  count?: string
  /** Nothing is left to handle: the heading turns green. Otherwise a `count` is orange. */
  settled?: boolean
  /**
   * The three tabs, in order, each with how many threads it holds. The keys are what
   * `onSelectTab` reports.
   */
  tabs: { key: ReviewCommentsTab; label: string; count?: number }[]
  /** The tab in force. CONTROLLED: the caller filters `threads` by it. */
  activeTab: ReviewCommentsTab
  onSelectTab: (key: ReviewCommentsTab) => void
  /** Names the tab row for a screen reader: "Review comment lists". Translated. */
  tabsLabel: string
  /** The active tab's threads, in the order they should be read. `id` is React's key. */
  threads: (ReviewCommentCardProps & { id: string })[]
  /** The threads are being fetched. Drawn only while there is nothing to show yet. */
  loading?: boolean
  /** The words beside the loader: "Loading the comments". Translated. */
  loadingLabel?: string
  /** What an empty tab says: "Nothing left to handle". Absent, an empty tab draws nothing. */
  empty?: string
  /** One quiet line under it: what will fill the tab again. */
  emptyHint?: string
  /** The fetch failed. Under the tabs, above whatever threads are still drawn. */
  alert?: CardAlert
  /** The copy button's words, for the fenced blocks in the comments. Translated. */
  codeCopyLabels: { copy: string; copied: string }
  /**
   * Folds everything under the heading, which keeps the count. Controlled, as in
   * `CommitsCard`. Absent, no chevron and the section is always out.
   */
  collapse?: CardCollapse
  /** Margins and placement, and the column's band. Not the gap or the order inside. */
  className?: string
}

export function ReviewCommentsSection({
  title,
  count,
  settled = false,
  tabs,
  activeTab,
  onSelectTab,
  tabsLabel,
  threads,
  loading = false,
  loadingLabel,
  empty,
  emptyHint,
  alert,
  codeCopyLabels,
  collapse,
  className = '',
}: ReviewCommentsSectionProps) {
  const waiting = loading && threads.length === 0

  return (
    <ChatCodeCopyContext.Provider value={codeCopyLabels}>
      <Card ground="raised" padding="none" className={`px-4 py-5 ${className}`.trim()}>
        <CardHeading
          icon={settled ? CheckCircle2 : MessagesSquare}
          title={title}
          value={count || undefined}
          tone={settled ? 'green' : count ? 'orange' : 'neutral'}
          collapse={collapse}
        />

        <Reveal open={collapse?.open ?? true}>
        {/* The gap under the heading is INSIDE the fold, so it goes with the rest. */}
        <div className="pt-4 flex flex-col gap-4">
        <TabStrip
          items={tabs}
          activeKey={activeTab}
          onSelect={(key) => onSelectTab(key as ReviewCommentsTab)}
          ariaLabel={tabsLabel}
          stretch
        />

        {alert && (
          <Banner
            variant={alert.variant ?? 'danger'}
            icon={alert.icon}
            hint={alert.hint}
            actions={alert.actions}
            layout="stacked"
            bordered
          >
            {alert.message}
          </Banner>
        )}

        {waiting ? (
          <div className="flex items-center gap-2 py-2 text-text-secondary">
            {/* Decorative when the words beside it say it; the only voice when they do not. */}
            <Loader variant="spin" size="sm" tone="muted" label={loadingLabel ? undefined : title} />
            {loadingLabel && (
              <Text size="sm" tone="inherit">
                {loadingLabel}
              </Text>
            )}
          </div>
        ) : threads.length === 0 ? (
          // Not under a failed fetch: nothing was read, so nothing can be said to be handled.
          empty && !alert && (
            <EmptyState icon={EMPTY_ICONS[activeTab]} hint={emptyHint}>
              {empty}
            </EmptyState>
          )
        ) : (
          <ul className="list-none m-0 p-0 flex flex-col gap-3">
            {threads.map(({ id, ...thread }) => (
              <ReviewCommentCard key={id} {...thread} />
            ))}
          </ul>
        )}
        </div>
        </Reveal>
      </Card>
    </ChatCodeCopyContext.Provider>
  )
}
