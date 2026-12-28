export type Mood = 'guard' | 'listen' | 'match' | 'no-match' | 'too-quiet'

/** Simple English, at most eight words: it is practice for him. */
export const LINES: Record<Mood, string[]> = {
  guard: ['Who goes there?', 'I guard this vault.', 'Halt! Who are you?'],
  listen: ['Speak the secret words!', 'Say the secret words, warrior!'],
  match: ['Welcome back, master!', 'It is you! The vault is open.', 'I know this voice. Enter!'],
  'no-match': ['You are not my master!', 'Wrong! Feel my fire!', 'No! Try again, stranger!'],
  'too-quiet': ['I cannot hear you. Louder!', 'Speak up, warrior!'],
}

const last = new Map<Mood, string>()

export function line(mood: Mood, random: () => number = Math.random): string {
  const fresh = LINES[mood].filter(text => text !== last.get(mood))
  const text = fresh[Math.floor(random() * fresh.length)]
  last.set(mood, text)
  return text
}
