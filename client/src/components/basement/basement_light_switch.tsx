import type { BasementLanguage } from './basement_locale'
import SquishSwitch from '../reactbits/BasementSquishSwitch'

const labels = {
  'zh-CN': '切换黑白页面主题',
  en: 'Toggle page theme between black and white',
  ja: 'ページの白黒テーマを切り替え'
} as const

export function BasementLightSwitch({ light, language, onChange }: {
  light: boolean
  language: BasementLanguage
  onChange: (value: boolean) => void
}) {
  return <div className="basement-light-switch" data-light={light}>
    <SquishSwitch
      checked={light}
      onChange={onChange}
      width={68}
      height={30}
      radius={2}
      trackColor="#000000"
      trackOnColor="#ffffff"
      thumbColor="#f1eee6"
      thumbOnColor="#111111"
      ariaLabel={labels[language]}
    />
  </div>
}

