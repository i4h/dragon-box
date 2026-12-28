import { type Pin, makePin } from '../box/lock'
import { saveSettings } from '../box/store'
import { trialThreshold, trialSetup } from './trial-recordings'
import { el } from './dom'
import { button } from './icons'
import { pinPad } from './pinpad'
import type { Screen } from './screen'
import { teach } from './teach'

export const setup: Screen = (host, go) => {
  let pin: Pin
  const step = (title: string, ...content: (Node | string | null)[]) =>
    host.replaceChildren(el('div', { className: 'page' }, el('h1', {}, title), ...content))
  const p = (text: string) => el('p', {}, text)

  function homeScreen() {
    step('Dragon Box',
      p('For the grown-up: put the app on the home screen first. It then works without internet and is less likely to lose its treasures.'),
      el('ul', {},
        el('li', {}, el('b', {}, 'iPhone: '), 'in Safari, tap Share, then "Add to Home Screen". Open it from there and set it up there.'),
        el('li', {}, el('b', {}, 'Android: '), 'in Chrome, open the menu, then "Add to Home screen".')),
      button('yes', 'Continue here', 'continue-here', choosePin, { look: 'gold' }))
  }

  function choosePin(again = '') {
    let first = ''
    const title = el('h2', {}, 'Choose a PIN')
    const message = el('p', { className: 'message', testid: 'message', attrs: { role: 'status' } }, again)
    step('For the grown-up', title, message, pinPad(digits => {
      if (!first) {
        first = digits
        title.textContent = 'Enter it once more'
        message.textContent = ''
      } else if (first !== digits) {
        choosePin('That was different. Choose a PIN again.')
      } else {
        void makePin(digits).then(made => { pin = made; void secretWords() })
      }
    }))
  }

  async function secretWords() {
    const old = await trialSetup()
    step('Teach the dragon',
      p('Choose two or three secret words that sound very different. Say them the same way four times, in a quiet room.'),
      teach(recordings => goodToKnow(recordings)),
      old && el('div', {}, p('Or take the four recordings from the voice test:'),
        button('voice', 'Use the voice test recordings', 'reuse', () => void trialThreshold().then(t => goodToKnow(old, t)))))
  }

  function goodToKnow(recordings: Float32Array[], strictness?: number) {
    step('Good to know',
      el('ul', {},
        el('li', {}, 'The grown-up door: hold the shield in the corner, then enter your PIN.'),
        el('li', {}, 'Forgotten PINs cannot be recovered. You would have to install the app again and restore a backup.'),
        el('li', {}, 'Everything is only on this phone. Save a backup now and then.'),
        el('li', {}, 'This is a toy, not a safe. Keep truly private things out of it.')),
      button('shield', 'Wake the dragon', 'finish-setup', () => void finish(recordings, strictness), { look: 'gold' }))
  }

  async function finish(recordings: Float32Array[], strictness?: number) {
    await saveSettings({ pin, setup: recordings, ...(strictness === undefined ? {} : { strictness }) })
    void navigator.storage?.persist?.()
    go('guard')
  }

  if (matchMedia('(display-mode: standalone)').matches) choosePin()
  else homeScreen()
}
