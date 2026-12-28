const KEY = 'dragon-box-open'
/** Long enough for a dictation keyboard that switches to its own app. */
const GRACE = 2 * 60 * 1000

/**
 * Whether the box is open. It lives in the given storage, so the box stays open
 * when the phone drops and reloads the page while he is away for a moment.
 */
export class Lock {
  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    private readonly now: () => number,
  ) {}

  open(): void {
    this.storage.setItem(KEY, 'here')
  }

  close(): void {
    this.storage.removeItem(KEY)
  }

  /** He switched to another app or put the phone away. */
  left(): void {
    if (this.storage.getItem(KEY) === 'here') this.storage.setItem(KEY, String(this.now()))
  }

  /** Asking also counts as coming back. */
  isOpen(): boolean {
    const state = this.storage.getItem(KEY)
    if (state === null) return false
    if (state !== 'here' && this.now() - Number(state) > GRACE) {
      this.close()
      return false
    }
    this.open()
    return true
  }
}

/** Counts misses in a row. There is never a lockout. */
export class Tries {
  private misses = 0

  miss(): 'again' | 'ask-a-grown-up' {
    return ++this.misses >= 3 ? 'ask-a-grown-up' : 'again'
  }

  hit(): void {
    this.misses = 0
  }
}

export interface Pin { salt: string; hash: string }

/** Only keeps children out: four digits are quickly guessed from the hash. */
export async function makePin(digits: string): Promise<Pin> {
  if (!/^\d{4}$/.test(digits)) throw new Error('a PIN has four digits')
  const salt = crypto.randomUUID()
  return { salt, hash: await sha256(salt + digits) }
}

export async function checkPin(pin: Pin, digits: string): Promise<boolean> {
  return (await sha256(pin.salt + digits)) === pin.hash
}

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}
