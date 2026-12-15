import { useStore } from '../../store'
import { showToast } from '../Toast'
import { resolveAgentTarget } from '../../utils/agentTerminals'
import type { Translate } from '../../i18n'

/**
 * Run a skill IN the agent's own terminal: the step card's primary button (#394).
 *
 * TYPED AND SUBMITTED, nothing to copy. `terminal.submit` is the chat's own path — the
 * text, then the Return the main process paces after it — and while Claude Code is busy it
 * queues a submitted prompt itself, so the same click "runs or queues".
 *
 * NOT `prWatcher.sendCommand`: that is the PR watcher's auto-launch, and with auto-launch
 * switched off it copies the command to the clipboard instead, which is exactly what this
 * button promises not to do.
 *
 * WOKEN FIRST. An agent put to sleep has no Claude Code to type into; `wake` resolves once
 * it can be typed into, and is a no-op on an agent that is awake.
 *
 * The target is the NAMED agent, re-read at click time: closed between the render that drew
 * the button and the click, it is reported rather than silently replaced by the selection.
 *
 * A PROMPT GOES THE SAME WAY: `skill` is whatever is typed, a slash command or a sentence
 * (board 7's "Fix the CI"). `name` is what the failure toast calls it, so a long prompt is
 * not quoted back whole; it defaults to the text itself, which is right for a skill.
 *
 * Resolves with whether the skill reached a terminal.
 */
export async function runSkill(agentId: string, skill: string, t: Translate, name: string = skill): Promise<boolean> {
  const state = useStore.getState()
  const id = resolveAgentTarget(agentId, state.activeTerminalId, state.terminals)
  if (!id) {
    showToast(t('agentInfo.stage.runFailed', { skill: name }), 'error')
    return false
  }
  try {
    await window.electronAPI.terminal.wake(id)
    const delivered = await window.electronAPI.terminal.submit(id, skill)
    if (!delivered) showToast(t('agentInfo.stage.runFailed', { skill: name }), 'error')
    return delivered
  } catch {
    showToast(t('agentInfo.stage.runFailed', { skill: name }), 'error')
    return false
  }
}
