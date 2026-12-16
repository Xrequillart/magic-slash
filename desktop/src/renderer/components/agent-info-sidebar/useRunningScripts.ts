import type { RunningScriptsCardProps } from '@ds/desktop'
import { useScriptRunner } from '../../hooks/useScriptRunner'
import { useStore } from '../../store'
import { useT } from '../../i18n'
import { serverUrlLabel } from '../../../server-url'
import { scriptLabel } from '../../utils/scriptTerminals'

export interface UseRunningScriptsInput {
  /** Only the scripts launched against this repo (or these repos) are this card's business. */
  repoPath: string | string[]
  /** …and only the ones this agent launched: the same repo can be open under several. */
  agentId: string
}

/**
 * THE DATA HALF of a repository's running scripts. The drawing is `RunningScriptsCard`
 * (the column) or `RunningScripts` (inside a repository card) in the design system; what stays here is what only the app can answer.
 *
 * Rendered from inside the repository card, the (repo, agent) pair IS the context — hence
 * no `({agentName})` suffix on a line. A click opens the script's terminal in a dialog
 * (`ScriptTerminalModal`), which `App` owns.
 *
 * A script that ANNOUNCED local URLs grows a row per address. The URLs are read off the
 * script's output (`src/server-url.ts`), never inferred from its name: only the tool
 * itself knows the port it settled on after finding 5173 taken.
 */
export function useRunningScripts({ repoPath, agentId }: UseRunningScriptsInput): RunningScriptsCardProps {
  const t = useT()
  const { scriptTerminals, stopScript } = useScriptRunner()
  // Straight off the store rather than through `useTerminals`: that hook registers the
  // six global terminal listeners and replays `loadExistingTerminals` on mount, and this
  // is instantiated once per attached repository.
  const openScriptTerminalModal = useStore(s => s.openScriptTerminalModal)

  // Same predicate `ScriptsDropdown` uses to grey out an already-running entry, minus the
  // script name: here every script of the pair is wanted, whatever its state.
  const paths = Array.isArray(repoPath) ? repoPath : [repoPath]
  const scripts = scriptTerminals.filter(s => paths.includes(s.projectPath) && s.agentId === agentId)

  const running = scripts.filter(s => s.state === 'running').length

  return {
    title: t(running > 0 ? 'agentInfo.scripts.running' : 'agentInfo.scripts.stopped'),
    value: running > 0 ? String(running) : undefined,
    scripts: scripts.map(script => ({
      id: script.id,
      name: script.scriptName,
      workspace: script.workspace,
      state: script.state === 'running' ? 'running' : 'error',
      title: scriptLabel(script),
      status: t(script.state === 'running' ? 'agentInfo.scripts.status.running' : 'agentInfo.scripts.status.error'),
      onOpen: () => openScriptTerminalModal(script),
      stop: {
        // `common.stop`: the same verb the rest of the app already puts on this button.
        label: t('common.stop'),
        title: t(script.state === 'running' ? 'agentInfo.stopScript' : 'agentInfo.scripts.dismiss'),
        onStop: () => stopScript(script.id),
      },
      urls: (script.serverUrls ?? []).map(url => ({
        url,
        label: serverUrlLabel(url),
        title: t('agentInfo.openServerInBrowser', { url }),
      })),
      onOpenUrl: url => window.electronAPI.shell.openExternal(url),
    })),
  }
}
