/** `command` at the head of `draft`, in place of the command already there if there is one. */
export function prefillDraft(draft: string, command: string): string {
  return `${command} ${draft.replace(/^\s*\/\S*\s*/, '').trimStart()}`
}
