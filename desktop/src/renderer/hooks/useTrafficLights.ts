import { useStore } from '../store'
import { useIsFullScreen } from './useIsFullScreen'

/**
 * Whether the macOS window buttons are on screen, so whatever is laid out around them knows
 * to leave their corner free. They are gone in native fullscreen, and while the left sidebar
 * is folded away (see `WindowChrome`).
 */
export function useTrafficLights(): boolean {
  const fullScreen = useIsFullScreen()
  const leftSidebarVisible = useStore((s) => s.leftSidebarVisible)
  return leftSidebarVisible && !fullScreen
}
