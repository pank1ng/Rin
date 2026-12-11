export const BASEMENT_WEATHER_MODES = ['live', 'clear', 'cloudy', 'rain', 'fog', 'snow'] as const
export type BasementWeatherMode = typeof BASEMENT_WEATHER_MODES[number]
export const BASEMENT_TIME_MODES = ['auto', 'day', 'night'] as const
export type BasementTimeMode = typeof BASEMENT_TIME_MODES[number]

export function basementWeatherPreview(params: URLSearchParams | null): readonly [BasementWeatherMode, BasementTimeMode] {
  const requestedWeather = params?.get('weather')
  const weather = requestedWeather === 'sunny' ? 'clear'
    : BASEMENT_WEATHER_MODES.find(choice => choice === requestedWeather) ?? 'live'
  const time = BASEMENT_TIME_MODES.find(choice => choice === params?.get('time'))
    ?? (weather === 'clear' ? 'day' : 'auto')
  return [weather, time]
}

export function classifyBasementPrecipitation(code: number, liquid: number, snowfall: number) {
  const snow = snowfall > 0 || [71, 73, 75, 77, 85, 86].includes(code)
  const rain = !snow && (liquid > 0 || (code >= 51 && code <= 67)
    || (code >= 80 && code <= 82) || code >= 95)
  return { rain, snow, fog: code === 45 || code === 48 }
}

function smoothstep(min: number, max: number, value: number) {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)))
  return x * x * (3 - 2 * x)
}

// The hard-edged window pattern is direct sunlight, not ambient daylight.
export function basementDirectSun(elevation: number, cloud: number, rain: boolean, snow: boolean, fog: boolean) {
  return rain || snow || fog ? 0 : smoothstep(2, 10, elevation) * (1 - smoothstep(.22, .72, cloud))
}

export function basementPreviewDate(date: Date, time: BasementTimeMode) {
  if (time === 'auto') return date
  // Mar del Plata (UTC−03:00): noon or midnight, independent of device timezone.
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time === 'day' ? 15 : 3))
}
