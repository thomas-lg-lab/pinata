/// <reference path="../pb_data/types.d.ts" />

// The browser re-encodes the images it sends, which drops their metadata, but the API takes files from any client:
// the server strips image metadata from every upload too, before PocketBase checks and stores it. A model hook rather
// than a request hook, so that a record saved by another hook goes through it as well.
function stripUploadedMetadata(e) {
  const { stripMetadata } = require(`${__hooks}/lib/metadata.js`)

  /** Null when the file cannot be read whole. */
  const readFile = (file) => {
    const bytes = new Uint8Array(file.size)
    let read = 0
    try {
      const reader = file.reader.open()
      try {
        for (let count = -1; read < bytes.length && count !== 0; read += count) {
          count = reader.read(bytes.subarray(read))
        }
      } finally {
        reader.close()
      }
    } catch (_) {
      return null
    }
    return read === bytes.length ? bytes : null
  }

  for (const field of e.record.collection().fields) {
    if (field.type() !== 'file') {
      continue
    }
    for (const file of e.record.getUnsavedFiles(field.name)) {
      const bytes = readFile(file)
      const clean = bytes && stripMetadata(bytes)
      if (!clean) {
        const text = 'The file must be a readable JPEG, PNG or WebP image.'
        throw new BadRequestError(text, { [field.name]: new ValidationError('validation_invalid_mime_type', text) })
      }
      if (clean !== bytes) {
        const stripped = $filesystem.fileFromBytes(clean, file.name)
        file.reader = stripped.reader
        file.size = stripped.size
      }
    }
  }
  e.next()
}

onRecordCreate(stripUploadedMetadata, 'photos', 'site')
onRecordUpdate(stripUploadedMetadata, 'photos', 'site')
