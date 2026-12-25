import type { LaunchMode } from '../../types'

/**
 * THE PERMISSION MODE, READ OFF CLAUDE CODE'S OWN SCREEN, and changed the way a person does:
 * Shift+Tab, until the line under the prompt names the one wanted.
 *
 * There is no command that sets a mode in a running session, and the transcript only writes
 * the mode down at the next prompt. The line under the prompt ("⏸ plan mode on") is the one
 * place that says it at once. So each press is checked against it: the order of the cycle and
 * the modes in it depend on the version, the account and how the session was started.
 *
 * NO LINE, NO PRESS: a dialog hides it, and Shift+Tab there answers the dialog.
 */

/** Read at the start of a line and with its mark, so that a sentence quoting one is not taken for it. */
const MODE_LINE = /^\s*(?:⏵⏵|⏸)\s*(plan mode|auto mode|manual mode|accept edits|bypass permissions) on\b/

const MODES: Record<string, LaunchMode> = {
  'plan mode': 'plan',
  'auto mode': 'auto',
  'manual mode': 'default',
  'accept edits': 'acceptEdits',
  'bypass permissions': 'bypassPermissions',
}

/** How many of the screen's last lines are looked at: the mode's, the status line's and the notices under it. */
export const MODE_LINES = 10

/** The mode the screen's last lines name, the lowest one first. Undefined when none does. */
export function modeOnScreen(lines: readonly string[]): LaunchMode | undefined {
  for (let i = lines.length - 1; i >= 0; i--) {
    const found = MODE_LINE.exec(lines[i])
    if (found) return MODES[found[1]]
  }
  return undefined
}

export const SHIFT_TAB = '\x1b[Z'
/** One more than there are modes: a full turn without the one wanted means it is not offered. */
const MAX_PRESSES = 6
const POLL_MS = 40
const PRESS_TIMEOUT_MS = 2_000

/**
 * Presses Shift+Tab until `read` says `wanted`. False when it never does: no mode on screen,
 * a press that changes nothing, or a cycle that comes round without it.
 */
export async function cycleToMode(
  wanted: LaunchMode,
  read: () => LaunchMode | undefined,
  press: () => Promise<unknown>,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<boolean> {
  const first = read()
  let current = first
  for (let presses = 0; presses < MAX_PRESSES; presses++) {
    if (!current) return false
    if (current === wanted) return true
    await press()
    const before = current
    let next = read()
    for (let waited = 0; (!next || next === before) && waited < PRESS_TIMEOUT_MS; waited += POLL_MS) {
      await wait(POLL_MS)
      next = read()
    }
    if (!next || next === before) return false
    current = next
    if (current === first) return false
  }
  return false
}
