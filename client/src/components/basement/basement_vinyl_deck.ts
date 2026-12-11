import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { VINYL_ALBUMS, VINYL_RATE } from './basement_vinyl_catalog'
import { vinylCover, vinylGrooves, vinylWood } from './basement_vinyl_art'
import { ROTARY_SWEEP } from './basement_vinyl_volume'
import { VINYL_REDUCED_TRANSFER_MS, vinylTransferPose } from './basement_vinyl_transfer'

type Transport = { album: number; buttonPressed: boolean; buttonPulseUntil: number; focused: boolean; selecting: boolean; previewAlbum: number; transferring: boolean; transferStarted: number; transferDuration: number; transferFrom: number; transferTo: number; playing: boolean; progress: number; volume: number }

export function createVinylDeck() {
  const group = new THREE.Group()
  group.name = 'SOYVERSE_LOUNGE_RECORD_STATION'
  group.position.set(2.07, .88, -7.965)
  group.rotation.y = Math.PI / 2

  const woodMap = vinylWood()
  const grooveMap = vinylGrooves()
  const covers = VINYL_ALBUMS.map(vinylCover)
  const standard = (color: number, roughness: number, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const wood = new THREE.MeshStandardMaterial({ map: woodMap, roughness: .61 })
  const satin = standard(0x38312c, .61)
  const rubber = standard(0x191615, .92)
  const brass = standard(0xbc966c, .32, .38)
  const silver = standard(0xbab0a4, .36, .4)
  const darkMetal = standard(0x524b43, .43, .42)
  const glow = new THREE.MeshBasicMaterial({ color: 0x7e432c })
  const grooves = new THREE.MeshStandardMaterial({ map: grooveMap, roughness: .35, metalness: .22 })
  const sleeveMaps = covers.map(map => new THREE.MeshStandardMaterial({map, roughness: .72}))
  const labels = covers.map(map => new THREE.MeshStandardMaterial({map, roughness: .64}))

  function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x: number, y: number, z: number) {
    const object = new THREE.Mesh(geometry, material)
    object.position.set(x, y, z)
    parent.add(object)
    return object
  }
  function box(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material | THREE.Material[], radius = 0) {
    return mesh(parent, radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d), material, x, y, z)
  }
  function circle(parent: THREE.Object3D, x: number, y: number, z: number, r: number, h: number, material: THREE.Material, n = 48) {
    return mesh(parent, new THREE.CylinderGeometry(r, r, h, n), material, x, y, z)
  }
  function rod(parent: THREE.Object3D, a: [number, number, number], b: [number, number, number], r: number, material: THREE.Material) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
    const middle = start.clone().lerp(end, .5)
    const object = circle(parent, middle.x, middle.y, middle.z, r, start.distanceTo(end), material, 12)
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
  }

  // The cabinet's functional insert; all dimensions are in the same units as the GLB.
  box(group, 0, -.027, .01, .692, .055, .429, wood, .008)
  box(group, 0, -.008, .224, .668, .008, .004, brass)
  box(group, -.13, -.069, -.106, .31, .086, .135, wood, .005)
  box(group, .25, -.069, -.106, .12, .086, .135, wood, .005)
  const deck = new THREE.Group()
  deck.position.set(-.122, 0, .025)
  group.add(deck)
  for (const x of [-.152, .152]) for (const z of [-.129, .129]) circle(deck, x, .005, z, .017, .01, rubber, 20)
  const deckHit = box(deck, 0, .026, 0, .397, .042, .334, wood, .008)
  box(deck, 0, .049, 0, .388, .007, .326, satin, .003)
  box(deck, -.12, .027, .167, .105, .013, .0015, darkMetal)
  const logoCanvas = document.createElement('canvas')
  logoCanvas.width = 256
  logoCanvas.height = 32
  const logo = logoCanvas.getContext('2d')!
  logo.fillStyle = '#c9a47d'
  logo.font = '14px monospace'
  logo.fillText('S V – 3 3   /   S O Y', 8, 21)
  const logoTexture = new THREE.CanvasTexture(logoCanvas)
  logoTexture.colorSpace = THREE.SRGBColorSpace
  mesh(deck, new THREE.PlaneGeometry(.105, .013), new THREE.MeshBasicMaterial({map: logoTexture, transparent: true, depthWrite: false}), -.12, .027, .169)
  // Real start/stop switch: the raised brass button sits over the small existing
  // plunger position, with the original telltale lamp beside it.
  const startButton = new THREE.Group()
  startButton.name = 'SOYVERSE_TURNTABLE_START_BUTTON'
  startButton.position.set(.147, .0525, .128)
  deck.add(startButton)
  circle(startButton, 0, .0017, 0, .018, .0034, rubber, 32)
  circle(startButton, 0, .0039, 0, .015, .0022, brass, 32)
  const startCap = new THREE.Group()
  startCap.name = 'SOYVERSE_TURNTABLE_BUTTON_CAP'
  startCap.position.y = .0072
  startButton.add(startCap)
  circle(startCap, 0, 0, 0, .0127, .006, brass, 40)
  circle(startCap, 0, .0033, 0, .0113, .0008, brass, 40)
  circle(deck, .171, .056, .128, .0035, .002, glow, 18)

  // Physical rotary volume control: a dark collar, knurled edge and brass index mark.
  const volumeKnob = new THREE.Group()
  volumeKnob.name = 'SOYVERSE_PHYSICAL_VOLUME_KNOB'
  volumeKnob.position.set(.158, .054, .052)
  deck.add(volumeKnob)
  circle(volumeKnob, 0, .003, 0, .024, .007, rubber, 40)
  circle(volumeKnob, 0, .008, 0, .021, .006, brass, 40)
  circle(volumeKnob, 0, .019, 0, .0177, .018, darkMetal, 48)
  const knurl = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), silver, 24)
  const knurlMark = new THREE.Object3D()
  for (let i = 0; i < knurl.count; i++) {
    const angle = i / knurl.count * Math.PI * 2
    knurlMark.position.set(Math.sin(angle) * .0173, .0185, Math.cos(angle) * .0173)
    knurlMark.rotation.y = angle
    knurlMark.scale.set(.0015, .009, .0018)
    knurlMark.updateMatrix()
    knurl.setMatrixAt(i, knurlMark.matrix)
  }
  volumeKnob.add(knurl)
  circle(volumeKnob, 0, .0284, 0, .0136, .0028, satin, 40)
  box(volumeKnob, 0, .0302, -.0085, .0022, .0012, .008, brass, .0005)

  const rotor = new THREE.Group()
  rotor.name = 'SOYVERSE_VINYL_PLATTER'
  rotor.position.set(-.045, .0525, -.003)
  deck.add(rotor)
  circle(rotor, 0, .004, 0, .143, .012, darkMetal, 80)
  circle(rotor, 0, .0105, 0, .141, .004, rubber, 80)
  const strobe = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), silver, 72)
  const mark = new THREE.Object3D()
  for (let i = 0; i < strobe.count; i++) {
    const theta = i / strobe.count * Math.PI * 2
    mark.position.set(Math.sin(theta) * .1422, .003, Math.cos(theta) * .1422)
    mark.rotation.y = theta
    mark.scale.set(i % 3 ? .0013 : .0025, .0025, .001)
    mark.updateMatrix()
    strobe.setMatrixAt(i, mark.matrix)
  }
  rotor.add(strobe)
  const record = circle(rotor, 0, .0135, 0, .137, .0023, rubber, 96)
  record.name = 'SOYVERSE_SEATED_RECORD'
  const top = mesh(record, new THREE.CircleGeometry(.1368, 96), grooves, 0, .0013, 0)
  top.rotation.x = -Math.PI / 2
  const label = mesh(record, new THREE.CircleGeometry(.038, 48), labels[0], 0, .0016, 0)
  label.rotation.x = -Math.PI / 2
  const transferRecord = new THREE.Group()
  transferRecord.name = 'SOYVERSE_RECORD_TRANSFER'
  const transferDisc = mesh(transferRecord, new THREE.CylinderGeometry(.137, .137, .0023, 96), rubber, 0, 0, 0)
  transferDisc.rotation.x = Math.PI / 2
  mesh(transferRecord, new THREE.CircleGeometry(.1368, 96), grooves, 0, 0, .0013)
  const transferLabel = mesh(transferRecord, new THREE.CircleGeometry(.038, 48), labels[0], 0, 0, .0016)
  group.add(transferRecord)
  transferRecord.visible = false
  circle(rotor, 0, .023, 0, .003, .014, silver, 20)

  circle(deck, .134, .059, -.105, .031, .016, darkMetal)
  circle(deck, .134, .071, -.105, .022, .01, brass)
  const arm = new THREE.Group()
  arm.name = 'SOYVERSE_TONEARM_SWING'
  arm.position.set(.134, .096, -.105)
  deck.add(arm)
  const lift = new THREE.Group()
  lift.name = 'SOYVERSE_TONEARM_LIFT'
  arm.add(lift)
  rod(lift, [0, 0, -.045], [0, 0, .093], .0037, silver)
  rod(lift, [0, 0, .093], [-.010, 0, .144], .0037, silver)
  rod(lift, [-.010, 0, .144], [-.021, 0, .181], .0035, silver)
  rod(lift, [0, 0, -.059], [0, 0, -.030], .012, darkMetal)
  box(lift, -.023, -.001, .188, .015, .007, .025, darkMetal, .002).rotation.y = -.20
  box(lift, -.024, -.0064, .195, .013, .004, .011, brass, .001)
  rod(lift, [-.024, -.008, .195], [-.025, -.013, .197], .0009, silver)
  circle(deck, .126, .064, .024, .006, .018, darkMetal, 24)
  box(deck, .124, .075, .024, .016, .006, .006, darkMetal, .001)
  arm.rotation.y = .09

  const crate = new THREE.Group()
  crate.name = 'SOYVERSE_VINYL_CRATE'
  crate.position.set(.215, 0, .01)
  group.add(crate)
  box(crate, 0, .008, 0, .215, .016, .253, wood, .003)
  for (const x of [-.105, .105]) {
    box(crate, x, .045, 0, .012, .075, .249, wood, .003)
    box(crate, x, .088, -.031, .012, .012, .184, wood, .002)
  }
  box(crate, 0, .060, -.12, .219, .102, .014, wood, .003)
  box(crate, 0, .043, .12, .219, .071, .014, wood, .003)
  box(crate, 0, .051, .128, .076, .02, .003, brass, .002)
  box(crate, 0, .051, .13, .044, .007, .002, rubber, .001)
  const sleeves = sleeveMaps.map(material => box(crate, 0, .117, -.045, .184, .184, .0037,
    [darkMetal, darkMetal, darkMetal, darkMetal, material, material]))

  // A small pool of warm light catches the metal, without relighting the GLB's baked walls.
  const key = new THREE.PointLight(0xffdfbd, 1.35, 1.5, 2)
  key.position.set(-.28, .39, .42)
  const rim = new THREE.PointLight(0xffba83, .63, .95, 2)
  rim.position.set(.32, .30, -.09)
  group.add(key, rim)

  let speed = 0
  let pitch = 0
  let buttonTravel = 0
  let selected = 0
  let wasSpinning = false
  const platter = new THREE.Vector3(deck.position.x + rotor.position.x, deck.position.y + rotor.position.y + record.position.y, deck.position.z + rotor.position.z)
  const sleeveSeat = new THREE.Vector3(.215, .126, .087)
  const smooth = THREE.MathUtils.smoothstep
  function update(dt: number, state: Transport, reduce: boolean) {
    if (state.album !== selected) {
      selected = state.album
      label.material = labels[selected]
    }
    record.visible = true
    transferRecord.visible = false
    if (state.transferring && !reduce && state.transferDuration > VINYL_REDUCED_TRANSFER_MS) {
      const pose = vinylTransferPose((performance.now() - state.transferStarted) / state.transferDuration)
      record.visible = pose.seated
      transferRecord.visible = pose.oldVisible || pose.newVisible
      if (transferRecord.visible) {
        const t = pose.oldVisible ? pose.outgoing : pose.incoming
        transferLabel.material = labels[pose.oldVisible ? state.transferFrom : state.transferTo]
        transferRecord.position.lerpVectors(pose.oldVisible ? platter : sleeveSeat, pose.oldVisible ? sleeveSeat : platter, t)
        transferRecord.position.y += pose.oldVisible ? pose.oldHeight : pose.newHeight
        transferRecord.position.z += Math.sin(t * Math.PI) * .061
        transferRecord.rotation.x = (pose.oldVisible ? 1 - t : t) * -Math.PI / 2
        transferRecord.scale.setScalar(pose.oldVisible ? 1 - t * .29 : .71 + t * .29)
      }
    }
    const shownAlbum = state.transferring ? state.transferTo : state.selecting ? state.previewAlbum : state.album
    sleeves.forEach((sleeve, i) => {
      const slot = (shownAlbum - i + sleeves.length) % sleeves.length
      sleeve.visible = slot < 3
      if (!sleeve.visible) return
      const raised = slot === 0 && state.focused && !state.selecting && !state.transferring
      const stiffness = reduce ? 80 : 13
      sleeve.position.z = THREE.MathUtils.damp(sleeve.position.z, .077 - slot * .056, stiffness, dt)
      sleeve.position.y = THREE.MathUtils.damp(sleeve.position.y, raised ? .162 : .114 + slot * .01, stiffness, dt)
      sleeve.rotation.x = THREE.MathUtils.damp(sleeve.rotation.x, raised ? -.04 : -.19 - slot * .04, stiffness, dt)
    })
    const pressed = state.buttonPressed || performance.now() < state.buttonPulseUntil
    const travel = pressed ? .0045 : 0
    buttonTravel = THREE.MathUtils.damp(buttonTravel, travel, reduce ? 100 : pressed ? 28 : 15, dt)
    startCap.position.y = .0072 - buttonTravel
    const playing = state.playing && !state.transferring
    const startAngle = -.316
    const endAngle = -.724
    const swing = THREE.MathUtils.lerp(startAngle, endAngle, state.progress)
    if (playing) {
      arm.rotation.y = THREE.MathUtils.damp(arm.rotation.y, swing, reduce ? 100 : 9, dt)
      const close = 1 - smooth(Math.abs(arm.rotation.y - swing), .022, .15)
      pitch = THREE.MathUtils.damp(pitch, .082 * close, reduce ? 100 : 10, dt)
    } else {
      pitch = THREE.MathUtils.damp(pitch, 0, reduce ? 100 : 14, dt)
      if (pitch < .022) arm.rotation.y = THREE.MathUtils.damp(arm.rotation.y, .09, reduce ? 100 : 8, dt)
    }
    lift.rotation.x = pitch
    volumeKnob.rotation.y = THREE.MathUtils.damp(volumeKnob.rotation.y, (.5 - state.volume) * ROTARY_SWEEP, reduce ? 100 : 20, dt)
    speed = THREE.MathUtils.damp(speed, playing ? VINYL_RATE : 0, reduce ? 100 : playing ? 7 : 4, dt)
    rotor.rotation.y = (rotor.rotation.y - speed * dt) % (Math.PI * 2)
    if (wasSpinning !== playing) {
      glow.color.setHex(playing ? 0xff973e : 0x7e432c)
      wasSpinning = playing
    }
  }

  function dispose() {
    group.removeFromParent()
    strobe.dispose()
    knurl.dispose()
    const materials = new Set<THREE.Material>([...labels])
    group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
    })
    materials.forEach(material => material.dispose())
    for (const map of [woodMap, grooveMap, logoTexture, ...covers]) map.dispose()
  }

  return { group, deckHit, crate, startButton, volumeKnob, update, dispose }
}

