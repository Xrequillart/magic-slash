import { ChatSample, promptFill, promptInk, type ChatPromptColor, type ChatSampleProps } from './ChatView'
import { Check } from './icons'
import { Text } from './Text'

/**
 * THE CHAT'S PROMPT COLOUR, chosen beside the chat it paints: a sample turn on the left
 * (60%), drawn by the chat's own pieces, and the colours on the right (40%). Picking one
 * repaints the sample at once, and the fills are the theme's (`promptFill`), so the
 * sample and the swatches both follow a theme change too.
 */
export interface PromptColorOption {
  id: ChatPromptColor
  label: string
}

export interface PromptColorPickerProps {
  options: readonly PromptColorOption[]
  value: ChatPromptColor
  onSelect: (id: ChatPromptColor) => void
  /** The list's accessible name. */
  label: string
  /** The sample turn, translated. */
  sample: Omit<ChatSampleProps, 'promptColor' | 'className'>
  className?: string
}

export function PromptColorPicker({ options, value, onSelect, label, sample, className = '' }: PromptColorPickerProps) {
  return (
    <div className={`grid grid-cols-[3fr_2fr] gap-3 ${className}`.trim()}>
      <div aria-hidden className="pointer-events-none min-w-0 overflow-hidden rounded-xl bg-bg p-4">
        <ChatSample promptColor={value} {...sample} />
      </div>
      <div role="radiogroup" aria-label={label} className="flex flex-col gap-px rounded-xl bg-ink/5 p-1.5">
        {options.map((option) => {
          const active = option.id === value
          return (
            <button
              key={option.id}
              type="button"
              data-setting-choice=""
              role="radio"
              aria-checked={active}
              onClick={() => { if (!active) onSelect(option.id) }}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                active ? 'bg-ink/5 text-ink' : 'text-text-secondary hover:bg-ink/5 hover:text-ink'
              }`}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                style={{ backgroundColor: promptFill(option.id), color: promptInk(option.id) }}
              >
                Aa
              </span>
              <Text size="sm" weight={active ? 'bold' : 'medium'} tone="inherit" className="min-w-0 flex-1 truncate">
                {option.label}
              </Text>
              {active && <Check className="h-4 w-4 shrink-0 text-accent" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
