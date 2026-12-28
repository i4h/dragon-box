import { backupSaved, makeBackup, restoreBackup } from '../box/backup'
import { BIN_DAYS, DAY, type Settings, binned, emptyBin, getSettings, restore, saveSettings, treasures } from '../box/store'
import { learn, match, scoreOf } from '../voice/match'
import { listen } from '../voice/microphone'
import { el } from './dom'
import { button } from './icons'
import { lastTries, replay } from './last-tries'
import { newPin } from './pinpad'
import { MIC_PROBLEMS } from './problems'
import type { Screen } from './screen'
import { teach } from './teach'

const REMIND_DAYS = 30

export const grownUps: Screen = (host, go) => {
  let here = true
  /** Ends any recording when its part of this area is left. */
  let leaving = new AbortController()
  const urls: string[] = []

  async function overview() {
    leaving.abort()
    leaving = new AbortController()
    const [settings, kept, thrown] = await Promise.all([getSettings(), treasures(), binned()])
    if (!here) return
    host.replaceChildren(el('div', { className: 'page' },
      button('back', 'Back to the dragon', 'back', () => go('guard'), { quiet: true }),
      el('h1', {}, 'For the grown-up'),
      button('close', 'Open the vault', 'open-vault', () => go('treasures'), { look: 'gold' }),
      dragonCard(settings),
      backupCard(settings, kept.length + thrown.length > 0),
      thrown.length ? el('section', {}, el('h2', {}, 'Bin'), ...thrown.map(t => {
        const days = Math.max(0, Math.ceil(BIN_DAYS - (Date.now() - Date.parse(t.removedAt!)) / DAY))
        return el('div', { className: 'binned', testid: 'binned' },
          t.kind === 'text' ? el('span', { className: 'snippet' }, t.text) : thumbnail(t.bytes, t.type),
          el('span', {}, `${days} days left`),
          button('load', 'Put back', 'restore-treasure', () => void restore(t.id).then(overview), { quiet: true }))
      }), button('bin', 'Empty the bin now', 'empty-bin', () => {
        if (confirm('Delete everything in the bin for good?')) void emptyBin().then(overview)
      })) : null,
      moreCard(settings)))
  }

  function thumbnail(bytes: ArrayBuffer, type: string) {
    const url = URL.createObjectURL(new Blob([bytes], { type }))
    urls.push(url)
    return el('img', { src: url, alt: 'Picture' })
  }

  /** A page of its own inside this area. */
  function inside(title: string, content: Node) {
    host.replaceChildren(el('div', { className: 'page' },
      button('back', 'Back', 'back', () => void overview(), { quiet: true }), el('h1', {}, title), content))
  }

  function dragonCard(settings: Settings) {
    let { opensAt } = settings
    const value = el('output', {}, String(opensAt))
    const slider = el('input', { type: 'range', min: '25', max: '70', step: '1', testid: 'strictness', ariaLabel: 'How strict the dragon is' })
    slider.value = String(opensAt)
    slider.oninput = () => {
      opensAt = Number(slider.value)
      value.textContent = slider.value
      void saveSettings({ opensAt })
    }
    const result = el('p', { className: 'message', testid: 'try-result', attrs: { role: 'status' } })
    const parts = el('p', { testid: 'try-parts' })
    const attempt = button('voice', 'Try a voice', 'try-voice', async () => {
      attempt.disabled = true
      result.textContent = 'Get ready…'
      parts.textContent = ''
      const heard = await listen({
        onReady: () => { result.textContent = 'Speak now!' },
        onLevel: () => {},
      }, leaving.signal).catch(() => ({ kind: 'interrupted' as const }))
      const answer = heard.kind === 'ok' ? match(learn(settings.setup!), heard.samples) : null
      if (answer?.kind === 'scored') {
        result.textContent = `Score ${answer.score}: the vault ${answer.score >= opensAt ? 'opens' : 'stays shut'}`
        parts.textContent = `Words ${scoreOf(answer.words)}, voice ${scoreOf(answer.voice)}. The lower one counts.`
      } else {
        result.textContent = MIC_PROBLEMS[heard.kind === 'ok' ? 'silent' : heard.kind]
      }
      attempt.disabled = false
    })
    return el('section', {}, el('h2', {}, 'The dragon'),
      el('label', { className: 'strict' }, el('span', {}, 'Friendly'), slider, el('span', {}, 'Strict'), value),
      el('p', {}, 'The vault opens at this score or above. If it turns him away, make it friendlier.'),
      attempt, result, parts,
      lastTries.length ? el('h3', {}, 'Last tries at the vault') : null,
      ...lastTries.map(t => el('div', { className: 'binned', testid: 'last-try' }, el('span', { className: 'grow' }, t.result),
        button('play', 'Hear what the dragon heard', 'hear-try', () => replay(t.samples), { quiet: true }))),
      button('voice', 'Record his voice again', 'new-voice', () => inside('His voice', teach(setup =>
        void saveSettings({ setup }).then(overview), leaving.signal))))
  }

  function backupCard(settings: Settings, hasTreasures: boolean) {
    const age = settings.lastBackup && Math.floor((Date.now() - Date.parse(settings.lastBackup)) / DAY)
    const result = el('p', { className: 'message', testid: 'backup-result', attrs: { role: 'status' } })
    const save = button('save', 'Save a backup', 'backup', async () => {
      save.disabled = true
      try {
        await saveFile(new File([await makeBackup()], `dragon-box-${new Date().toISOString().slice(0, 10)}.dragonbox`,
          { type: 'application/octet-stream' }))
        await backupSaved(new Date())
        await overview()
      } catch (error) {
        console.error(error)
        result.textContent = 'No backup was saved.'
        save.disabled = false
      }
    })
    const restored = el('p', { className: 'message', testid: 'restore-result', attrs: { role: 'status' } })
    const file = el('input', { type: 'file', hidden: true, testid: 'restore-file' })
    file.onchange = async () => {
      const [picked] = file.files!
      file.value = ''
      if (!picked) return
      try {
        restored.textContent = `Treasures added: ${await restoreBackup(picked)}`
      } catch (error) {
        const name = (error as Error).name
        restored.textContent = name === 'QuotaExceededError' ? 'The phone is full. Nothing was added.' : `${(error as Error).message}.`
      }
    }
    return el('section', {}, el('h2', {}, 'Backup'),
      hasTreasures && (age === null || Number(age) > REMIND_DAYS)
        ? el('p', { className: 'reminder', testid: 'reminder' }, 'Time for a backup. If this phone is lost, so are the treasures.') : null,
      el('p', { testid: 'backup-date' }, age === null ? 'No backup yet' : `Last backup: ${age === 0 ? 'today' : `${age} days ago`}`),
      save, result, button('load', 'Restore a backup', 'restore', () => file.click()), file, restored,
      el('p', {}, 'The file holds his pictures and words, readable for anyone who has it. His voice and your PIN are not in it.'))
  }

  function moreCard(settings: Settings) {
    const language = el('select', { testid: 'language' },
      el('option', { value: 'de-DE' }, 'German'), el('option', { value: 'en-GB' }, 'English'))
    language.value = settings.readingLanguage
    language.onchange = () => void saveSettings({ readingLanguage: language.value as Settings['readingLanguage'] })
    return el('section', {}, el('h2', {}, 'More'),
      el('label', { className: 'choice' }, 'Read his words in', language),
      button('shield', 'Change the PIN', 'change-pin', () => inside('New PIN', newPin(pin =>
        void saveSettings({ pin }).then(overview)))),
      el('p', {}, el('a', { href: './trial/' }, 'Voice test')))
  }

  void overview()
  return () => {
    here = false
    leaving.abort()
    urls.forEach(url => URL.revokeObjectURL(url))
  }
}

/**
 * Through the phone's share sheet if it takes such files, otherwise as a download.
 * Android says it can share them, then refuses.
 */
async function saveFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error
    }
  }
  const link = el('a', { href: URL.createObjectURL(file), download: file.name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
