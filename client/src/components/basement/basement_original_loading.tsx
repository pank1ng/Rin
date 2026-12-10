import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { SOYVERSE_NAME } from './basement_brand_wordmark'
import { replaceLoadingWordmark } from './basement_loading_wordmark'
import {
  ORIGINAL_LOADING_FLOW_FRAGMENT,
  ORIGINAL_LOADING_FLOW_VERTEX,
  ORIGINAL_LOADING_SOLID_FRAGMENT,
  ORIGINAL_LOADING_SOLID_VERTEX
} from './basement_original_loading_shader'
import { ORIGINAL_SCENES, type BasementRoomId } from './basement_original_scenes'

type BasementOriginalLoadingProps = {
  active: BasementRoomId
  loading: boolean
  onComplete?: () => void
}

const MODEL_URL = '/basement/assets/officeWireframe-d770f1ee.glb'

const circInOut = (value: number) => value < 0.5
  ? (1 - Math.sqrt(1 - Math.pow(2 * value, 2))) * 0.5
  : (Math.sqrt(1 - Math.pow(-2 * value + 2, 2)) + 1) * 0.5

function createFlowTarget(size: number, type: THREE.TextureDataType) {
  return new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RGBAFormat,
    type,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false
  })
}

export function BasementOriginalLoading({ active, loading, onComplete }: BasementOriginalLoadingProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const activeRef = useRef(active)
  const loadingRef = useRef(loading)
  const onCompleteRef = useRef(onComplete)
  const [phase, setPhase] = useState<'loading' | 'exiting' | 'hidden'>('loading')

  useEffect(() => { activeRef.current = active }, [active])
  useEffect(() => { loadingRef.current = loading }, [loading])
  useEffect(() => { onCompleteRef.current = onComplete }, [onComplete])
  useEffect(() => { if (phase === 'hidden') onCompleteRef.current?.() }, [phase])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch {
      canvas.dataset.loaderAsset = 'unavailable'
      const dismiss = () => {
        if (!loadingRef.current) setPhase('hidden')
      }
      const interval = window.setInterval(dismiss, 100)
      dismiss()
      return () => window.clearInterval(interval)
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    const target = new THREE.Vector3()
    const clock = new THREE.Clock()
    const pointer = new THREE.Vector2(10, 10)
    const smoothPointer = new THREE.Vector2(10, 10)
    const previousPointer = new THREE.Vector2(10, 10)
    const raycaster = new THREE.Raycaster()
    let pointerDepth = 0
    let pointerMoving = 0
    let frame = 0
    let disposed = false
    let animationFrame = 0
    let exitStartedAt: number | null = null
    let readyAt: number | null = null
    let modelLoadedAt: number | null = null
    let modelFailed = false
    let effectMesh: THREE.Mesh | null = null
    let roomLines: THREE.LineSegments | null = null
    let loadedRoot: THREE.Object3D | null = null
    const originalMaterials: THREE.Material[] = []

    const flowType = renderer.extensions.has('EXT_color_buffer_float')
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType
    const flowSize = window.innerWidth < 720 ? 512 : 1024
    let flowRead = createFlowTarget(flowSize, flowType)
    let flowWrite = createFlowTarget(flowSize, flowType)

    const flowMaterial = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        uFrame: { value: 0 },
        uFeedbackTexture: { value: flowRead.texture },
        uMousePosition: { value: new THREE.Vector2(10, 10) },
        uMouseMoving: { value: 0 },
        uMouseDepth: { value: 0 }
      },
      vertexShader: ORIGINAL_LOADING_FLOW_VERTEX,
      fragmentShader: ORIGINAL_LOADING_FLOW_FRAGMENT,
      depthTest: false,
      depthWrite: false
    })
    const flowScene = new THREE.Scene()
    const flowCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
    flowCamera.position.z = 1
    const flowQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flowMaterial)
    flowScene.add(flowQuad)

    const solidMaterial = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uScreenReveal: { value: 0 },
        uFlowTexture: { value: flowRead.texture },
        uScreenSize: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.1 },
        uFar: { value: 100 }
      },
      vertexShader: ORIGINAL_LOADING_SOLID_VERTEX,
      fragmentShader: ORIGINAL_LOADING_SOLID_FRAGMENT,
      side: THREE.DoubleSide
    })
    const lineMaterial = new THREE.LineBasicMaterial({ color: new THREE.Color(), toneMapped: false })

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const width = Math.max(1, Math.round(bounds.width))
      const height = Math.max(1, Math.round(bounds.height))
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      solidMaterial.uniforms.uScreenSize.value.set(width, height)
    }
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    resize()

    const updatePointer = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1
      )
    }
    canvas.addEventListener('pointermove', updatePointer, { passive: true })

    const dracoLoader = new DRACOLoader()
    dracoLoader.setDecoderPath('/basement/decoders/draco/')
    dracoLoader.setDecoderConfig({ type: 'wasm' })
    const gltfLoader = new GLTFLoader().setDRACOLoader(dracoLoader)
    void gltfLoader.loadAsync(MODEL_URL).then(gltf => {
      if (disposed) {
        gltf.scene.traverse(object => {
          if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points)) return
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach(material => material.dispose())
        })
        return
      }
      loadedRoot = gltf.scene
      const solidMeshes: THREE.Mesh[] = []
      gltf.scene.traverse(object => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points)) return
        originalMaterials.push(...(Array.isArray(object.material) ? object.material : [object.material]))
        if (object instanceof THREE.Mesh && object.name.startsWith('SM_Solid')) solidMeshes.push(object)
        else if (object instanceof THREE.LineSegments && object.name.startsWith('SM_Line')) roomLines = object
        else object.visible = false
      })
      solidMeshes.sort((left, right) => left.name.localeCompare(right.name))
      effectMesh = solidMeshes.find(mesh => mesh.name === 'SM_Solid_1') ?? solidMeshes.at(-1) ?? null
      solidMeshes.forEach(mesh => {
        mesh.material = solidMaterial
        mesh.frustumCulled = false
      })
      scene.add(gltf.scene)
      const line = roomLines as THREE.LineSegments | null
      if (line) {
        const wordmark = replaceLoadingWordmark(line)
        line.material = lineMaterial
        line.renderOrder = 2
        if (wordmark) {
          line.add(new THREE.LineSegments(wordmark.mark, lineMaterial))
          canvas.dataset.loaderBrand = SOYVERSE_NAME
          canvas.dataset.loaderReplacedSegments = String(wordmark.removed)
        }
      }
      canvas.dataset.loaderMeshes = solidMeshes.map(mesh => mesh.name).join(',')
      canvas.dataset.loaderAsset = 'officeWireframe-d770f1ee'
      modelLoadedAt = clock.elapsedTime
    }).catch(error => {
      if (disposed) return
      modelFailed = true
      console.error('Soyverse original loading wireframe failed to load:', error)
      canvas.dataset.loaderAsset = 'error'
    })

    const renderFlow = (delta: number) => {
      smoothPointer.lerp(pointer, Math.min(10 * delta, 1))
      pointerMoving = smoothPointer.distanceTo(previousPointer) > 0.001 ? 1 : 0
      previousPointer.copy(smoothPointer)
      if (effectMesh) {
        raycaster.setFromCamera(pointer, camera)
        const hit = raycaster.intersectObject(effectMesh, false)[0]
        if (hit) pointerDepth = hit.distance
      }
      flowMaterial.uniforms.uFeedbackTexture.value = flowRead.texture
      flowMaterial.uniforms.uFrame.value = frame
      flowMaterial.uniforms.uMousePosition.value.copy(smoothPointer)
      flowMaterial.uniforms.uMouseMoving.value = pointerMoving
      flowMaterial.uniforms.uMouseDepth.value = pointerDepth
      renderer.setRenderTarget(flowWrite)
      renderer.render(flowScene, flowCamera)
      renderer.setRenderTarget(null)
      ;[flowRead, flowWrite] = [flowWrite, flowRead]
      solidMaterial.uniforms.uFlowTexture.value = flowRead.texture
    }

    const animate = () => {
      if (disposed) return
      animationFrame = window.requestAnimationFrame(animate)
      const delta = Math.min(clock.getDelta(), 0.05)
      const elapsed = clock.elapsedTime
      const revealTime = modelLoadedAt === null ? 0 : elapsed - modelLoadedAt
      frame += 1

      const cameraState = ORIGINAL_SCENES[activeRef.current]
      camera.position.fromArray(cameraState.position)
      target.fromArray(cameraState.target)
      camera.lookAt(target)
      camera.fov = cameraState.fov
      camera.updateProjectionMatrix()

      solidMaterial.uniforms.uTime.value = reducedMotion.matches ? 0 : elapsed
      solidMaterial.uniforms.uNear.value = camera.near
      solidMaterial.uniforms.uFar.value = camera.far
      solidMaterial.uniforms.uReveal.value = reducedMotion.matches
        ? 1
        : circInOut(THREE.MathUtils.clamp(revealTime - 0.2, 0, 1))

      if (!loadingRef.current) {
        readyAt ??= elapsed
        const visibleLongEnough = modelLoadedAt !== null && (reducedMotion.matches || revealTime >= .68)
        if (exitStartedAt === null && (visibleLongEnough || modelFailed || elapsed - readyAt >= 1.5)) {
          exitStartedAt = elapsed
          setPhase('exiting')
        }
      }
      const exitProgress = exitStartedAt === null
        ? 0
        : THREE.MathUtils.clamp((elapsed - exitStartedAt) / (reducedMotion.matches ? 0.18 : 1), 0, 1)
      solidMaterial.uniforms.uScreenReveal.value = exitProgress
      if (roomLines) {
        const beginning = revealTime < .5
        // The original flashes only the low-luminance room outline near
        // entry/exit. Do not apply that pulse to the whole viewport.
        roomLines.visible = reducedMotion.matches
          ? exitProgress === 0
          : exitProgress > 0
            ? exitProgress < .3 && Math.sin(50 * elapsed) > 0
            : !beginning || Math.sin(50 * revealTime) > 0
        // Match the observed source wire peak (roughly #e2e2e2 in sRGB).
        lineMaterial.color.setScalar(!reducedMotion.matches && (beginning || exitProgress > 0) ? .1 : .76)
      }
      if (exitProgress >= 1) {
        disposeLoader(true)
        setPhase('hidden')
        return
      }

      if (!reducedMotion.matches) renderFlow(delta)
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)
    }
    const disposeLoader = (releaseContext = false) => {
      if (disposed) return
      disposed = true
      window.cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      canvas.removeEventListener('pointermove', updatePointer)
      loadedRoot?.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) object.geometry.dispose()
      })
      originalMaterials.forEach(material => material.dispose())
      solidMaterial.dispose()
      flowMaterial.dispose()
      lineMaterial.dispose()
      flowQuad.geometry.dispose()
      flowRead.dispose()
      flowWrite.dispose()
      dracoLoader.dispose()
      renderer.dispose()
      // StrictMode replays effects on the same live canvas. Lose the isolated
      // loader context only after completion/removal, not during that replay.
      if (releaseContext || !canvas.isConnected) renderer.forceContextLoss()
    }
    animate()
    return () => disposeLoader()
  }, [])

  if (phase === 'hidden') return null

  return (
    <div className="basement-original-loading" data-phase={phase} data-room={active} aria-hidden="true">
      <canvas ref={canvasRef} className="basement-original-loading__canvas" />
    </div>
  )
}
