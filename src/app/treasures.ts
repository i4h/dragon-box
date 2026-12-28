import { treasures as allTreasures } from '../box/store'
import { el } from './dom'
import { button } from './icons'
import type { Screen } from './screen'

export const treasures: Screen = (host, go) => {
  let here = true
  const urls: string[] = []

  void allTreasures().then(all => {
    if (!here) return
    const tiles = all.map((treasure, n) => {
      const open = { className: `panel tilt-${n % 4}`, testid: 'tile', onclick: () => go('treasure', treasure.id) }
      if (treasure.kind === 'text') return el('button', open, el('span', { className: 'snippet' }, treasure.text))
      const url = URL.createObjectURL(new Blob([treasure.bytes], { type: treasure.type }))
      urls.push(url)
      return el('button', open, el('img', { src: url, alt: `Picture ${n + 1}`, loading: 'lazy' }))
    })
    host.replaceChildren(el('div', { className: 'page vault' },
      el('header', {}, el('h1', {}, 'My vault'),
        button('close', 'Close the vault', 'close-vault', () => go('guard'), { quiet: true, look: 'red' })),
      tiles.length
        ? el('div', { className: 'panels' }, ...tiles)
        : el('p', { className: 'empty' }, 'Your vault is empty. Add your first treasure!'),
      el('footer', {}, button('add', 'Add a treasure', 'add', () => go('add'), { look: 'gold' }))))
  })

  return () => {
    here = false
    urls.forEach(url => URL.revokeObjectURL(url))
  }
}
