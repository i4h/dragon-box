import { IDBFactory } from 'fake-indexeddb'
import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'

let store: typeof import('../../src/box/store')
let backup: typeof import('../../src/box/backup')
async function newPhone() {
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
  store = await import('../../src/box/store')
  backup = await import('../../src/box/backup')
}
async function fill() {
  await store.addPicture(new Blob([Uint8Array.of(10, 0, 255, 10)], { type: 'image/jpeg' }))
  await store.addText('Grüße 🐉\nzweite Zeile')
  await store.addPicture(new Blob([Uint8Array.of(7)], { type: 'image/png' }))
  await store.remove((await store.addText('im Papierkorb')).id)
}
beforeEach(newPhone)
const refusal = 'This is not a dragon box file'

test('a backup restores into an empty box, bytes identical', async () => {
  await fill()
  const before = [await store.treasures(), await store.binned()]
  const file = await backup.makeBackup()
  await newPhone()
  expect(await backup.restoreBackup(file)).toBe(4)
  expect([await store.treasures(), await store.binned()]).toEqual(before)
})

test('restoring twice adds nothing the second time', async () => {
  await fill()
  const file = await backup.makeBackup()
  expect(await backup.restoreBackup(file)).toBe(0)
  expect(await store.treasures()).toHaveLength(3)
})

test('restoring keeps what was added since', async () => {
  await fill()
  const file = await backup.makeBackup()
  await newPhone()
  await store.addText('neu')
  await backup.restoreBackup(file)
  expect(await store.treasures()).toHaveLength(4)
})

test('a cut-off file changes nothing', async () => {
  await fill()
  const file = await backup.makeBackup()
  await newPhone()
  await expect(backup.restoreBackup(file.slice(0, file.size - 1))).rejects.toThrow(refusal)
  await expect(backup.restoreBackup(file.slice(0, 40))).rejects.toThrow(refusal)
  expect(await store.treasures()).toEqual([])
})

test('damaged picture bytes are refused, and the good file still works after', async () => {
  await fill()
  const good = new Uint8Array(await (await backup.makeBackup()).arrayBuffer())
  const damaged = good.slice()
  damaged[damaged.length - 1] ^= 1
  await newPhone()
  await expect(backup.restoreBackup(new Blob([damaged]))).rejects.toThrow(refusal)
  expect(await backup.restoreBackup(new Blob([good]))).toBe(4)
})

test.each(['', 'hello', 'DRAGONBOX1\n[{"id":1}]\n', 'DRAGONBOX1\n{}\n', 'DRAGONBOX1\nnull\n'])('another file is refused: %j', async text =>
  expect(backup.restoreBackup(new Blob([text]))).rejects.toThrow(refusal))

test('a backup holds no voice or PIN', async () => {
  await store.saveSettings({ pin: { salt: 'SALTY', hash: 'HASHY' }, setup: [Float32Array.of(1)] })
  const text = await (await backup.makeBackup()).text()
  expect(text).toMatch(/^DRAGONBOX1\n[0-9a-f]{64}\n\[\]\n$/)
})

test('only backupSaved sets lastBackup', async () => {
  await backup.makeBackup()
  expect((await store.getSettings()).lastBackup).toBeNull()
  await backup.backupSaved(new Date('2027-01-02T03:04:05Z'))
  expect((await store.getSettings()).lastBackup).toBe('2027-01-02T03:04:05.000Z')
})
