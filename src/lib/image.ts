/**
 * Turns an uploaded picture into a compact JPEG data URL so it can be stored
 * in the browser and shown on the storefront without huge file sizes.
 */
export async function processImage(file: File, maxSide = 1100, quality = 0.84): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG or WebP).')
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('That picture is over 15 MB. Please choose a smaller one.')
  }

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That file could not be read as a picture. Try a JPG, PNG or WebP.'))
      el.src = url
    })

    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error('That file could not be read as a picture. Try a JPG, PNG or WebP.')
    }

    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Your browser could not process that picture.')

    // flatten transparency onto white so PNG cut-outs look right as JPEG
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)

    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}
