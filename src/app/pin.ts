import { checkPin } from '../box/lock'
import { getSettings } from '../box/store'
import { el } from './dom'
import { button } from './icons'
import { pinPad } from './pinpad'
import type { Screen } from './screen'

export const pin: Screen = (host, go) => {
  const message = el('p', { className: 'message', testid: 'message', attrs: { role: 'status' } })
  host.replaceChildren(el('div', { className: 'page' },
    button('back', 'Back', 'back', () => go('guard'), { quiet: true }),
    el('h1', {}, 'For the grown-up'), message,
    pinPad(async digits => {
      const settings = await getSettings()
      if (settings.pin && await checkPin(settings.pin, digits)) go('grown-ups')
      else message.textContent = 'Wrong PIN. Try again.'
    })))
}
