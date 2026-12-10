export type VinylAlbum = {
  id: string
  title: string
  artist: string
  label: string
  color: string
  ink: string
  motif: 'rain' | 'orbit' | 'line'
  src: string
  duration: number
}

export const VINYL_ALBUMS: readonly VinylAlbum[] = [
  { id: 'room-tone', title: 'Room Tone', artist: 'Soy-Verse', label: '雨后房间', color: '#293d42', ink: '#ced8bd', motif: 'rain', src: '/basement/music/room-tone.wav', duration: 25 },
  { id: 'after-hours', title: 'After Hours', artist: 'Soy-Verse', label: '夜间广播', color: '#492f2d', ink: '#e6b477', motif: 'orbit', src: '/basement/music/after-hours.wav', duration: 23 },
  { id: 'slow-signal', title: 'Slow Signal', artist: 'Soy-Verse', label: '慢频信号', color: '#4a4930', ink: '#ded3a4', motif: 'line', src: '/basement/music/slow-signal.wav', duration: 28 }
]

export const VINYL_CAMERA = { position: [3.40, 1.65, -7.99], target: [2.16, .89, -8.13], portraitTarget: [2.16, .89, -7.965], fov: 37 } as const
export const VINYL_RPM = 33 + 1 / 3
export const VINYL_RATE = VINYL_RPM * Math.PI * 2 / 60

export function wrapAlbum(index: number, length: number) {
  return ((index % length) + length) % length
}
