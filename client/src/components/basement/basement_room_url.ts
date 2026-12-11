import { ORIGINAL_SCENES, type BasementRoomId } from './basement_original_scenes'

export function roomFromSearch(search: string, fallback: BasementRoomId = 'room'): BasementRoomId {
  const room = new URLSearchParams(search).get('room')
  return room && Object.prototype.hasOwnProperty.call(ORIGINAL_SCENES, room) ? room as BasementRoomId : fallback
}

// Replace the current entry, rather than adding a history item on every camera
// movement. The URL belongs to this tab; opening a clean home URL stays home.
export function urlWithRoom(href: string, room: BasementRoomId): string {
  const url = new URL(href)
  url.searchParams.set('room', room)
  if (room !== 'blog') { url.searchParams.delete('post'); url.searchParams.delete('category') }
  return url.pathname + url.search + url.hash
}
