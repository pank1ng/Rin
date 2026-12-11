// Adapted from React Bits GooeyNav by David Haz (2025).
// https://github.com/DavidHDev/react-bits/tree/c83b5e7e026f003af33ff9ebc3d93afb5c86ad22/src/ts-default/Components/GooeyNav
// License and permission notice in ../reactbits/ReactBits-LICENSE.md.
import { useLayoutEffect, useRef } from 'react'
import type { BasementRoomId } from './basement_original_scenes'
import './basement_gooey_nav.css'

type NavItem = { id: BasementRoomId; label: string }
type Props = {
  items: readonly NavItem[]
  active: BasementRoomId
  label: string
  onSelect: (room: BasementRoomId) => void
  hidden?: boolean
}

export function BasementGooeyNav({ items, active, label, onSelect, hidden }: Props) {
  const navRef = useRef<HTMLElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const buttonsRef = useRef<Partial<Record<BasementRoomId, HTMLButtonElement | null>>>({})

  useLayoutEffect(() => {
    const nav = navRef.current
    const viewport = viewportRef.current
    const button = buttonsRef.current[active]
    if (!nav || !viewport || !button) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let disposed = false

    const position = () => {
      if (!nav.getClientRects().length) return
      const rect = button.getBoundingClientRect()
      const windowRect = viewport.getBoundingClientRect()
      if (rect.left < windowRect.left || rect.right > windowRect.right) {
        viewport.scrollTo({
          left: viewport.scrollLeft + rect.left - windowRect.left - (viewport.clientWidth - rect.width) / 2,
          behavior: reduced.matches ? 'instant' : 'smooth'
        })
      }
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(nav)
    observer.observe(viewport)
    observer.observe(button)
    void document.fonts.ready.then(() => { if (!disposed) position() })
    reduced.addEventListener('change', position)

    return () => {
      disposed = true
      observer.disconnect()
      reduced.removeEventListener('change', position)
    }
  }, [active, hidden, items])

  return <nav ref={navRef} className="basement-mobile-nav basement-gooey-nav" aria-label={label} hidden={hidden}>
    <div ref={viewportRef} className="basement-gooey-nav__viewport">
      <div className="basement-gooey-nav__track">
        <div className="basement-gooey-nav__items">
          {items.map(item => <button key={item.id} type="button"
            ref={element => { buttonsRef.current[item.id] = element }}
            data-active={active === item.id ? 'true' : 'false'} aria-pressed={active === item.id}
            onClick={() => onSelect(item.id)}>{item.label}</button>)}
        </div>
      </div>
    </div>
  </nav>
}
