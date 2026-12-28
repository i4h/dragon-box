const VOICES_LOAD_MS = 300

// Some browsers forget an utterance, and its end, unless something holds on to it.
let current: SpeechSynthesisUtterance | null = null

/** Reads aloud with the phone's own voice. Resolves when done, stopped, or after `limit` ms; never fails. */
export async function speak(text: string, language: string, limit = Infinity): Promise<void> {
  const synth = globalThis.speechSynthesis
  if (!synth) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = language
  const own = synth.getVoices().filter(v => v.lang.replace('_', '-').startsWith(language.slice(0, 2)))
  utterance.voice = own.find(v => v.localService && v.lang === language) ?? own.find(v => v.localService) ?? own[0] ?? null
  current = utterance
  await new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer)
      clearTimeout(voiceless)
      resolve()
    }
    const timer = limit === Infinity ? undefined : setTimeout(finish, limit)
    // Spoken straight away, as iOS wants it within the tap. With no voices at all, nothing will come.
    const voiceless = setTimeout(() => { if (synth.getVoices().length === 0) finish() }, VOICES_LOAD_MS)
    utterance.onend = finish
    utterance.onerror = finish
    synth.speak(utterance)
  })
  if (current === utterance) current = null
}

export function stopSpeaking(): void {
  globalThis.speechSynthesis?.cancel()
}
