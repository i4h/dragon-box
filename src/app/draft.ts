const KEY = 'dragon-box-draft'

/** A half-written text, kept in case the phone drops the page while he dictates in another app. */
export const readDraft = (): string => sessionStorage.getItem(KEY) ?? ''
export const saveDraft = (text: string): void => sessionStorage.setItem(KEY, text)
export const dropDraft = (): void => sessionStorage.removeItem(KEY)
export const hasDraft = (): boolean => sessionStorage.getItem(KEY) !== null
