// Some browsers forget an utterance, and its end, unless something holds on to it.
let current: SpeechSynthesisUtterance | null = null

// Android loads its voices only once somebody has asked for them.
globalThis.speechSynthesis?.getVoices()

/**
 * Reads aloud and resolves when done, stopped, or silenced after `limit` ms.
 * Only uses voices on the phone itself, as others would send his words away.
 * Resolves to false at once if there is none.
 */
export async function speak(text: string, language: string, limit = Infinity): Promise<boolean> {
  const synth = globalThis.speechSynthesis
  const voices = synth?.getVoices().filter(v => v.localService && v.lang.startsWith(language.slice(0, 2))) ?? []
  if (!voices.length) return false
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = language
  utterance.voice = voices.find(v => v.lang.replace('_', '-') === language) ?? voices[0]
  current = utterance
  await new Promise<void>(resolve => {
    const timer = limit === Infinity ? undefined : setTimeout(() => {
      synth.cancel()
      resolve()
    }, limit)
    utterance.onend = utterance.onerror = () => {
      clearTimeout(timer)
      resolve()
    }
    synth.speak(utterance)
  })
  if (current === utterance) current = null
  return true
}

export function stopSpeaking(): void {
  globalThis.speechSynthesis?.cancel()
}
