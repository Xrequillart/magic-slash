'use client'

import { useState } from 'react'
import { RunningScripts, type RunningScriptItem } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'scripts', type: 'readonly RunningScriptItem[]', required: true, description: 'One ScriptCard each, in order, plus an id for the key. Empty draws nothing at all: the slot must not leave a gap under the row that launches them.' },
  { name: 'className', type: 'string', description: 'Margins and width.' },
]

function Demo() {
  const [stopped, setStopped] = useState<string[]>([])
  const stop = (id: string) => ({ label: 'Stop', title: 'Stop this script', onStop: () => setStopped((s) => [...s, id]) })
  const all: RunningScriptItem[] = [
    {
      id: 'dev',
      name: 'dev',
      workspace: 'webapp',
      state: 'running',
      title: 'webapp: dev',
      onOpen: () => {},
      stop: stop('dev'),
      urls: [
        { url: 'http://localhost:3000', label: 'localhost:3000', title: 'Open http://localhost:3000' },
        { url: 'http://localhost:54321', label: 'localhost:54321', title: 'Open http://localhost:54321' },
      ],
      onOpenUrl: () => {},
    },
    { id: 'test', name: 'test', state: 'error', title: 'test', onOpen: () => {}, stop: stop('test') },
  ]
  const scripts = all.filter((s) => !stopped.includes(s.id))
  return (
    <div className="flex flex-col gap-3">
      <RunningScripts scripts={scripts} />
      {scripts.length === 0 && (
        <button type="button" className="self-start text-xs text-text-secondary underline" onClick={() => setStopped([])}>
          Start them again
        </button>
      )}
    </div>
  )
}

export function RunningScriptsEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RunningScripts" uses={usesOf('runningscripts')} onOpen={onOpen}>
        The scripts running on one repository for one agent, one <code>ScriptCard</code> each.
        Which scripts belong to the pair and what a click does to a process is the app’s
        (<code>useRunningScripts</code>); this stacks what it is handed.
      </EntryHeader>

      <EntrySection title="A dev server and a failed run" note="Stop both: the list draws nothing once it is empty.">
        <Stage theme={theme} className="max-w-sm">
          <Demo />
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { RunningScripts } from '@ds/desktop'

<RunningScripts {...useRunningScripts({ repoPath, agentId })} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
