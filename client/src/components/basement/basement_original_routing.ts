import * as THREE from 'three'

// Verbatim public routing shader from basement.studio's Three.js r180 scene.
const ROUTING_VERTEX_SHADER = `
varying vec2 vUv;
varying vec4 vPos;

void main() {
  vUv = uv;
  vPos = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  gl_Position = vPos;
}
`

const ROUTING_FRAGMENT_SHADER = `
varying vec2 vUv;
varying vec4 vPos;
uniform vec2 resolution;
uniform float opacity;
uniform float borderPadding;

void main() {
  float borderThickness = 1.3 + borderPadding;

  vec2 dwdx = dFdx(vUv);
  vec2 dwdy = dFdy(vUv);
  float pixelWidth = sqrt(dwdx.x * dwdx.x + dwdy.x * dwdy.x);
  float pixelHeight = sqrt(dwdx.y * dwdx.y + dwdy.y * dwdy.y);

  vec2 uvBorderSize = vec2(
    borderThickness * pixelWidth,
    borderThickness * pixelHeight
  );

  vec2 uvBorderPadding = vec2(
    borderPadding * pixelWidth,
    borderPadding * pixelHeight
  );

  vec2 distFromEdge = min(vUv, 1.0 - vUv);

  bool isPadding =
    distFromEdge.x < uvBorderPadding.x || distFromEdge.y < uvBorderPadding.y;

  bool isBorder =
    distFromEdge.x < uvBorderSize.x || distFromEdge.y < uvBorderSize.y;

  vec2 vCoords = vPos.xy;
  vCoords /= vPos.w;
  vCoords = vCoords * 0.5 + 0.5;

  float aspectRatio = resolution.x / resolution.y;
  vCoords.x *= aspectRatio;

  float lineSpacing = 0.006;
  float lineThickness = 0.2;
  float lineOpacity = 0.15;

  float diagonal = (vCoords.x - vCoords.y) / (lineSpacing * sqrt(2.0));
  float center = 0.5;
  float halfWidth = lineThickness * 0.5;
  float pattern =
    smoothstep(center - halfWidth, center, fract(diagonal)) -
    smoothstep(center, center + halfWidth, fract(diagonal));
  float line = pattern;

  if (isPadding) {
    discard;
  }

  if (isBorder) {
    gl_FragColor = vec4(1.0, 1.0, 1.0, 0.2 * opacity);
  } else {
    gl_FragColor = vec4(vec3(1.0), line * lineOpacity * opacity);
  }
}
`

const POINT_VERTEX_SHADER = `
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = 8.0;
  gl_Position = projectionMatrix * mvPosition;
}
`

const POINT_FRAGMENT_SHADER = `
void main() {
  vec2 coord = gl_PointCoord * 2.0 - 1.0;
  float thickness = 0.25;

  if (abs(coord.x) < thickness || abs(coord.y) < thickness) {
    gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
  } else {
    discard;
  }
}
`

export type OriginalRoutingOverlay = {
  group: THREE.Group
  update: (time: number, selected: boolean, width: number, height: number, reducedMotion: boolean) => void
  dispose: () => void
}

function circOut(value: number) {
  return Math.sqrt(1 - Math.pow(value - 1, 2))
}

export function createOriginalRoutingOverlay(source: THREE.Mesh, showPoints = true): OriginalRoutingOverlay {
  const routingMaterial = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    transparent: true,
    vertexShader: ROUTING_VERTEX_SHADER,
    fragmentShader: ROUTING_FRAGMENT_SHADER,
    uniforms: {
      resolution: { value: new THREE.Vector2(1, 1) },
      opacity: { value: 0 },
      borderPadding: { value: 10 }
    }
  })

  const routeSurface = new THREE.Mesh(source.geometry, routingMaterial)
  routeSurface.renderOrder = 1
  routeSurface.frustumCulled = false

  const pointGeometry = new THREE.BufferGeometry()
  pointGeometry.setAttribute('position', source.geometry.getAttribute('position').clone())
  const pointMaterial = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: POINT_VERTEX_SHADER,
    fragmentShader: POINT_FRAGMENT_SHADER
  })
  const corners = new THREE.Points(pointGeometry, pointMaterial)
  corners.visible = false
  corners.renderOrder = 2
  corners.frustumCulled = false

  const group = new THREE.Group()
  group.name = `SOYVERSE_ORIGINAL_ROUTE_${source.name}`
  group.matrixAutoUpdate = false
  group.matrix.copy(source.matrixWorld)
  group.add(routeSurface, corners)

  let amount = 0
  let target = 0
  let from = 0
  let startedAt = 0

  return {
    group,
    update(time, selected, width, height, reducedMotion) {
      const nextTarget = selected ? 1 : 0
      if (nextTarget !== target) {
        target = nextTarget
        from = amount
        startedAt = time
      }

      if (reducedMotion) {
        amount = target
      } else {
        const progress = THREE.MathUtils.clamp((time - startedAt) / 160, 0, 1)
        amount = THREE.MathUtils.lerp(from, target, circOut(progress))
      }

      routingMaterial.uniforms.resolution.value.set(width, height)
      routingMaterial.uniforms.opacity.value = amount
      routingMaterial.uniforms.borderPadding.value = THREE.MathUtils.lerp(10, 0, amount)
      corners.visible = selected && showPoints
      group.visible = amount > 0.001 || selected
    },
    dispose() {
      pointGeometry.dispose()
      pointMaterial.dispose()
      routingMaterial.dispose()
      group.removeFromParent()
    }
  }
}
