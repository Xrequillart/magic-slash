'use client'

import { MetaBlock, PersonLine, RailPage, Status, Text } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'back', type: '{ label: string; onClick: () => void }', description: 'The way back to the list, pinned at the head of the rail. Named after where it leads.' },
  { name: 'rail', type: 'ReactNode', required: true, description: 'The fields, normally MetaBlocks. Stacked on a gap this component owns.' },
  { name: 'bar', type: 'ReactNode', description: 'The band above the document, normally a StickyBar. Outside the measure, so its shadow reaches both edges.' },
  { name: 'children', type: 'ReactNode', required: true, description: 'The document, held to 780px.' },
  { name: 'wide', type: 'boolean', fallback: 'false', description: 'No measure: the whole column, for something looked at rather than read, such as a canvas.' },
  { name: 'className', type: 'string', description: 'The bleed that takes the rail to the pane’s edges.' },
]

export function RailPageEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RailPage" uses={usesOf('railpage')} onOpen={onOpen}>
        One thing given the whole page, with its facts down the left.
      </EntryHeader>

      <EntrySection
        title="The rail stays while the document scrolls"
        note="The scrolling pane has to be a size container: the rail reads its height to run its hairline to the bottom, and to scroll on its own when it is taller than the pane."
      >
        <Stage theme={theme}>
          <Specimen label="in a 288px pane">
            <div className="h-72 w-full overflow-y-auto [container-type:size]">
              <RailPage
                back={{ label: 'All tasks', onClick: () => undefined }}
                rail={
                  <>
                    <MetaBlock title="Status">
                      <Status label="Blocked" tone="red" />
                    </MetaBlock>
                    <MetaBlock title="Assigned to">
                      <PersonLine name="Ada Lovelace" />
                    </MetaBlock>
                  </>
                }
              >
                <Text size="sm">The document, held to a readable measure.</Text>
              </RailPage>
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`<div className="overflow-y-auto [container-type:size]">
  <RailPage back={{ label, onClick }} rail={fields} bar={<StickyBar height={48}>…</StickyBar>} className="-mx-6 -mb-6">
    <TicketDocument … />
  </RailPage>
</div>`}</Snippet>
      </EntrySection>
    </article>
  )
}
