import art from './dragon.svg?raw'
import './dragon.css'
import { drawing, el } from '../app/dom'
import { type Mood, line } from './lines'
import { speak } from './speak'

const LONGEST_LINE_MS = 4000
/** Long enough to see what happened, even on a phone without a voice. */
const SHORTEST_SHOW_MS = import.meta.env.MODE === 'test' ? 50 : 1300

export class Dragon {
  private readonly panel = el('p', { className: 'say', testid: 'say', attrs: { 'aria-live': 'polite' } })
  private readonly figure = drawing(art) as SVGSVGElement

  constructor(private readonly host: HTMLElement) {
    host.append(this.panel, this.figure)
  }

  /** Strikes the pose and shows the line, or `text` instead, without a sound. */
  pose(mood: Mood, text = line(mood)): void {
    this.host.dataset.mood = mood
    this.panel.textContent = text
  }

  /** The same, spoken aloud. Resolves when it has been said. */
  async show(mood: Mood, text = line(mood)): Promise<void> {
    this.pose(mood, text)
    await Promise.all([
      speak(text, 'en-GB', LONGEST_LINE_MS),
      new Promise(resolve => setTimeout(resolve, SHORTEST_SHOW_MS)),
    ])
  }

  /** How loud he is right now, from 0 to 1. */
  level(value: number): void {
    this.host.style.setProperty('--level', String(value))
  }
}
