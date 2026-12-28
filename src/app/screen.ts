export type ScreenName = 'setup' | 'guard' | 'treasures' | 'treasure' | 'add' | 'grown-ups' | 'pin'
export type Go = (name: ScreenName, id?: string) => void
/** Draws itself into `host` and returns its clean-up. */
export type Screen = (host: HTMLElement, go: Go, id?: string) => void | (() => void)
