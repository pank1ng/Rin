import { confirmEditorNavigation } from '../components/basement/basement_editor_draft'
import {
  basementWeatherPreview, type BasementWeatherMode
} from '../components/basement/basement_weather_state'
import {
  fetchOriginalLiveWeather,
  ORIGINAL_WEATHER_FALLBACK,
  type OriginalWeatherState
} from '../components/basement/basement_original_sky'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { removeCookie } from 'typescript-cookie'
import { loginToBasement } from '../components/basement/basement_login'
import { ProfileContext, ProfileUpdateContext, ProfileStatusContext } from '../state/profile'
import {
  BasementRoomId,
  BasementLicensedScene,
  type BasementVisualMode
} from '../components/basement/basement_licensed_scene'
import { BASEMENT_ARTICLES } from '../components/basement/basement_blog_content'
import { useBasementBlog } from '../components/basement/use_basement_blog'
import { useBasementCategories, type BlogCategory } from '../components/basement/use_basement_categories'
import { BasementMachine } from '../components/basement/basement_machine'
import { BasementGooeyNav } from '../components/basement/basement_gooey_nav'
import { BasementAreaPages } from '../components/basement/basement_area_pages'
import { BasementAreaLoading, type AreaFlight } from '../components/basement/basement_area_loading'
import { roomFromSearch, urlWithRoom } from '../components/basement/basement_room_url'
import { BasementLightSwitch } from '../components/basement/basement_light_switch'
import { useBasementVinyl } from '../components/basement/use_basement_vinyl'
import { MACHINE_BOOT_END } from '../components/basement/basement_machine_boot'
import type { ScreenQuad } from '../components/basement/basement_crt_projection'
import { readLocalPosts } from '../components/basement/basement_terminal_fs'
import { SOYVERSE_MARK_PATH, SOYVERSE_NAME } from '../components/basement/basement_brand_wordmark'
import { usePageBodyClass } from '../hooks/usePageBodyClass'
import { BASEMENT_LANGUAGES, getBasementLanguage, ROOM_NAMES, type BasementLanguage } from '../components/basement/basement_locale'
import { clockTime, offsetForClock, readClockOffset, saveClockOffset } from '../components/basement/basement_clock'
import './basement_preview.css'
import '../components/basement/basement_area_pages.css'
import '../components/basement/basement_reactbits.css'

type BasementSection = {
  id: BasementRoomId
  index: string
  nav: string
  title: string
  chineseTitle: string
  action: string
  eyebrow: string
  description: string
  detail: string
  tags: string[]
  status: string
}

const sections: BasementSection[] = [
  {
    id: 'room',
    index: '00',
    nav: 'HOME',
    title: 'home.',
    chineseTitle: '入口层',
    action: '返回空间入口',
    eyebrow: 'A WARM PLACE / SOYVERSE',
    description: '入口层严格连接 休息区、收藏架、实验室、人物、篮球与博客 六个原始区块。',
    detail: '每个入口都绑定原始 routing GLB 中的真实网格，不再用近似矩形把游戏机、篮框或工作区混在一起。',
    tags: ['入口层', '原始路由', '六个区块'],
    status: 'OPEN'
  },
  {
    id: 'services',
    index: '01',
    nav: 'LOUNGE',
    title: 'lounge.',
    chineseTitle: '休息区',
    action: '进入休息区',
    eyebrow: 'HI-FI / SOY-VERSE RECORDS',
    description: '在沙发边坐一会儿，或者到木柜前翻一翻黑胶。',
    detail: '休息区的唱片机可以近距离互动。',
    tags: ['黑胶', '休息区', '唱片机'],
    status: 'OPEN'
  },
  {
    id: 'showcase',
    index: '02',
    nav: 'COLLECTION',
    title: 'collection.',
    chineseTitle: '收藏架',
    action: '查看收藏架',
    eyebrow: 'OBJECTS / COLLECTION',
    description: '沿二楼连廊浏览收藏。',
    detail: '给书、唱片和其他有故事的物件留着位置。',
    tags: ['收藏', '陈列墙', '二层连廊'],
    status: 'OPEN'
  },
  {
    id: 'lab',
    index: '05',
    nav: 'LAB',
    title: 'lab.',
    chineseTitle: '实验室',
    action: '进入实验室',
    eyebrow: 'ARCADE / EXPERIMENTS',
    description: '游戏机所在区域对应原站 Laboratory，而不是工作室；现在入口和镜头已按原站关系命名。',
    detail: '这里承载交互原型、视觉实验和小游戏，左右两块路由面都可返回入口层。',
    tags: ['游戏机', '实验', '双出口'],
    status: 'INTERACTIVE'
  },
  {
    id: 'people',
    index: '03',
    nav: 'PEOPLE',
    title: 'people.',
    chineseTitle: '人物区',
    action: '进入人物区',
    eyebrow: 'PEOPLE / STORIES',
    description: '恢复原站二层人物区的镜头、角色动画以及通往 Blog 的路线。',
    detail: '后续可改为关于页面、合作伙伴、朋友或重要人物的空间化叙事。',
    tags: ['人物', '角色动画', '二层空间'],
    status: 'OPEN'
  },
  {
    id: 'basketball',
    index: '06',
    nav: 'BASKETBALL',
    title: 'basketball.',
    chineseTitle: '篮球挑战',
    action: '开始篮球挑战',
    eyebrow: '24 SECONDS / LOCAL SCORE',
    description: '抓球后向任意方向甩动；向上投掷可挑战篮筐。',
    detail: '计时、投篮轨迹、命中反馈和本地最高分均在浏览器内完成，不向原站排行榜提交数据。',
    tags: ['投篮游戏', '24 秒', '本地最高分'],
    status: 'PLAYABLE'
  },
  {
    id: 'blog',
    index: '04',
    nav: 'BLOG',
    title: 'blog.',
    chineseTitle: '博客区',
    action: '进入博客区',
    eyebrow: 'WRITING / ARCHIVE',
    description: '二楼博客房间，使用原有 3D 镜头和场景热点。',
    detail: '可在下方阅读 Soyverse 空间笔记，独立的 MACHINE 入口位于实验室街机。',
    tags: ['文章', '时间线', '写作'],
    status: 'OPEN'
  }
]

const sectionById = new Map(sections.map(section => [section.id, section]))
const primarySectionIds = ['room', 'services', 'showcase', 'people', 'blog', 'lab'] as const
const primarySections = primarySectionIds.map(id => sectionById.get(id) as BasementSection)
const navigationSections = primarySections

function weatherForMode(mode: BasementWeatherMode, live: OriginalWeatherState): OriginalWeatherState {
  if (mode === 'live') return live
  const cloudCover = { clear: .05, cloudy: .92, rain: .95, fog: .95, snow: .85 }[mode]
  const windSpeed = { clear: 10, cloudy: 12, rain: 30, fog: 8, snow: 15 }[mode]
  return {
    ...live, isRaining: mode === 'rain', isSnowing: mode === 'snow', isFoggy: mode === 'fog',
    isThunderstorm: false, rainIntensity: mode === 'rain' ? .8 : 0, cloudCover, windSpeed, source: 'override'
  }
}

export function BasementPreviewPage() {
  usePageBodyClass('basement-preview-page')
  const profile = useContext(ProfileContext)
  const setProfile = useContext(ProfileUpdateContext)
  const authStatus = useContext(ProfileStatusContext)
  const [activeId, setActiveId] = useState<BasementRoomId>(() => roomFromSearch(window.location.search))
  const [language, setLanguage] = useState<BasementLanguage>(getBasementLanguage)
  const [clockOffset, setClockOffset] = useState(readClockOffset)
  const [clockPanelOpen, setClockPanelOpen] = useState(false)
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [lightTheme, setLightTheme] = useState(() => {
    try { return localStorage.getItem('soyverse-basement-page-theme') === 'light' } catch { return false }
  })
  const [areaFlight, setAreaFlight] = useState<AreaFlight | null>(null)
  const [atTop, setAtTop] = useState(true)
  const areaPagesRef = useRef<HTMLDivElement>(null)
  const visualMode: BasementVisualMode = 'room'
  // Fixed cases are local visual-test fixtures, not production controls.
  const [[weatherMode, timeMode]] = useState(() => basementWeatherPreview(
    import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  ))
  const [liveWeather, setLiveWeather] = useState<OriginalWeatherState>(ORIGINAL_WEATHER_FALLBACK)
  const [location, navigate] = useLocation()
  const displayMode = location === '/machine' ? 'machine' : 'human'
  const vinyl = useBasementVinyl(displayMode === 'human' && activeId === 'services')
  const [machineRoom, setMachineRoom] = useState<BasementRoomId>(() => roomFromSearch(window.location.search, 'blog'))
  const [machineStarting, setMachineStarting] = useState(false)
  const [machineFrame, setMachineFrame] = useState<{ elapsed: number; quad: ScreenQuad | null }>({ elapsed: 0, quad: null })
  const [localPosts] = useState(readLocalPosts)
  const blog = useBasementBlog(profile)
  const categoryStore = useBasementCategories(profile)
  const removeCategory = async (category: BlogCategory) => {
    const ok = await categoryStore.remove(category)
    if (ok) blog.detachCategory(category.name)
    return ok
  }
  const articles = useMemo(() => {
    const published = blog.posts.filter(post => profile?.permission || (!post.draft))
    return [...published, ...localPosts, ...(blog.status === 'ready' ? [] : BASEMENT_ARTICLES)]
  }, [blog.posts, blog.status, localPosts, profile?.permission])
  const machinePending = useRef(false)
  const handoff = useRef(false)
  const timersRef = useRef<number[]>([])
  const sceneTransitionRef = useRef(false)

  useEffect(() => {
    const room = displayMode === 'machine' ? machineRoom : activeId
    const next = urlWithRoom(window.location.href, room)
    const current = window.location.pathname + window.location.search + window.location.hash
    if (next !== current) window.history.replaceState(window.history.state, '', next)
  }, [activeId, machineRoom, displayMode])

  const languageCopy = {
    'zh-CN': { nav: '地下室导航', back: '离开地下室', language: '语言', clock: '时间设置', intro: '把收藏、旅途与创作，放进一个可以走进去的空间。', lead: 'Soyverse 是一个可以走进去的博客：用空间连接收藏与写作，在 HUMAN 与 MACHINE 之间读到同一份内容。', spaces: '每一类记忆，都有自己的房间。', notes: '空间背后的记录。', showTime: '调整墙钟', setTime: '设定时间', openSpace: '开放展位', room: '房间', level: '楼层', state: '状态', preview: '本地预览' },
    en: { nav: 'Basement navigation', back: 'Leave basement', language: 'Language', clock: 'Clock settings', intro: 'Put collections, journeys, and creations in a place you can walk into.', lead: 'Soyverse is a blog you can walk into: a space for collections and writing, with the same content in HUMAN and MACHINE.', spaces: 'Every kind of memory deserves its own room.', notes: 'Notes behind the space.', showTime: 'Set wall clock', setTime: 'Set time', openSpace: 'OPEN SPACE', room: 'ROOMS', level: 'LEVELS', state: 'STATE', preview: 'LOCAL PREVIEW' },
    ja: { nav: '地下室ナビゲーション', back: '地下室を出る', language: '言語', clock: '時計の設定', intro: 'コレクション、旅、創作を、歩いて入れる空間へ。', lead: 'Soyverse は歩いて入れるブログ。コレクションと執筆を空間でつなぎ、HUMAN と MACHINE で同じ記事を読めます。', spaces: '記憶の種類ごとに、自分の部屋があります。', notes: '空間の記録。', showTime: '壁時計を設定', setTime: '時刻を設定', openSpace: 'OPEN SPACE', room: 'ROOMS', level: 'LEVELS', state: '状態', preview: 'ローカルプレビュー' }
  }[language]

  const languageIndex = BASEMENT_LANGUAGES.indexOf(language)
  const mobileNavigation = useMemo(() => navigationSections.map(section => ({
    id: section.id, label: ROOM_NAMES[section.id][languageIndex]
  })), [languageIndex])
  const nextLanguageIndex = (languageIndex + 1) % BASEMENT_LANGUAGES.length
  const languageNames = ['中文', 'English', '日本語'] as const
  const cycleLanguage = () => {
    const next = BASEMENT_LANGUAGES[nextLanguageIndex]
    setLanguage(next)
    try { localStorage.setItem('soyverse-basement-language', next) } catch { /* in-memory preference */ }
  }

  const changeClock = (value: string) => {
    const next = offsetForClock(value)
    if (next === null) return
    setClockOffset(next)
    saveClockOffset(next)
  }

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const active = useMemo(
    () => sections.find(section => section.id === activeId) ?? sections[0],
    [activeId]
  )

  const queue = (callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay)
    timersRef.current.push(timer)
    return timer
  }

  const scrollToHero = () => {
    areaPagesRef.current?.scrollTo({ top: 0, behavior: 'instant' })
    setAtTop(true)
  }

  const resetAreaScroll = () => {
    areaPagesRef.current?.scrollTo({ top: 0, behavior: 'instant' })
    setAtTop(true)
  }

  const returnHuman = (room?: BasementRoomId, confirmed = false) => {
    if (!confirmed && !confirmEditorNavigation()) return
    handoff.current = false
    if (room) setActiveId(room)
    resetAreaScroll()
    navigate('/')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const requestRoom = (nextRoom: BasementRoomId, revealHero = false) => {
    if (!confirmEditorNavigation()) return
    if (displayMode === 'machine') { setMachineRoom(nextRoom); return }
    if (machinePending.current) return
    if (sceneTransitionRef.current) return
    if ((areaPagesRef.current?.scrollTop ?? 0) >= 4) return
    if (nextRoom === activeId) {
      if (nextRoom === 'services') vinyl.dismissFocus()
      if (revealHero) scrollToHero()
      return
    }

    sceneTransitionRef.current = true
    setActiveId(nextRoom)
    resetAreaScroll()
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    queue(() => { sceneTransitionRef.current = false }, reduceMotion ? 120 : 1100)
  }

  const transitionRoom = (nextRoom: BasementRoomId) => {
    if (!confirmEditorNavigation()) return
    if (nextRoom === activeId || sceneTransitionRef.current || machinePending.current) return
    setClockPanelOpen(false)
    const enterRoom = () => {
      resetAreaScroll()
      setActiveId(nextRoom)
      areaPagesRef.current?.focus({ preventScroll: true })
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      enterRoom()
      return
    }

    sceneTransitionRef.current = true
    setAreaFlight({ id: nextRoom, ready: false })
    enterRoom()
  }

  const completeAreaLoading = () => {
    setAreaFlight(null)
    sceneTransitionRef.current = false
    window.requestAnimationFrame(() => areaPagesRef.current?.focus({ preventScroll: true }))
  }

  const onViewReady = (room: BasementRoomId) => {
    setAreaFlight(current => current?.id === room && !current.ready ? { ...current, ready: true } : current)
  }

  const changeLightTheme = (light: boolean) => {
    setLightTheme(light)
    try { localStorage.setItem('soyverse-basement-page-theme', light ? 'light' : 'dark') } catch { /* current session */ }
  }

  const finishArcadeMachine = () => {
    if (!machinePending.current) return
    machinePending.current = false
    handoff.current = true
    setMachineStarting(false)
    setMachineFrame({ elapsed: 0, quad: null })
    navigate('/machine')
  }

  const startArcadeMachine = (initialRoom: BasementRoomId = 'room') => {
    if (machinePending.current || activeId !== 'lab' || (areaPagesRef.current?.scrollTop ?? 0) >= 4) return
    setMachineRoom(initialRoom)
    setClockPanelOpen(false)
    machinePending.current = true
    window.scrollTo({ top: 0, behavior: 'instant' })
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishArcadeMachine()
      return
    }
    setMachineStarting(true)
  }

  const onArcadeMachineFrame = (elapsed: number, quad: ScreenQuad | null) => {
    if (!machinePending.current) return
    if (elapsed >= MACHINE_BOOT_END) finishArcadeMachine()
    else setMachineFrame({ elapsed, quad })
  }

  const arcadeAccountLabel = authStatus === 'checking' ? 'VERIFYING GITHUB...' : profile
    ? `${profile.permission ? 'ADMIN' : 'USER'} / ${profile.name.slice(0, 12)}`
    : 'GITHUB LOGIN'
  const arcadeAccountAction = () => {
    if (authStatus === 'checking') return
    if (!profile) {
      loginToBasement()
      return
    }
    startArcadeMachine('blog')
  }
  const logout = () => {
    if (!confirmEditorNavigation()) return
    removeCookie('token', { path: '/' })
    setProfile(undefined)
    returnHuman('lab', true)
  }

  useEffect(() => {
    if (weatherMode !== 'live') return
    let timer = 0
    let lastFetchedAt = 0
    const controller = new AbortController()
    const refresh = async () => {
      lastFetchedAt = Date.now()
      try {
        setLiveWeather(await fetchOriginalLiveWeather(controller.signal))
      } catch (error) {
        if (!controller.signal.aborted) console.warn('Basement live weather unavailable; keeping fallback conditions.', error)
      }
    }
    const stop = () => { if (timer) window.clearInterval(timer); timer = 0 }
    const sync = () => {
      if (document.visibilityState !== 'visible') { stop(); return }
      if (Date.now() - lastFetchedAt > 600_000) void refresh()
      if (!timer) timer = window.setInterval(() => { void refresh() }, 600_000)
    }
    sync()
    document.addEventListener('visibilitychange', sync, { passive: true })
    return () => { stop(); controller.abort(); document.removeEventListener('visibilitychange', sync) }
  }, [weatherMode])

  useEffect(() => {
    const timers = timersRef.current
    const previousTitle = document.title
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const previousDescription = description?.content
    const pageDescription = 'Soyverse 温暖地下空间：收藏、旅行与网页创作的沉浸式数字房间。'
    let pageMeta = description

    document.title = 'Basement — Soyverse'
    if (!pageMeta) {
      pageMeta = document.createElement('meta')
      pageMeta.name = 'description'
      document.head.appendChild(pageMeta)
    }
    pageMeta.content = pageDescription

    const handleKeyDown = (event: KeyboardEvent) => {
      if (window.location.pathname === '/machine') return
      if (event.key === 'Escape' && machinePending.current) {
        machinePending.current = false
        setMachineStarting(false)
        setMachineFrame({ elapsed: 0, quad: null })
        return
      }
      if (event.defaultPrevented || event.key !== 'Escape' || sceneTransitionRef.current) return
      if ((areaPagesRef.current?.scrollTop ?? 0) >= 4) {
        areaPagesRef.current?.scrollTo({ top: 0, behavior: 'instant' })
        return
      }
      if (!confirmEditorNavigation()) return
      sceneTransitionRef.current = true
      setActiveId('room')
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      queue(() => {
        sceneTransitionRef.current = false
      }, reduceMotion ? 120 : 1100)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      timers.forEach(timer => window.clearTimeout(timer))
      document.title = previousTitle
      if (description && previousDescription !== undefined) description.content = previousDescription
      if (!description) pageMeta?.remove()
    }
  }, [])

  return (
    <main
      className="basement-preview"
      lang={language}
      data-active-room={displayMode === 'machine' ? machineRoom : activeId}
      data-visual-mode={visualMode}
      data-display-mode={displayMode}
      data-machine-starting={machineStarting}
      data-language={language}
      data-page-theme={lightTheme ? 'light' : 'dark'}
      data-area-loading={areaFlight !== null}
      data-area-at-top={atTop}
    >
      {displayMode === 'human' && <header className="basement-header basement-grid">
        <button type="button" className="basement-header__brand" aria-label={atTop ? SOYVERSE_NAME : ['翻到顶部', 'Flip to top', 'ページの先頭へ'][languageIndex]}
          onClick={() => atTop ? requestRoom('room') : scrollToHero()}>
          <svg className="basement-brandmark" viewBox="0 0 107 15" width="107" height="15" aria-hidden="true">
            <path d={SOYVERSE_MARK_PATH} fill="currentColor" fillRule="evenodd" />
          </svg>
        </button>

        <nav className="basement-header__rooms" aria-label={languageCopy.nav} hidden={!atTop}>
          {primarySections.map(section => (
            <button
              key={section.id}
              type="button"
              data-active={section.id === activeId ? 'true' : 'false'}
              aria-pressed={section.id === activeId}
              onClick={() => requestRoom(section.id, true)}
            >
              {ROOM_NAMES[section.id][BASEMENT_LANGUAGES.indexOf(language)]}
            </button>
          ))}
        </nav>

        <div className="basement-header__actions">
          <BasementLightSwitch light={lightTheme} language={language} onChange={changeLightTheme} />
          <button
            type="button"
            className="basement-language-cycle"
            onClick={cycleLanguage}
            aria-label={`${languageCopy.language}: ${languageNames[languageIndex]} → ${languageNames[nextLanguageIndex]}`}
          >
            {languageNames[languageIndex]}
          </button>
          <button type="button" data-clock-toggle="true" aria-expanded={clockPanelOpen} onClick={() => setClockPanelOpen(open => !open)}>
            {clockTime(clockOffset, clockNow).slice(0, 5)}
          </button>
        </div>
        {clockPanelOpen && <form className="basement-clock-panel" onSubmit={event => { event.preventDefault(); setClockPanelOpen(false) }}>
          <label htmlFor="basement-clock-time">{languageCopy.clock}</label>
          <input id="basement-clock-time" type="time" value={clockTime(clockOffset, clockNow).slice(0, 5)} onChange={event => changeClock(event.target.value)} />
          <button type="submit">{languageCopy.setTime}</button>
        </form>}
      </header>}

      {displayMode === 'human' ? (
        <div className="basement-human">
          <BasementAreaPages containerRef={areaPagesRef} active={active} areas={navigationSections}
            articles={articles} language={language} isAdmin={profile?.permission ?? false} onLoadArticle={blog.load}
            categories={{ ...categoryStore, remove: removeCategory }} onSavePost={blog.save} onDeletePost={blog.remove}
            blogStatus={blog.status} blogError={blog.error} onRefresh={() => void blog.refresh()} atTop={atTop} onScroll={setAtTop} onSelect={transitionRoom}
            hero={<section className="basement-hero" aria-label="Soyverse 三维地下空间">
            <BasementLicensedScene
              vinyl={vinyl}
              active={activeId}
              mode={visualMode}
              weatherMode={weatherMode}
              timeMode={timeMode}
              weather={weatherForMode(weatherMode, liveWeather)}
              clockOffset={clockOffset}
              language={language}
              onSelect={requestRoom}
              machineStarting={machineStarting}
              onMachineStart={() => startArcadeMachine()}
              onArcadeAccountAction={arcadeAccountAction}
              arcadeAccountLabel={arcadeAccountLabel}
              onMachineFrame={onArcadeMachineFrame}
              onViewReady={onViewReady}
            />

            <p className="basement-hero__room" aria-live="polite">
              <span>{active.index}</span>
              <span>{ROOM_NAMES[activeId][languageIndex]}</span>
            </p>

            <BasementGooeyNav items={mobileNavigation} active={activeId} label={languageCopy.nav}
              hidden={activeId === 'basketball'} onSelect={requestRoom} />
            </section>} />
          {areaFlight && <BasementAreaLoading key={areaFlight.id} flight={areaFlight} onComplete={completeAreaLoading} />}
        </div>
      ) : null}
      {(displayMode === 'machine' || machineStarting) && (
        <BasementMachine rooms={navigationSections} active={machineRoom} language={language}
          intro={[languageCopy.intro, languageCopy.lead]} articles={articles} initialArticle={null}
          bootCompleted={machineStarting || handoff.current} arcadePreview={displayMode === 'human' ? machineFrame : null}
          onRoom={room => { if (confirmEditorNavigation()) setMachineRoom(room) }} onHuman={returnHuman} onLanguage={cycleLanguage}
          profile={profile} onSavePost={blog.save} onDeletePost={blog.remove}
          onLoadArticle={blog.load} onLogout={logout} onLogin={loginToBasement}
          blogStatus={blog.status} blogError={blog.error} onRefresh={() => void blog.refresh()} />
      )}

    </main>
  )
}
