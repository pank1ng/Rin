import * as THREE from 'three'
import type { VinylAlbum } from './basement_vinyl_catalog'

function texture(canvas: HTMLCanvasElement) {
  const result = new THREE.CanvasTexture(canvas)
  result.colorSpace = THREE.SRGBColorSpace
  result.anisotropy = 4
  return result
}

export function vinylCoverCanvas(album: VinylAlbum, index: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = album.color
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = album.ink
  ctx.fillStyle = album.ink
  ctx.globalAlpha = .45
  for (let i = 0; i < 26; i++) {
    ctx.beginPath()
    if (album.motif === 'orbit') ctx.ellipse(128, 113, 20 + i * 2.75, 13 + i * 2.1, -.72, 0, 2 * Math.PI)
    else if (album.motif === 'rain') {
      ctx.moveTo(i*8 + 19, 49 + (i%6)*7)
      ctx.lineTo(i*8 + 8, 166 - (i%5)*7)
    } else {
      ctx.moveTo(18, 52 + i * 4.5)
      ctx.bezierCurveTo(70, i*3 + 120, 135, i*1.5 + 18, 237, 88 + i*3.2)
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.strokeRect(8, 8, 240, 240)
  ctx.font = '12px monospace'
  ctx.fillText('SOY-VERSE / RECORDS', 17, 26)
  ctx.font = 'bold 25px sans-serif'
  ctx.fillText(album.title.toUpperCase(), 16, 213, 225)
  ctx.font = '11px monospace'
  ctx.fillText('SV-00' + (index + 1) + '      33⅓ RPM    SIDE A', 17, 234)
  return canvas
}

export function vinylCover(album: VinylAlbum, index: number) {
  return texture(vinylCoverCanvas(album, index))
}

export function vinylGrooves() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#161412'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 66; i < 250; i += 1.8) {
    ctx.beginPath()
    ctx.arc(256, 256, i, 0, 2 * Math.PI)
    ctx.strokeStyle = Math.floor(i) % 9 < 2 ? '#3e3833' : '#23201f'
    ctx.lineWidth = i > 242 ? 1.3 : .7
    ctx.stroke()
  }
  const sheen = ctx.createConicGradient(0, 256, 256)
  for (const [offset, alpha] of [[0, 0], [.13, .03], [.2, .30], [.26, 0], [.6, 0], [.72, .2], [.81, 0], [1, 0]]) {
    sheen.addColorStop(offset, `rgba(163,139,109,${alpha})`)
  }
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, 512, 512)
  return texture(canvas)
}

export function vinylWood() {
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#4d3427'
  ctx.fillRect(0, 0, 256, 128)
  for (let i = 0; i < 180; i++) {
    const y = (i * 43.121) % 128
    ctx.strokeStyle = i % 3 ? '#20160f46' : '#8c604837'
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(95, y + (i % 9) * .7, 160, y - (i% 6) * .4, 256, y + .7)
    ctx.stroke()
  }
  return texture(canvas)
}
