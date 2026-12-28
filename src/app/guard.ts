import { Tries } from '../box/lock'
import { getSettings } from '../box/store'
import { Dragon } from '../dragon/dragon'
import { stopSpeaking } from '../dragon/speak'
import { type VoiceProfile, learn, match, scoreOf } from '../voice/match'
import { listen } from '../voice/microphone'
import { el } from './dom'
import { button } from './icons'
import { noteTry } from './last-tries'
import { MIC_PROBLEMS } from './problems'
import type { Screen } from './screen'

const HOLD_MS = 1000
const tries = new Tries()

export const guard: Screen = (host, go) => {
  const leaving = new AbortController()
  let profile: VoiceProfile | null = null
  let opensAt = 0
  const stage = el('button', { className: 'stage', testid: 'dragon', ariaLabel: 'Wake the dragon', onclick: () => void challenge() })
  const dragon = new Dragon(stage)
  stage.disabled = true
  host.replaceChildren(stage, shield(() => go('pin')))
  // The browser lets nobody speak before the first tap.
  dragon.pose('guard')

  void getSettings().then(settings => {
    profile = learn(settings.setup!)
    opensAt = settings.opensAt
    stage.disabled = false
  })

  async function challenge() {
    if (stage.disabled) return
    stage.disabled = true
    const opened = await answer()
    if (leaving.signal.aborted) return
    if (opened) go('treasures')
    stage.disabled = false
  }

  async function answer(): Promise<boolean> {
    // Silent, and no request to speak until the microphone listens: he starts at
    // once, and without his first syllable the dragon does not know him.
    stopSpeaking()
    dragon.pose('listen', 'Get ready…')
    const heard = await listen({
      onReady: () => {
        stage.dataset.recording = ''
        dragon.pose('listen')
      },
      onLevel: level => dragon.level(Math.min(1, level * 3)),
    }, leaving.signal).catch(() => ({ kind: 'interrupted' as const }))
    delete stage.dataset.recording
    dragon.level(0)
    if (leaving.signal.aborted) return false
    if (heard.kind === 'denied' || heard.kind === 'interrupted') {
      await dragon.show('too-quiet', MIC_PROBLEMS[heard.kind])
      return false
    }
    const result = heard.kind === 'ok' && profile ? match(profile, heard.samples) : null
    if (result?.kind !== 'scored') {
      if (heard.kind === 'ok') noteTry('Too quiet.', heard.samples)
      await dragon.show('too-quiet')
      return false
    }
    const opens = result.score >= opensAt
    if (heard.kind === 'ok') {
      noteTry(`${opens ? 'Opened' : 'Stayed shut'}. Words ${scoreOf(result.words)}, voice ${scoreOf(result.voice)}`, heard.samples)
    }
    if (opens) {
      tries.hit()
      await dragon.show('match')
      return true
    }
    const advice = tries.miss()
    await dragon.show('no-match')
    if (!leaving.signal.aborted && advice === 'ask-a-grown-up') await dragon.show('no-match', 'Ask a grown-up to help you.')
    return false
  }

  return () => {
    leaving.abort()
    stopSpeaking()
  }
}

/** The grown-ups' way in. It has to be held, so that he does not land there by accident. */
function shield(onHeld: () => void): HTMLElement {
  let timer: ReturnType<typeof setTimeout> | undefined
  const release = () => {
    clearTimeout(timer)
    delete handle.dataset.held
  }
  const handle = button('shield', 'Grown-ups: hold for one second', 'shield', () => {}, { quiet: true, look: 'shield' })
  handle.onpointerdown = () => {
    handle.dataset.held = ''
    timer = setTimeout(onHeld, HOLD_MS)
  }
  handle.onpointerup = handle.onpointerleave = handle.onpointercancel = release
  handle.oncontextmenu = event => event.preventDefault()
  return handle
}
