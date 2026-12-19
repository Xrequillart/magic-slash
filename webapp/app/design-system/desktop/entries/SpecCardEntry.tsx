'use client'

import { SpecCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The band’s heading, "The spec".' },
  { name: 'value', type: 'string', description: 'On the right of the heading, where the document stands.' },
  {
    name: 'comments',
    type: 'ReactNode',
    description:
      'The comments on the spec: a control of the app’s, absent until there is at least one. An empty control in a heading is a dead affordance.',
  },
  { name: 'expand', type: '{ label, onClick }', required: true, description: 'Hands the same document to the app’s wider preview.' },
  {
    name: 'children',
    type: 'ReactNode',
    required: true,
    description:
      'The document. A node, because rendering a spec means reading a file off disk through the app’s IPC and laying a comment layer over its markdown.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins, or BAND from the column.' },
]

const noop = () => undefined

const BODY = (
  <div className="space-y-3 p-4 text-xs leading-relaxed text-text-secondary">
    <p className="text-sm font-medium text-ink">Why</p>
    <p>
      Per-line rounding drifts by a cent on long invoices. Accounting reconciles against
      the total, so the total is what has to be right.
    </p>
    <p className="text-sm font-medium text-ink">What changes</p>
    <p>Round once, on the summed amount, and keep the per-line figures unrounded.</p>
  </div>
)

export function SpecCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="SpecCard" uses={usesOf('speccard')} onOpen={onOpen}>
        A <code>/magic:plan</code> spec, as one band of the planner’s column: a heading, the
        document on a rounded tile, and the way to open it wide.
      </EntryHeader>

      <EntrySection
        title="A band like the coder’s cards"
        note="The title, the plan badge and the status were in this card’s own header. They are the column’s subject now, as they are for a coder, so this band says one thing: the document. It has no scroll of its own: the column scrolls, and the spec grows with it."
      >
        <Stage theme={theme}>
          <Specimen label="a spec being written">
            <div className="w-[420px]">
              <SpecCard title="The spec" expand={{ label: 'Open the spec', onClick: noop }}>
                {BODY}
              </SpecCard>
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { SpecCard } from '@ds/desktop'

<SpecCard {...useSpecCard({ agentId, planId, repoPath, filePath, … }).card} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
