import { describe, expect, test } from 'bun:test'
import { VINYL_ALBUMS, VINYL_RATE, wrapAlbum } from '../src/components/basement/basement_vinyl_catalog'
import { languageIndex, ROOM_NAMES } from '../src/components/basement/basement_locale'

describe('Basement record station', () => {
  test('the room names change without breaking their existing scene IDs', () => {
    expect(ROOM_NAMES.services[languageIndex('zh-CN')]).toBe('休息区')
    expect(ROOM_NAMES.showcase[languageIndex('zh-CN')]).toBe('收藏架')
  })

  test('the crate wraps in both directions and the platter turns 33⅓ times per minute', () => {
    expect(wrapAlbum(-1, VINYL_ALBUMS.length)).toBe(VINYL_ALBUMS.length - 1)
    expect(wrapAlbum(VINYL_ALBUMS.length, VINYL_ALBUMS.length)).toBe(0)
    expect(VINYL_RATE * 60 / (2 * Math.PI)).toBeCloseTo(100 / 3)
  })

  test('each sleeve has its own bundled, non-silent audio preview', async () => {
    expect(new Set(VINYL_ALBUMS.map(album => album.id)).size).toBe(VINYL_ALBUMS.length)
    expect(new Set(VINYL_ALBUMS.map(album => album.src)).size).toBe(VINYL_ALBUMS.length)
    for (const album of VINYL_ALBUMS) {
      const buffer = await Bun.file(new URL('../public' + album.src, import.meta.url)).arrayBuffer()
      expect(new TextDecoder().decode(buffer.slice(0, 4))).toBe('RIFF')
      expect(new TextDecoder().decode(buffer.slice(8, 12))).toBe('WAVE')
      const wav = new DataView(buffer)
      expect(wav.getUint16(22, true)).toBe(1)
      expect(wav.getUint32(24, true)).toBe(22050)
      expect(wav.getUint32(40, true)).toBe(buffer.byteLength - 44)
      expect(wav.getUint32(40, true) / wav.getUint32(28, true)).toBeGreaterThan(20)
      expect(Math.round(wav.getUint32(40, true) / wav.getUint32(28, true))).toBe(album.duration)
      const samples = new Int16Array(buffer, 44)
      expect(samples.some(sample => Math.abs(sample) > 6000)).toBe(true)
    }
  })
})

