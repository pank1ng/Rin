import { useId } from 'react'

const glyphs = [
  ['11111','11000','11000','11111','00011','00011','11111'],
  ['11111','11011','11011','11011','11011','11011','11111'],
  ['11011','11011','11111','01110','00100','00100','00100'],
  ['00000','00000','00000','11111','00000','00000','00000'],
  ['11011','11011','11011','11011','11011','01110','00100'],
  ['11111','11000','11000','11110','11000','11000','11111'],
  ['11110','11011','11011','11110','11100','11010','11011'],
  ['11111','11000','11000','11111','00011','00011','11111'],
  ['11111','11000','11000','11110','11000','11000','11111']
]

const path = glyphs.flatMap((glyph, letter) => glyph.flatMap((row, y) =>
  [...row].flatMap((pixel, x) => pixel === '1' ? [`M${letter * 6 + x} ${y}h1v1h-1z`] : [])
)).join('')

export function BasementMachineWordmark() {
  const id = useId()
  return (
    <svg className="soy-terminal__wordmark" viewBox="-1 -1 56 10" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <path id={id} d={path} />
        <pattern id={id + '-scan'} width="1" height=".24" patternUnits="userSpaceOnUse">
          <path d="M0 0h1v.06H0z" fill="#210801" opacity=".53" />
        </pattern>
      </defs>
      <use href={'#' + id} fill="var(--phosphor)" transform="translate(.58 .75)" />
      <use href={'#' + id} fill="var(--terminal-bg)" transform="translate(.46 .59)" />
      <use href={'#' + id} fill="var(--dim)" transform="translate(.34 .44)" />
      <use href={'#' + id} fill="var(--terminal-bg)" transform="translate(.22 .29)" />
      <use href={'#' + id} fill="var(--phosphor)" />
      <use href={'#' + id} fill={`url(#${id}-scan)`} />
    </svg>
  )
}
