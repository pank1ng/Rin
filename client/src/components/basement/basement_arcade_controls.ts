import * as THREE from 'three'
import type { ArcadeInput } from './basement_arcade_catalog'

const KEY_BUTTONS: Partial<Record<string, 'a'|'b'>> = { '02_BT_7':'a', '02_BT_13':'a', '02_BT_4':'b', '02_BT_10':'b' }
const DIRECTIONS: Partial<Record<string, ArcadeInput>> = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}
const KEYBOARD_PART: Partial<Record<string,string>> = { a:'02_BT_13',b:'02_BT_10' }

type Part = { object: THREE.Object3D; hit: THREE.Mesh; base: THREE.Vector3; rotation: THREE.Euler; joystick: boolean; pressed: boolean; direction: ArcadeInput | null }
type Drag = { part: Part; pointer: number; x: number; y: number; next: number }

export function attachArcadeControls(
  canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, host: HTMLElement,
  isActive: () => boolean
) {
  type Display = NonNullable<ReturnType<typeof import('./basement_arcade_display').createArcadeDisplay>>
  let display: Display | null = null
  let screen: THREE.Mesh | null = null
  let drag: Drag | null = null
  let scrollPointer: number | null = null
  let keyboard: ArcadeInput | null = null
  let audio: AudioContext | null = null
  const parts: Part[] = []
  const hitMeshes: THREE.Mesh[] = []
  const hits = new Map<THREE.Object3D, Part>()
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const hitMaterial = new THREE.MeshBasicMaterial({side:THREE.DoubleSide})
  const buttonHit = new THREE.SphereGeometry(.022,8,6).scale(1,.66,1)
  const stickHit = new THREE.CylinderGeometry(.036,.036,.13,8).rotateX(.28).translate(0,.046,.018)
  const canUse = () => isActive() && display?.isInteractive()
  const clearPointer = () => { canvas.style.cursor=''; display?.clearHover() }
  const onRay = (event: MouseEvent) => {
    const bounds=canvas.getBoundingClientRect()
    ndc.set((event.clientX-bounds.left)*2/bounds.width-1,1-(event.clientY-bounds.top)*2/bounds.height)
    camera.updateMatrixWorld()
    ray.setFromCamera(ndc,camera)
  }
  const clickSound = (stick: boolean, released: boolean) => {
    // Local, short mechanical click, no copied music or remote audio dependency.
    try {
      audio ??= new AudioContext()
      if(audio.state==='suspended') void audio.resume().catch(()=>{})
      const source=audio.createOscillator(), gain=audio.createGain()
      const t=audio.currentTime
      source.type='triangle'
      source.frequency.setValueAtTime(stick?160:310,t)
      source.frequency.exponentialRampToValueAtTime(released?100:72,t+.028)
      gain.gain.setValueAtTime(released?.023:.038,t)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.032)
      source.connect(gain);gain.connect(audio.destination);source.start(t);source.stop(t+.035)
    } catch { /* mechanical sound is optional */ }
  }
  const setDirection=(part:Part, direction:ArcadeInput|null) => {
    if(part.direction===direction) return
    part.direction=direction
    clickSound(true,!direction)
    if(direction) display?.input(direction)
  }
  const onDown = (event: PointerEvent) => {
    if(!canUse() || event.button!==0 || drag || scrollPointer!==null) return
    onRay(event)
    const hit=ray.intersectObjects(hitMeshes,false)[0]
    const part=hit && hits.get(hit.object)
    if(part) {
      event.preventDefault()
      canvas.focus({preventScroll:true})
      try {canvas.setPointerCapture(event.pointerId)} catch { /* synthetic pointers */ }
      drag={part,pointer:event.pointerId,x:event.clientX,y:event.clientY,next:Infinity}
      if(part.joystick) canvas.style.cursor='grabbing'
      else {
        part.pressed=true; clickSound(false,false)
        const key=KEY_BUTTONS[part.object.name]
        if(key) display?.input(key)
      }
      return
    }
    const uv=screen && ray.intersectObject(screen,false)[0]?.uv
    if (!uv) return
    canvas.focus({preventScroll:true})
    if(display?.scrollBar(uv.x,uv.y)) {
      event.preventDefault()
      scrollPointer=event.pointerId
      try {canvas.setPointerCapture(event.pointerId)} catch { /* synthetic pointers */ }
    } else if(display?.pointer(uv.x,uv.y,true)) event.preventDefault()
  }
  const onMove = (event: PointerEvent) => {
    if(!canUse()) return
    if(scrollPointer===event.pointerId) {
      onRay(event)
      const uv=screen && ray.intersectObject(screen,false)[0]?.uv
      if(uv) display?.scrollBar(uv.x,uv.y,true)
      return
    }
    if(drag?.pointer===event.pointerId && drag.part.joystick) {
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y
      const deadZone=event.pointerType==='touch'?12:20
      const direction=Math.max(Math.abs(dx),Math.abs(dy))<deadZone ? null :
        Math.abs(dx)>Math.abs(dy) ? dx>0?'right':'left' : dy>0?'down':'up'
      if(drag.part.direction!==direction) { setDirection(drag.part,direction); drag.next=performance.now()+300 }
      return
    }
    if(drag || event.pointerType==='touch') return
    onRay(event)
    const part=hits.get(ray.intersectObjects(hitMeshes,false)[0]?.object)
    if(part){canvas.style.cursor=part.joystick?'grab':'pointer';return}
    const uv=screen && ray.intersectObject(screen,false)[0]?.uv
    if(uv && display?.pointer(uv.x,uv.y)) canvas.style.cursor='pointer'
    else clearPointer()
  }
  const release = (event?: PointerEvent) => {
    if(scrollPointer!==null && (!event || event.pointerId===scrollPointer)) {
      const pointer=scrollPointer;scrollPointer=null
      if(canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    }
    if(!drag || (event && drag.pointer!==event.pointerId)) return
    const {part,pointer}=drag;drag=null
    if(part.joystick) setDirection(part,null)
    else if(part.pressed) {part.pressed=false;clickSound(false,true)}
    if(canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    clearPointer()
  }
  const onWheel = (event: WheelEvent) => {
    if(!canUse()) return
    onRay(event)
    const uv=screen && ray.intersectObject(screen,false)[0]?.uv
    if(uv && display?.wheel(uv.x,uv.y,event.deltaY*(event.deltaMode===1?20:event.deltaMode===2?220:1))) event.preventDefault()
  }
  const onKey = (event: KeyboardEvent) => {
    if(!canUse() || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof HTMLElement && event.target.closest('button,a,input,textarea,select,[contenteditable=true]'))) return
    const key=event.key.toLowerCase()
    const stick=parts.find(part=>part.object.name==='02_JYTK_L')
    const direction=DIRECTIONS[event.key]
    if(direction && stick) {
      event.preventDefault()
      if(event.repeat) display?.input(direction,true)
      else {keyboard=direction; setDirection(stick,keyboard)}
    } else if (key==='a' || key==='b' || key==='enter' || key===' ') {
      event.preventDefault()
      if(event.repeat)return
      const part=parts.find(part=>part.object.name===KEYBOARD_PART[key])
      if(part){part.pressed=true;clickSound(false,false)}
      display?.input(key==='b'?'b':'a')
    } else if(key==='escape') {
      event.preventDefault()
      display?.input('back')
    } else if(key==='tab' && document.activeElement===canvas) {
      const endpoint=event.shiftKey?'0':host.dataset.arcadeExitRow
      if(host.dataset.arcadeSelection!==endpoint) {
        event.preventDefault()
        display?.input(event.shiftKey?'previous':'next',true)
      }
    }
  }
  const onKeyUp=(event:KeyboardEvent) => {
    if(keyboard && DIRECTIONS[event.key]===keyboard){keyboard=null;const stick=parts.find(part=>part.object.name==='02_JYTK_L');if(stick)setDirection(stick,null)}
    const part=parts.find(item=>item.object.name===KEYBOARD_PART[event.key.toLowerCase()])
    if(part?.pressed){part.pressed=false;clickSound(false,true)}
  }
  const reset = () => {
    release(); keyboard=null
    for(const part of parts){part.direction=null;part.pressed=false}
  }
  const onWheelOptions={passive:false} as const
  canvas.addEventListener('pointerdown',onDown)
  canvas.addEventListener('pointermove',onMove)
  canvas.addEventListener('pointerup',release)
  canvas.addEventListener('pointercancel',release)
  canvas.addEventListener('lostpointercapture',release)
  canvas.addEventListener('pointerleave',clearPointer)
  canvas.addEventListener('wheel',onWheel,onWheelOptions)
  window.addEventListener('keydown',onKey)
  window.addEventListener('keyup',onKeyUp)
  window.addEventListener('blur',reset)

  return {
    bind(mesh:THREE.Mesh, surface:Display, root:THREE.Object3D) {
      display=surface;screen=mesh
      root.traverse(object=>{
        if(!/^02_(BT_([1-9]|1[0-4])|JYTK_[LR])$/.test(object.name))return
        const joystick=object.name.includes('JYTK')
        const hit=new THREE.Mesh(joystick?stickHit:buttonHit,hitMaterial)
        hit.visible=false
        // A sibling keeps the hit area fixed while the visible mesh springs.
        object.parent?.add(hit)
        hit.position.copy(object.position);hit.quaternion.copy(object.quaternion);hit.scale.copy(object.scale)
        const part={object,hit,base:object.position.clone(),rotation:object.rotation.clone(),joystick,pressed:false,direction:null}
        parts.push(part);hits.set(hit,part);hitMeshes.push(hit)
      })
      host.dataset.arcadeControls=String(parts.length)
    },
    update(time:number, delta:number, enabled:boolean, reduced:boolean) {
      if(!enabled && (drag||scrollPointer!==null||keyboard||parts.some(part=>part.pressed))) reset()
      if(drag?.part.direction && time>=drag.next) {display?.input(drag.part.direction,true);drag.next=time+300}
      const k=reduced?1:1-Math.exp(-delta*33)
      for(const {object,base,rotation,pressed,direction,joystick} of parts) {
        if(joystick){
          object.rotation.x=THREE.MathUtils.lerp(object.rotation.x,rotation.x+(direction==='up'?-.15:direction==='down'?.15:0),k)
          object.rotation.z=THREE.MathUtils.lerp(object.rotation.z,rotation.z+(direction==='right'?-.15:direction==='left'?.15:0),k)
        } else {
          object.position.y=THREE.MathUtils.lerp(object.position.y,base.y+(pressed?-.007*Math.sin(69*Math.PI/180):0),k)
          object.position.z=THREE.MathUtils.lerp(object.position.z,base.z+(pressed?-.007*Math.cos(69*Math.PI/180):0),k)
        }
      }
    },
    dispose() {
      canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointermove',onMove)
      canvas.removeEventListener('pointerup',release);canvas.removeEventListener('pointercancel',release)
      canvas.removeEventListener('lostpointercapture',release);canvas.removeEventListener('pointerleave',clearPointer)
      canvas.removeEventListener('wheel',onWheel)
      window.removeEventListener('keydown',onKey);window.removeEventListener('keyup',onKeyUp);window.removeEventListener('blur',reset)
      parts.forEach(part=>part.hit.removeFromParent());hitMaterial.dispose();buttonHit.dispose();stickHit.dispose()
      if(audio && audio.state!=='closed') void audio.close().catch(()=>{})
    }
  }
}
