import { Status, type StatusOption, type StatusStrength, type StatusTone } from './Status'

/**
 * An agent's workflow status, as a pill that opens the picker.
 *
 * A THIN VIEW OVER `Status`, and deliberately so. `Status` is the plate, the chevron and
 * the menu; this is the shape an agent's status takes on it — the current state, the
 * states this kind of agent may move to, and the callback that moves it. Which states
 * exist, what each is called and which hue it wears is the app's catalogue
 * (`useStatusPicker`), handed over already translated: the design system knows that a
 * status has a tone, not that `PR merged` is purple.
 *
 * NO SIZE PROP. The pill sits in a ticket header and a spec header at one scale, and the
 * day it needs another, that is a decision about the pill and not about its caller.
 */
export interface StatusPillProps {
  /** The current status's word, translated — or the raw value when this build does not know it. */
  label: string
  /** Its hue. `neutral` is reserved for "no status" and "unknown status". */
  tone?: StatusTone
  /** `soft` holds apart two states that share a hue. */
  strength?: StatusStrength
  /** The raw status, for the tick in the menu. */
  value?: string
  /** The states this agent may move to. Absent, the pill is inert. */
  options?: readonly StatusOption[]
  onSelect?: (value: string) => void
  /** Margins and layout. */
  className?: string
}

export function StatusPill({ label, tone, strength, value, options, onSelect, className }: StatusPillProps) {
  return (
    <Status
      label={label}
      tone={tone}
      strength={strength}
      value={value}
      options={options}
      onSelect={onSelect}
      className={className}
    />
  )
}
