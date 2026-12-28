import { shrink, snapshot } from '../box/picture'
import { addPicture, addText } from '../box/store'
import { el } from './dom'
import { dropDraft, readDraft, saveDraft } from './draft'
import { button } from './icons'
import type { Screen } from './screen'

/** With `id` "draft" it goes straight on with the half-written text. */
export const add: Screen = (host, go, id) => {
  let here = true
  let stream: MediaStream | null = null
  let url = ''
  let onReturn: (() => void) | null = null
  const message = el('p', { className: 'message', testid: 'message', attrs: { role: 'status' } })

  const page = (onBack: () => void, ...content: Node[]) => {
    message.textContent = ''
    host.replaceChildren(el('div', { className: 'page single' },
      el('header', {}, button('back', 'Back', 'back', onBack, { quiet: true })), ...content))
  }
  const stopCamera = () => {
    onReturn = null
    stream?.getTracks().forEach(track => track.stop())
    stream = null
  }

  async function save(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action()
      return true
    } catch (error) {
      console.error(error)
      message.textContent = (error as Error).name === 'QuotaExceededError'
        ? 'The phone is full. Ask a grown-up.'
        : 'That did not work. Try again!'
      return false
    }
  }

  function choose() {
    page(() => go('treasures'),
      el('h1', {}, 'New treasure'),
      el('div', { className: 'choices' },
        button('camera', 'Picture', 'camera', () => void camera(), { look: 'gold' }),
        button('text', 'Words', 'write', write, { look: 'red' })))
  }

  async function camera() {
    const video = el('video', { className: 'picture', playsInline: true, muted: true, autoplay: true })
    const shutter = button('camera', 'Take the picture', 'shutter', () =>
      void snapshot(video).then(preview, () => { message.textContent = 'That did not work. Try again!' }), { look: 'gold' })
    shutter.disabled = true
    const file = el('input', { type: 'file', accept: 'image/*', hidden: true, testid: 'photo-file' })
    file.onchange = () => {
      const [picked] = file.files!
      if (picked) void shrink(picked).then(preview, () => { message.textContent = 'That is not a picture. Try another one.' })
      file.value = ''
    }
    page(() => { stopCamera(); choose() }, video, message, el('footer', { className: 'tools' }, shutter,
      button('photo', 'Choose a photo', 'photo', () => file.click(), { quiet: true }), file))

    const start = async () => {
      stopCamera()
      try {
        const started = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } },
        })
        if (!here || !video.isConnected) return started.getTracks().forEach(track => track.stop())
        stream = started
        onReturn = start
        video.onloadeddata = () => { shutter.disabled = false }
        video.srcObject = started
        await video.play().catch(() => {})
      } catch {
        message.textContent = 'The camera is off. You can choose a photo.'
      }
    }
    await start()
  }

  function preview(picture: Blob) {
    if (!here) return
    stopCamera()
    URL.revokeObjectURL(url)
    url = URL.createObjectURL(picture)
    const keep = button('yes', 'Keep it', 'keep', () => {
      keep.disabled = true
      void save(() => addPicture(picture)).then(saved => {
        keep.disabled = false
        if (saved && here) go('treasures')
      })
    }, { look: 'gold' })
    page(choose, el('img', { className: 'picture', src: url, alt: 'Your new picture' }), message,
      el('footer', { className: 'tools' }, button('no', 'Again', 'again', () => void camera(), { quiet: true }), keep))
  }

  function write() {
    const field = el('textarea', {
      testid: 'text', value: readDraft(), placeholder: 'Tap the microphone on your keyboard and speak',
      ariaLabel: 'Your words', rows: 5,
    })
    const keep = button('yes', 'Keep it', 'save', () => {
      keep.disabled = true
      void save(() => addText(field.value)).then(saved => {
        keep.disabled = false
        if (!saved) return
        dropDraft()
        if (here) go('treasures')
      })
    }, { look: 'gold' })
    const check = () => {
      saveDraft(field.value)
      keep.disabled = !field.value.trim()
    }
    field.oninput = field.onchange = check
    page(() => go('treasures'), field, message, keep)
    check()
    field.focus()
  }

  // The phone may take the camera away while he is in another app.
  const onVisible = () => { if (!document.hidden) onReturn?.() }
  document.addEventListener('visibilitychange', onVisible)
  if (id === 'draft') write()
  else choose()

  return () => {
    here = false
    document.removeEventListener('visibilitychange', onVisible)
    stopCamera()
    URL.revokeObjectURL(url)
  }
}
