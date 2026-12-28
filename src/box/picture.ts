const LONGEST_SIDE = 1600

/** Scales a picture down to a size that is sharp on a phone, turned the way it was taken. */
export async function shrink(image: Blob): Promise<Blob> {
  const url = URL.createObjectURL(image)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return await toJpeg(img, img.naturalWidth, img.naturalHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** What the camera shows right now. */
export const snapshot = (video: HTMLVideoElement): Promise<Blob> =>
  toJpeg(video, video.videoWidth, video.videoHeight)

function toJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/jpeg', 0.85))
}
