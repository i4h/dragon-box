import { sha256 } from './hash'

const KEY = 'dragon-box-open'
/** Long enough for a dictation keyboard that switches to its own app. */
const GRACE = 2 * 60 * 1000

/**
 * Whether the box is open. The given storage holds the last moment he was here,
 * so the box stays open if the phone drops the app while he is away for a moment.
 */
export class Lock {
  private here = false

  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    private readonly now: () => number,
  ) {}

  open(): void {
    this.here = true
    this.touch()
  }

  close(): void {
    this.here = false
    this.storage.removeItem(KEY)
  }

  /** Call this now and then, in case the phone ends the app without warning. */
  touch(): void {
    if (this.here) this.storage.setItem(KEY, String(this.now()))
  }

  /** He switched to another app or put the phone away. */
  left(): void {
    this.touch()
    this.here = false
  }

  /** Asking also counts as coming back. */
  isOpen(): boolean {
    if (this.here) return true
    const last = this.storage.getItem(KEY)
    if (last === null) return false
    if (this.now() - Number(last) > GRACE) {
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
  return { salt, hash: await sha256(new TextEncoder().encode(salt + digits)) }
}

export async function checkPin(pin: Pin, digits: string): Promise<boolean> {
  return (await sha256(new TextEncoder().encode(pin.salt + digits))) === pin.hash
}
