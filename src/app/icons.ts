import { drawing, el } from './dom'

const SHAPES = {
  camera: '<path d="M4 14h9l4-6h14l4 6h9v26H4z"/><circle cx="24" cy="26" r="8" class="hole"/><path d="M24 22l4 4-4 4-4-4z"/>',
  photo: '<path d="M4 8h40v32H4z"/><path class="hole" d="M9 35l10-13 7 8 5-6 8 11zM32 13l4 4-4 4-4-4z"/>',
  text: '<path d="M4 6h40v28H24l-10 9v-9H4z"/><path class="hole" d="M11 13h26v4H11zM11 22h17v4H11z"/>',
  add: '<path d="M18 4h12v14h14v12H30v14H18V30H4V18h14z"/>',
  close: '<path d="M12 20V14L18 5h12l6 9v6h5v23H7V20zM18 20h12v-5l-3-4h-6l-3 4z" fill-rule="evenodd"/><path class="hole" d="M24 26l5 5-5 6-5-6z"/>',
  back: '<path d="M26 4v11h18v18H26v11L4 24z"/>',
  bin: '<path d="M17 4h14l2 5h11v7H4V9h11zM8 19h32l-4 25H12z"/><path class="hole" d="M17 24h4l1 15h-4zM27 24h4l-1 15h-4z"/>',
  play: '<path d="M10 4l32 20-32 20z"/>',
  stop: '<path d="M8 8h32v32H8z"/>',
  shield: '<path d="M24 3l18 6v14c0 11-8 18-18 22C14 41 6 34 6 23V9z"/><path class="hole" d="M24 13l8 9-8 12-8-12z"/>',
  yes: '<path d="M5 25l8-9 8 8L37 6l8 8-24 28z"/>',
  no: '<path d="M12 4l12 12L36 4l8 8-12 12 12 12-8 8-12-12-12 12-8-8 12-12L4 12z"/>',
  voice: '<path d="M17 4h14v24H17z"/><path d="M9 22h5v9h20v-9h5v14H27v4h7v5H14v-5h7v-4H9z"/>',
  save: '<path d="M18 4h12v15h11L24 36 7 19h11zM5 38h38v7H5z"/>',
  load: '<path d="M18 36h12V21h11L24 4 7 21h11zM5 38h38v7H5z"/>',
}
export type IconName = keyof typeof SHAPES

export const icon = (name: IconName): Element =>
  drawing(`<svg class="icon" viewBox="0 0 48 48" aria-hidden="true">${SHAPES[name]}</svg>`)

/** A slanted button with a symbol. `label` is shown, or only read by a screen reader when `quiet`. */
export function button(
  name: IconName, label: string, testid: string, onclick: () => void,
  { quiet = false, look = '' }: { quiet?: boolean; look?: string } = {},
): HTMLButtonElement {
  return el('button', { className: `button ${quiet ? 'quiet' : ''} ${look}`, testid, onclick, ariaLabel: label, type: 'button' } as object,
    icon(name), quiet ? null : el('span', {}, label))
}
