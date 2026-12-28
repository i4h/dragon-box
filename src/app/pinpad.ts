import { type Pin, makePin } from '../box/lock'
import { el } from './dom'
import { button } from './icons'

/** Ten big keys. Calls back after the fourth digit and is then ready for the next PIN. */
export function pinPad(onDone: (digits: string) => void): HTMLElement {
  let digits = ''
  const dots = el('p', { className: 'dots', testid: 'dots', attrs: { 'aria-live': 'polite' } })
  const draw = () => {
    dots.replaceChildren(...[0, 1, 2, 3].map(n => el('i', { className: n < digits.length ? 'on' : '' })))
    dots.setAttribute('aria-label', `${digits.length} of 4`)
  }
  const press = (digit: string) => {
    digits += digit
    draw()
    if (digits.length < 4) return
    const done = digits
    digits = ''
    setTimeout(draw, 150)
    onDone(done)
  }
  const key = (digit: string) =>
    el('button', { className: 'button key', testid: `digit-${digit}`, onclick: () => press(digit) }, digit)
  draw()
  return el('div', { className: 'pinpad' }, dots,
    el('div', { className: 'keys' }, ...[...'123456789'].map(key), el('span'), key('0'),
      button('back', 'Delete', 'digit-delete', () => { digits = digits.slice(0, -1); draw() }, { quiet: true, look: 'key' })))
}

/** Asks for a new PIN twice, until both are the same. */
export function newPin(onDone: (pin: Pin) => void): HTMLElement {
  let first = ''
  const title = el('h2', {}, 'Choose a PIN')
  const message = el('p', { className: 'message', testid: 'message', attrs: { role: 'status' } })
  return el('div', {}, title, message, pinPad(digits => {
    if (first === digits) return void makePin(digits).then(onDone)
    message.textContent = first ? 'That was different. Choose a PIN again.' : ''
    first = first ? '' : digits
    title.textContent = first ? 'Enter it once more' : 'Choose a PIN'
  }))
}
