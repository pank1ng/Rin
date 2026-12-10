import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { BasementArticle } from './basement_blog_content'
import { languageIndex, ROOM_NAMES, ROOM_SUMMARIES, type BasementLanguage } from './basement_locale'
import type { BasementRoomId } from './basement_original_scenes'
import BasementCardSwap, { Card } from '../reactbits/BasementCardSwap'
import { BasementBlogArchive, type BlogManagementProps } from './basement_blog_archive'
import BasementSlingButton from '../reactbits/BasementSlingButton'
import { BasementBlogStatus, type BlogStatusProps } from './basement_blog_status'

export type BasementArea = {
  id: BasementRoomId
  index: string
  nav: string
}

const labels = {
  'zh-CN': { switch: '前往其他区域', top: '翻到顶部', bottom: '翻到底部', read: '阅读文章', archive: '所有文章', category: '文章分类', back: '返回文章列表', empty: '这里还没有文章。' },
  en: { switch: 'Explore another room', top: 'Flip to top', bottom: 'Flip to bottom', read: 'Read article', archive: 'All posts', category: 'Categories', back: 'Back to articles', empty: 'No posts here yet.' },
  ja: { switch: 'ほかの部屋へ', top: 'ページの先頭へ', bottom: 'ページの末尾へ', read: '記事を読む', archive: 'すべての記事', category: 'カテゴリー', back: '記事一覧に戻る', empty: '記事はまだありません。' }
} as const

function wireframeUrl(area: BasementRoomId, portrait = false) {
  return '/basement/area-wireframes/' + area + (portrait ? '-portrait' : '') + '.webp'
}

export function BasementAreaPages({ active, areas, articles, language, hero, containerRef, atTop, onScroll, onSelect, isAdmin = false, categories, onSavePost, onDeletePost, onLoadArticle, blogStatus, blogError, onRefresh }: {
  active: BasementArea
  areas: readonly BasementArea[]
  articles: readonly BasementArticle[]
  language: BasementLanguage
  hero: ReactNode
  containerRef: RefObject<HTMLDivElement>
  atTop: boolean
  onScroll: (atTop: boolean) => void
  onSelect: (area: BasementRoomId, from: DOMRect) => void
  onLoadArticle: (id: number | string) => void
} & BlogStatusProps & BlogManagementProps) {
  const text = labels[language]
  const locale = languageIndex(language)
  const title = ROOM_NAMES[active.id][locale]
  const [summary, detail] = ROOM_SUMMARIES[active.id]
  const destinations = areas
  const contentRef = useRef<HTMLElement>(null)
  const pointerNearEdge = useRef(false)
  const [edgeHover, setEdgeHover] = useState(false)
  const [inContent, setInContent] = useState(false)
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 740px)').matches)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 740px)')
    const sync = () => setCompact(query.matches)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const syncEdgeHover = (event: PointerEvent) => {
      const near = event.pointerType === 'mouse' && event.clientX >= window.innerWidth - 72
      if (near === pointerNearEdge.current) return
      pointerNearEdge.current = near
      setEdgeHover(near)
    }
    const hideEdgeHover = () => {
      pointerNearEdge.current = false
      setEdgeHover(false)
    }
    window.addEventListener('pointermove', syncEdgeHover, { passive: true })
    window.addEventListener('blur', hideEdgeHover)
    document.addEventListener('pointerleave', hideEdgeHover)
    return () => {
      window.removeEventListener('pointermove', syncEdgeHover)
      window.removeEventListener('blur', hideEdgeHover)
      document.removeEventListener('pointerleave', hideEdgeHover)
    }
  }, [])

  useLayoutEffect(() => {
    const panel = containerRef.current
    const content = contentRef.current
    if (!panel || !content) return
    const syncContent = () => setInContent(panel.scrollTop + 1 >= content.offsetTop)
    const resize = new ResizeObserver(syncContent)
    resize.observe(panel)
    panel.addEventListener('scroll', syncContent, { passive: true })
    syncContent()
    return () => {
      resize.disconnect()
      panel.removeEventListener('scroll', syncContent)
    }
  }, [containerRef])

  const jump = (target: 'top' | 'content' | 'bottom') => {
    const panel = containerRef.current
    if (!panel) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    const top = target === 'content' ? contentRef.current?.offsetTop ?? 0 : target === 'top' ? 0 : panel.scrollHeight
    panel.scrollTo({ top, behavior })
  }

  return <>
    <div ref={containerRef} className="basement-area-page__scroll" data-area={active.id} tabIndex={0}
      role="region" aria-label={title} onScroll={event => onScroll(event.currentTarget.scrollTop < 4)}>
      {hero}
      <section ref={contentRef} className="basement-area-page__content" aria-labelledby="basement-area-heading">
        <div className="basement-area-intro">
          <p>{active.index} / {active.nav}</p>
          <h1 id="basement-area-heading">{title}</h1>
          <p>{summary[locale]}</p>
          {active.id !== 'services' && <small>{detail[locale]}</small>}
        </div>
        {active.id === 'blog' && <><BasementBlogStatus blogStatus={blogStatus} blogError={blogError} onRefresh={onRefresh} /><BasementBlogArchive loading={blogStatus === 'loading'} articles={articles} language={language} isAdmin={isAdmin} categories={categories} onSavePost={onSavePost} onDeletePost={onDeletePost} onLoadArticle={onLoadArticle} /></>}
      </section>

      <footer className="basement-area-switch" aria-labelledby="basement-area-switch-heading">
        <h2 id="basement-area-switch-heading">{text.switch}</h2>
        <BasementCardSwap
          className="basement-area-switch__cards"
          width={compact ? 224 : 368}
          height={compact ? 154 : 236}
          cardDistance={compact ? 31 : 42}
          verticalDistance={compact ? 23 : 24}
          depth={compact ? 72 : 90}
          skewAmount={4}
          visibleCards={compact ? 4 : 7}
          delay={10000}
          autoplay={false}
          draggable
          speed={1.05}
          bounce={0.32}
          parallax={0.16}
          hoverSpread={0.08}
          cardRadius={2}
          intro={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
          onCardClick={(index, event) => {
            const target = event.target instanceof Element ? event.target.closest('[data-card-navigate]') : null
            if (!target) return
            const area = destinations[index]
            const card = document.querySelector<HTMLElement>(`.basement-area-switch__cards [data-swap-index="${index}"] picture`)
            if (!area || !card) return
            if (area.id === active.id) {
              containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
              return
            }
            onSelect(area.id, card.getBoundingClientRect())
          }}
        >
          {destinations.map(area => <Card key={area.id} className="basement-area-swap-card" data-room={area.id}>
            <div className="basement-area-swap-card__button" role="group" aria-label={ROOM_NAMES[area.id][locale]}>
              <picture className="basement-area-card__image">
                <source media="(orientation: portrait)" srcSet={wireframeUrl(area.id, true)} />
                <img src={wireframeUrl(area.id)} alt="" decoding="async" draggable={false} />
              </picture>
              <span className="basement-area-card__tab">
                <small>{area.index}</small><strong>{ROOM_NAMES[area.id][locale]}</strong>
                <button type="button" className="basement-area-swap-card__navigate"
                  data-card-navigate aria-label={ROOM_NAMES[area.id][locale] + ' ↗'}>
                  <i aria-hidden="true">↗</i>
                </button>
              </span>
            </div>
          </Card>)}
        </BasementCardSwap>
      </footer>
    </div>
    <div className="basement-page-flips" data-in-content={inContent} data-edge-hover={edgeHover}>
      <BasementSlingButton
        className="basement-page-flips__sling"
        axis="vertical"
        size={48}
        maxPull={96}
        armAt={28}
        padColor="#f1ede5"
        iconColor="#171614"
        accentColor="#d99a5b"
        wellColor="#24211e"
        bandColor="#75624f"
        particles={14}
        tapSends={false}
        ariaLabel={atTop ? text.bottom : text.top}
        onSend={direction => {
          if (!direction || Math.abs(direction.y) < 0.35) return
          jump(direction.y > 0 ? 'top' : 'bottom')
        }}
      />
    </div>
  </>
}
