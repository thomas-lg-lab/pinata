/**
 * Drops the metadata of a JPEG, PNG or WebP file (EXIF and its GPS position, XMP, IPTC, comments, text chunks) and
 * copies everything else byte for byte, so the pixels are untouched. Pure: no PocketBase API, tested from Node.
 *
 * Goja reads a typed array one element at a time far slower than Go: the code only visits segment and chunk headers,
 * and searches the compressed JPEG data with indexOf, which runs in Go.
 */

const ORIENTATION_TAG = 0x0112

/**
 * The file without its metadata: a new array, or `bytes` itself when it is not a JPEG, PNG or WebP (PocketBase's type
 * check refuses it next). Null when it starts as one of them but its structure cannot be followed to the end.
 */
function stripMetadata(bytes) {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) {
    return stripJpeg(bytes)
  }
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return stripPng(bytes)
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return stripWebp(bytes)
  }
  return bytes
}

/**
 * Keeps the JFIF APP0, the ICC profile (APP2) and APP14 (Adobe colour transform), which change how the pixels are
 * decoded, and drops the other APPn and COM segments wherever they are. The JFIF segment loses the thumbnail it may
 * carry, as a JFXX APP0 does: a thumbnail shows the picture as it was before any crop. Anything after the first EOI goes too: phones
 * append a gain map, a depth map or a video there, which can carry metadata of its own.
 *
 * Browsers and PocketBase's thumbnails turn the picture by its EXIF Orientation, and a phone stores most portraits
 * sideways with that tag: it is put back alone, in an EXIF block that holds nothing else.
 */
function stripJpeg(b) {
  const parts = [[0, 2]]
  let orientation = 0
  let afterApp0 = 1
  let i = 2
  for (;;) {
    while (b[i] === 0xff && b[i + 1] === 0xff) {
      i++
    }
    if (i + 1 >= b.length || b[i] !== 0xff) {
      return null
    }
    const marker = b[i + 1]
    if (marker === 0xd9) {
      parts.push([i, i + 2])
      break
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push([i, i + 2])
      i += 2
      continue
    }
    if (marker === 0xd8 || i + 4 > b.length) {
      return null
    }
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3])
    if (end < i + 4 || end > b.length) {
      return null
    }
    if (marker === 0xe1 && !orientation) {
      orientation = exifOrientation(b, i + 4, end)
    }
    if (marker === 0xe0) {
      const jfif = jfifWithoutThumbnail(b, i, end)
      if (jfif) {
        parts.push(jfif)
        if (i === 2) {
          afterApp0 = parts.length
        }
      }
    } else if (keepsJpegSegment(b, marker, i + 4, end)) {
      parts.push([i, end])
    }
    i = end
    if (marker === 0xda) {
      const next = endOfScan(b, i)
      if (next < 0) {
        return null
      }
      parts.push([i, next])
      i = next
    }
  }
  if (orientation > 1) {
    parts.splice(afterApp0, 0, orientationSegment(orientation))
  }
  return assemble(b, parts)
}

function keepsJpegSegment(b, marker, start, end) {
  if (marker === 0xe2) {
    return end - start >= 12 && ascii(b, start, 12) === 'ICC_PROFILE\0'
  }
  return marker === 0xee || ((marker < 0xe0 || marker > 0xef) && marker !== 0xfe)
}

/** The APP0 segment from `start` to `end` with its thumbnail size set to 0 × 0, or null when it is not JFIF. */
function jfifWithoutThumbnail(b, start, end) {
  if (end - start < 18 || ascii(b, start + 4, 5) !== 'JFIF\0') {
    return null
  }
  if (end - start === 18) {
    return [start, end]
  }
  const segment = b.slice(start, start + 18)
  segment.set([0x00, 0x10], 2)
  segment.set([0x00, 0x00], 16)
  return segment
}

/** Where the compressed data that follows an SOS segment ends: the next marker that is not a stuffed byte or a restart. */
function endOfScan(b, from) {
  let j = from
  for (;;) {
    j = b.indexOf(0xff, j)
    if (j < 0 || j + 1 >= b.length) {
      return -1
    }
    const next = b[j + 1]
    if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
      j += 2
    } else if (next === 0xff) {
      j += 1
    } else {
      return j
    }
  }
}

/** The Orientation of an APP1 Exif segment's first image directory, or 0 when it has none or cannot be read. */
function exifOrientation(b, start, end) {
  if (end - start < 14 || ascii(b, start, 6) !== 'Exif\0\0') {
    return 0
  }
  const tiff = start + 6
  const order = ascii(b, tiff, 2)
  if (order !== 'II' && order !== 'MM') {
    return 0
  }
  const little = order === 'II'
  const u16 = (at) => (at + 2 <= end ? (little ? b[at] | (b[at + 1] << 8) : (b[at] << 8) | b[at + 1]) : -1)
  const u32 = (at) => (at + 4 <= end ? (little ? u16(at) + u16(at + 2) * 0x10000 : u16(at) * 0x10000 + u16(at + 2)) : -1)
  const ifd = u32(tiff + 4)
  if (u16(tiff + 2) !== 42 || ifd < 8) {
    return 0
  }
  const count = u16(tiff + ifd)
  for (let k = 0; k < count; k++) {
    const entry = tiff + ifd + 2 + 12 * k
    if (entry + 12 > end) {
      return 0
    }
    if (u16(entry) === ORIENTATION_TAG) {
      const value = u16(entry + 8)
      return u16(entry + 2) === 3 && value >= 1 && value <= 8 ? value : 0
    }
  }
  return 0
}

function orientationSegment(orientation) {
  return new Uint8Array([
    0xff, 0xe1, 0x00, 0x22,
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
    0x00, 0x01,
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ])
}

// caBX and C2PA hold Content Credentials, which can record where and on what device the picture was taken.
const PNG_DROPPED = ['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME', 'caBX']

function stripPng(b) {
  const parts = [[0, 8]]
  let i = 8
  for (;;) {
    if (i + 12 > b.length) {
      return null
    }
    const end = i + 12 + u32be(b, i)
    if (end > b.length) {
      return null
    }
    const type = ascii(b, i + 4, 4)
    if (PNG_DROPPED.indexOf(type) < 0) {
      parts.push([i, end])
    }
    if (type === 'IEND') {
      return assemble(b, parts)
    }
    i = end
  }
}

const WEBP_DROPPED = ['EXIF', 'XMP ', 'C2PA']
const VP8X_EXIF_AND_XMP = 0x08 | 0x04

function stripWebp(b) {
  const riffEnd = 8 + u32le(b, 4)
  if (riffEnd > b.length) {
    return null
  }
  const parts = [[0, 12]]
  let vp8x = -1
  let size = 12
  for (let i = 12; i < riffEnd; ) {
    if (i + 8 > riffEnd) {
      return null
    }
    const length = u32le(b, i + 4)
    const end = i + 8 + length + (length & 1)
    if (end > riffEnd) {
      return null
    }
    const type = ascii(b, i, 4)
    if (WEBP_DROPPED.indexOf(type) < 0) {
      if (type === 'VP8X' && length >= 1) {
        vp8x = size + 8
      }
      parts.push([i, end])
      size += end - i
    }
    i = end
  }
  const out = assemble(b, parts)
  const riffSize = out.length - 8
  out.set([riffSize & 0xff, (riffSize >>> 8) & 0xff, (riffSize >>> 16) & 0xff, riffSize >>> 24], 4)
  if (vp8x >= 0) {
    out[vp8x] &= ~VP8X_EXIF_AND_XMP
  }
  return out
}

function assemble(b, parts) {
  let length = 0
  for (const part of parts) {
    length += Array.isArray(part) ? part[1] - part[0] : part.length
  }
  const out = new Uint8Array(length)
  let at = 0
  for (const part of parts) {
    const chunk = Array.isArray(part) ? b.subarray(part[0], part[1]) : part
    out.set(chunk, at)
    at += chunk.length
  }
  return out
}

function startsWith(b, at, signature) {
  if (b.length < at + signature.length) {
    return false
  }
  return signature.every((value, k) => b[at + k] === value)
}

function ascii(b, at, length) {
  return at + length <= b.length ? String.fromCharCode.apply(null, Array.from(b.subarray(at, at + length))) : ''
}

function u32be(b, at) {
  return ((b[at] << 24) >>> 0) + ((b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3])
}

function u32le(b, at) {
  return ((b[at + 3] << 24) >>> 0) + ((b[at + 2] << 16) | (b[at + 1] << 8) | b[at])
}

module.exports = { stripMetadata }
