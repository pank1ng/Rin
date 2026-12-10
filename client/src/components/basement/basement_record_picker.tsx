import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type CSSProperties } from 'react'
import { languageIndex, type BasementLanguage } from './basement_locale'
import { VINYL_ALBUMS } from './basement_vinyl_catalog'
import { vinylCoverCanvas } from './basement_vinyl_art'
import type { useBasementVinyl } from './use_basement_vinyl'

const COPY = [
  { close: '关闭选片', previous: '上一张', next: '下一张', put: '放上唱机', collection: '唱片收藏', count: '张唱片', back: '返回唱片架', selected: '已选唱片' },
  { close: 'Close record picker', previous: 'Previous record', next: 'Next record', put: 'Place on turntable', collection: 'Record collection', count: 'records', back: 'Back to sleeves', selected: 'Selected record' },
  { close: 'レコード選択を閉じる', previous: '前のレコード', next: '次のレコード', put: 'プレーヤーに置く', collection: 'レコードコレクション', count: '枚', back: 'ジャケット一覧に戻る', selected: '選択中のレコード' }
] as const

type Player = ReturnType<typeof useBasementVinyl>
let covers: string[] | undefined

export function BasementRecordPicker({ player, language }: { player: Player; language: BasementLanguage }) {
  const copy = COPY[languageIndex(language)]
  const [detail, setDetail] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const detailBack = useRef<HTMLButtonElement>(null)
  const activeSleeve = useRef<HTMLButtonElement>(null)
  const restoreShelfFocus = useRef(false)
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null)
  const swiped = useRef(false)
  const item = VINYL_ALBUMS[player.previewAlbum]
  covers ??= VINYL_ALBUMS.map((album, index) => vinylCoverCanvas(album, index).toDataURL('image/jpeg', .90))
  const coverUrls = covers
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { element?.close() }
  }, [])
  useEffect(() => {
    if (detail) detailBack.current?.focus({ preventScroll: true })
    else if (restoreShelfFocus.current) activeSleeve.current?.focus({ preventScroll: true })
  }, [detail])
  const showDetail = () => {
    restoreShelfFocus.current = true
    setDetail(true)
  }
  const close = () => {
    dialog.current?.close()
    player.closePicker()
  }
  const loadRecord = () => {
    dialog.current?.close()
    player.confirmSelection()
  }
  const keyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation()
      if (detail) setDetail(false)
      else close()
    } else if (!detail && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault(); player.flip(event.key === 'ArrowRight' ? 1 : -1)
    }
  }
  const pointerStart = (event: PointerEvent<HTMLDivElement>) => {
    swiped.current = false
    if (!event.isPrimary || event.button !== 0) return
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }
  const pointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current
    swipe.current = null
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swiped.current = true
      player.flip(dx < 0 ? 1 : -1)
    }
  }

  return <dialog ref={dialog} className="soy-record-stage" lang={language}
    aria-label={detail ? `${copy.selected}: ${item.title}` : copy.collection} onKeyDown={keyDown}
    onCancel={event => { event.preventDefault(); if (detail) setDetail(false); else close() }}>
    <button type="button" className="soy-record-stage__close" aria-label={copy.close} onClick={close}>×</button>
    {!detail ? <>
      <header className="soy-record-stage__heading"><span>SOY-VERSE · SIDE A</span>
        <small>{String(player.previewAlbum + 1).padStart(2, '0')} / {String(VINYL_ALBUMS.length).padStart(2, '0')} · {copy.count}</small>
      </header>
      <div className="soy-record-shelf" onPointerDown={pointerStart} onPointerUp={pointerEnd}
        onPointerCancel={() => { swipe.current = null }}
        onClickCapture={event => { if (swiped.current && event.detail > 0) { event.stopPropagation(); swiped.current = false } }}>
        <button type="button" className="soy-record-shelf__arrow soy-record-shelf__arrow--left" aria-label={copy.previous} onClick={() => player.flip(-1)}>‹</button>
        <div className="soy-record-shelf__row">
          {VINYL_ALBUMS.map((album, index) => {
            const distance = (index - player.previewAlbum + VINYL_ALBUMS.length) % VINYL_ALBUMS.length
            const relative = distance > VINYL_ALBUMS.length / 2 ? distance - VINYL_ALBUMS.length : distance
            if (Math.abs(relative) > 2) return null
            return <button type="button" key={album.id} className="soy-record-sleeve" ref={relative === 0 ? activeSleeve : undefined}
              data-active={index === player.previewAlbum} data-side={relative}
              aria-label={`${album.title} — ${album.artist}`} aria-current={index === player.previewAlbum ? 'true' : undefined}
              onClick={() => relative === 0 ? showDetail() : player.flip(relative)}>
              <span className="soy-record-sleeve__record" />
              <span className="soy-record-sleeve__cover" style={{ backgroundImage: `url(${coverUrls[index]})` }} />
              <span className="soy-record-sleeve__spine">{album.title}</span>
            </button>
          })}
        </div>
        <button type="button" className="soy-record-shelf__arrow soy-record-shelf__arrow--right" aria-label={copy.next} onClick={() => player.flip(1)}>›</button>
      </div>
      <footer className="soy-record-stage__footer"><span aria-live="polite">{item.title}</span><small>{item.artist}{language === 'zh-CN' ? ` · ${item.label}` : ''}</small>
        <button type="button" onClick={showDetail}>{language === 'ja' ? 'アルバムを見る' : language === 'en' ? 'Open album' : '打开专辑'} <b>→</b></button>
      </footer>
    </> : <div className="soy-record-detail" style={{ '--record-tone': item.color, '--record-ink': item.ink } as CSSProperties}>
      <button type="button" ref={detailBack} className="soy-record-detail__back" onClick={() => setDetail(false)}>‹ <span>{copy.back}</span></button>
      <div className="soy-record-detail__body">
        <div className="soy-record-detail__cover" style={{ backgroundImage: `url(${coverUrls[player.previewAlbum]})` }} />
        <div className="soy-record-detail__meta"><span>SOY-VERSE RECORDS · 33⅓ RPM</span><h2>{item.title}</h2><p>{item.artist}</p>
          <ul><li><span>A1</span>{language === 'zh-CN' ? item.label : item.title}<small>{Math.floor(item.duration / 60)}:{String(item.duration % 60).padStart(2, '0')}</small></li></ul>
          <button type="button" className="soy-record-detail__load" onClick={loadRecord}>{copy.put}<span aria-hidden="true">↗</span></button>
        </div>
      </div>
    </div>}
  </dialog>
}
