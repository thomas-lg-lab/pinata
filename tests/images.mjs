// Images carrying the metadata a phone or a photo editor writes, and readers of their structure, for the tests of its
// removal. Every metadata block holds SECRET, so a test can check that none of it is left.
import { crc32, deflateSync } from 'node:zlib'

export const SECRET = 'party-secret'

/** 64 × 48 px, with an APP1 Exif and an APP13 Photoshop segment of its own. */
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAQKADAAQAAAABAAAAMAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAMABAAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMABAQEBAQEBgQEBgkGBgYJDAkJCQkMDwwMDAwMDxIPDw8PDw8SEhISEhISEhUVFRUVFRkZGRkZHBwcHBwcHBwcHP/bAEMBBAUFBwcHDAcHDB0UEBQdHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHf/dAAQABP/aAAwDAQACEQMRAD8A+N4rL2rTisvatyKy9q04rL2r9Vq4zzPKwGP2MSKy9q04rL2rbisvatSKy9q8qrjPM/QMBj9jDisvatOKy6cVuRWXTitOKy9q8mrjPM/QMBj9jDisvatOKy9q3IrLpxWnFZe1eVVxnmfoGAx+x//Q8VisunFacVl7VuRWXtWnFZdOK+gq4zzPyfAY/bUxIrL2rTisvatuKy9q1IrL2ryquM8z9AwGP21MOKy9q04rLpxW5FZe1acVl7V5NXGeZ+gYDH7amHFZe1acVl04rcisunFacVj7V5VXGeZ+gYDH7an/0acVl04rTisvatyKy9q04rL2ryquM8z+ZMBj9tTDisvatOKy9q3IrL2rUisvavKq4zzP0DAY/bUw4rL2rTisunFbkVl7VpxWXtXk1cZ5n6BgMftqYcVl7VpxWXTityKy6cVpxWXtXlVcZ5n6BgMftqf/2Q==', 'base64')
/** 1 × 1 px. */
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
/** 1 × 1 px, lossless. */
const webp = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64')

const u16 = (n) => Buffer.from([n >> 8, n & 0xff])
const u32 = (n) => Buffer.from([n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff])
const u32le = (n) => Buffer.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24])

/** A big-endian TIFF block as EXIF stores it: a description, the Orientation when given, and a GPS position. */
export function exif({ orientation } = {}) {
  const description = Buffer.from(SECRET + ' photo\0', 'latin1')
  const ifd0Count = orientation ? 3 : 2
  const gpsAt = 8 + 2 + 12 * ifd0Count + 4
  const dataAt = gpsAt + 2 + 12 * 2 + 4
  const latitudeAt = dataAt + description.length
  const entry = (tag, type, count, value) => Buffer.concat([u16(tag), u16(type), u32(count), value])
  const ifd0 = [entry(0x010e, 2, description.length, u32(dataAt))]
  if (orientation) ifd0.push(entry(0x0112, 3, 1, Buffer.concat([u16(orientation), u16(0)])))
  ifd0.push(entry(0x8825, 4, 1, u32(gpsAt)))
  const gps = [entry(0x0001, 2, 2, Buffer.from('N\0\0\0', 'latin1')), entry(0x0002, 5, 3, u32(latitudeAt))]
  const latitude = Buffer.concat([48, 1, 51, 1, 30, 1].map(u32))
  return Buffer.concat([Buffer.from('MM\0\x2a', 'latin1'), u32(8), u16(ifd0Count), ...ifd0, u32(0), u16(2), ...gps, u32(0), description, latitude])
}

const jpegSegment = (marker, payload) => Buffer.concat([Buffer.from([0xff, marker]), u16(payload.length + 2), payload])
const xmp = Buffer.from(`http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/">${SECRET}</x:xmpmeta>`, 'latin1')

/**
 * A JPEG with EXIF (GPS included), XMP, IPTC and a comment, followed after its end by a second picture with EXIF of its
 * own, as phones append a gain map or a depth map. `extra` segments go right after APP0.
 */
export function jpegWithMetadata({ orientation, extra = [] } = {}) {
  const app0End = 4 + jpeg.readUInt16BE(4)
  const iptc = Buffer.concat([Buffer.from('Photoshop 3.0\0' + '8BIM\x04\x04\0\0\0\0\0\x11', 'latin1'), Buffer.from(`\x1c\x02\x78\0\x0c${SECRET}\0`, 'latin1')])
  const segments = [...extra, jpegSegment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), exif({ orientation })])), jpegSegment(0xe1, xmp), jpegSegment(0xed, iptc), jpegSegment(0xfe, Buffer.from(SECRET, 'latin1'))]
  const appended = Buffer.concat([Buffer.from([0xff, 0xd8]), jpegSegment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), exif()])), Buffer.from([0xff, 0xd9])])
  return Buffer.concat([jpeg.subarray(0, app0End), ...segments, jpeg.subarray(app0End), appended])
}

/** The markers and payloads of a JPEG's segments, up to its first scan. */
export function jpegSegments(bytes) {
  const segments = []
  for (let i = 2; bytes[i] === 0xff && bytes[i + 1] !== 0xda; i += 2 + bytes.readUInt16BE(i + 2)) {
    segments.push({ marker: bytes[i + 1], payload: bytes.subarray(i + 4, i + 2 + bytes.readUInt16BE(i + 2)) })
  }
  return segments
}

/** The size a JPEG's frame header declares. */
export function jpegSize(bytes) {
  for (let i = 2; bytes[i] === 0xff; i += 2 + bytes.readUInt16BE(i + 2)) {
    if (bytes[i + 1] >= 0xc0 && bytes[i + 1] <= 0xc2) return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) }
  }
  return null
}

const pngChunk = (type, data) => Buffer.concat([u32(data.length), Buffer.from(type, 'latin1'), data, u32(crc32(Buffer.concat([Buffer.from(type, 'latin1'), data])))])

/** A PNG with EXIF, the three kinds of text chunk and a modification time. */
export function pngWithMetadata() {
  const ihdrEnd = 8 + 12 + png.readUInt32BE(8)
  const chunks = [
    pngChunk('eXIf', exif()),
    pngChunk('tEXt', Buffer.from(`Comment\0${SECRET}`, 'latin1')),
    pngChunk('zTXt', Buffer.concat([Buffer.from('Comment\0\0', 'latin1'), deflateSync(SECRET)])),
    pngChunk('iTXt', Buffer.from(`XML:com.adobe.xmp\0\0\0\0\0${SECRET}`, 'latin1')),
    pngChunk('tIME', Buffer.from([0x07, 0xea, 12, 19, 13, 0, 0])),
  ]
  return Buffer.concat([png.subarray(0, ihdrEnd), ...chunks, png.subarray(ihdrEnd)])
}

/** The chunk types of a PNG, in order. */
export function pngChunks(bytes) {
  const types = []
  for (let i = 8; i + 8 <= bytes.length; i += 12 + bytes.readUInt32BE(i)) types.push(bytes.toString('latin1', i + 4, i + 8))
  return types
}

const webpChunk = (type, data) => Buffer.concat([Buffer.from(type, 'latin1'), u32le(data.length), data, Buffer.alloc(data.length & 1)])

/** An extended WebP with EXIF and XMP chunks, flagged in its VP8X header. */
export function webpWithMetadata() {
  const vp8x = Buffer.from([0x08 | 0x04, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), webpChunk('VP8X', vp8x), webp.subarray(12), webpChunk('EXIF', exif()), webpChunk('XMP ', xmp)])
  return Buffer.concat([Buffer.from('RIFF', 'latin1'), u32le(body.length), body])
}

/** The RIFF size, the chunk types and the VP8X flags of a WebP. */
export function webpChunks(bytes) {
  const types = []
  let flags = null
  for (let i = 12; i + 8 <= bytes.length; ) {
    const type = bytes.toString('latin1', i, i + 4)
    const length = bytes.readUInt32LE(i + 4)
    if (type === 'VP8X') flags = bytes[i + 8]
    types.push(type)
    i += 8 + length + (length & 1)
  }
  return { riffSize: bytes.readUInt32LE(4), types, flags }
}
