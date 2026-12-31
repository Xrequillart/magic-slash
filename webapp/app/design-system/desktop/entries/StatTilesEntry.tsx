'use client'

import { StatTiles } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'


const PROPS: PropRow[] = [
  { name: 'tiles', type: 'StatTile[]', required: true, description: 'Id, translated label, number, and an optional line under it.' },
]

export function StatTilesEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="StatTiles" uses={usesOf('stattiles')} onOpen={onOpen}>
        Numbers read side by side, each on a tile of its own. A zero keeps its place and goes quiet, so the others do not move.
      </EntryHeader>

      <EntrySection title="How often each skill ran">
        <Stage theme={theme}>
          <Specimen label="one of them never">
            <div className="w-full">
              <StatTiles tiles={[{ id: 'commit', label: 'commit', value: 143 }, { id: 'pr', label: 'pr', value: 12 }, { id: 'done', label: 'done', value: 0 }]} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { StatTiles } from '@ds/desktop'

<StatTiles tiles={[{ id: 'members', label: t('backoffice.org.members'), value: org.memberCount }]} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
