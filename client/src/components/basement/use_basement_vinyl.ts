import { useEffect, useRef, useState } from 'react'
import { VINYL_ALBUMS, wrapAlbum } from './basement_vinyl_catalog'
import { VINYL_TRANSFER_MS, VINYL_REDUCED_TRANSFER_MS } from './basement_vinyl_transfer'
import { rotaryVolume } from './basement_vinyl_volume'

type RotaryRect = { left: number; top: number; width: number; height: number }
type Gesture = { id: number; rect: RotaryRect; angle: number | null }
const DEFAULT_VOLUME = .56

function pointerAngle(x: number, y: number, rect: RotaryRect) {
  const dx = (x - rect.left) / rect.width * 2 - 1
  const dy = (y - rect.top) / rect.height * 2 - 1
  return Math.hypot(dx, dy) < .22 ? null : Math.atan2(dy, dx)
}

export function useBasementVinyl(inLounge: boolean) {
  const [focused, setFocused] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [engaged, setEngaged] = useState(false)
  const [album, setAlbum] = useState(0)
  const [previewAlbum, setPreviewAlbum] = useState(0)
  const [transferring, setTransferring] = useState(false)
  const [volume, setVolume] = useState(DEFAULT_VOLUME)
  const [volumeVisible, setVolumeVisible] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const gainRef = useRef<{ context: AudioContext; gain: GainNode } | null>(null)
  const wanted = useRef(false)
  const request = useRef(0)
  const transferTimer = useRef<number | null>(null)
  const volumeTimer = useRef<number | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const transport = useRef({ buttonPressed: false, buttonPulseUntil: 0, focused: false, selecting: false, previewAlbum: 0, transferring: false, transferStarted: 0, transferDuration: VINYL_TRANSFER_MS, transferFrom: 0, transferTo: 0, album: 0, playing: false, progress: 0, volume: DEFAULT_VOLUME, adjustingVolume: false })
  const bodyTarget = useRef<HTMLButtonElement | null>(null)
  const deckTarget = useRef<HTMLButtonElement | null>(null)
  const crateTarget = useRef<HTMLButtonElement | null>(null)
  const volumeTarget = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'none'
    audio.volume = transport.current.volume
    audioRef.current = audio
    const sync = () => {
      const length = Number.isFinite(audio.duration) ? audio.duration : 0
      transport.current.progress = length > 0 ? Math.min(1, audio.currentTime / length) : 0
    }
    const onPlaying = () => {
      if (!wanted.current || audio.paused || transport.current.transferring) return
      transport.current.playing = true
      setEngaged(true)
    }
    const onStopped = () => {
      if (transport.current.transferring || (!audio.paused && !audio.ended)) return
      transport.current.playing = false
      if (audio.ended) {
        wanted.current = false
        setEngaged(false)
      }
    }
    const stopMedia = () => {
      request.current += 1
      if (transferTimer.current !== null) window.clearTimeout(transferTimer.current)
      transferTimer.current = null
      transport.current.transferring = false
      wanted.current = false
      audio.pause()
    }
    const hidePage = () => {
      stopMedia()
      transport.current.buttonPressed = false
      transport.current.playing = false
      setTransferring(false)
      setEngaged(false)
    }
    const onError = () => {
      if (audio.error) hidePage()
    }
    audio.addEventListener('timeupdate', sync)
    audio.addEventListener('loadedmetadata', sync)
    audio.addEventListener('playing', onPlaying)
    audio.addEventListener('pause', onStopped)
    audio.addEventListener('ended', onStopped)
    audio.addEventListener('error', onError)
    window.addEventListener('pagehide', hidePage)
    return () => {
      window.removeEventListener('pagehide', hidePage)
      audio.removeEventListener('timeupdate', sync)
      audio.removeEventListener('loadedmetadata', sync)
      audio.removeEventListener('playing', onPlaying)
      audio.removeEventListener('pause', onStopped)
      audio.removeEventListener('ended', onStopped)
      audio.removeEventListener('error', onError)
      if (volumeTimer.current !== null) window.clearTimeout(volumeTimer.current)
      volumeTimer.current = null
      stopMedia()
      audio.removeAttribute('src')
      audio.load()
      audioRef.current = null
      void gainRef.current?.context.close().catch(() => {})
      gainRef.current = null
    }
  }, [])

  useEffect(() => {
    if (inLounge) return
    transport.current.focused = false
    transport.current.selecting = false
    transport.current.buttonPressed = false
    transport.current.adjustingVolume = false
    gesture.current = null
    setFocused(false)
    setSelecting(false)
    setVolumeVisible(false)
    // Changing views does not stop this site's audio.
  }, [inLounge])

  function play() {
    const audio = audioRef.current
    if (!audio) return
    const id = ++request.current
    const source = VINYL_ALBUMS[transport.current.album].src
    if (audio.getAttribute('src') !== source || audio.error) audio.src = source
    if (audio.ended) audio.currentTime = 0
    wanted.current = true
    setEngaged(true)
    // iOS does not apply HTMLMediaElement.volume. Route the local WAV through gain instead.
    if (!gainRef.current && /iP(?:hone|ad|od)|Macintosh/.test(navigator.userAgent)
        && navigator.maxTouchPoints > 1 && typeof AudioContext !== 'undefined') {
      try {
        const context = new AudioContext()
        const gain = context.createGain()
        gain.gain.value = transport.current.volume
        context.createMediaElementSource(audio).connect(gain).connect(context.destination)
        gainRef.current = { context, gain }
        audio.volume = 1
      } catch { /* Keep native playback if Web Audio is unavailable. */ }
    }
    if (gainRef.current?.context.state !== 'running') void gainRef.current?.context.resume().catch(() => {})
    void audio.play().catch(() => {
      if (request.current !== id) return
      wanted.current = false
      transport.current.playing = false
      setEngaged(false)
    })
  }

  function focus() {
    transport.current.focused = true
    setFocused(true)
  }

  function dismissFocus() {
    if (transport.current.transferring) return
    transport.current.focused = false
    transport.current.selecting = false
    transport.current.buttonPressed = false
    transport.current.adjustingVolume = false
    gesture.current = null
    setFocused(false)
    setSelecting(false)
    setVolumeVisible(false)
  }

  function toggleDeck() {
    if (!inLounge || transport.current.transferring) return
    transport.current.buttonPulseUntil = performance.now() + 100
    focus()
    if (wanted.current) {
      ++request.current
      wanted.current = false
      audioRef.current?.pause()
      transport.current.playing = false
      setEngaged(false)
    } else play()
  }

  function closePicker() {
    transport.current.selecting = false
    setSelecting(false)
  }

  function toggleCrate() {
    if (!inLounge || transport.current.transferring) return
    focus()
    if (transport.current.selecting) { closePicker(); return }
    transport.current.previewAlbum = transport.current.album
    setPreviewAlbum(transport.current.album)
    transport.current.selecting = true
    setSelecting(true)
  }

  function flip(direction: number) {
    if (!transport.current.selecting) return
    const next = wrapAlbum(transport.current.previewAlbum + direction, VINYL_ALBUMS.length)
    transport.current.previewAlbum = next
    setPreviewAlbum(next)
  }

  function confirmSelection() {
    const state = transport.current
    if (!state.selecting || state.transferring) return
    closePicker()
    const next = state.previewAlbum
    if (next === state.album) return
    ++request.current
    state.playing = false
    state.progress = 0
    state.transferFrom = state.album
    state.transferTo = next
    state.transferStarted = performance.now()
    state.transferDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? VINYL_REDUCED_TRANSFER_MS : VINYL_TRANSFER_MS
    state.transferring = true
    audioRef.current?.pause()
    setTransferring(true)
    transferTimer.current = window.setTimeout(() => {
      transferTimer.current = null
      state.album = next
      state.transferring = false
      setAlbum(next)
      setTransferring(false)
      // A stopped deck stays stopped. A running deck resumes once the disc is seated.
      if (wanted.current) play()
    }, state.transferDuration)
  }

  function adjustVolume(value: number) {
    const clamped = Math.max(0, Math.min(value, 1))
    if (clamped === transport.current.volume) return
    transport.current.volume = clamped
    setVolume(clamped)
    const output = gainRef.current
    if (output) output.gain.gain.setTargetAtTime(clamped, output.context.currentTime, .024)
    else if (audioRef.current) audioRef.current.volume = clamped
    setVolumeVisible(true)
    if (volumeTimer.current !== null) window.clearTimeout(volumeTimer.current)
    volumeTimer.current = window.setTimeout(() => {
      setVolumeVisible(false)
      volumeTimer.current = null
    }, 850)
  }

  function beginVolume(id: number, x: number, y: number, rect: RotaryRect) {
    gesture.current = { id, rect, angle: pointerAngle(x, y, rect) }
    transport.current.adjustingVolume = true
  }

  function moveVolume(id: number, x: number, y: number) {
    const turn = gesture.current
    if (!turn || turn.id !== id) return
    const next = pointerAngle(x, y, turn.rect)
    if (next !== null && turn.angle !== null) adjustVolume(rotaryVolume(transport.current.volume, turn.angle, next))
    turn.angle = next
  }

  function endVolume(id: number) {
    if (gesture.current?.id !== id) return
    gesture.current = null
    transport.current.adjustingVolume = false
  }

  return { focused: inLounge && focused, selecting, engaged, album, previewAlbum, transferring, volume, volumeVisible, transport,
    bodyTarget, deckTarget, crateTarget, volumeTarget, focus, toggleDeck, toggleCrate, dismissFocus, closePicker, flip, confirmSelection, adjustVolume, beginVolume, moveVolume, endVolume }
}

