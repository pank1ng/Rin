import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { BasementOriginalBloomPass } from './basement_original_bloom'
import { createOriginalCctv } from './basement_original_cctv'
import { createOriginalCharacterCrowd, startOriginalPetAnimations } from './basement_original_actors'
import { attachArcadeControls } from './basement_arcade_controls'
import { createArcadeDisplay } from './basement_arcade_display'
import { createSoyVerseBrandSign } from './basement_original_brand'
import { SOYVERSE_NAME } from './basement_brand_wordmark'
import {
  createOriginalDoorMicroSurface,
  createOriginalDoorSurfaceMaterial
} from './basement_original_door'
import { BasementOriginalLoading } from './basement_original_loading'
import {
  ORIGINAL_BAKES,
  ORIGINAL_GLASS_REFLEXES,
  ORIGINAL_GLASS_MATERIALS,
  ORIGINAL_BRAND_MESHES,
  ORIGINAL_ARCADE_IDLE_SCREEN,
  ORIGINAL_MATCAPS,
  ORIGINAL_MODEL_URLS,
  ORIGINAL_DOUBLE_SIDE_ELEMENTS,
  ORIGINAL_PBR_DOOR_MESHES,
  ORIGINAL_POSTPROCESSING,
  ORIGINAL_VIDEOS
} from './basement_original_config'
import {
  createOriginalEnvironmentMaterial,
  isOriginalEnvironmentMaterial
} from './basement_original_material'
import {
  ORIGINAL_ROUTES,
  ORIGINAL_SCENES,
  type BasementRoomId,
  type BasementVisualMode
} from './basement_original_scenes'

import {
  createOriginalWindowSnow,
  createOutdoorTraffic,
  type OriginalWindowSnow
} from './basement_original_runtime'
import { createWindowRain } from './basement_window_rain'
import {
  createOriginalSkyController,
  type OriginalWeatherState
} from './basement_original_sky'
import { basementPreviewDate, type BasementTimeMode, type BasementWeatherMode } from './basement_weather_state'
import { createOriginalRoutingOverlay, type OriginalRoutingOverlay } from './basement_original_routing'
import {
  loadPersonalExhibits,
  type PersonalExhibitRuntime
} from './basement_personal_exhibits'
import { createBasementClock } from './basement_clock'
import { collectCourtSurfaces } from './basement_basketball_colliders'
import { createBasketballNet } from './basement_basketball_net'
import { BASKET_POINTS, createBasketballGame, readBasketballHighScore, type BasketballHudState } from './basement_basketball_game'
import { machineBootFrame, MACHINE_BOOT_END, MACHINE_HANDOFF_START } from './basement_machine_boot'
import { getCrtRaster, projectCrtRaster, type ScreenQuad } from './basement_crt_projection'
import { languageIndex, ROOM_NAMES, type BasementLanguage } from './basement_locale'
import { createVinylDeck } from './basement_vinyl_deck'
import { VINYL_CAMERA } from './basement_vinyl_catalog'
import { BasementVinylControls } from './basement_vinyl_player'
import type { useBasementVinyl } from './use_basement_vinyl'
import { createVinylProjection } from './basement_vinyl_projection'
import { BASEMENT_POSTERS, POSTER_SLOTS, createUpstairsStudioPlaque, replacePosterMap, type BasementPosterSlot } from './basement_wall_art'

export type { BasementRoomId, BasementVisualMode } from './basement_original_scenes'

type BasementLicensedSceneProps = {
  vinyl: ReturnType<typeof useBasementVinyl>
  active: BasementRoomId
  mode: BasementVisualMode
  weatherMode: BasementWeatherMode
  timeMode: BasementTimeMode
  weather: OriginalWeatherState
  clockOffset: number
  language: BasementLanguage
  onSelect: (room: BasementRoomId) => void
  machineStarting: boolean
  onMachineStart: () => void
  onArcadeAccountAction: () => void
  arcadeAccountLabel: string
  onMachineFrame: (elapsed: number, quad: ScreenQuad | null) => void
  onViewReady?: (room: BasementRoomId) => void
}

type CameraPreset = {
  position: THREE.Vector3
  target: THREE.Vector3
  fov: number
  parallax: number
}

const MODEL_URL = '/basement/assets/soyverse-office.glb'
const CITY_DAY_URL = '/basement/textures/mapTextures-cityDay-e9e54551.png'
const CITY_NIGHT_URL = '/basement/textures/mapTextures-cityNight-c8f18e8b.png'
const MOON_URL = '/basement/textures/mapTextures-moon-dfc2b94b.png'
const BLOG_LAMP_LIGHTMAP_URL = '/basement/textures/lamp-extraLightmap-94076bfb.ktx2'
const BASKETBALL_URL = '/basement/assets/basketball.glb'
const SIMPLE_OUTDOOR_HIDDEN = new Set([
  'TX_Sky001',
  'TX_Sky002',
  'TX_Sky.001',
  'TX_Sky.002',
  'cloudy_01',
  'cloudy_02'
])
const ORIGINAL_VIDEO_MESHES = new Set<string>(ORIGINAL_VIDEOS.map(definition => definition.mesh))
const ORIGINAL_MATCAP_MESHES = new Set<string>(ORIGINAL_MATCAPS.map(definition => definition.mesh))
// GLTFLoader preserves the authored node name in userData, even when it
// renames objects. For multi-primitive nodes that name lives on their Group.
// Keep SM_00_005.001 distinct from the baked primitives under SM_00_005.
function originalMeshNodeName(mesh: THREE.Mesh): string {
  const nodeName: unknown = mesh.userData.name
  if (typeof nodeName === 'string') return nodeName
  const groupName: unknown = mesh.parent instanceof THREE.Group ? mesh.parent.userData.name : undefined
  return typeof groupName === 'string' ? groupName : mesh.name
}

const ARCHITECTURE_BAKE_TARGETS = new Set(['SM_00_005', 'SM_00_008', 'SM_01_3'])
const SERVICES_DISPLAY_PROP_OBJECTS = new Set([
  'SM_Lobo',
  'SM_NextjsBelt',
  'SM_NextjsMetallic',
  'SM_NextJSText',
  'SM_Nextjs',
  'SM_MrBeast',
  'SM_PinkFloyd',
  'SM_WebbyMrBeast',
  'SM_WebbyKidSuper',
  'SM_ScreenPatas',
  'SM_ScreenPatas_Glass',
  'SM_Patas',
  'SM_SOTD_Glass',
  'SM_SOTD_01',
  'SM_SOTD_Glass_02',
  'SM_SOTD_02',
  'SM_VercelShipGlass',
  'TX_Evil',
  'SM_VercelShip2324',
  'SM_Swaggersouls',
  'SM_KissBag_METAL',
  'SM_KissBag',
  'SM_VercelGeistGlass',
  'SM_Geist',
  'DL_ScreenA',
  'DL_ScreenB',
  'DL_Frame',
  'SM_EDGLRD.001',
  'SM_EDGLRD'
])

const ORIGINAL_COLOR_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uBloom: { value: null },
    uBloomEnabled: { value: false },
    uHalfViewport: { value: new THREE.Vector2(0.5, 0.5) },
    uBloomSize: { value: new THREE.Vector2(1, 1) },
    uContrast: { value: ORIGINAL_POSTPROCESSING.contrast },
    uBrightness: { value: ORIGINAL_POSTPROCESSING.brightness },
    uExposure: { value: ORIGINAL_POSTPROCESSING.exposure },
    uGamma: { value: ORIGINAL_POSTPROCESSING.gamma },
    uVignetteRadius: { value: ORIGINAL_POSTPROCESSING.vignetteRadius },
    uVignetteSpread: { value: ORIGINAL_POSTPROCESSING.vignetteSpread }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform sampler2D uBloom;
    uniform bool uBloomEnabled;
    uniform vec2 uHalfViewport;
    uniform vec2 uBloomSize;
    uniform float uContrast;
    uniform float uBrightness;
    uniform float uExposure;
    uniform float uGamma;
    uniform float uVignetteRadius;
    uniform float uVignetteSpread;
    varying vec2 vUv;

    vec3 rrtAndOdtFit(vec3 value) {
      vec3 a = value * (value + 0.0245786) - 0.000090537;
      vec3 b = value * (0.983729 * value + 0.432951) + 0.238081;
      return a / b;
    }

    vec3 acesFilmic(vec3 color) {
      const mat3 inputMatrix = mat3(
        0.59719, 0.35458, 0.04823,
        0.07600, 0.90834, 0.01566,
        0.02840, 0.13383, 0.83777
      );
      const mat3 outputMatrix = mat3(
         1.60475, -0.53108, -0.07367,
        -0.10208,  1.10813, -0.00605,
        -0.00327, -0.07276,  1.07602
      );
      color *= uExposure / 0.6;
      vec3 transformed;
      transformed.r = inputMatrix[0][0] * color.r + inputMatrix[0][1] * color.g + inputMatrix[0][2] * color.b;
      transformed.g = inputMatrix[1][0] * color.r + inputMatrix[1][1] * color.g + inputMatrix[1][2] * color.b;
      transformed.b = inputMatrix[2][0] * color.r + inputMatrix[2][1] * color.g + inputMatrix[2][2] * color.b;
      transformed = rrtAndOdtFit(transformed);
      vec3 outputColor;
      outputColor.r = outputMatrix[0][0] * transformed.r + outputMatrix[0][1] * transformed.g + outputMatrix[0][2] * transformed.b;
      outputColor.g = outputMatrix[1][0] * transformed.r + outputMatrix[1][1] * transformed.g + outputMatrix[1][2] * transformed.b;
      outputColor.b = outputMatrix[2][0] * transformed.r + outputMatrix[2][1] * transformed.g + outputMatrix[2][2] * transformed.b;
      return clamp(outputColor, 0.0, 1.0);
    }

    void main() {
      vec4 source = texture2D(tDiffuse, vUv);
      vec3 color = source.rgb * uBrightness;
      color = (color - 0.5) * uContrast + 0.5;
      color = pow(max(color, vec3(0.0)), vec3(uGamma));
      color = acesFilmic(color);
      if (uBloomEnabled) {
        vec2 cell = floor(vUv * uHalfViewport);
        color = clamp(color + texture2D(uBloom, (cell + 0.5) / uBloomSize).rgb, 0.0, 1.0);
      }
      float vignette = smoothstep(
        uVignetteRadius - uVignetteSpread,
        uVignetteRadius,
        length(vUv - vec2(0.5))
      );
      color = mix(color, vec3(0.0), vignette);
      gl_FragColor = vec4(color, source.a);
      #include <colorspace_fragment>
    }
  `
}

function easeInOutCubic(value: number) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2
}

function adaptSourceMaterial(material: THREE.Material, meshName: string, modelKey = 'office') {
  const isOutdoor = modelKey === 'outdoor' || modelKey === 'outdoorCars'
  // `SM_Glass_Dust` is a transparent dirt decal laid over the real window.
  // Treating the mesh name as glass applies the shader's checkerboard
  // transparency twice (glass + decal), which turns the window opaque grey.
  const isGlassMaterial = ORIGINAL_GLASS_MATERIALS.has(material.name)
  material.side = ORIGINAL_DOUBLE_SIDE_ELEMENTS.has(meshName) ? THREE.DoubleSide : THREE.FrontSide
  if (material instanceof THREE.MeshStandardMaterial && material.map) {
    const texture = material.map
    if (texture.generateMipmaps || texture.minFilter !== THREE.NearestFilter || texture.magFilter !== THREE.NearestFilter) {
      texture.generateMipmaps = false
      texture.minFilter = THREE.NearestFilter
      texture.magFilter = THREE.NearestFilter
      texture.needsUpdate = true
    }
  }
  return createOriginalEnvironmentMaterial(material, {
    glass: isGlassMaterial,
    godray: modelKey === 'godrays',
    fog: !(isOutdoor || modelKey === 'godrays' || modelKey === 'routingElements'),
    matcap: ORIGINAL_MATCAP_MESHES.has(meshName),
    video: ORIGINAL_VIDEO_MESHES.has(meshName),
    outdoor: isOutdoor,
    city: modelKey === 'outdoor' && meshName === 'TX_Building'
  })
}

function disposeMaterial(material: THREE.Material, disposedTextures: Set<THREE.Texture>) {
  const candidate = material as THREE.Material & Record<string, unknown>
  for (const value of Object.values(candidate)) {
    if (value instanceof THREE.Texture && !disposedTextures.has(value)) {
      disposedTextures.add(value)
      value.dispose()
    }
  }
  material.dispose()
}

type WorldTriangle = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3]
type ProjectableZone = { triangles: WorldTriangle[]; points: THREE.Vector3[]; bounds: THREE.Box3 }
type ScreenPoint = { x: number; y: number }
function cross2d(o: ScreenPoint, a: ScreenPoint, b: ScreenPoint) { return (a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x) }
function convexHull(points: ScreenPoint[]) {
  const sorted=[...points].sort((a,b)=>a.x===b.x?a.y-b.y:a.x-b.x)
  if(sorted.length<=3)return sorted
  const lower:ScreenPoint[]=[],upper:ScreenPoint[]=[]
  for(const p of sorted){while(lower.length>=2&&cross2d(lower[lower.length-2],lower[lower.length-1],p)<=0)lower.pop();lower.push(p)}
  for(let i=sorted.length-1;i>=0;i-=1){const p=sorted[i];while(upper.length>=2&&cross2d(upper[upper.length-2],upper[upper.length-1],p)<=0)upper.pop();upper.push(p)}
  lower.pop();upper.pop();return lower.concat(upper)
}
function createProjectableZone(object: THREE.Object3D): ProjectableZone {
  object.updateWorldMatrix(true, true)
  const points: THREE.Vector3[] = []
  const triangles: WorldTriangle[] = []
  object.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return
    const position = child.geometry.getAttribute('position')
    if (!position) return
    const index = child.geometry.getIndex()
    const triangleCount = Math.floor((index?.count ?? position.count) / 3)
    for (let triangleIndex = 0; triangleIndex < triangleCount; triangleIndex += 1) {
      const offset = triangleIndex * 3
      const aIndex = index ? index.getX(offset) : offset
      const bIndex = index ? index.getX(offset + 1) : offset + 1
      const cIndex = index ? index.getX(offset + 2) : offset + 2
      const a = new THREE.Vector3().fromBufferAttribute(position, aIndex).applyMatrix4(child.matrixWorld)
      const b = new THREE.Vector3().fromBufferAttribute(position, bIndex).applyMatrix4(child.matrixWorld)
      const c = new THREE.Vector3().fromBufferAttribute(position, cIndex).applyMatrix4(child.matrixWorld)
      triangles.push([a, b, c])
      points.push(a, b, c)
    }
  })
  return { triangles, points, bounds: new THREE.Box3().setFromObject(object) }
}
function projectZone(zone: ProjectableZone, camera: THREE.PerspectiveCamera, width: number, height: number) {
  const b=zone.bounds;const source=zone.points.length>=3?zone.points:[new THREE.Vector3(b.min.x,b.min.y,b.min.z),new THREE.Vector3(b.max.x,b.min.y,b.min.z),new THREE.Vector3(b.max.x,b.max.y,b.min.z),new THREE.Vector3(b.min.x,b.max.y,b.min.z),new THREE.Vector3(b.min.x,b.min.y,b.max.z),new THREE.Vector3(b.max.x,b.min.y,b.max.z),new THREE.Vector3(b.max.x,b.max.y,b.max.z),new THREE.Vector3(b.min.x,b.max.y,b.max.z)]
  const projected:ScreenPoint[]=[]
  for(const sourcePoint of source){const p=sourcePoint.clone().project(camera);if(p.z < -1||p.z > 1)continue;projected.push({x:THREE.MathUtils.clamp((p.x*.5+.5)*width,4,width-4),y:THREE.MathUtils.clamp((-p.y*.5+.5)*height,38,height-54)})}
  if(projected.length<3)return null;const hull=convexHull(projected);if(hull.length<3)return null
  const minX=Math.min(...hull.map(p=>p.x)),maxX=Math.max(...hull.map(p=>p.x)),minY=Math.min(...hull.map(p=>p.y)),maxY=Math.max(...hull.map(p=>p.y)),w=maxX-minX,h=maxY-minY
  if(w<12||h<12)return null
  const trianglePaths: string[] = []
  for (const triangle of zone.triangles) {
    const screenTriangle: ScreenPoint[] = []
    let visible = true
    for (const vertex of triangle) {
      const point = vertex.clone().project(camera)
      if (point.z < -1 || point.z > 1) {
        visible = false
        break
      }
      screenTriangle.push({
        x: THREE.MathUtils.clamp((point.x * 0.5 + 0.5) * width, 4, width - 4),
        y: THREE.MathUtils.clamp((-point.y * 0.5 + 0.5) * height, 38, height - 54)
      })
    }
    if (!visible) continue
    const twiceArea = Math.abs(cross2d(screenTriangle[0], screenTriangle[1], screenTriangle[2]))
    if (twiceArea < 0.18) continue
    trianglePaths.push(
      `M${(screenTriangle[0].x - minX).toFixed(2)},${(screenTriangle[0].y - minY).toFixed(2)}`
      + `L${(screenTriangle[1].x - minX).toFixed(2)},${(screenTriangle[1].y - minY).toFixed(2)}`
      + `L${(screenTriangle[2].x - minX).toFixed(2)},${(screenTriangle[2].y - minY).toFixed(2)}Z`
    )
  }
  if (!trianglePaths.length) return null
  return { x: minX, y: minY, width: w, height: h, path: trianglePaths.join('') }
}

export function BasementLicensedScene({ vinyl, active, mode, weatherMode, timeMode, weather, clockOffset, language, onSelect, machineStarting, onMachineStart, onArcadeAccountAction, arcadeAccountLabel, onMachineFrame, onViewReady }: BasementLicensedSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef(active)
  const modeRef = useRef(mode)
  const weatherModeRef = useRef(weatherMode)
  const timeModeRef = useRef(timeMode)
  const clockOffsetRef = useRef(clockOffset)
  const weatherRef = useRef(weather)
  const hoveredHotspotRef = useRef<string | null>(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const basketballRef = useRef<ReturnType<typeof createBasketballGame> | null>(null)
  const arcadeActions = useRef({ onSelect, onMachineStart, onArcadeAccountAction, arcadeAccountLabel, onMachineFrame })
  const machineStartingRef = useRef(machineStarting)
  useEffect(() => {
    arcadeActions.current = { onSelect, onMachineStart, onArcadeAccountAction, arcadeAccountLabel, onMachineFrame }
    machineStartingRef.current = machineStarting
  }, [onSelect, onMachineStart, onArcadeAccountAction, arcadeAccountLabel, onMachineFrame, machineStarting])
  const hotspotRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({})
    const hotspotSurfaceRefs = useRef<Partial<Record<string, SVGPathElement | null>>>({})
    const hotspotSvgRefs = useRef<Partial<Record<string, SVGSVGElement | null>>>({})
  const [status, setStatus] = useState<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
  const statusRef = useRef(status)
  const viewReadyRef = useRef(onViewReady)
  useEffect(() => { viewReadyRef.current = onViewReady }, [onViewReady])
  useEffect(() => {
    statusRef.current = status
    // Release the navigation overlay to the existing fallback if WebGL/assets fail.
    if (status === 'unsupported' || status === 'error') viewReadyRef.current?.(active)
  }, [status, active])
  const [vinylReady, setVinylReady] = useState(false)
  const vinylAvailable = active === 'services' && status === 'ready' && vinylReady
  const { transport: vinylTransport, bodyTarget: vinylBodyTarget, deckTarget: vinylDeckTarget, crateTarget: vinylCrateTarget, volumeTarget: vinylVolumeTarget } = vinyl
  const [progress, setProgress] = useState(0)
  const [hoveredHotspot, setHoveredHotspot] = useState<string | null>(null)
  const [basketballHud, setBasketballHud] = useState<BasketballHudState>(() => ({
    score: 0,
    highScore: readBasketballHighScore(),
    shots: 0,
    timeLeft: 24,
    status: 'ready'
  }))

  useEffect(() => { activeRef.current = active }, [active])
  useEffect(() => { modeRef.current = mode }, [mode])
  useEffect(() => { weatherModeRef.current = weatherMode }, [weatherMode])
  useEffect(() => { timeModeRef.current = timeMode }, [timeMode])
  useEffect(() => { clockOffsetRef.current = clockOffset }, [clockOffset])
  useEffect(() => { weatherRef.current = weather }, [weather])
  useEffect(() => { hoveredHotspotRef.current = hoveredHotspot }, [hoveredHotspot])
  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance'
      })
    } catch (error) {
      console.error('Licensed basement WebGL renderer failed to initialize:', error)
      setStatus('unsupported')
      return
    }

    let disposed = false
    let frame = 0
    let model: THREE.Group | null = null
    let basketballNet: ReturnType<typeof createBasketballNet> | undefined
    let basketball: ReturnType<typeof createBasketballGame> | null = null
    let windowRain: ReturnType<typeof createWindowRain> | null = null
    let windowSnow: OriginalWindowSnow | null = null
    let outdoorTraffic: ReturnType<typeof createOutdoorTraffic> | null = null
    let skyController: ReturnType<typeof createOriginalSkyController> | null = null
    let flipClock: ReturnType<typeof createBasementClock> | null = null
    let archivePlaque: ReturnType<typeof createUpstairsStudioPlaque> | null = null
    let personalExhibits: PersonalExhibitRuntime | null = null
    let arcadeScreenMaterial: THREE.ShaderMaterial | null = null
    let cctv: ReturnType<typeof createOriginalCctv> | null = null
    let arcadeDisplay: ReturnType<typeof createArcadeDisplay> = null
    let machineScreen: THREE.Mesh | undefined
    let machineRaster: ReturnType<typeof getCrtRaster> = null
    let machineStart: number | null = null
    let machineElapsed = 0
    let machineFinished = false
    const machineCenter = new THREE.Vector3()
    const machineNormal = new THREE.Vector3()
    const machineCamera = new THREE.Vector3()
    const machineVertex = new THREE.Vector3()
    let resizeObserver: ResizeObserver | null = null
    let presets: Record<BasementRoomId, CameraPreset> | null = null
    const zones: Partial<Record<string, ProjectableZone>> = {}
    const routingOverlays: Partial<Record<string, OriginalRoutingOverlay>> = {}
    const sourceMaterials = new Set<THREE.Material>()
    const adaptedMaterials = new Set<THREE.Material>()
    const doorSurfaceMaterials = new Set<THREE.MeshStandardMaterial>()
    const windowSunMaterials = new Set<THREE.ShaderMaterial>()
    const loadedEnvironmentTextures = new Set<THREE.Texture>()
    const environmentVideos = new Set<HTMLVideoElement>()
    const animationMixers: THREE.AnimationMixer[] = []
    const godrayMeshes: Array<{ mesh: THREE.Mesh; material: THREE.ShaderMaterial; amount: number }> = []
    const materialCache = new Map<string, THREE.Material>()
    const doorMicroSurface = createOriginalDoorMicroSurface()
    loadedEnvironmentTextures.add(doorMicroSurface)
    let vinylDeck: ReturnType<typeof createVinylDeck> | undefined
    let vinylCamera: { position: THREE.Vector3; target: THREE.Vector3; portraitTarget: THREE.Vector3 } | undefined
    let vinylDemand = 0
    let vinylBlend = 0
    const vinylLoungeDirection = new THREE.Vector3()
    const vinylDeckBounds = new THREE.Box3()
    const vinylStartBounds = new THREE.Box3()
    const vinylCrateBounds = new THREE.Box3()
    const vinylVolumeBounds = new THREE.Box3()
    const projectVinyl = createVinylProjection()
    let officeScale = 1
    const sourceFogColor = new THREE.Color(0.2, 0.2, 0.2)
    const shaderFogColor = new THREE.Color()
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x020202)
    scene.fog = new THREE.FogExp2(0x020202, 0.006)
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500)
    camera.position.set(8, 4.2, 13)
    const currentTarget = new THREE.Vector3(0, 2.2, 0)
    const parallaxRight = new THREE.Vector3()
    const parallaxCameraOffset = new THREE.Vector3()
    const parallaxLookTarget = new THREE.Vector3()
    const pointer = { x: 0, y: 0 }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const arcadeControls = attachArcadeControls(canvas, camera, container, () =>
      activeRef.current === 'lab' && !machineStartingRef.current
    )

    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setClearColor(0x050302, 1)

    const ambient = new THREE.AmbientLight(0x6a3d28, 0.34)
    const hemisphere = new THREE.HemisphereLight(0x5d3725, 0x030201, 0.32)
    const keyLight = new THREE.DirectionalLight(0xb96f3f, 0.72)
    keyLight.position.set(8, 13, 12)
    const leftGlow = new THREE.PointLight(0xe46d26, 2.7, 20, 1.9)
    leftGlow.position.set(-5.5, 4.8, 5.5)
    const rightGlow = new THREE.PointLight(0x9d522c, 1.65, 18, 1.9)
    rightGlow.position.set(5.5, 4.2, 1)
    scene.add(ambient, hemisphere, keyLight, leftGlow, rightGlow)

    const composerTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      colorSpace: THREE.LinearSRGBColorSpace,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true
    })
    const composer = new EffectComposer(renderer, composerTarget)
    const renderPass = new RenderPass(scene, camera)
    const bloomPass = new BasementOriginalBloomPass()
    const compactViewport = window.matchMedia('(max-width: 767px) and (pointer: coarse)')
    const colorGradePass = new ShaderPass(ORIGINAL_COLOR_GRADE_SHADER)
    colorGradePass.uniforms.uBloom.value = bloomPass.texture
    colorGradePass.uniforms.uBloomSize.value = bloomPass.size
    composer.addPass(renderPass)
    composer.addPass(bloomPass)
    composer.addPass(colorGradePass)

    const basketballAudio = {
      swoosh: new Audio('/basement/audio/basketball-swoosh.mp3'),
      net: new Audio('/basement/audio/basketball-net.mp3'),
      thump: new Audio('/basement/audio/basketball-thump.mp3'),
      buzzer: new Audio('/basement/audio/basketball-buzzer.mp3')
    }
    basketballAudio.swoosh.volume = 0.34
    basketballAudio.net.volume = 0.34
    basketballAudio.thump.volume = 0.24
    basketballAudio.buzzer.volume = 0.28
    const playBasketballAudio = (audio: HTMLAudioElement) => {
      audio.currentTime = 0
      void audio.play().catch(() => {})
    }

    const dracoLoader = new DRACOLoader()
    dracoLoader.setDecoderPath('/basement/decoders/draco/')
    dracoLoader.setDecoderConfig({ type: 'wasm' })
    const ktx2Loader = new KTX2Loader()
    ktx2Loader.setTranscoderPath('/basement/decoders/basis/')
    ktx2Loader.detectSupport(renderer)
    const gltfLoader = new GLTFLoader()
    gltfLoader.setDRACOLoader(dracoLoader)
    gltfLoader.setKTX2Loader(ktx2Loader)
    const textureLoader = new THREE.TextureLoader()
    const outdoorMapsPromise = Promise.all([
      textureLoader.loadAsync(CITY_DAY_URL),
      textureLoader.loadAsync(CITY_NIGHT_URL),
      textureLoader.loadAsync(MOON_URL)
    ]).then(([day, night, moon]) => {
      for (const texture of [day, night, moon]) {
        texture.flipY = false
        texture.colorSpace = THREE.SRGBColorSpace
        texture.wrapS = THREE.ClampToEdgeWrapping
        texture.wrapT = THREE.ClampToEdgeWrapping
        texture.magFilter = THREE.NearestFilter
        texture.minFilter = THREE.NearestFilter
        texture.generateMipmaps = false
        texture.needsUpdate = true
        loadedEnvironmentTextures.add(texture)
      }
      return { day, night, moon }
    })
    const attachWindowRain = () => {
      if (!model || windowRain) return
      windowRain = createWindowRain()
      model.add(windowRain.group)
      model.updateMatrixWorld(true)
      container.dataset.windowRain = 'volumetric-streaks-front-and-rear'
    }
    const attachWindowSnow = () => {
      if (!model || windowSnow) return
      windowSnow = createOriginalWindowSnow()
      model.add(windowSnow.group)
      model.updateMatrixWorld(true)
      container.dataset.windowSnow = 'falling-front-and-rear'
    }
    const handleVisibilityChange = () => environmentVideos.forEach(video => { if (document.hidden) video.pause(); else void video.play().catch(() => {}) })
    document.addEventListener('visibilitychange', handleVisibilityChange)

    const resize = () => {
      const width = Math.max(1, container.clientWidth)
      const height = Math.max(1, container.clientHeight)
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.65)
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(width, height, false)
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
      bloomPass.setViewport(width, height)
      colorGradePass.uniforms.uHalfViewport.value.set(width * 0.5, height * 0.5)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
    resize()

    let transitionRoom: BasementRoomId = 'room'
    let settledRoom: BasementRoomId | null = null
    let transitionStart = performance.now()
    let transitionDuration = 1.08
    let inspectionFactor = -1
    let animationElapsed = 0
    let runtimeElapsed = 0
    let rainMix = 0
    let fogMix = 0
    let directSun: number | null = null
    let snowMix = 0
    let lastAnimationSecond = -1
    const fromPosition = camera.position.clone()
    const toPosition = camera.position.clone()
    const fromTarget = currentTarget.clone()
    const toTarget = currentTarget.clone()
    let fromFov = camera.fov
    let toFov = camera.fov
    let previousTime = performance.now()
    const render = (time: number) => {
      if (disposed) return
      const frameSeconds = (time - previousTime) / 1000
      const delta = Math.min(frameSeconds, 0.05)
      previousTime = time
      runtimeElapsed += delta
      animationMixers.forEach(mixer => mixer.update(delta))
      outdoorTraffic?.update(delta, runtimeElapsed, activeRef.current)
      if (animationMixers.length) {
        animationElapsed += delta
        const animationSecond = Math.floor(animationElapsed)
        if (animationSecond !== lastAnimationSecond) {
          lastAnimationSecond = animationSecond
          container.dataset.animationSeconds = String(animationSecond)
        }
      }

      if (presets) {
        const requestedRoom = activeRef.current
        if (requestedRoom !== transitionRoom) {
          settledRoom = null
          const leavingVinyl = transitionRoom === 'services' && vinylBlend > 0
          transitionRoom = requestedRoom
          const next = presets[requestedRoom]
          fromPosition.copy(camera.position)
          toPosition.copy(next.position)
          fromTarget.copy(leavingVinyl ? parallaxLookTarget : currentTarget)
          toTarget.copy(next.target)
          fromFov = camera.fov
          toFov = next.fov
          transitionStart = time
          transitionDuration = reducedMotion.matches ? 0.08 : 1.08
        }

        const amount = Math.min(1, Math.max(0, (time - transitionStart) / (transitionDuration * 1000)))
        const eased = easeInOutCubic(amount)
        camera.position.lerpVectors(fromPosition, toPosition, eased)
        currentTarget.lerpVectors(fromTarget, toTarget, eased)
        // Keep the screen and both physical sticks in frame on portrait displays.
        const narrowLounge = requestedRoom === 'services' && vinylCamera
          ? 1 - THREE.MathUtils.smoothstep(camera.aspect, .59, 1.10)
          : 0
        const framedFov = requestedRoom === 'lab' && camera.aspect < 1.36
          ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(toFov * .5)) * 1.36 / camera.aspect))
          : toFov + 12 * narrowLounge
        camera.fov = THREE.MathUtils.lerp(fromFov, framedFov, eased)

        const preset = presets[requestedRoom]
        const smoothing = reducedMotion.matches ? 25 : 4.8
        pointer.x += (pointerRef.current.x - pointer.x) * (1 - Math.exp(-smoothing * delta))
        pointer.y += (pointerRef.current.y - pointer.y) * (1 - Math.exp(-smoothing * delta))
        parallaxRight.subVectors(currentTarget, camera.position)
        parallaxRight.y = 0
        parallaxRight.set(-parallaxRight.z, 0, parallaxRight.x).normalize()
        parallaxCameraOffset.copy(parallaxRight).multiplyScalar(pointer.x * preset.parallax * 0.42)
        parallaxLookTarget.copy(currentTarget)
          .addScaledVector(parallaxRight, pointer.x * preset.parallax * 1.6)
        parallaxLookTarget.y -= pointer.y * preset.parallax * 0.42
        if (vinylCamera && narrowLounge > 0) {
          // Portrait crops the original cabinet off the side; yaw toward the deck.
          vinylLoungeDirection.subVectors(vinylCamera.target, camera.position)
          vinylLoungeDirection.y = 0
          vinylLoungeDirection.setLength(currentTarget.distanceTo(camera.position))
          vinylLoungeDirection.add(camera.position)
          vinylLoungeDirection.y = parallaxLookTarget.y
          parallaxLookTarget.lerp(vinylLoungeDirection, .74 * narrowLounge * eased)
        }
        const vinylFocused = requestedRoom === 'services' && vinylTransport.current.focused
        if (!vinylTransport.current.adjustingVolume) {
          vinylDemand = THREE.MathUtils.clamp(vinylDemand + (vinylFocused ? 1 : -1) * delta / 1.08, 0, 1)
        }
        vinylBlend = requestedRoom === 'services' ? (reducedMotion.matches ? Number(vinylFocused) : easeInOutCubic(vinylDemand)) : 0
        if (requestedRoom !== 'services') vinylDemand = 0
        if (vinylCamera && vinylBlend > 0) {
          camera.position.lerp(vinylCamera.position, vinylBlend)
          const desktopWeight = THREE.MathUtils.smoothstep(camera.aspect, .58, 1.16)
          parallaxLookTarget.lerp(vinylCamera.portraitTarget, vinylBlend)
            .addScaledVector(vinylLoungeDirection.subVectors(vinylCamera.target, vinylCamera.portraitTarget), vinylBlend * desktopWeight)
          parallaxCameraOffset.multiplyScalar(1 - vinylBlend)
          const portraitFov = THREE.MathUtils.radToDeg(2 * Math.atan(
            Math.tan(THREE.MathUtils.degToRad(VINYL_CAMERA.fov / 2)) / Math.min(1, camera.aspect * 1.17)
          ))
          camera.fov = THREE.MathUtils.lerp(camera.fov, portraitFov, vinylBlend)
        }
        camera.position.add(parallaxCameraOffset)
        const bootingMachine = requestedRoom === 'lab' && machineStartingRef.current && machineScreen
        if (bootingMachine && machineScreen) {
          if (amount >= 1 && machineStart === null) {
            machineStart = time
            // Use the actual CRT geometry and tilt instead of a guessed world-space point.
            const geometry = machineScreen.geometry
            geometry.computeBoundingBox()
            geometry.boundingBox!.getCenter(machineCenter).applyMatrix4(machineScreen.matrixWorld)
            machineScreen.updateMatrixWorld(true)
            const positions = geometry.getAttribute('position')
            const index = geometry.getIndex()
            const vertex = (n: number) => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(n) : n)
            const a = vertex(0), b = vertex(1), c = vertex(2)
            machineNormal.subVectors(b, a).cross(c.sub(a)).transformDirection(machineScreen.matrixWorld)
            if (machineNormal.dot(machineVertex.subVectors(camera.position, machineCenter)) < 0) machineNormal.negate()
            machineCamera.copy(machineCenter).addScaledVector(machineNormal, .086)
          }
          if (machineStart !== null) {
            machineElapsed = Math.min(time - machineStart, MACHINE_BOOT_END)
            const boot = machineBootFrame(machineElapsed)
            const advance = boot.push ** 1.35
            camera.position.lerp(machineCamera, advance)
            parallaxLookTarget.lerp(machineCenter, Math.min(1, boot.push * 1.8))
            camera.fov = THREE.MathUtils.lerp(camera.fov, 36, advance)
            container.dataset.machineArcade = boot.done ? 'handoff' : boot.push > 0 ? 'pushing' : 'typing'
          }
        } else {
          machineStart = null
          machineElapsed = 0
          machineFinished = false
          delete container.dataset.machineArcade
        }
        camera.lookAt(parallaxLookTarget)
        camera.position.sub(parallaxCameraOffset)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        basketball?.update(requestedRoom === 'basketball' && amount >= 1, delta, time)

        const width = container.clientWidth
        const height = container.clientHeight
        vinylDeck?.update(Math.min(frameSeconds, .25), vinylTransport.current, reducedMotion.matches)
        if (vinylDeck && requestedRoom === 'services') {
          projectVinyl(vinylBodyTarget.current, vinylDeckBounds, camera, width, height)
          projectVinyl(vinylCrateTarget.current, vinylCrateBounds, camera, width, height)
          const startTarget = vinylDeckTarget.current
          const volumeTarget = vinylVolumeTarget.current
          if (vinylFocused && vinylBlend === 1) {
            projectVinyl(startTarget, vinylStartBounds, camera, width, height, 36)
            projectVinyl(volumeTarget, vinylVolumeBounds, camera, width, height, 42)
          } else {
            if (startTarget) delete startTarget.dataset.projected
            if (volumeTarget) delete volumeTarget.dataset.projected
          }
        }
        for (const hotspot of ORIGINAL_ROUTES) {
          const element = hotspotRefs.current[hotspot.key]
          if (!element) continue
          const zone = zones[hotspot.key]
          if (bootingMachine || vinylFocused || requestedRoom !== hotspot.scene || !zone) {
            element.dataset.visible = 'false'
            continue
          }
          const projection = projectZone(zone, camera, width, height)
          if (!projection) {
            element.dataset.visible = 'false'
            continue
          }
          element.dataset.visible = 'true'
          element.style.transform = `translate3d(${projection.x}px, ${projection.y}px, 0)`
          element.style.width = `${projection.width}px`
          element.style.height = `${projection.height}px`
          const svg = hotspotSvgRefs.current[hotspot.key]
          const surface = hotspotSurfaceRefs.current[hotspot.key]
          svg?.setAttribute('viewBox', `0 0 ${projection.width.toFixed(2)} ${projection.height.toFixed(2)}`)
          surface?.setAttribute('d', projection.path)
          element.dataset.panelSide = projection.x + projection.width * 0.5 > width * 0.62 ? 'left' : 'right'
        }
        const hoveredRouteKey = hoveredHotspotRef.current
        const groupedLaboratoryHome = hoveredRouteKey === 'lab-home-left' || hoveredRouteKey === 'lab-home-right'
        for (const hotspot of ORIGINAL_ROUTES) {
          const groupedSelection = groupedLaboratoryHome
            && (hotspot.key === 'lab-home-left' || hotspot.key === 'lab-home-right')
          routingOverlays[hotspot.key]?.update(
            time,
            !bootingMachine && !vinylFocused && requestedRoom === hotspot.scene && (hoveredRouteKey === hotspot.key || groupedSelection),
            width,
            height,
            reducedMotion.matches
          )
        }
      }
      const weatherMode=weatherModeRef.current, weatherState=weatherRef.current, speed=reducedMotion.matches?1:1-Math.exp(-2.8*delta)
      const currentTimeMode = timeModeRef.current
      const skyFrame=skyController?.update(delta,runtimeElapsed,weatherState,basementPreviewDate(new Date(), currentTimeMode))
      flipClock?.update(time, clockOffsetRef.current, reducedMotion.matches)
      const sunTarget = skyFrame?.daylightFactor ?? 0
      if (skyFrame) directSun = directSun === null ? sunTarget : THREE.MathUtils.lerp(directSun, sunTarget, speed)
      const sun = (directSun ?? 0) < .002 ? 0 : directSun ?? 0
      windowSunMaterials.forEach(material => { material.uniforms.uDirectSun.value = sun })
      const interactiveArcade = activeRef.current === 'lab'
      arcadeControls.update(time, delta, interactiveArcade && !machineStartingRef.current, reducedMotion.matches)
      const bootProgress = machineStart === null ? arcadeDisplay?.update(runtimeElapsed, delta, interactiveArcade, reducedMotion.matches) ?? 0 : 1
      if (machineStart !== null) arcadeDisplay?.drawMachineBoot(machineElapsed)
      if(arcadeScreenMaterial){
        arcadeScreenMaterial.uniforms.uTime.value=reducedMotion.matches ? 0 : runtimeElapsed
        arcadeScreenMaterial.uniforms.uLab.value=interactiveArcade ? 1 : 0
        arcadeScreenMaterial.uniforms.uBoot.value=bootProgress
        arcadeScreenMaterial.uniforms.uTerminalRoll.value=machineStart === null ? 0 : machineBootFrame(machineElapsed).handoff
      }
      for(const godray of godrayMeshes){
        const target=(godray.mesh.name==='GR_Home'&&activeRef.current==='room')||(godray.mesh.name==='GR_About'&&activeRef.current==='services')?1:0
        godray.amount=THREE.MathUtils.lerp(godray.amount,target,1-Math.exp(-delta/.5))
        godray.material.uniforms.uGodrayOpacity.value=godray.amount*sun
      }
      rainMix=THREE.MathUtils.lerp(rainMix,weatherState.isRaining?weatherState.rainIntensity:0,speed)
      fogMix=THREE.MathUtils.lerp(fogMix,weatherState.isFoggy?1:0,speed)
      snowMix=THREE.MathUtils.lerp(snowMix,weatherState.isSnowing?1:0,speed)
      const fogColor=new THREE.Color(0x050302).lerp(new THREE.Color(0x5f6262),fogMix*.48)
      const fogDensity=.006+fogMix*.014+snowMix*.0018
      // Keep the source view-space distances invariant under office rescaling.
      shaderFogColor.copy(sourceFogColor).lerp(fogColor, fogMix)
      const shaderFogDensity = .05 / officeScale + fogMix * .014 + snowMix * .0018
      adaptedMaterials.forEach(material=>{
        if(!isOriginalEnvironmentMaterial(material))return
        if(skyFrame&&material.defines.OUTDOOR!==undefined){
          material.uniforms.uOutdoorTint.value.copy(skyFrame.outdoorTint)
          material.uniforms.uOutdoorEmissive.value=skyFrame.outdoorEmissive
        }
        if(skyFrame&&material.defines.CITY!==undefined){
          material.uniforms.uCityNight.value=skyFrame.cityNight
          material.uniforms.uCityActivity.value=skyFrame.cityActivity
        }
        if (material.defines.FOG !== undefined) {
          material.uniforms.fogColor.value.copy(shaderFogColor)
          material.uniforms.fogDensity.value = shaderFogDensity
          material.uniforms.fogDepth.value = 9 * officeScale
        }
      })
      scene.fog?.color.copy(fogColor);if(scene.fog instanceof THREE.FogExp2)scene.fog.density=fogDensity
      hemisphere.color.copy(new THREE.Color(0x5d3725).lerp(new THREE.Color(0x6a7072),fogMix*.22).lerp(new THREE.Color(0x667084),snowMix*.16))
      hemisphere.intensity=.32+fogMix*.03+snowMix*.035
      keyLight.intensity=.72-fogMix*.08+snowMix*.025
      windowRain?.update(reducedMotion.matches?0:runtimeElapsed,rainMix)
      windowSnow?.update(reducedMotion.matches?0:runtimeElapsed,snowMix)
      container.dataset.weather=weatherMode
      container.dataset.timeMode=currentTimeMode
      container.dataset.directSun=sun.toFixed(3)
      container.dataset.weatherSource=weatherState.source
      container.dataset.dayPhase=(skyFrame?.sunElevationDeg??0)>-2?'day':'night'
      if(skyFrame){container.dataset.sunElevation=skyFrame.sunElevationDeg.toFixed(2);container.dataset.cloudCover=skyFrame.cloudCover.toFixed(2);container.dataset.rainFactor=skyFrame.rainFactor.toFixed(2)}

      const signal = modeRef.current === 'signal' 
      leftGlow.intensity = signal ? 4.0 : 2.7
      rightGlow.intensity = signal ? 2.6 : 1.65
      const sourceBloomStrength = activeRef.current === 'lab' ? 0 : ORIGINAL_POSTPROCESSING.bloomStrength
      const bloomStrength = compactViewport.matches ? 0 : signal ? .11 : sourceBloomStrength
      bloomPass.configure(
        bloomStrength,
        signal ? 12 : ORIGINAL_POSTPROCESSING.bloomRadius,
        signal ? 1.2 : ORIGINAL_POSTPROCESSING.bloomThreshold
      )
      colorGradePass.uniforms.uBloomEnabled.value = bloomPass.enabled
      colorGradePass.uniforms.uBrightness.value = signal
        ? ORIGINAL_POSTPROCESSING.brightness * 1.18
        : ORIGINAL_POSTPROCESSING.brightness
      const nextInspectionFactor = signal ? 1 : 0
      if (nextInspectionFactor !== inspectionFactor) {
        inspectionFactor = nextInspectionFactor
        adaptedMaterials.forEach(material => {
          if (isOriginalEnvironmentMaterial(material)) {
            material.uniforms.uInspectionFactor.value = inspectionFactor
          }
        })
      }
      cctv?.update(renderer, scene, reducedMotion.matches ? 0 : runtimeElapsed)
      composer.render(delta)
      if (presets && statusRef.current === 'ready' && settledRoom !== transitionRoom
        && transitionRoom === activeRef.current && time - transitionStart >= transitionDuration * 1000) {
        settledRoom = transitionRoom
        container.dataset.viewReady = transitionRoom
        viewReadyRef.current?.(transitionRoom)
      }
      if (machineStart !== null && machineElapsed >= MACHINE_HANDOFF_START && !machineFinished) {
        machineFinished = machineElapsed >= MACHINE_BOOT_END
        const quad = machineScreen && machineRaster ? projectCrtRaster(machineScreen, machineRaster, camera, canvas) : null
        arcadeActions.current.onMachineFrame(machineElapsed, quad)
      }
      frame = window.requestAnimationFrame(render)
    }
    frame = window.requestAnimationFrame(render)

    gltfLoader.load(
      MODEL_URL,
      gltf => {
        if (disposed) {
          gltf.scene.traverse(object => {
            if (object instanceof THREE.Mesh) object.geometry.dispose()
          })
          return
        }
        model = gltf.scene
        const hiddenSourceMeshes: string[] = []
        model.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach(material => sourceMaterials.add(material))
          if (object.name === 'SM_LogoBasement') {
            const brandSign = createSoyVerseBrandSign(object)
            if (brandSign) {
              adaptedMaterials.add(brandSign.material)
              loadedEnvironmentTextures.add(brandSign.texture)
              container.dataset.brandSign = SOYVERSE_NAME
              return
            }
          }
          if (
            object.name === 'SM_Rain'
            || object.name === 'SM_Lobo'
          ) {
            object.visible = false
            return
          }
          if (ORIGINAL_BRAND_MESHES.has(object.name)) {
            hiddenSourceMeshes.push(object.name || materials.map(material => material.name).join(','))
            object.visible = false
            return
          }
          const adapt = (material: THREE.Material) => {
            const cacheKey = `${material.uuid}:${object.name}`
            const cached = materialCache.get(cacheKey)
            if (cached) return cached
            const sourceName = originalMeshNodeName(object)
            // This single metal primitive is the cabinet under the coffee maker, not a black door leaf.
            const isCoffeeCabinet = object.name === 'SM_PBWall_01001' && material.name === 'BSM_MTL_Metal'
            const next = !isCoffeeCabinet && ORIGINAL_PBR_DOOR_MESHES.has(sourceName) && material instanceof THREE.MeshStandardMaterial
              ? createOriginalDoorSurfaceMaterial(material, sourceName, doorMicroSurface)
              : adaptSourceMaterial(material, object.name)
            if (next instanceof THREE.MeshStandardMaterial) doorSurfaceMaterials.add(next)
            materialCache.set(cacheKey, next)
            adaptedMaterials.add(next)
            return next
          }
          object.material = Array.isArray(object.material)
            ? object.material.map(adapt)
            : adapt(object.material)
          if (object.name === 'SM_Glass_Dust') {
            const dustMaterials = Array.isArray(object.material) ? object.material : [object.material]
            dustMaterials.forEach(material => {
              // The alpha decal must not occlude rain with its dust pattern.
              // Opaque walls and mullions still provide normal depth occlusion.
              material.depthWrite = false
              if (isOriginalEnvironmentMaterial(material)) material.uniforms.opacity.value *= 0.5
            })
          }
          object.castShadow = false
          object.receiveShadow = false
        })

        const sourceBounds = new THREE.Box3().setFromObject(model)
        const sourceSize = sourceBounds.getSize(new THREE.Vector3())
        const horizontalSpan = Math.max(sourceSize.x, sourceSize.z)
        const scale = horizontalSpan > 0 ? 22 / horizontalSpan : 1
        officeScale = scale
        model.scale.setScalar(scale)
        model.updateMatrixWorld(true)
        const scaledBounds = new THREE.Box3().setFromObject(model)
        const center = scaledBounds.getCenter(new THREE.Vector3())
        model.position.x -= center.x
        model.position.z -= center.z
        model.updateMatrixWorld(true)
        const bounds = new THREE.Box3().setFromObject(model)
        const size = bounds.getSize(new THREE.Vector3())
        scene.add(model)
        // Weather shaders are runtime meshes, not GLB materials to adapt.
        attachWindowRain()
        attachWindowSnow()

        const fromSource = (sourceX: number, sourceY: number, sourceZ: number) => new THREE.Vector3(
          sourceX * scale - center.x,
          sourceY * scale,
          sourceZ * scale - center.z
        )
        // Keep the station outside the imported model's material adaptation and court colliders.
        try {
          vinylDeck = createVinylDeck()
          vinylDeck.group.applyMatrix4(model.matrix)
          scene.add(vinylDeck.group)
          vinylDeck.group.updateMatrixWorld(true)
          vinylDeckBounds.setFromObject(vinylDeck.deckHit)
          vinylStartBounds.setFromObject(vinylDeck.startButton)
          vinylCrateBounds.setFromObject(vinylDeck.crate)
          vinylVolumeBounds.setFromObject(vinylDeck.volumeKnob)
          vinylCamera = {
            position: fromSource(...VINYL_CAMERA.position),
            target: fromSource(...VINYL_CAMERA.target),
            portraitTarget: fromSource(...VINYL_CAMERA.portraitTarget)
          }
        } catch (error) {
          vinylDeck?.dispose()
          vinylDeck = undefined
          console.warn('Soyverse vinyl station unavailable:', error)
        }
        presets = Object.entries(ORIGINAL_SCENES).reduce((result, [id, definition]) => {
          result[id as BasementRoomId] = {
            position: fromSource(...definition.position),
            target: fromSource(...definition.target),
            fov: definition.fov,
            parallax: definition.parallax
          }
          return result
        }, {} as Record<BasementRoomId, CameraPreset>)
        const initial = presets[activeRef.current]
        camera.position.copy(initial.position)
        currentTarget.copy(initial.target)
        camera.fov = initial.fov
        transitionRoom = activeRef.current
        transitionStart = performance.now()
        fromPosition.copy(camera.position)
        toPosition.copy(camera.position)
        fromTarget.copy(currentTarget)
        toTarget.copy(currentTarget)
        fromFov = camera.fov
        toFov = camera.fov
        container.dataset.modelBounds = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`
        container.dataset.hiddenSourceMeshes = hiddenSourceMeshes.join(',')
        setProgress(92)

        Promise.all([
          gltfLoader.loadAsync(BASKETBALL_URL),
          Promise.all(ORIGINAL_MODEL_URLS.map(async definition => ({
            definition,
            gltf: await gltfLoader.loadAsync(definition.url)
          }))),
          outdoorMapsPromise,
          Promise.all(ORIGINAL_BAKES.map(async definition => {
            const [lightmap, ambientOcclusion] = await Promise.all([
              ktx2Loader.loadAsync(definition.lightmap),
              definition.ambientOcclusion
                ? textureLoader.loadAsync(definition.ambientOcclusion)
                : Promise.resolve<THREE.Texture | null>(null)
            ])
            lightmap.colorSpace = THREE.NoColorSpace
            lightmap.generateMipmaps = false
            lightmap.minFilter = THREE.LinearFilter
            lightmap.magFilter = THREE.LinearFilter
            if (ambientOcclusion) {
              ambientOcclusion.colorSpace = THREE.NoColorSpace
              ambientOcclusion.flipY = false
              ambientOcclusion.generateMipmaps = false
              ambientOcclusion.minFilter = THREE.LinearFilter
              ambientOcclusion.magFilter = THREE.LinearFilter
            }
            loadedEnvironmentTextures.add(lightmap)
            if (ambientOcclusion) loadedEnvironmentTextures.add(ambientOcclusion)
            return { definition, lightmap, ambientOcclusion }
          })),
          Promise.all([
            textureLoader.loadAsync('/basement/textures/character-body-a791b664.webp'),
            textureLoader.loadAsync('/basement/textures/character-faces-3f09fa28.webp'),
            textureLoader.loadAsync('/basement/textures/character-arms-de19ba86.png'),
            textureLoader.loadAsync('/basement/textures/character-comic-5b7b0e61.jpg'),
            textureLoader.loadAsync('/basement/textures/pet-pure-7cb58bcc.webp'),
            textureLoader.loadAsync('/basement/textures/pet-boston-0edf2bad.webp')
          ]),
          Promise.all(ORIGINAL_MATCAPS.map(async definition => ({
            definition,
            texture: await textureLoader.loadAsync(definition.file)
          }))),
          Promise.all(ORIGINAL_GLASS_REFLEXES.map(async definition => ({
            definition,
            texture: await textureLoader.loadAsync(definition.url)
          }))),
          loadPersonalExhibits(gltfLoader, textureLoader),
          ktx2Loader.loadAsync(BLOG_LAMP_LIGHTMAP_URL),
          textureLoader.loadAsync('/basement/bakes/soyverse-floor-ambient.png').catch(() => null)
        ]).then(([ballGltf, originalModels, outdoorMaps, bakes, auxiliaryTextures, matcaps, glassReflexes, loadedPersonalExhibits, blogLampLightmap, floorAmbient]) => {
          if (disposed || !model) {
            for (const loaded of [ballGltf.scene, ...originalModels.map(item => item.gltf.scene)]) {
              loaded.traverse(object => {
                if (object instanceof THREE.Mesh) object.geometry.dispose()
              })
            }
            bakes.forEach(item => {
              item.lightmap.dispose()
              item.ambientOcclusion?.dispose()
            })
            auxiliaryTextures.forEach(texture => texture.dispose())
            matcaps.forEach(item => item.texture.dispose())
            glassReflexes.forEach(item => item.texture.dispose())
            loadedPersonalExhibits.dispose()
            blogLampLightmap.dispose()
            floorAmbient?.dispose()
            outdoorMaps.day.dispose();outdoorMaps.night.dispose();outdoorMaps.moon.dispose()
            return
          }
          const activeModel = model
          if (floorAmbient) {
            floorAmbient.colorSpace = THREE.NoColorSpace
            floorAmbient.minFilter = THREE.LinearFilter
            floorAmbient.magFilter = THREE.LinearFilter
            floorAmbient.generateMipmaps = false
            loadedEnvironmentTextures.add(floorAmbient)
          }
          container.dataset.floorAmbient = floorAmbient ? 'separate-bake' : 'fallback'
          blogLampLightmap.colorSpace = THREE.NoColorSpace
          blogLampLightmap.generateMipmaps = false
          blogLampLightmap.minFilter = THREE.LinearFilter
          blogLampLightmap.magFilter = THREE.LinearFilter
          blogLampLightmap.needsUpdate = true
          loadedEnvironmentTextures.add(blogLampLightmap)
          personalExhibits = loadedPersonalExhibits
          activeModel.add(personalExhibits.group)
          container.dataset.personalExhibits = personalExhibits.count ? String(personalExhibits.count) : 'empty-ready'
          activeModel.traverse(object => {
            if (object.name === 'SM_KitCat' || object.name.startsWith('SM_CatTail')) object.visible = false
          })
          flipClock = createBasementClock()
          if (flipClock) activeModel.add(flipClock.group)
          container.dataset.wallClock = flipClock ? 'live-flip-clock' : 'unavailable'
          skyController=createOriginalSkyController(renderer,outdoorMaps.moon)
          activeModel.add(skyController.mesh)
          container.dataset.skySurface = 'world-sky-lut'
          container.dataset.outdoorSky='original-procedural-atmosphere'
          const registerAuxiliaryModel = (root: THREE.Object3D, key = '') => {
            root.traverse(object => {
              if (object.name === 'SM_KitCat' || object.name.startsWith('SM_CatTail')) {
                object.visible = false
                return
              }
              if (!(object instanceof THREE.Mesh)) return
              const materials = Array.isArray(object.material) ? object.material : [object.material]
              if (ORIGINAL_BRAND_MESHES.has(object.name)) {
                object.visible = false
                return
              }
              const adapted = materials.map(material => {
                sourceMaterials.add(material)
                const next = adaptSourceMaterial(material, object.name, key)
                adaptedMaterials.add(next)
                return next
              })
              object.material = Array.isArray(object.material) ? adapted : adapted[0]
              object.castShadow = false
              object.receiveShadow = false
            })
          }
          ballGltf.scene.traverse(object => {
            if (!(object instanceof THREE.Mesh)) return
            const source = object.material
            if (!(source instanceof THREE.MeshStandardMaterial)) return
            sourceMaterials.add(source)
            // Keep the original pebbled texture; minimum warm fill makes the ball legible in the dark.
            const material = new THREE.MeshStandardMaterial({
              color: 0xe5a36d, map: source.map, roughness: .87,
              emissive: 0x412214, emissiveMap: source.map, emissiveIntensity: .95
            })
            object.material = material
            adaptedMaterials.add(material)
          })
          const courtSurfaces = collectCourtSurfaces(activeModel)
          for (const { definition, gltf: loaded } of originalModels) {
            if (definition.key === 'officeItems') {
              loaded.scene.traverse(object => {
                if (SERVICES_DISPLAY_PROP_OBJECTS.has(object.name)) object.visible = false
              })
              container.dataset.clearedServicesExhibits = String(SERVICES_DISPLAY_PROP_OBJECTS.size)
            }
            registerAuxiliaryModel(loaded.scene, definition.key)
            loaded.scene.name = `ORIGINAL_${definition.key.toUpperCase()}`
            loaded.scene.visible = definition.visible
            activeModel.add(loaded.scene)
            if (definition.key === 'officeItems') courtSurfaces.push(...collectCourtSurfaces(loaded.scene))
            if (definition.key === 'outdoor') {
              loaded.scene.traverse(object => {
                if (SIMPLE_OUTDOOR_HIDDEN.has(object.name)) object.visible = false
                if(object instanceof THREE.Mesh&&object.name==='TX_Building'){
                  const materials=Array.isArray(object.material)?object.material:[object.material]
                  materials.forEach(material=>{
                    if(!isOriginalEnvironmentMaterial(material))return
                    material.uniforms.map.value=outdoorMaps.day
                    material.uniforms.nightMap.value=outdoorMaps.night
                    material.needsUpdate=true
                  })
                  object.position.set(-56,1.38,72)
                  object.scale.x=7.43
                  object.scale.y=23.7
                  object.visible=true
                }
              })
              container.dataset.outdoorScene = 'basement-original-dynamic-sky-weather'
              container.dataset.outdoorCity = 'original-day-night-textures'
            }
            if (definition.key === 'godrays') {
              loaded.scene.traverse(object => {
                if (!(object instanceof THREE.Mesh)) return
                const materials = Array.isArray(object.material) ? object.material : [object.material]
                materials.forEach(material => {
                  if (!isOriginalEnvironmentMaterial(material)) return
                  material.depthWrite = false
                  material.depthTest = true
                  material.uniforms.uGodrayOpacity.value = 0
                  object.renderOrder = 2
                  godrayMeshes.push({ mesh: object, material, amount: 0 })
                })
              })
              container.dataset.godrays = 'original-scene-fade'
            }
            if (definition.key === 'outdoorCars') { outdoorTraffic=createOutdoorTraffic(loaded.scene,reducedMotion);loaded.scene.visible=false;activeModel.add(outdoorTraffic.group);container.dataset.trafficCars=String(outdoorTraffic.count) }
          }
          archivePlaque = createUpstairsStudioPlaque()
          if (archivePlaque) activeModel.add(archivePlaque.mesh)
          const posterEntries = Object.entries(BASEMENT_POSTERS) as Array<[BasementPosterSlot, string]>
          if (posterEntries.length) void Promise.all(posterEntries.map(async ([slot, url]) => {
            const texture = await textureLoader.loadAsync(url)
            if (disposed) { texture.dispose(); return }
            loadedEnvironmentTextures.add(texture)
            const target = POSTER_SLOTS[slot]
            activeModel.getObjectByName(target.node)?.traverse(object => {
              const materials = object instanceof THREE.Mesh
                ? (Array.isArray(object.material) ? object.material : [object.material])
                : []
              for (const material of materials) {
                if (material.name === target.material) replacePosterMap(material, texture)
              }
            })
          })).catch(error => console.warn('Basement poster replacement failed; keeping source artwork.', error))
          activeModel.updateMatrixWorld(true)
          const routingScene = originalModels.find(item => item.definition.key === 'routingElements')?.gltf.scene
          for (const route of ORIGINAL_ROUTES) {
            const routeMesh = routingScene?.getObjectByName(route.mesh)
            if (routeMesh) {
              zones[route.key] = createProjectableZone(routeMesh)
              if (routeMesh instanceof THREE.Mesh) {
                const overlay = createOriginalRoutingOverlay(routeMesh, !route.key.startsWith('lab-home-'))
                routingOverlays[route.key] = overlay
                scene.add(overlay.group)
              }
            }
          }
          container.dataset.routeZones = String(Object.keys(zones).length)
          container.dataset.routeOverlays = String(Object.keys(routingOverlays).length)
          container.dataset.routingShader = 'basement-original'

          auxiliaryTextures.forEach(texture => {
            texture.flipY = false
            texture.colorSpace = THREE.SRGBColorSpace
            texture.needsUpdate = true
            loadedEnvironmentTextures.add(texture)
          })
          const [characterBody, characterFaces, characterArms, characterComic, petPure, petBoston] = auxiliaryTextures
          const characterGltf = originalModels.find(item => item.definition.key === 'characters')?.gltf
          const characters = characterGltf?.scene
          characters?.traverse(object => {
            if (!(object instanceof THREE.Mesh)) return
            const texture = object.name === 'body'
              ? characterBody
              : object.name === 'head'
                ? characterFaces
                : object.name === 'arms'
                  ? characterArms
                  : object.name === 'Comic'
                    ? characterComic
                    : null
            if (!texture) return
            const material = new THREE.MeshBasicMaterial({ map: texture })
            object.material = material
            adaptedMaterials.add(material)
          })
          if (characterGltf) {
            const crowd = createOriginalCharacterCrowd(
              characterGltf,
              {
                body: characterBody,
                faces: characterFaces,
                arms: characterArms,
                comic: characterComic
              },
              adaptedMaterials,
              loadedEnvironmentTextures
            )
            activeModel.add(crowd.root)
            animationMixers.push(...crowd.mixers)
            container.dataset.characterActors = String(crowd.root.children.length)
          }

          const petGltf = originalModels.find(item => item.definition.key === 'pets')?.gltf
          const pets = petGltf?.scene
          const pureRoot = pets?.getObjectByName('PURE')
          const bostonRoot = pets?.getObjectByName('BOSTON')
          pureRoot?.position.set(3, 0, -12)
          if (pureRoot) pureRoot.rotation.y = Math.PI * 0.5
          bostonRoot?.position.set(9.21, 3.73, -16.5)
          if (bostonRoot) bostonRoot.rotation.y = Math.PI * 0.6
          const pureMesh = pets?.getObjectByName('Pure-v1')
          const bostonMesh = pets?.getObjectByName('Boston-v1')
          if (pureMesh instanceof THREE.Mesh) {
            const material = new THREE.MeshBasicMaterial({ map: petPure })
            pureMesh.material = material
            adaptedMaterials.add(material)
          }
          if (bostonMesh instanceof THREE.Mesh) {
            const material = new THREE.MeshBasicMaterial({ map: petBoston })
            bostonMesh.material = material
            adaptedMaterials.add(material)
          }
          if (petGltf) animationMixers.push(...startOriginalPetAnimations(petGltf))
          container.dataset.animationMixers = String(animationMixers.length)
          container.dataset.doubleSideElements = String(ORIGINAL_DOUBLE_SIDE_ELEMENTS.size)

          const meshesByName = new Map<string, THREE.Mesh[]>()
          const meshesBySourceNode = new Map<string, THREE.Mesh[]>()
          const addMesh = (index: Map<string, THREE.Mesh[]>, name: string, mesh: THREE.Mesh) => {
            const matches = index.get(name)
            if (matches) matches.push(mesh)
            else index.set(name, [mesh])
          }
          activeModel.traverse(object => {
            if (!(object instanceof THREE.Mesh)) return
            addMesh(meshesByName, object.name, object)
            addMesh(meshesBySourceNode, originalMeshNodeName(object), object)
          })
          const sourceMeshes = (name: string) => meshesBySourceNode.get(name) ?? meshesByName.get(name) ?? []
          const cctvScreen = sourceMeshes('SM_TvScreen_4')[0]
          if (cctvScreen) {
            cctv = createOriginalCctv(cctvScreen, (x, y, z) => activeModel.localToWorld(new THREE.Vector3(x, y, z)))
            container.dataset.cctv = 'local-scene-crt'
          }
          for (const item of matcaps) {
            const { texture } = item
            texture.flipY = false
            texture.colorSpace = THREE.NoColorSpace
            texture.generateMipmaps = false
            texture.minFilter = THREE.NearestFilter
            texture.magFilter = THREE.NearestFilter
            loadedEnvironmentTextures.add(texture)
            for (const mesh of sourceMeshes(item.definition.mesh)) {
              const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              materials.forEach(material => {
                if (!isOriginalEnvironmentMaterial(material)) return
                material.uniforms.matcap.value = texture
                material.uniforms.glassMatcap.value = item.definition.isGlass
                material.defines.MATCAP = ''
                material.needsUpdate = true
              })
            }
          }
          for (const item of glassReflexes) {
            const { texture } = item
            texture.flipY = false
            texture.colorSpace = THREE.NoColorSpace
            texture.generateMipmaps = false
            texture.minFilter = THREE.NearestFilter
            texture.magFilter = THREE.NearestFilter
            loadedEnvironmentTextures.add(texture)
            for (const mesh of sourceMeshes(item.definition.mesh)) {
              const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              materials.forEach(material => {
                if (!isOriginalEnvironmentMaterial(material)) return
                material.uniforms.glassReflex.value = texture
              })
            }
          }
          for (const definition of ORIGINAL_VIDEOS) {
            const targets = sourceMeshes(definition.mesh)
            if (!targets.length) continue
            const video = document.createElement('video')
            video.src = definition.url
            video.loop = true
            video.muted = true
            video.playsInline = true
            video.preload = 'auto'
            environmentVideos.add(video)
            const videoTexture = new THREE.VideoTexture(video)
            videoTexture.flipY = false
            videoTexture.generateMipmaps = false
            videoTexture.minFilter = THREE.NearestFilter
            videoTexture.magFilter = THREE.NearestFilter
            loadedEnvironmentTextures.add(videoTexture)
            for (const mesh of targets) {
              const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              materials.forEach(material => {
                if (!isOriginalEnvironmentMaterial(material)) return
                material.uniforms.map.value = videoTexture
                material.defines.USE_MAP = ''
                material.defines.VIDEO = ''
                if (definition.mesh === 'SM_PeopleMonitorA' || definition.mesh === 'SM_PeopleMonitorD') {
                  material.defines.DESK_VIDEO = ''
                  material.needsUpdate = true
                  container.dataset.deskVideo = 'linear-screen-video'
                  return
                }
                material.uniforms.emissiveMap.value = videoTexture
                material.uniforms.emissiveIntensity.value = definition.intensity
                material.defines.USE_EMISSIVEMAP = ''
                material.needsUpdate = true
              })
            }
            void video.play().catch(() => {})
          }
          const arcadeScreen = meshesByName.get('SM_ArcadeLab_Screen')?.[0]
          if (arcadeScreen) {
            machineScreen = arcadeScreen
            machineRaster = getCrtRaster(arcadeScreen)
            const video = document.createElement('video')
            video.src = ORIGINAL_ARCADE_IDLE_SCREEN
            video.loop = true
            video.muted = true
            video.playsInline = true
            video.preload = 'auto'
            environmentVideos.add(video)
            const videoTexture = new THREE.VideoTexture(video)
            videoTexture.colorSpace = THREE.SRGBColorSpace
            videoTexture.flipY = false
            videoTexture.generateMipmaps = false
            videoTexture.minFilter = THREE.NearestFilter
            videoTexture.magFilter = THREE.NearestFilter
            loadedEnvironmentTextures.add(videoTexture)
            arcadeDisplay = createArcadeDisplay(
              container,
              () => arcadeActions.current.onSelect('room'),
              () => arcadeActions.current.onMachineStart(),
              () => arcadeActions.current.onArcadeAccountAction(),
              () => arcadeActions.current.arcadeAccountLabel
            )
            if (arcadeDisplay) arcadeControls.bind(arcadeScreen, arcadeDisplay, activeModel)
            const arcadeMaterial = new THREE.ShaderMaterial({
              name: 'soyverse-original-arcade-screen',
              uniforms: {
                map: { value: videoTexture },
                uLabMap: { value: arcadeDisplay?.texture ?? videoTexture },
                uLab: { value: 0 },
                uBoot: { value: 0 },
                uTerminalRoll: { value: 0 },
                uTime: { value: 0 }
              },
              vertexShader: `
                varying vec2 vUv;
                void main() {
                  vUv = uv;
                  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
              `,
              fragmentShader: `
                precision highp float;
                uniform sampler2D map;
                uniform sampler2D uLabMap;
                uniform float uLab;
                uniform float uBoot;
                uniform float uTerminalRoll;
                uniform float uTime;
                varying vec2 vUv;
                float random(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
                void main() {
                  vec2 p = vUv * 2.0 - 1.0;
                  vec2 uv = (p + p * p.yx * p.yx * 0.012) * 0.5 + 0.5;
                  uv.x += (random(vec2(floor(uv.y * 240.0), floor(uTime * 7.0))) - 0.5) * 0.003;
                  vec3 source = texture2D(map, uv).rgb;
                  float luma = dot(source, vec3(0.8, 0.1, 0.1));
                  vec3 color = luma * vec3(1.33, 0.033, 0.0) * 15.0;
                  if (uLab > 0.5) {
                    vec2 raster = uv + vec2(0., uTerminalRoll);
                    vec3 phosphor = raster.y <= 1. ? texture2D(uLabMap, raster).rgb : vec3(0.);
                    float reveal = smoothstep(floor(vUv.y * 10.0) * 0.1, floor(vUv.y * 10.0) * 0.1 + 0.06, uBoot);
                    color = phosphor * vec3(4.4, 3.3, 2.2) * reveal;
                    color += vec3(.013, .003, .001);
                  }
                  float pitch = 200.0;
                  float scan = cos(vUv.y * pitch * 6.28318) * (1.0 - smoothstep(0.001,0.006,fwidth(vUv.y)));
                  float scanline = 0.94 + scan * 0.06;
                  scanline *= 1.0 - .27 * dot(p*.65,p*.65);
                  color = color * scanline + vec3(random(gl_FragCoord.xy + uTime) * 0.008);
                  vec2 centered = vUv - 0.5;
                  gl_FragColor = vec4(color, 1.0);
                }
              `,
              side: THREE.FrontSide,
              toneMapped: false
            })
            arcadeScreen.material = arcadeMaterial
            arcadeScreenMaterial = arcadeMaterial
            adaptedMaterials.add(arcadeMaterial)
            void video.play().catch(() => {})
            container.dataset.arcadeScreen = arcadeDisplay ? 'mesh-crt-canvas' : 'original-idle-video'
          }
          const architectureBakeBindings: string[] = []
          for (const bake of bakes) {
            for (const meshName of bake.definition.meshes) {
              for (const mesh of sourceMeshes(meshName)) {
                if (!mesh.geometry.getAttribute('uv1') && mesh.geometry.getAttribute('uv')) {
                  mesh.geometry.setAttribute('uv1', mesh.geometry.getAttribute('uv'))
                }
                const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
                for (const material of materials) {
                  if (isOriginalEnvironmentMaterial(material)) {
                    material.uniforms.lightMap.value = bake.lightmap
                    material.uniforms.lightMapIntensity.value = 1
                    if (meshName === 'SM_03_03') {
                      material.defines.WINDOW_SUN_BAKE = ''
                      material.uniforms.uFloorAmbient.value = floorAmbient
                      material.uniforms.uFloorAmbientReady.value = floorAmbient !== null
                      material.needsUpdate = true
                      windowSunMaterials.add(material)
                    }
                    if (bake.ambientOcclusion) {
                      material.uniforms.aoMap.value = bake.ambientOcclusion
                      material.uniforms.aoMapIntensity.value = 1
                    }
                    if (ARCHITECTURE_BAKE_TARGETS.has(meshName) && bake.ambientOcclusion) {
                      architectureBakeBindings.push(`${meshName}:${bake.definition.title}`)
                    }
                  } else if (material instanceof THREE.MeshStandardMaterial && doorSurfaceMaterials.has(material)) {
                    material.lightMap = bake.lightmap
                    material.lightMapIntensity = .84
                    if (bake.ambientOcclusion) {
                      material.aoMap = bake.ambientOcclusion
                      material.aoMapIntensity = 1
                    }
                    material.needsUpdate = true
                  }
                }
              }
            }
          }
          for (let index = 1; index <= 7; index += 1) {
            for (const mesh of sourceMeshes(`SM_06_0${index}`)) {
              const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              materials.forEach(material => {
                if (!isOriginalEnvironmentMaterial(material)) return
                material.uniforms.lampLightmap.value = blogLampLightmap
                material.uniforms.lightLampEnabled.value = true
              })
            }
          }
          container.dataset.deepOfficeLighting = 'original-blog-lamp-lightmap'
          container.dataset.doorSurface = `source-black-powdercoat:${doorSurfaceMaterials.size}`
          container.dataset.architectureBake = architectureBakeBindings.sort().join(',')
          container.dataset.scenePostprocessing = 'source-tonemap-and-vogel-bloom'

          basketballNet = createBasketballNet()
          const ball = ballGltf.scene
          ball.name = 'SOYVERSE_BASKETBALL'
          ball.visible = false
          activeModel.add(basketballNet.mesh, ball)
          basketball = createBasketballGame(activeModel, ball, camera, container, setBasketballHud,
            sound => playBasketballAudio(basketballAudio[sound]), courtSurfaces, basketballNet)
          basketballRef.current = basketball
          container.dataset.basketballAssets = 'ready'
          container.dataset.environmentAssets = `${originalModels.length} models / ${bakes.length} bakes / ${ORIGINAL_VIDEOS.length + 1} videos`
          setVinylReady(Boolean(vinylDeck))
          setProgress(100)
          setStatus('ready')
        }).catch(error => {
          if (disposed) return
          console.error(
            'Soyverse original environment assets failed to load:',
            error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)
          )
          setStatus('error')
        })
      },
      event => {
        if (event.lengthComputable && !disposed) setProgress(Math.round(event.loaded / event.total * 100))
      },
      error => {
        if (disposed) return
        console.error('Licensed Soyverse basement model failed to load:', error)
        setStatus('error')
      }
    )

    return () => {
      disposed = true
      windowRain?.dispose()
      vinylDeck?.dispose()
      window.cancelAnimationFrame(frame)
      resizeObserver?.disconnect()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (model) {
        model.traverse(object => {
          if (object instanceof THREE.Mesh) object.geometry.dispose()
        })
      }
      const disposedTextures = new Set<THREE.Texture>()
      adaptedMaterials.forEach(material => disposeMaterial(material, disposedTextures))
      sourceMaterials.forEach(material => disposeMaterial(material, disposedTextures))
      loadedEnvironmentTextures.forEach(texture => {
        if (disposedTextures.has(texture)) return
        disposedTextures.add(texture)
        texture.dispose()
      })
      windowSnow?.dispose()
      personalExhibits?.dispose()
      skyController?.mesh.removeFromParent()
      skyController?.dispose()
      flipClock?.dispose()
      archivePlaque?.dispose()
      scene.traverse(object => {
        if (object instanceof THREE.Sprite) {
          object.material.map?.dispose()
          object.material.dispose()
        }
      })
      dracoLoader.dispose()
      ktx2Loader.dispose()
      environmentVideos.forEach(video => {
        video.pause()
        video.removeAttribute('src')
        video.load()
      })
      Object.values(basketballAudio).forEach(audio => {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      })
      animationMixers.forEach(mixer => {
        mixer.stopAllAction()
        mixer.uncacheRoot(mixer.getRoot())
      })
      basketballNet?.dispose()
      basketballRef.current = null
      arcadeControls.dispose()
      arcadeDisplay?.dispose()
      cctv?.dispose()
      Object.values(routingOverlays).forEach(overlay => overlay?.dispose())
      bloomPass.dispose()
      colorGradePass.dispose()
      composer.dispose()
      renderer.renderLists.dispose()
      renderer.dispose()
    }
  }, [vinylTransport, vinylBodyTarget, vinylDeckTarget, vinylCrateTarget, vinylVolumeTarget])

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' && active !== 'basketball') return
    basketballRef.current?.controls.move(event.pointerId, event.clientX, event.clientY)
    event.currentTarget.style.setProperty('--basement-cursor-x', `${event.clientX}px`)
    event.currentTarget.style.setProperty('--basement-cursor-y', `${event.clientY}px`)
    event.currentTarget.dataset.cursorX = event.clientX > window.innerWidth - 190 ? 'left' : 'right'
    event.currentTarget.dataset.cursorY = event.clientY > window.innerHeight - 56 ? 'up' : 'down'
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = event.currentTarget.getBoundingClientRect()
    pointerRef.current = {
      x: ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      y: ((event.clientY - bounds.top) / bounds.height) * 2 - 1
    }
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary || status !== 'ready' || active !== 'basketball') return
    if (basketballRef.current?.controls.begin(event.pointerId, event.clientX, event.clientY)) {
      event.currentTarget.setPointerCapture(event.pointerId)
      event.preventDefault()
    }
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    basketballRef.current?.controls.end(event.pointerId, event.clientX, event.clientY)
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const hoveredRoute = hoveredHotspot
    ? ORIGINAL_ROUTES.find(route => route.key === hoveredHotspot) ?? null
    : null
  const basketballLabels = language === 'ja'
    ? { time: '時間', score: '得点', best: '最高', ready: 'ボールを好きな方向へ。上に振るとシュート', missed: 'ミス · もう一度', restart: '再スタート', exit: '戻る', finished: '時間切れ' }
    : language === 'en'
      ? { time: 'TIME', score: 'SCORE', best: 'LOCAL HIGH', ready: 'Grab and flick in any direction; flick up to shoot', missed: 'MISSED · TRY AGAIN', restart: 'RESTART', exit: 'BACK', finished: 'TIME UP' }
      : { time: '时间', score: '得分', best: '本地最高', ready: '抓球后朝任意方向甩动；向上甩可投篮', missed: '未命中 · 再来一次', restart: '重新开始', exit: '返回', finished: '时间到' }

  return (
    <div
      ref={containerRef}
      className="basement-scene basement-scene--licensed"
      data-status={status}
      data-progress={progress}
      data-basketball-active={active === 'basketball' ? 'true' : 'false'}
      data-vinyl-focus={vinyl.focused}
      data-vinyl-selecting={vinyl.selecting}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={event => basketballRef.current?.controls.cancel(event.pointerId)}
      onLostPointerCapture={event => basketballRef.current?.controls.cancel(event.pointerId)}
      onPointerLeave={() => { pointerRef.current = { x: 0, y: 0 } }}
      onKeyDown={event => {
        if (event.key === 'Escape' && vinyl.focused && !event.defaultPrevented) {
          event.preventDefault()
          vinyl.dismissFocus()
          vinyl.bodyTarget.current?.focus({ preventScroll: true })
        }
      }}
    >
      <canvas
        ref={canvasRef} className="basement-scene__canvas"
        tabIndex={active === 'lab' && status === 'ready' ? 0 : undefined}
        onClick={vinyl.focused ? vinyl.dismissFocus : undefined}
        aria-label={active === 'lab' ? '街机：方向键移动，A 或 Enter 确认，B 返回，Escape 关闭' : 'Soyverse 授权改编三维地下空间'}
      />
      {active === 'lab' && status === 'ready' && !machineStarting && (
        <nav className="basement-lab-access" aria-label="街机快捷操作">
          <button type="button" onClick={onArcadeAccountAction}>{arcadeAccountLabel}</button>
          <button type="button" onClick={onMachineStart}>{language === 'en' ? 'Open terminal' : language === 'ja' ? 'ターミナルを開く' : '打开终端'}</button>
          <button type="button" onClick={() => canvasRef.current?.focus({preventScroll:true})}>操作街机</button>
          <button type="button" onClick={() => onSelect('room')}>关闭 LAB</button>
        </nav>
      )}
      <BasementOriginalLoading active={active} loading={status === 'loading'} />
      {vinylAvailable && <BasementVinylControls player={vinyl} language={language} />}

      {active === 'basketball' && status === 'ready' && (
        <section className="basement-basketball-hud" aria-label={basketballLabels.score} aria-live="polite">
          <div className="basement-basketball-hud__timer">
            <span>{basketballLabels.time}</span>
            <strong>0:{basketballHud.timeLeft.toString().padStart(2, '0')}</strong>
          </div>
          <div className="basement-basketball-hud__score">
            <span>{basketballLabels.score}</span>
            <strong>{basketballHud.score.toString().padStart(3, '0')}</strong>
          </div>
          <div className="basement-basketball-hud__best">
            <span>{basketballLabels.best}</span>
            <strong>{basketballHud.highScore.toString().padStart(3, '0')}</strong>
          </div>
          <p>
            {basketballHud.status === 'ready' && basketballLabels.ready}
            {basketballHud.status === 'playing' && `SHOT ${basketballHud.shots.toString().padStart(2, '0')}`}
            {basketballHud.status === 'scored' && `SWISH +${BASKET_POINTS}`}
            {basketballHud.status === 'missed' && basketballLabels.missed}
            {basketballHud.status === 'finished' && basketballLabels.finished}
          </p>
          <button
            type="button"
            onPointerDown={event => event.stopPropagation()}
            onClick={event => {
              event.stopPropagation()
              basketballRef.current?.reset()
            }}
          >
            {basketballLabels.restart}
          </button>
          <button type="button" className="basement-basketball-hud__exit" onClick={() => onSelect('room')}>
            {basketballLabels.exit}
          </button>
        </section>
      )}

      <div className="basement-scene__hotspots" aria-label="地下室可探索区域">
        {ORIGINAL_ROUTES.map(hotspot => (
          <button
            key={hotspot.key}
            ref={element => { hotspotRefs.current[hotspot.key] = element }}
            type="button"
            className="basement-hotspot"
            data-active={active === hotspot.scene ? 'true' : 'false'}
            data-panel-side="right"
            data-hovered={hoveredHotspot === hotspot.key ? 'true' : 'false'}
            data-visible="false"
            onClick={() => onSelect(hotspot.destination)}
            onPointerEnter={() => setHoveredHotspot(hotspot.key)}
            onPointerLeave={() => setHoveredHotspot(current => current === hotspot.key ? null : current)}
            onFocus={() => setHoveredHotspot(hotspot.key)}
            onBlur={() => setHoveredHotspot(current => current === hotspot.key ? null : current)}
            aria-label={hotspot.label}
          >
            <svg
              ref={element => { hotspotSvgRefs.current[hotspot.key] = element }}
              className="basement-hotspot__surface"
              aria-hidden="true"
              preserveAspectRatio="none"
            >
              <path
                ref={element => { hotspotSurfaceRefs.current[hotspot.key] = element }}
                className="basement-hotspot__surface-path"
                fill="rgba(255, 255, 255, 0.001)"
              />
            </svg>
            <span className="basement-hotspot__index" aria-hidden="true">{hotspot.index}</span>
          </button>
        ))}
      </div>

      <p
        className="basement-original-cursor-label"
        data-visible={hoveredRoute ? 'true' : 'false'}
        aria-hidden="true"
      >
        {hoveredRoute ? `[${hoveredRoute.techLabel}]` : ''}
      </p>


      {status !== 'ready' && status !== 'loading' && (
        <div className="basement-scene__fallback" role="status">
          <span>当前浏览器无法启动授权改编的 WebGL2 场景</span>
          <small>你仍然可以使用下面的可读目录浏览全部空间；也可以检查浏览器硬件加速后重新载入。</small>
          <div className="basement-scene__fallback-nav" aria-label="静态空间目录">
            <button type="button" onClick={() => onSelect('services')}>01 / {ROOM_NAMES.services[languageIndex(language)]}</button>
            <button type="button" onClick={() => onSelect('showcase')}>02 / {ROOM_NAMES.showcase[languageIndex(language)]}</button>
            <button type="button" onClick={() => onSelect('lab')}>03 / 实验室</button>
            <button type="button" onClick={() => onSelect('people')}>04 / 人物区</button>
            <button type="button" onClick={() => onSelect('basketball')}>05 / 篮球挑战</button>
            <button type="button" onClick={() => onSelect('blog')}>06 / 博客区</button>
          </div>
        </div>
      )}
    </div>
  )
}
