import * as THREE from 'three'

const STORAGE = 'soyverse-basement-clock-offset'
export function readClockOffset() {
  try {
    const value = Number(localStorage.getItem(STORAGE))
    return Number.isFinite(value) ? value : 0
  } catch { return 0 }
}
export function saveClockOffset(value: number) {
  try { localStorage.setItem(STORAGE, String(value)) } catch { /* session only */ }
}
export function clockTime(offset: number, now = Date.now()) {
  const date = new Date(now + offset)
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(v => String(v).padStart(2, '0')).join(':')
}
export function offsetForClock(value: string, now = new Date()) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  const [hour, minute] = value.split(':').map(Number)
  const target = new Date(now)
  target.setHours(hour, minute, 0, 0)
  return target.getTime() - now.getTime()
}

export function createBasementClock() {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 336
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const group = new THREE.Group()
  group.name = 'SOYVERSE_FLIP_CLOCK'
  // On the former KitCat wall, face the lounge (negative Z).
  group.position.set(2.50, 2.69, -6.08)
  group.rotation.y = Math.PI
  const body = new THREE.Mesh(new THREE.BoxGeometry(.66, .262, .062), new THREE.MeshStandardMaterial({
    color: 0x27231e, roughness: .69, metalness: .23
  }))
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.638, .232), new THREE.MeshBasicMaterial({ map: tex }))
  face.position.z = .032
  group.add(body, face)
  const anchor = new THREE.Vector3(0, 0, .033)
  let current = '', previous = '', changed = 0
  let previousFrame = -1
  return { group, anchor, update(now: number, offset: number, reduced: boolean) {
    const digits = clockTime(offset).replaceAll(':', '')
    if (digits !== current) {
      previous = current || digits
      current = digits
      changed = now
      previousFrame = -1
    }
    const phase = reduced ? 1 : Math.min(1, (now - changed) / 260)
    const frame = Math.floor(phase * 12)
    if (frame === previousFrame) return
    previousFrame = frame
    ctx.fillStyle = '#201d1a'
    ctx.fillRect(0, 0, 960, 336)
    ctx.strokeStyle = '#6a5039'
    ctx.lineWidth = 3
    ctx.strokeRect(12, 12, 936, 312)
    ctx.font = '600 25px monospace'
    ctx.fillStyle = '#b8885e'
    ctx.fillText('SOYVERSE  /  TIME SERVICE', 35, 55)
    ctx.fillStyle = '#ca8d50'
    ctx.fillRect(891, 36, 15, 13)
    for (let i = 0; i < 6; i++) {
      const x = 38 + i * 139 + Math.floor(i / 2) * 22
      const painted = phase < .5 ? previous[i] : current[i]
      const flipping = previous[i] !== current[i] && phase < 1
      const y = 88, w = 126, h = 185
      ctx.fillStyle = '#0b0a09'
      ctx.fillRect(x, y, w, h)
      const paint = (part: number, digit: string, scale: number, shade: string) => {
        ctx.save()
        ctx.beginPath()
        ctx.rect(x, y + part * h / 2, w, h / 2)
        ctx.clip()
        const mid = y + h / 2
        ctx.translate(0, mid)
        ctx.scale(1, scale)
        ctx.translate(0, -mid)
        ctx.fillStyle = shade
        ctx.fillRect(x + 3, y + 3, w - 6, h - 6)
        ctx.fillStyle = '#e5bd91'
        ctx.font = '700 149px monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(digit, x + w / 2, mid + 6)
        ctx.restore()
      }
      paint(0, current[i], 1, '#24201c')
      paint(1, phase < .5 ? previous[i] : current[i], 1, '#181613')
      if (flipping) paint(phase < .5 ? 0 : 1, painted, Math.max(.03, Math.abs(Math.cos(Math.PI * phase))), '#302821')
      ctx.fillStyle = '#080705'
      ctx.fillRect(x, y + h / 2 - 2, w, 4)
    }
    ctx.textAlign = 'start'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '18px monospace'
    ctx.fillStyle = '#a98967'
    ctx.fillText('HOURS                     MINUTES                     SECONDS', 39, 303)
    tex.needsUpdate = true
  }, dispose() {
    group.removeFromParent()
    for (const mesh of [face, body]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    tex.dispose()
  } }
}

