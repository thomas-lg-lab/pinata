// The byte-level removal of image metadata that pb/pb_hooks/metadata.pb.js applies to every upload.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { SECRET, exif, jpegSegments, jpegWithMetadata, png, pngChunks, pngWithMetadata, webpChunks, webpWithMetadata } from './images.mjs'

const { stripMetadata } = createRequire(import.meta.url)('../pb/pb_hooks/lib/metadata.js')
const strip = (bytes) => {
  const out = stripMetadata(new Uint8Array(bytes))
  return out && Buffer.from(out)
}
const segment = (marker, payload) => Buffer.concat([Buffer.from([0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]), payload])
const fromFrame = (bytes) => bytes.subarray(bytes.indexOf(Buffer.from([0xff, 0xc0])), bytes.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2)

describe('JPEG', () => {
  const icc = segment(0xe2, Buffer.from('ICC_PROFILE\0\x01\x01profile', 'latin1'))
  const mpf = segment(0xe2, Buffer.from('MPF\0II*\0', 'latin1'))
  const adobe = segment(0xee, Buffer.from('Adobe\0\x64\0\0\0\0\x01', 'latin1'))

  it('keeps JFIF, the colour profile, the Adobe segment and the picture byte for byte, and drops the rest', () => {
    const sent = jpegWithMetadata({ extra: [icc, mpf, adobe] })
    const out = strip(sent)
    assert.ok(!out.includes(SECRET))
    assert.deepEqual(jpegSegments(out).map((s) => s.marker).filter((m) => m >= 0xe0), [0xe0, 0xe2, 0xee])
    assert.ok(out.includes(icc) && out.includes(adobe) && !out.includes(mpf))
    const sentFrame = sent.subarray(sent.indexOf(Buffer.from([0xff, 0xc0])))
    assert.ok(fromFrame(out).equals(sentFrame.subarray(0, fromFrame(out).length)), 'the frame, tables and scan must be untouched')
    assert.ok(out.subarray(-2).equals(Buffer.from([0xff, 0xd9])), 'the picture appended after the end must go')
  })

  it('drops the thumbnail of the JFIF segment and the JFXX one, which show the picture before any crop', () => {
    const base = jpegWithMetadata()
    const app0End = 4 + base.readUInt16BE(4)
    const thumbnail = Buffer.alloc(2 * 2 * 3, 0x5a)
    const jfif = segment(0xe0, Buffer.concat([base.subarray(4 + 2, app0End - 2), Buffer.from([2, 2]), thumbnail]))
    const jfxx = segment(0xe0, Buffer.concat([Buffer.from('JFXX\0\x13\x02\x02', 'latin1'), thumbnail]))
    const out = strip(Buffer.concat([base.subarray(0, 2), jfif, jfxx, base.subarray(app0End)]))
    assert.ok(!out.includes(thumbnail))
    const app0 = jpegSegments(out).filter((s) => s.marker === 0xe0)
    assert.equal(app0.length, 1)
    assert.ok(app0[0].payload.equals(Buffer.concat([base.subarray(6, app0End - 2), Buffer.from([0, 0])])))
  })

  it('drops metadata segments placed between two scans', () => {
    const sent = jpegWithMetadata()
    const end = sent.indexOf(Buffer.from([0xff, 0xd9]))
    const sos = sent.subarray(sent.indexOf(Buffer.from([0xff, 0xda])), end)
    const between = segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), exif()]))
    const out = strip(Buffer.concat([sent.subarray(0, end), between, sos, sent.subarray(end)]))
    assert.ok(!out.includes(SECRET))
    assert.ok(out.includes(Buffer.concat([sos, sos.subarray(0, 4)])), 'both scans must be kept, one after the other')
  })

  it('keeps the orientation alone, little-endian EXIF included', () => {
    const littleEndian = Buffer.from('Exif\0\0II\x2a\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x08\0\0\0\0\0\0\0', 'latin1')
    const base = jpegWithMetadata()
    const app0End = 4 + base.readUInt16BE(4)
    const sent = Buffer.concat([base.subarray(0, app0End), segment(0xe1, littleEndian), base.subarray(app0End)])
    const app1 = jpegSegments(strip(sent)).filter((s) => s.marker === 0xe1)
    assert.equal(app1.length, 1)
    assert.equal(app1[0].payload.readUInt16BE(24), 8)
    assert.equal(jpegSegments(strip(jpegWithMetadata({ orientation: 3 })))[1].payload.readUInt16BE(24), 3)
    assert.ok(!jpegSegments(strip(jpegWithMetadata({ orientation: 1 }))).some((s) => s.marker === 0xe1), 'the default orientation needs no EXIF')
  })

  it('refuses a JPEG cut short or with a segment longer than the file', () => {
    const sent = jpegWithMetadata()
    assert.equal(strip(sent.subarray(0, 900)), null)
    assert.equal(strip(sent.subarray(0, sent.indexOf(Buffer.from([0xff, 0xd9])))), null)
    assert.equal(strip(Buffer.concat([sent.subarray(0, 4), Buffer.from([0xff, 0xff]), sent.subarray(6, 40)])), null)
    assert.equal(strip(Buffer.from([0xff, 0xd8, 0xff])), null)
  })
})

describe('PNG', () => {
  it('drops the EXIF, text and time chunks and keeps the others byte for byte', () => {
    const out = strip(pngWithMetadata())
    assert.deepEqual(pngChunks(out), ['IHDR', 'IDAT', 'IEND'])
    assert.ok(out.equals(png))
  })

  it('drops the Content Credentials chunk', () => {
    const credentials = Buffer.concat([Buffer.from([0, 0, 0, SECRET.length]), Buffer.from('caBX' + SECRET, 'latin1'), Buffer.alloc(4)])
    assert.ok(strip(Buffer.concat([png.subarray(0, 33), credentials, png.subarray(33)])).equals(png))
  })

  it('drops what follows IEND, and refuses a chunk longer than the file', () => {
    assert.ok(strip(Buffer.concat([pngWithMetadata(), Buffer.from(SECRET)])).equals(png))
    assert.equal(strip(pngWithMetadata().subarray(0, 60)), null)
    assert.equal(strip(png.subarray(0, png.length - 12)), null)
  })
})

describe('WebP', () => {
  it('drops the EXIF and XMP chunks and their flags, and fixes the RIFF size', () => {
    const out = strip(webpWithMetadata())
    assert.deepEqual(webpChunks(out), { riffSize: out.length - 8, types: ['VP8X', 'VP8L'], flags: 0 })
    assert.ok(!out.includes(SECRET))
  })

  it('drops the Content Credentials chunk', () => {
    const sent = webpWithMetadata()
    const credentials = Buffer.concat([Buffer.from('C2PA', 'latin1'), Buffer.from([SECRET.length, 0, 0, 0]), Buffer.from(SECRET, 'latin1')])
    const withCredentials = Buffer.concat([sent, credentials])
    withCredentials.writeUInt32LE(withCredentials.length - 8, 4)
    const out = strip(withCredentials)
    assert.deepEqual(webpChunks(out).types, ['VP8X', 'VP8L'])
    assert.ok(!out.includes(SECRET))
  })

  it('refuses a RIFF size or a chunk past the end of the file', () => {
    assert.equal(strip(webpWithMetadata().subarray(0, 40)), null)
    const sent = webpWithMetadata()
    sent.writeUInt32LE(0xffff, 16)
    assert.equal(strip(sent), null)
  })
})

it('returns any other file as it came, for PocketBase to check its type', () => {
  const text = new Uint8Array(Buffer.from('<html>not an image</html>'))
  assert.equal(stripMetadata(text), text)
})
