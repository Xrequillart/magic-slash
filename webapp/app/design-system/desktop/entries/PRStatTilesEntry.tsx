'use client'

import { PRStatTiles, type PRStatTile } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  {
    name: 'tiles',
    type: 'PRStatTile[]',
    required: true,
    description:
      'The tiles, in reading order. Three on the board; one to four draw, as that many equal columns. None draws nothing.',
  },
  {
    name: 'className',
    type: 'string',
    fallback: "''",
    description: 'Margins and placement. Not the gap, the grounds or the type.',
  },
]

const TILE_PROPS: PropRow[] = [
  { name: 'value', type: 'string', required: true, description: 'The figure — “+214 -51”, “None”, “0 / 2”. Already composed and translated.' },
  { name: 'label', type: 'string', required: true, description: 'What it counts — “9 files”, “conflicts”, “reviews”. Already translated.' },
  {
    name: 'tone',
    type: "'ink' | 'green' | 'red'",
    fallback: "'ink'",
    description:
      'The figure’s colour. Ink unless the figure is itself a verdict: no conflict is green, a conflict is red. Not PRTone — a tile has no badge, and a yellow figure is a fact the board never drew.',
  },
  { name: 'mono', type: 'boolean', description: 'The figure in mono, for counts that line up against code — the diff size above all.' },
  { name: 'title', type: 'string', description: 'A native tooltip on the tile, for a figure that needs a sentence.' },
]

const CLEAN: PRStatTile[] = [
  { value: '+214 -51', label: '9 files', mono: true },
  { value: 'None', label: 'conflicts', tone: 'green' },
  { value: '0 / 2', label: 'reviews' },
]

const CONFLICT: PRStatTile[] = [
  { value: '+1 204 -380', label: '37 files', mono: true },
  { value: 'Conflict', label: 'with main', tone: 'red' },
  { value: '2 / 2', label: 'reviews' },
]

export function PRStatTilesEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PRStatTiles" uses={usesOf('prstattiles')} onOpen={onOpen}>
        A pull request’s three numbers, side by side: how big, whether it merges, how far
        through review. A figure over the word that says what it counts — the figure is what
        changes between two glances, the word is the legend.
      </EntryHeader>

      <EntrySection
        title="Board 7, as drawn"
        note="Three equal columns, each a tile one step up from the card it sits in — bg-ink/5 on a block that is already bg-ink/5 — so the three read as one row of the same card rather than three things stacked on it."
      >
        <Stage theme={theme} className="flex flex-col gap-3">
          <Specimen label="clean — no conflict, nobody has reviewed yet">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <PRStatTiles tiles={CLEAN} />
            </div>
          </Specimen>
          <Specimen label="a conflict — the one figure that turns red">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <PRStatTiles tiles={CONFLICT} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="It knows no pull request"
        note="Strings and a colour per tile, which is the whole contract. Which three facts, how they are counted and what they are called in the reader’s language are the app’s: the app reads the watcher, this draws a grid."
      >
        <PropsTable rows={PROPS} />
        <p className="max-w-2xl pt-6 text-xs leading-relaxed text-muted">
          Each entry of <code>tiles</code>:
        </p>
        <PropsTable rows={TILE_PROPS} />
        <Snippet>{`import { PRStatTiles } from '@ds/desktop'

<PRStatTiles
  tiles={[
    { value: \`+\${diff.additions} -\${diff.deletions}\`, label: t('agentInfo.pr.files', { count: diff.changedFiles }), mono: true },
    conflicting
      ? { value: t('agentInfo.pr.conflict'), label: t('agentInfo.pr.conflictLabel'), tone: 'red' }
      : { value: t('agentInfo.pr.noConflict'), label: t('agentInfo.pr.conflictLabel'), tone: 'green' },
    { value: \`\${approved} / \${reviewers}\`, label: t('agentInfo.pr.reviews') },
  ]}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
