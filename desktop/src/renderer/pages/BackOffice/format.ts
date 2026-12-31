import { relativeTime } from '../../utils/relativeTime'

/** "12 août 2026", or nothing at all: a table draws its own dash. */
export function day(iso: string | null, locale: string): string {
  const at = iso === null ? NaN : Date.parse(iso)
  if (Number.isNaN(at)) return ''
  return new Date(at).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "il y a 3 jours". `relativeTime` reads a missing date as now, which would be a lie here. */
export function ago(iso: string | null, locale: string): string {
  return iso === null || Number.isNaN(Date.parse(iso)) ? '' : relativeTime(iso, locale)
}

export function platform(device: { platform: string | null; arch: string | null }): string {
  return [device.platform === 'darwin' ? 'macOS' : device.platform, device.arch].filter(Boolean).join(' · ')
}

/**
 * The reason in a failure that came through IPC. Electron wraps a handler's throw in its own
 * sentence, and the database's message is the part that says why.
 */
export function reason(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause)
  return message.replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '')
}
