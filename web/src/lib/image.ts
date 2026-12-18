/** Shaped like the server's refusal of a file type, so errorMessage shows the same text for a file the browser cannot read. */
const unreadable = () => Object.assign(new Error('unreadable image'), { response: { data: { image: { code: 'validation_invalid_mime_type' } } } })

/**
 * Re-encoding through a canvas drops EXIF metadata, GPS position included. JPEG unless transparency matters: the
 * server makes its thumbnails in the format it receives, except for WebP, which it turns into far heavier PNG.
 */
export async function shrinkImage(file: File, maxSide = 2000, type: 'image/jpeg' | 'image/png' = 'image/jpeg', quality = 0.85): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw unreadable()
  })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')!
  if (type === 'image/jpeg') {
    // JPEG has no transparency, and a canvas turns it black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), type, quality),
  )
  // A browser that cannot write the asked format answers with PNG: the name must follow what the file really is.
  const ext = blob.type === 'image/jpeg' ? 'jpg' : 'png'
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + ext, { type: blob.type })
}
