import { useCallback, useEffect, useRef, useState } from 'react'
import type { LaunchMode } from '../../types'
import { cycleToMode, SHIFT_TAB } from '../utils/permissionMode'

export interface PermissionModeControl {
  /** The mode in force, as the screen last said it, else as the transcript wrote it down. */
  mode: LaunchMode | undefined
  /** The modes to offer. Bypass only once seen: a session not started with it never has it. */
  offered: LaunchMode[]
  /** `TerminalView`'s `onModeReader`: how to read the mode on its screen now. */
  bindReader: (read: (() => LaunchMode | undefined) | null) => void
  /** `TerminalView`'s `onModeChange`: the screen names this mode. */
  onModeChange: (mode: LaunchMode) => void
  /** Resolves with whether the session is on that mode. */
  change: (mode: LaunchMode) => Promise<boolean>
}

const ALWAYS: LaunchMode[] = ['default', 'acceptEdits', 'plan', 'auto']

/** One agent's permission mode, read off its terminal's screen and changed there (see `utils/permissionMode`). */
export function usePermissionMode(terminalId: string, written: LaunchMode | undefined): PermissionModeControl {
  const [seen, setSeen] = useState<LaunchMode | undefined>(undefined)
  const [bypass, setBypass] = useState(false)
  const reader = useRef<(() => LaunchMode | undefined) | null>(null)
  const changing = useRef(false)

  const mode = seen ?? written
  useEffect(() => { if (mode === 'bypassPermissions') setBypass(true) }, [mode])

  const bindReader = useCallback((read: (() => LaunchMode | undefined) | null) => { reader.current = read }, [])

  const change = useCallback(async (wanted: LaunchMode) => {
    // Two cycles at once would each press past the other's stop.
    if (changing.current) return false
    changing.current = true
    try {
      return await cycleToMode(
        wanted,
        () => reader.current?.(),
        () => window.electronAPI.terminal.write(terminalId, SHIFT_TAB),
      )
    } catch {
      return false
    } finally {
      changing.current = false
    }
  }, [terminalId])

  return { mode, offered: bypass ? [...ALWAYS, 'bypassPermissions'] : ALWAYS, bindReader, onModeChange: setSeen, change }
}
