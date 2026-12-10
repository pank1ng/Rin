import { useLayoutEffect, useRef } from 'react'
import { BasementOriginalLoading } from './basement_original_loading'
import type { BasementRoomId } from './basement_original_scenes'

export type AreaFlight = { id: BasementRoomId; ready: boolean }

// The same GLB, camera presets, flow shader and voxel reveal as first entry.
// A fresh mount replays the loader without reloading the main room renderer.
export function BasementAreaLoading({ flight, onComplete }: { flight: AreaFlight; onComplete: () => void }) {
  const overlay = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = overlay.current?.closest('.basement-preview')
    const background = [root?.querySelector<HTMLElement>('.basement-area-page__scroll'), root?.querySelector<HTMLElement>('.basement-header')]
      .filter((element): element is HTMLElement => Boolean(element))
    const states = background.map(element => ({ element, inert: element.inert }))
    background.forEach(element => { element.inert = true })
    overlay.current?.focus({ preventScroll: true })
    return () => { states.forEach(({ element, inert }) => { element.inert = inert }) }
  }, [])
  return <div ref={overlay} tabIndex={-1} className="basement-area-loading" data-room={flight.id} aria-busy="true" role="status" aria-label="正在进入区域"
    onKeyDown={event => { if (event.key === 'Tab') event.preventDefault() }}>
    <BasementOriginalLoading active={flight.id} loading={!flight.ready} onComplete={onComplete} />
  </div>
}
