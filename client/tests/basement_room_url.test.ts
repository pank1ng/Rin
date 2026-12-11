import { describe, expect, test } from 'bun:test'
import { roomFromSearch, urlWithRoom } from '../src/components/basement/basement_room_url'
import { ORIGINAL_SCENES } from '../src/components/basement/basement_original_scenes'

describe('per-tab room URL / refresh restoration', () => {
  test('restores every 3D space, including the basketball room', () => {
    for (const id of Object.keys(ORIGINAL_SCENES)) expect(roomFromSearch('?room=' + id)).toBe(id)
  })
  test('a clean home URL stays home rather than inheriting another tab', () => {
    expect(roomFromSearch('')).toBe('room')
    expect(roomFromSearch('?weather=rain')).toBe('room')
  })
  test('MACHINE keeps its blog default only when no valid room was provided', () => {
    expect(roomFromSearch('', 'blog')).toBe('blog')
    expect(roomFromSearch('?room=services', 'blog')).toBe('services')
  })
  test('rejects unknown, empty and inherited object property names', () => {
    for (const value of ['', 'unknown', 'constructor', 'toString', '__proto__', '/machine']) {
      expect(roomFromSearch('?room=' + encodeURIComponent(value))).toBe('room')
    }
  })
  test('updates the human room and preserves other preview options and anchors', () => {
    expect(urlWithRoom('http://127.0.0.1:4174/?weather=rain&room=room#top', 'services'))
      .toBe('/?weather=rain&room=services#top')
  })
  test('preserves MACHINE and basement paths instead of returning to home', () => {
    expect(urlWithRoom('https://example.test/machine?room=blog', 'showcase')).toBe('/machine?room=showcase')
    expect(urlWithRoom('https://example.test/basement', 'lab')).toBe('/basement?room=lab')
  })
  test('retains an article deep link in the blog and clears it on leaving', () => {
    const url = 'https://example.test/?room=blog&post=41'
    expect(urlWithRoom(url, 'blog')).toBe('/?room=blog&post=41')
    expect(urlWithRoom(url, 'people')).toBe('/?room=people')
  })
  test('writing the same room again yields the same URL without duplicate params', () => {
    const once = urlWithRoom('https://example.test/?room=people', 'people')
    expect(urlWithRoom('https://example.test' + once, 'people')).toBe(once)
    expect(new URLSearchParams(once.split('?')[1]).getAll('room')).toEqual(['people'])
  })
})
