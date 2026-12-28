const KEY = 'dragon-box-draft'

/** A half-written text, kept even if the phone ends the app while he dictates in another one. */
export const readDraft = (): string => localStorage.getItem(KEY) ?? ''
export const hasDraft = (): boolean => localStorage.getItem(KEY) !== null
export const dropDraft = (): void => localStorage.removeItem(KEY)
export function saveDraft(text: string): void {
  if (text.trim()) localStorage.setItem(KEY, text)
  else dropDraft()
}
