import { expect, test } from 'vitest'
import { LINES, line } from '../../src/dragon/lines'

test('no line is longer than eight words', () => {
  for (const text of Object.values(LINES).flat()) expect(text.split(' ').length, text).toBeLessThanOrEqual(8)
})

test('never the same line twice in a row', () => {
  let last = ''
  for (let i = 0; i < 50; i++) {
    const next = line('match')
    expect(LINES.match).toContain(next)
    expect(next).not.toBe(last)
    last = next
  }
})
