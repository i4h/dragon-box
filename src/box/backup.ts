import { sha256 } from './hash'
import { type Treasure, addMissing, allTreasures, saveSettings } from './store'

const MAGIC = 'DRAGONBOX1\n'
const CHECKSUM = 64
const NEWLINE = 10

type Entry = { id: string; createdAt: string; removedAt: string | null } & (
  | { kind: 'picture'; size: number; type: string }
  | { kind: 'text'; text: string }
)

/** The magic line, a checksum of all that follows, one JSON line describing every treasure, then the bytes of the pictures in order. */
export async function makeBackup(): Promise<Blob> {
  const all = await allTreasures()
  const pictures: ArrayBuffer[] = []
  const entries = all.map((treasure): Entry => {
    if (treasure.kind === 'text') return treasure
    const { bytes, ...rest } = treasure
    pictures.push(bytes)
    return { ...rest, size: bytes.byteLength }
  })
  const content = new Blob([JSON.stringify(entries), '\n', ...pictures])
  return new Blob([MAGIC, await sha256(await content.arrayBuffer()), '\n', content], { type: 'application/octet-stream' })
}

/** Returns how many treasures were added. The whole file is checked before anything is saved. */
export async function restoreBackup(file: Blob): Promise<number> {
  const treasures = await parse(await file.arrayBuffer())
  if (!treasures) throw new Error('This is not a dragon box file')
  return addMissing(treasures)
}

export async function backupSaved(now: Date): Promise<void> {
  await saveSettings({ lastBackup: now.toISOString() })
}

async function parse(file: ArrayBuffer): Promise<Treasure[] | null> {
  const start = MAGIC.length + CHECKSUM + 1
  const head = new TextDecoder().decode(file.slice(0, start))
  const content = file.slice(start)
  if (head !== `${MAGIC}${await sha256(content)}\n`) return null
  const bytes = new Uint8Array(content)
  const end = bytes.indexOf(NEWLINE)
  if (end < 0) return null
  let entries: unknown
  try {
    entries = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)))
  } catch {
    return null
  }
  if (!Array.isArray(entries) || !entries.every(isEntry)) return null
  let at = end + 1
  const treasures = entries.map((entry): Treasure => {
    if (entry.kind === 'text') return entry
    const { size, ...rest } = entry
    at += size
    return { ...rest, bytes: content.slice(at - size, at) }
  })
  return at === bytes.length ? treasures : null
}

function isEntry(value: unknown): value is Entry {
  const e = value as Record<string, unknown> | null
  const isDate = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v))
  return typeof e === 'object' && e !== null && typeof e.id === 'string' && isDate(e.createdAt)
    && (e.removedAt === null || isDate(e.removedAt))
    && (e.kind === 'text'
      ? typeof e.text === 'string'
      : e.kind === 'picture' && typeof e.type === 'string' && e.type.startsWith('image/')
        && Number.isInteger(e.size) && (e.size as number) >= 0)
}
