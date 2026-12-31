'use client'

import { BarList } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'


const PROPS: PropRow[] = [
  { name: 'rows', type: 'BarListRow[]', required: true, description: 'Id, label, count, and the tone and face when they matter.' },
  { name: 'empty', type: 'string', required: true, description: 'Said when there is nothing to share out.' },
]

export function BarListEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="BarList" uses={usesOf('barlist')} onOpen={onOpen}>
        How a whole is shared out: one line per part, with its bar and its count. A bar is the part of the total, not of the longest line.
      </EntryHeader>

      <EntrySection title="Versions in use">
        <Stage theme={theme}>
          <Specimen label="the latest one stands out">
            <div className="w-full">
              <BarList rows={[{ id: '2', label: '0.155.2', count: 8, mono: true, tone: 'success' }, { id: '1', label: '0.154.0', count: 3, mono: true }]} empty="No device yet." />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Nothing yet">
        <Stage theme={theme}>
          <Specimen label="no part">
            <div className="w-full">
              <BarList rows={[]} empty="No device yet." />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { BarList } from '@ds/desktop'

<BarList rows={versions} empty={t('backoffice.stats.empty')} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
