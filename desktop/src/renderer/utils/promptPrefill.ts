/**
 * Writes a command in an agent's prompt without sending it, from a surface that is not the
 * pane (the info sidebar). The pane subscribes, because it alone knows whether the chat or the
 * terminal is what the person types in.
 */
type Listener = (command: string) => void

const listeners = new Map<string, Listener>()

export function onPromptPrefill(terminalId: string, listener: Listener): () => void {
  listeners.set(terminalId, listener)
  return () => {
    if (listeners.get(terminalId) === listener) listeners.delete(terminalId)
  }
}

export function prefillPrompt(terminalId: string, command: string): void {
  listeners.get(terminalId)?.(command)
}
