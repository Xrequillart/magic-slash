'use client'

import { MetaBlock, PersonLine } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'name', type: 'string', required: true, description: 'Printed exactly as given. A login arrives with its @, and the initial skips it.' },
  { name: 'className', type: 'string', description: 'Margins.' },
]

export function PersonLineEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PersonLine" uses={usesOf('personline')} onOpen={onOpen}>
        A person in a field: their initial on a plate, then their name.
      </EntryHeader>

      <EntrySection
        title="An initial, never a photo"
        note="The people here come from a tracker, whose avatar urls the app’s CSP blocks. A face could only ever be a broken image."
      >
        <Stage theme={theme}>
          <Specimen label="a name, and a login">
            <MetaBlock title="Assigned to">
              <PersonLine name="Ada Lovelace" />
              <PersonLine name="@grace" />
            </MetaBlock>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`<PersonLine name="Ada Lovelace" />`}</Snippet>
      </EntrySection>
    </article>
  )
}
