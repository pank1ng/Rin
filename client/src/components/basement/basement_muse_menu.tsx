import { useCallback, useState } from 'react'
import StaggeredMenu from '../reactbits/BasementStaggeredMenu'
import { BasementLightSwitch } from './basement_light_switch'
import { BASEMENT_LANGUAGES, ROOM_NAMES, type BasementLanguage } from './basement_locale'
import type { BasementRoomId } from './basement_original_scenes'
import './basement_muse_menu.css'

const COLORS = ['#17130f', '#302118']
const TEXT = {
  'zh-CN': { settings: 'Settings / 设置', theme: '页面底色', language: '语言', light: '白色', dark: '黑色', note: '设置保存在当前浏览器。' },
  en: { settings: 'Settings', theme: 'Appearance', language: 'Language', light: 'White', dark: 'Black', note: 'Preferences stay in this browser.' },
  ja: { settings: 'Settings / 設定', theme: 'ページ背景', language: '言語', light: '白', dark: '黒', note: '設定はこのブラウザーに保存されます。' }
}
export function BasementMuseMenu({ rooms, active, language, light, onLanguage, onLight, onRoom }: {
  rooms: readonly { id: BasementRoomId }[]; active: BasementRoomId
  language: BasementLanguage; light: boolean
  onLanguage: (language: BasementLanguage) => void; onLight: (light: boolean) => void
  onRoom: (room: BasementRoomId) => boolean
}) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const handleClose = useCallback(() => setSettingsOpen(false), [])
  const copy = TEXT[language]
  const index = BASEMENT_LANGUAGES.indexOf(language)
  return <StaggeredMenu className="basement-muse" isFixed logoUrl="" colors={COLORS}
    menuButtonColor="#eee9df" openMenuButtonColor="#eee9df" changeMenuColorOnOpen={false}
    accentColor="#d58b52" displaySocials={false} onMenuClose={handleClose}
    items={rooms.map(room => ({ label: ROOM_NAMES[room.id][index], ariaLabel: ROOM_NAMES[room.id][index], link: '/?room=' + room.id, active: active === room.id }))}
    onItemSelect={item => onRoom(new URL(item.link, window.location.origin).searchParams.get('room') as BasementRoomId)}>
    <section className="basement-muse__settings" aria-label={copy.settings}>
      <button type="button" className="basement-muse__setting-toggle" aria-expanded={settingsOpen} aria-controls="soy-menu-settings" onClick={() => setSettingsOpen(open => !open)}>
        <span>{copy.settings}</span><span aria-hidden="true">{settingsOpen ? '−' : '+'}</span>
      </button>
      <div id="soy-menu-settings" hidden={!settingsOpen}>
        <div className="basement-muse__setting-row"><span>{copy.theme} <small>{light ? copy.light : copy.dark}</small></span><BasementLightSwitch light={light} language={language} onChange={onLight} /></div>
        <fieldset className="basement-muse__languages"><legend>{copy.language}</legend>
          {BASEMENT_LANGUAGES.map((value, i) => <button key={value} type="button" lang={value} aria-pressed={value === language} onClick={() => onLanguage(value)}><span>{['中文', 'English', '日本語'][i]}</span></button>)}
        </fieldset>
        <p className="basement-muse__note">{copy.note}</p>
      </div>
    </section>
  </StaggeredMenu>
}
