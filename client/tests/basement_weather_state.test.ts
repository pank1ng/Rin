import { describe, expect, test } from 'bun:test'
import {
  basementDirectSun, basementPreviewDate, basementWeatherPreview, classifyBasementPrecipitation
} from '../src/components/basement/basement_weather_state'

describe('Basement weather', () => {
  test('sunny preview is clear daylight without changing the live default', () => {
    expect(basementWeatherPreview(null)).toEqual(['live', 'auto'])
    expect(basementWeatherPreview(new URLSearchParams('weather=sunny'))).toEqual(['clear', 'day'])
    expect(basementWeatherPreview(new URLSearchParams('weather=sunny&time=night'))).toEqual(['clear', 'night'])
  })
  test('direct sunlight requires clear daylight', () => {
    expect(basementDirectSun(45, .05, false, false, false)).toBe(1)
    expect(basementDirectSun(-10, .05, false, false, false)).toBe(0)
    expect(basementDirectSun(45, .92, false, false, false)).toBe(0)
    expect(basementDirectSun(45, .05, true, false, false)).toBe(0)
    expect(basementDirectSun(45, .05, false, true, false)).toBe(0)
    expect(basementDirectSun(45, .05, false, false, true)).toBe(0)
    expect(basementDirectSun(45, .48, false, false, false)).toBeGreaterThan(0)
    expect(basementDirectSun(45, .48, false, false, false)).toBeLessThan(1)
  })

  test('snow, rain and fog are classified separately', () => {
    expect(classifyBasementPrecipitation(75, 0, 0)).toEqual({ snow: true, rain: false, fog: false })
    expect(classifyBasementPrecipitation(85, .5, .2)).toEqual({ snow: true, rain: false, fog: false })
    expect(classifyBasementPrecipitation(63, 0, 0)).toEqual({ snow: false, rain: true, fog: false })
    expect(classifyBasementPrecipitation(48, 0, 0)).toEqual({ snow: false, rain: false, fog: true })
  })

  test('time previews use local noon or midnight at the scene location', () => {
    const now = new Date('2026-12-08T22:00:00.000Z')
    expect(basementPreviewDate(now, 'auto')).toBe(now)
    expect(basementPreviewDate(now, 'day').toISOString()).toBe('2026-12-08T15:00:00.000Z')
    expect(basementPreviewDate(now, 'night').toISOString()).toBe('2026-12-08T03:00:00.000Z')
  })
})
