import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { languageIndex, type BasementLanguage } from './basement_locale'
import { BasementRecordPicker } from './basement_record_picker'
import type { useBasementVinyl } from './use_basement_vinyl'
import './basement_vinyl.css'

const COPY = [
  ['落针播放', '抬针停止', '音量旋钮', '唱片盒', '靠近唱片机'],
  ['Lower needle & play', 'Lift needle & stop', 'Volume knob', 'Record crate', 'Approach turntable'],
  ['針を落として再生', '針を上げて停止', '音量つまみ', 'レコード箱', 'プレーヤーに近づく']
] as const

export function BasementVinylControls({ player, language }: { player: ReturnType<typeof useBasementVinyl>; language: BasementLanguage }) {
  const [play, stop, volumeName, crate, approach] = COPY[languageIndex(language)]
  const percent = Math.round(player.volume * 100)
  const pressing = useRef<number | ' ' | 'Enter' | null>(null)
  const { transport } = player
  const releasePress = useCallback(() => {
    pressing.current = null
    transport.current.buttonPressed = false
  }, [transport])
  useEffect(() => {
    window.addEventListener('blur', releasePress)
    return () => window.removeEventListener('blur', releasePress)
  }, [releasePress])
  const pressStart = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0 || pressing.current !== null) return
    event.stopPropagation()
    pressing.current = event.pointerId
    transport.current.buttonPressed = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const pressEnd = (event: PointerEvent<HTMLButtonElement>) => {
    if (pressing.current !== event.pointerId) return
    event.stopPropagation()
    const inside = document.elementFromPoint(event.clientX, event.clientY) === event.currentTarget
    releasePress()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (inside) player.toggleDeck()
  }
  const beginTurn = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    player.beginVolume(event.pointerId, event.clientX, event.clientY, event.currentTarget.getBoundingClientRect())
  }
  const moveTurn = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    player.moveVolume(event.pointerId, event.clientX, event.clientY)
  }
  const endTurn = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    player.endVolume(event.pointerId)
  }

  return <>
    <button ref={player.bodyTarget} type="button" className="soy-turntable-target soy-turntable-target--body"
      aria-label={approach} onClick={player.focus} />
    <button ref={player.deckTarget} type="button" className="soy-turntable-target soy-turntable-target--deck"
      aria-label={player.engaged ? stop : play} aria-pressed={player.engaged} disabled={player.transferring}
      onPointerDown={pressStart} onPointerUp={pressEnd}
      onPointerCancel={releasePress} onLostPointerCapture={releasePress}
      onKeyDown={event => {
        if (event.key !== ' ' && event.key !== 'Enter') return
        event.preventDefault()
        if (event.repeat || pressing.current !== null) return
        pressing.current = event.key
        transport.current.buttonPressed = true
      }} onKeyUp={event => {
        if (pressing.current !== event.key) return
        event.preventDefault()
        releasePress()
        player.toggleDeck()
      }} onBlur={releasePress}
      onClick={event => {
        if (event.detail !== 0) return
        player.toggleDeck()
      }} />
    <button ref={player.crateTarget} type="button" className="soy-turntable-target soy-turntable-target--crate"
      aria-label={crate} aria-haspopup="dialog" aria-expanded={player.selecting} aria-disabled={player.transferring} onClick={player.toggleCrate} />
    <div ref={player.volumeTarget} role="slider" tabIndex={0} className="soy-turntable-target soy-turntable-target--volume"
      aria-label={volumeName} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={percent + '%'}
      onPointerDown={beginTurn} onPointerMove={moveTurn} onPointerUp={endTurn}
      onPointerCancel={endTurn} onLostPointerCapture={endTurn} onKeyDown={event => {
        let value: number
        switch (event.key) {
          case 'ArrowUp': case 'ArrowRight': value = player.volume + .04; break
          case 'ArrowDown': case 'ArrowLeft': value = player.volume - .04; break
          case 'Home': value = 0; break
          case 'End': value = 1; break
          default: return
        }
        event.preventDefault()
        player.adjustVolume(value)
      }}>
      <span className="soy-turntable-volume-readout" aria-hidden="true" data-visible={player.volumeVisible}
        style={{ '--soy-knob-volume': percent + '%' } as CSSProperties}>
        <i className="soy-turntable-volume-readout__ticks" aria-hidden="true" />
        <b>{percent}<small>%</small></b>
      </span>
    </div>

    {player.selecting && <BasementRecordPicker player={player} language={language} />}
  </>
}

