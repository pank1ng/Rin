export const ROTARY_SWEEP = Math.PI * 1.5

export function rotaryVolume(value: number, previous: number, next: number) {
  const delta = next - previous
  const wrapped = Math.atan2(Math.sin(delta), Math.cos(delta))
  return Math.max(0, Math.min(1, value + wrapped / ROTARY_SWEEP))
}

