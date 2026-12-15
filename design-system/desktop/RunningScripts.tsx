import { ScriptCard, type ScriptCardProps } from './ScriptCard'

/**
 * The scripts running on one repository, one `ScriptCard` each, under that repository's
 * button row.
 *
 * A VIEW OVER A LIST. Which scripts belong to the (repository, agent) pair, what a script
 * is called once its workspace is folded in, how short a URL may be printed and what a
 * click does to a running process are all the app's (`useRunningScripts`). This stacks
 * the cards it is handed, and draws nothing at all when there are none — the slot it
 * sits in must not leave a gap under the row that launches them.
 *
 * `error` cards stay as long as the app keeps handing them over: a script that exited
 * non-zero is the one thing worth keeping on screen.
 */
export type RunningScriptItem = Omit<ScriptCardProps, 'className'> & {
  /** The script terminal's id — the React key, and what the app's callbacks close over. */
  id: string
}

export interface RunningScriptsProps {
  scripts: readonly RunningScriptItem[]
  /** Margins and width. */
  className?: string
}

export function RunningScripts({ scripts, className = '' }: RunningScriptsProps) {
  if (scripts.length === 0) return null

  return (
    <div className={`flex flex-col gap-1 ${className}`.trim()}>
      {scripts.map(({ id, ...script }) => (
        <ScriptCard key={id} {...script} />
      ))}
    </div>
  )
}
