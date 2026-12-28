import { beforeEach, expect, test } from 'vitest'
import { Lock, Tries, checkPin, makePin } from '../../src/box/lock'

let time: number
let values: Map<string, string>
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
}
const newLock = () => new Lock(storage, () => time)
beforeEach(() => {
  time = 1_000_000
  values = new Map()
})

test('closed at first', () => expect(newLock().isOpen()).toBe(false))

test('open until closed', () => {
  const lock = newLock()
  lock.open()
  time += 3_600_000
  expect(lock.isOpen()).toBe(true)
  lock.close()
  expect(lock.isOpen()).toBe(false)
})

test.each([[119, true], [121, false]])('%i s after leaving, open is %s', (seconds, open) => {
  const lock = newLock()
  lock.open()
  lock.left()
  time += seconds * 1000
  expect(lock.isOpen()).toBe(open)
})

test('coming back resets the clock', () => {
  const lock = newLock()
  lock.open()
  lock.left()
  time += 100_000
  expect(lock.isOpen()).toBe(true)
  time += 100_000
  expect(lock.isOpen()).toBe(true)
})

test('once shut by the clock it stays shut', () => {
  const lock = newLock()
  lock.open()
  lock.left()
  time += 121_000
  expect(lock.isOpen()).toBe(false)
  time -= 121_000
  expect(lock.isOpen()).toBe(false)
})

test('if the phone kills the app without warning, it is not left open for good', () => {
  const lock = newLock()
  lock.open()
  time += 600_000
  lock.touch()
  time += 60_000
  expect(newLock().isOpen()).toBe(true)
  time += 121_000
  expect(newLock().isOpen()).toBe(false)
})

test('touching does not open a closed or left box', () => {
  const lock = newLock()
  lock.touch()
  expect(lock.isOpen()).toBe(false)
  lock.open()
  lock.left()
  time += 100_000
  lock.touch()
  time += 30_000
  expect(lock.isOpen()).toBe(false)
})

test('leaving while closed does not open it', () => {
  const lock = newLock()
  lock.left()
  expect(lock.isOpen()).toBe(false)
})

test.each([[60, true], [121, false]])('a page reloaded after %i s: open is %s', (seconds, open) => {
  const lock = newLock()
  lock.open()
  lock.left()
  time += seconds * 1000
  expect(newLock().isOpen()).toBe(open)
})

test('right and wrong PIN', async () => {
  const pin = await makePin('0427')
  expect(await checkPin(pin, '0427')).toBe(true)
  expect(await checkPin(pin, '0428')).toBe(false)
  expect(JSON.stringify(pin)).not.toContain('0427')
})

test.each(['', '123', '12345', '12a4'])('PIN %j is refused', async digits =>
  expect(makePin(digits)).rejects.toThrow('four digits'))

test('third miss asks for a grown-up, a hit starts again', () => {
  const tries = new Tries()
  expect([tries.miss(), tries.miss(), tries.miss(), tries.miss()]).toEqual(['again', 'again', 'ask-a-grown-up', 'ask-a-grown-up'])
  tries.hit()
  expect(tries.miss()).toBe('again')
})
