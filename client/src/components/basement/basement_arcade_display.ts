import * as THREE from 'three'
import {
  ACCOUNT_ROW, ARCADE_CODE, ARCADE_EXPERIMENTS, ARCADE_FEATURED, FEATURE_START, TERMINAL_ROW,
  moveArcadeSelection, type ArcadeEntry, type ArcadeInput, type ArcadeSelection
} from './basement_arcade_catalog'
import { machineBootFrame, MACHINE_BOOT_TITLE, MACHINE_PROMPT, MACHINE_STEPS } from './basement_machine_boot'

const W = 768, H = 512
const LIST_TOP = 81, LIST_HEIGHT = 240, ROW_HEIGHT = 31
const ORANGE = '#ff581c'
const INK = '#100401'
type Rect = readonly [number, number, number, number]
const closeRect = [36, 19, 146, 26] as const
const accountRect = [459, 280, 277, 30] as const
const terminalRect = [575, 18, 154, 27] as const
const listRect = [32, LIST_TOP, 414, LIST_HEIGHT] as const
const contains = ([x,y,w,h]: Rect, px: number, py: number) => px >= x && px < x+w && py >= y && py < y+h

export function createArcadeDisplay(host: HTMLElement, onClose: () => void, onTerminal: () => void,
  onAccount: () => void, getAccountLabel: () => string) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter

  const images = new Map<string, HTMLImageElement>()
  let selection: ArcadeSelection = { row: 0, source: false }
  let scroll = 0
  let dirty = true
  let lastMachineFrame = ''
  let focused = false
  let hovered = false
  let sequence: ArcadeInput[] = []
  let boot = -1
  let clock = 0
  let mode: 'menu' | 'runner' = 'menu'
  let accountLabel = getAccountLabel()
  let runner = { live: false, end: false, lane: 2, obstacle: 0, distance: 0, score: 0, time: 0, jump: 0 }
  const bootDuration = 1.65

  const entryAt = (row: number): ArcadeEntry | undefined =>
    row < FEATURE_START ? ARCADE_EXPERIMENTS[row-1] : ARCADE_FEATURED[row-FEATURE_START]
  const invalidate = () => { dirty = true }
  const publish = () => {
    host.dataset.arcadeExitRow = String(TERMINAL_ROW)
    host.dataset.arcadeSelection = mode === 'runner' ? 'runner' : selection.row + (selection.source ? ':source' : '')
    host.dataset.arcadeScroll = String(Math.round(scroll))
    host.dataset.arcadeMode = mode
    host.dataset.arcadeScore = String(runner.score)
  }
  const set = (next: ArcadeSelection, follow = true) => {
    if (next.row === selection.row && next.source === selection.source && focused) return
    selection = next
    focused = true
    if (follow && next.row > 0 && next.row < FEATURE_START) {
      const y = (next.row-1)*ROW_HEIGHT
      scroll = Math.max(y + ROW_HEIGHT - LIST_HEIGHT, Math.min(y, scroll), 0)
    }
    invalidate()
    publish()
  }
  const launch = (url?: string) => {
    if (!url) return
    const target = new URL(url, window.location.origin)
    if (target.protocol === 'https:' || target.origin === window.location.origin) {
      if (target.origin === window.location.origin) window.location.assign(target.href)
      else window.open(target.href, '_blank', 'noopener,noreferrer')
    }
  }
  const activate = () => {
    if (selection.row === 0) onClose()
    else if (selection.row === ACCOUNT_ROW) onAccount()
    else if (selection.row === TERMINAL_ROW) onTerminal()
    else {
      const entry = entryAt(selection.row)
      launch(selection.source ? entry?.source : entry?.url)
    }
  }
  const input = (key: ArcadeInput, repeated = false) => {
    if (key === 'back') {
      if (mode === 'runner') { mode = 'menu'; sequence = []; invalidate(); publish() }
      else onClose()
      return
    }
    if (mode === 'runner') {
      if (key === 'a' && !runner.live) runner = { live: true, end: false, lane: 2, obstacle: 0, distance: 0, score: 0, time: 0, jump: 0 }
      else if (key === 'a' || key === 'up') runner.jump = 0.55
      else if (key === 'left' || key === 'right') runner.lane = Math.max(0, Math.min(4, runner.lane + (key === 'right' ? 1 : -1)))
      else if (key === 'b') { mode = 'menu'; sequence = [] }
      invalidate(); publish(); return
    }
    if (!repeated) {
      sequence = [...sequence, key].slice(-ARCADE_CODE.length)
      if (ARCADE_CODE.every((step, index) => sequence[index] === step)) {
        mode = 'runner'; runner.live = false; runner.end = false; sequence = []
        invalidate(); publish(); return
      }
    }
    if (key === 'a') { if (!focused) set({row: 0, source: false}); else activate() }
    else set(moveArcadeSelection(selection, key))
  }
  const pick = (u: number, v: number): ArcadeSelection | null => {
    // Same curvature remap used by the visible CRT shader.
    const dx = u*2-1, dy = v*2-1
    const x = (dx + dx*dy*dy*.012+1)*W/2, y = (dy + dy*dx*dx*.012+1)*H/2
    if (contains(closeRect,x,y)) return {row:0,source:false}
    if (contains(accountRect,x,y)) return {row:ACCOUNT_ROW,source:false}
    if (contains(terminalRect,x,y)) return {row:TERMINAL_ROW,source:false}
    if (contains(listRect,x,y) && x < 432) {
      const row = Math.floor((y-LIST_TOP+scroll)/ROW_HEIGHT)+1
      return row < FEATURE_START ? {row,source:x >= 348} : null
    }
    if (contains([32,339,704,122],x,y)) return {row:FEATURE_START+Math.min(2,Math.floor((x-32)/(704/3))),source:false}
    return null
  }
  const pointer = (u: number, v: number, pressed = false) => {
    if (mode === 'runner') { if (pressed) input('a'); return true }
    const next = pick(u,v)
    hovered = Boolean(next)
    if (!next) return false
    set(next, false)
    if (pressed) activate()
    return true
  }
  const wheel = (u: number, v: number, amount: number) => {
    if (mode !== 'menu' || !contains(listRect,u*W,v*H)) return false
    const next = THREE.MathUtils.clamp(scroll + amount, 0, ARCADE_EXPERIMENTS.length*ROW_HEIGHT - LIST_HEIGHT)
    if (next !== scroll) { scroll = next; invalidate(); publish() }
    return true
  }
  const scrollBar = (u: number, v: number, dragging = false) => {
    if (mode !== 'menu' || (!dragging && !contains([432,LIST_TOP,14,LIST_HEIGHT],u*W,v*H))) return false
    const total = ARCADE_EXPERIMENTS.length*ROW_HEIGHT
    const thumb = (LIST_HEIGHT-8)*LIST_HEIGHT/total
    scroll = THREE.MathUtils.clamp((v*H-LIST_TOP-4-thumb/2)/Math.max(1,LIST_HEIGHT-8-thumb),0,1)*(total-LIST_HEIGHT)
    invalidate();publish();return true
  }
  const imageFor = (src: string) => {
    if (!images.has(src)) {
      const image = new Image()
      image.onload = invalidate
      image.src = src
      images.set(src,image)
    }
    return images.get(src)
  }
  const cover = (src: string | undefined, x: number,y: number,w: number,h: number) => {
    if (!src) return false
    const k = imageFor(src)
    if (!k?.naturalWidth) return false
    const scale = Math.max(w/k.naturalWidth,h/k.naturalHeight)
    ctx.save(); ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip()
    ctx.drawImage(k, x+(w-k.naturalWidth*scale)/2, y+(h-k.naturalHeight*scale)/2, k.naturalWidth*scale, k.naturalHeight*scale)
    ctx.restore()
    return true
  }
  const label = (value: string, x: number, y: number, size = 14, color = ORANGE, align: CanvasTextAlign = 'left', max?: number) => {
    ctx.fillStyle = color
    ctx.font = 'italic 800 ' + size + 'px "Arcade Geist", ui-monospace, monospace'
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(value,x,y,max ?? W)
  }
  const stroke = (x:number,y:number,w:number,h:number) => ctx.strokeRect(x+.5,y+.5,w,h)
  const drawMenu = () => {
    ctx.strokeStyle = ORANGE; ctx.lineWidth = 1.65
    ctx.beginPath(); ctx.roundRect(19,31,730,454,17); ctx.stroke()
    const tab = (rect: Rect, title: string, row: number) => {
      const active = focused && selection.row === row
      ctx.fillStyle = active ? ORANGE : INK; ctx.fillRect(...rect)
      label(title,rect[0]+6,rect[1]+rect[3]/2,15,active ? INK : ORANGE)
    }
    tab(closeRect,'CLOSE [ESC]',0)
    tab(accountRect,'> ' + accountLabel + '  ↗',ACCOUNT_ROW)
    tab(terminalRect,'> TERMINAL  ↗',TERMINAL_ROW)
    label('EXPERIMENTS',40,66,16)
    label('PREVIEW',460,66,16)
    ctx.globalAlpha = .65; stroke(177,65,264,0); stroke(539,65,190,0); ctx.globalAlpha=1
    stroke(...listRect)
    ctx.save(); ctx.beginPath(); ctx.rect(33,LIST_TOP+1,398,LIST_HEIGHT-1); ctx.clip()
    for (let n=0;n<ARCADE_EXPERIMENTS.length;n++) {
      const y=LIST_TOP+n*ROW_HEIGHT-scroll
      if (y+ROW_HEIGHT < LIST_TOP || y > LIST_TOP+LIST_HEIGHT) continue
      const active=focused && selection.row===n+1
      const source=active && selection.source
      if (active) { ctx.fillStyle=ORANGE; ctx.fillRect(source?347:34,y+1,source?84:313,ROW_HEIGHT-1) }
      label(ARCADE_EXPERIMENTS[n].title,44,y+ROW_HEIGHT/2,15,active&&!source?INK:ORANGE)
      label('SOURCE',422,y+ROW_HEIGHT/2,13,source?INK:ORANGE,'right')
      stroke(33,y+ROW_HEIGHT-1,398,0)
    }
    ctx.restore()
    stroke(432,LIST_TOP,0,LIST_HEIGHT)
    const fraction = LIST_HEIGHT/(ARCADE_EXPERIMENTS.length*ROW_HEIGHT)
    ctx.fillStyle = ORANGE
    ctx.fillRect(436,LIST_TOP+4+scroll*(LIST_HEIGHT-8)/(ARCADE_EXPERIMENTS.length*ROW_HEIGHT),6,(LIST_HEIGHT-8)*fraction)
    const entry=entryAt(selection.row)
    stroke(459,81,277,149)
    if (!cover(entry?.cover,461,83,274,146)) {
      label(entry?.title ?? 'S / V',598,156,entry?23:46,ORANGE,'center',240)
    }
    if (entry) label(entry.description,461,252,12,ORANGE,'left',272)
    stroke(32,339,704,122)
    ARCADE_FEATURED.forEach((feature,i) => {
      const x=32+i*(704/3),w=704/3
      if (i) stroke(x,339,0,122)
      if (!cover(feature.cover,x+2,341,w-4,118)) {
        ctx.save(); ctx.beginPath(); ctx.rect(x+2,341,w-4,118); ctx.clip()
        const center=x+w/2
        ctx.strokeStyle='rgba(255,88,28,.27)'
        for(let j=0;j<8;j++){
          const r=10+j*10
          ctx.save(); ctx.translate(center,401); ctx.rotate((i-1)*.32 + Math.PI/4); ctx.strokeRect(-r,-r,r*2,r*2); ctx.restore()
        }
        ctx.restore()
      }
      const active=focused && selection.row===FEATURE_START+i
      ctx.fillStyle=active?ORANGE:INK
      ctx.fillRect(x+26,386,w-52,27)
      label(feature.title,x+w/2,400,14,active?INK:ORANGE,'center',w-60)
    })
    ctx.fillStyle=INK; ctx.fillRect(628,475,110,20)
    label('LABS V1.0',729,485,15,ORANGE,'right')
  }
  const drawRunner = () => {
    const laneX=(lane:number,depth:number)=>W*.5+(lane-2)*117*depth
    const courseY=(depth:number)=>142+depth*depth*340
    ctx.strokeStyle=ORANGE; ctx.globalAlpha=.55
    for(let i=0;i<6;i++){ctx.beginPath();ctx.moveTo(laneX(i-.5,.1),142);ctx.lineTo(laneX(i-.5,1.25),H);ctx.stroke()}
    for(let i=0;i<12;i++){const depth=((i/12+runner.distance)%1);const y=courseY(depth);stroke(laneX(-.5,depth),y,585*depth,0)}
    ctx.globalAlpha=1
    ctx.fillStyle=ORANGE
    const d=runner.distance
    if(runner.live)ctx.fillRect(laneX(runner.obstacle,d)-30*d,courseY(d)-45*d,60*d,45*d)
    const px=laneX(runner.lane,.84), py=courseY(.84)-Math.sin(runner.jump/.55*Math.PI)*70
    ctx.fillRect(px-21,py-13,42,20);ctx.fillRect(px-13,py-21,26,8)
    label('SOY-VERSE / SIGNAL RUNNER',32,38,22)
    label(String(runner.score).padStart(4,'0'),737,38,21,ORANGE,'right')
    if(!runner.live) {
      ctx.fillStyle=INK;ctx.fillRect(110,165,548,154);stroke(110,165,548,154)
      label(runner.end?'SIGNAL LOST':'HIDDEN CARTRIDGE',384,206,27,ORANGE,'center')
      label(runner.end?'A / SPACE  RESTART':'A / SPACE  START',384,252,17,ORANGE,'center')
      label('LEFT / RIGHT STEER   A JUMP   ESC CLOSE',384,286,13,ORANGE,'center')
    }
  }
  const update = (elapsed:number, delta:number, active:boolean, reduced:boolean) => {
    const nextAccountLabel = getAccountLabel()
    if (nextAccountLabel !== accountLabel) { accountLabel = nextAccountLabel; invalidate() }
    if (lastMachineFrame) { lastMachineFrame = ''; invalidate() }
    clock=elapsed
    if(!active) {
      if(boot>=0) {boot=-1;mode='menu';sequence=[];selection={row:0,source:false};focused=false;scroll=0;publish();invalidate()}
      return 0
    }
    if(boot<0) {boot=elapsed;publish();invalidate()}
    const pct=reduced?1:Math.min(1,(elapsed-boot)/bootDuration)
    if(runner.live && mode==='runner') {
      runner.time+=delta;runner.distance+=delta*(.52+Math.min(.65,runner.time*.016));runner.jump=Math.max(0,runner.jump-delta)
      if(runner.distance>=.84 && runner.lane===runner.obstacle && runner.jump<=0) {runner.live=false;runner.end=true;publish()}
      if(runner.distance>=1) {runner.distance-=1;runner.score++;runner.obstacle=(runner.obstacle+2+(runner.score%2))%5;publish()}
      dirty=true
    }
    if (dirty || pct < 1) {
      ctx.fillStyle=INK;ctx.fillRect(0,0,W,H)
      if(pct < .82) {
        label('SOY-VERSE / LAB SYSTEM',48,177,30)
        label('INITIALIZING CRT INTERFACE',49,231,18)
        stroke(48,281,422,14);ctx.fillRect(49,282,420*pct,12)
        label('CHECKING CONTROLLER BUS',49,328,14)
      } else if(mode==='runner') drawRunner()
      else drawMenu()
      texture.needsUpdate=true; dirty=false
    }
    return pct
  }
  void document.fonts.load('800 16px "Arcade Geist"').then(invalidate,invalidate)
  const drawMachineBoot = (elapsed: number) => {
    const frame = machineBootFrame(elapsed)
    const blink = frame.cursor && Math.floor(elapsed / 260) % 2 === 0
    const key = [frame.command, frame.lines, frame.percent, blink].join('|')
    if (key === lastMachineFrame) return
    lastMachineFrame = key
    ctx.fillStyle = '#070301'; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#773217'; ctx.lineWidth = 2
    stroke(39, 41, 689, 430)
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    const line = (text: string, x: number, y: number, size: number, ink: string) => {
      ctx.font = `650 ${size}px "Arcade Geist", monospace`
      ctx.fillStyle = ink; ctx.fillText(text, x, y)
    }
    line(MACHINE_BOOT_TITLE, 72, 84, 22, '#ef6732')
    line(MACHINE_PROMPT + frame.command + (blink ? '▮' : ''), 72, 144, 23, '#ff995b')
    MACHINE_STEPS.slice(0, frame.lines).forEach((step, index) => {
      line(`[0${index + 1}]  ${step}`, 72, 202 + index * 43, 18, '#eb763e')
      line('OK', 655, 202 + index * 43, 18, '#ffb57f')
    })
    if (frame.lines) {
      stroke(72, 400, 545, 11)
      ctx.fillStyle = '#e96028'; ctx.fillRect(73, 401, 544 * frame.percent / 100, 10)
      line(frame.percent + '%', 643, 406, 17, '#ff995b')
    }
    texture.needsUpdate = true
  }
  return {
    texture, update, input, pointer, wheel, scrollBar, drawMachineBoot,
    clearHover: () => { hovered=false },
    isInteractive: () => boot >= 0 && clock-boot >= .05,
    hasPointer: () => hovered,
    dispose: () => { images.forEach(image=>{image.onload=null});texture.dispose() }
  }
}
