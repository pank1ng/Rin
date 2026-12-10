import { useEffect, useRef, useState } from 'react'
import TechText from '../reactbits/TechText'

export type BasementRoomId = 'room' | 'archive' | 'atlas' | 'workshop'
export type BasementVisualMode = 'room' | 'signal'

type Vec3 = [number, number, number]

type CameraPreset = {
  position: Vec3
  target: Vec3
  fov: number
  parallax: number
}

type SceneObject = {
  center: Vec3
  size: Vec3
  color: Vec3
  emissive?: Vec3
  rotationY?: number
  pattern?: 0 | 1 | 2
  opacity?: number
}

type HotspotDefinition = {
  id: Exclude<BasementRoomId, 'room'>
  label: string
  techLabel: string
  index: string
  bounds: [Vec3, Vec3]
}

type BasementSceneProps = {
  active: BasementRoomId
  mode: BasementVisualMode
  onSelect: (room: BasementRoomId) => void
}

const CAMERA_PRESETS: Record<BasementRoomId, CameraPreset> = {
  room: {
    position: [5.8, 3.55, 14.8],
    target: [-0.45, 4.15, -4.8],
    fov: 54,
    parallax: 0.34
  },
  archive: {
    position: [-16, 3.35, 6.2],
    target: [-16, 2.85, -5.1],
    fov: 45,
    parallax: 0.12
  },
  atlas: {
    position: [0, 12.15, 6.1],
    target: [0, 11.9, -5.7],
    fov: 45,
    parallax: 0.1
  },
  workshop: {
    position: [16, 3.45, 6.25],
    target: [16, 2.55, -4.8],
    fov: 44,
    parallax: 0.12
  }
}

const HOTSPOTS: HotspotDefinition[] = [
  {
    id: 'archive',
    label: '进入荣誉收藏室',
    techLabel: 'ENTER ARCHIVE',
    index: '01',
    bounds: [[-6.45, 0.35, -8.25], [-3.45, 5.15, -7.8]]
  },
  {
    id: 'atlas',
    label: '沿楼梯前往二楼照片墙',
    techLabel: 'UP TO ATLAS',
    index: '02',
    bounds: [[-4, 4.2, -5.6], [-0.5, 8.45, -2.2]]
  },
  {
    id: 'workshop',
    label: '进入独立创作室',
    techLabel: 'ENTER WORKSHOP',
    index: '03',
    bounds: [[3.45, 0.35, -8.25], [6.45, 5.15, -7.8]]
  }
]

const LIGHT_PRESETS: Record<BasementRoomId, { positions: number[]; colors: number[] }> = {
  room: {
    positions: [-4.3, 7.4, -3.8, 4.3, 7.4, -3.8, 0, 5.2, 5.5],
    colors: [2.7, 1.62, 0.78, 2.25, 1.42, 0.78, 0.82, 0.62, 0.42]
  },
  archive: {
    positions: [-19.2, 6.4, -4.2, -12.8, 6.4, -4.2, -16, 4.6, 4.6],
    colors: [2.5, 1.55, 0.82, 2.15, 1.38, 0.78, 0.8, 0.58, 0.4]
  },
  atlas: {
    positions: [-4.4, 14.8, -4.1, 4.4, 14.8, -4.1, 0, 12.8, 4.5],
    colors: [2.45, 1.58, 0.88, 2.15, 1.45, 0.86, 0.88, 0.66, 0.45]
  },
  workshop: {
    positions: [12.8, 6.5, -4.2, 19.2, 6.5, -4.2, 16, 4.5, 4.8],
    colors: [2.6, 1.5, 0.72, 2.25, 1.4, 0.74, 0.86, 0.6, 0.38]
  }
}

const VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uProjection;
uniform mat4 uView;
uniform mat4 uModel;

out vec3 vWorldPosition;
out vec3 vNormal;

void main() {
  vec4 worldPosition = uModel * vec4(aPosition, 1.0);
  vWorldPosition = worldPosition.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  gl_Position = uProjection * uView * worldPosition;
}
`

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vWorldPosition;
in vec3 vNormal;

uniform vec3 uBaseColor;
uniform vec3 uEmissive;
uniform vec3 uCameraPosition;
uniform vec3 uLightPosition[3];
uniform vec3 uLightColor[3];
uniform float uPattern;
uniform float uOpacity;

out vec4 outColor;

float hash(vec2 value) {
  return fract(sin(dot(value, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec3 normal = normalize(vNormal);
  vec3 viewDirection = normalize(uCameraPosition - vWorldPosition);
  vec3 material = uBaseColor;

  if (uPattern > 0.5 && uPattern < 1.5) {
    float grain = sin(vWorldPosition.x * 9.0 + sin(vWorldPosition.z * 3.0) * 1.8);
    material *= 0.96 + grain * 0.035;
  } else if (uPattern >= 1.5) {
    float concrete = hash(floor(vWorldPosition.xz * 18.0));
    material *= 0.94 + concrete * 0.075;
  }

  vec3 light = vec3(0.12, 0.105, 0.085);
  for (int index = 0; index < 3; index++) {
    vec3 toLight = uLightPosition[index] - vWorldPosition;
    float distanceToLight = length(toLight);
    vec3 lightDirection = toLight / max(distanceToLight, 0.001);
    float diffuse = max(dot(normal, lightDirection), 0.0);
    float attenuation = 1.0 / (1.0 + 0.06 * distanceToLight + 0.018 * distanceToLight * distanceToLight);
    light += uLightColor[index] * diffuse * attenuation;
  }

  float rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0) * 0.12;
  vec3 color = material * light + uEmissive + rim * vec3(0.22, 0.26, 0.25);
  float fog = smoothstep(12.0, 27.0, distance(vWorldPosition, uCameraPosition));
  color = mix(color, vec3(0.052, 0.037, 0.025), fog * 0.72);
  color = pow(color, vec3(0.86));
  outColor = vec4(color, uOpacity);
}
`

const POST_VERTEX_SHADER = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  vec2 position = vec2(
    gl_VertexID == 1 ? 3.0 : -1.0,
    gl_VertexID == 2 ? 3.0 : -1.0
  );
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const POST_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uScene;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSignalMode;

out vec4 outColor;

float random(vec2 point) {
  return fract(sin(dot(point, vec2(12.9898, 78.233))) * 43758.5453);
}

float luminance(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 uv = vUv;
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  float scan = sin((uv.y * uResolution.y + uTime * 32.0) * 0.48) * 0.5 + 0.5;
  float glitchBand = step(0.986, random(vec2(floor(uv.y * 46.0), floor(uTime * 4.0))));
  float signalShift = (glitchBand * (random(vec2(uTime, uv.y)) - 0.5) * 7.0 * texel.x) * uSignalMode;

  vec3 sceneColor = texture(uScene, uv + vec2(signalShift, 0.0)).rgb;
  vec3 bloom = vec3(0.0);
  vec2 offsets[8] = vec2[](
    vec2(2.0, 0.0), vec2(-2.0, 0.0), vec2(0.0, 2.0), vec2(0.0, -2.0),
    vec2(3.0, 3.0), vec2(-3.0, 3.0), vec2(3.0, -3.0), vec2(-3.0, -3.0)
  );
  for (int index = 0; index < 8; index++) {
    vec3 sampleColor = texture(uScene, uv + offsets[index] * texel).rgb;
    float threshold = smoothstep(0.38, 0.95, luminance(sampleColor));
    bloom += sampleColor * threshold;
  }
  bloom /= 8.0;

  vec3 color = sceneColor + bloom * mix(0.23, 0.38, uSignalMode);
  color *= mix(1.08, 1.16, uSignalMode);
  color = (color - 0.5) * mix(1.08, 1.18, uSignalMode) + 0.5;
  color = max(color, vec3(0.0));
  color = pow(color, vec3(mix(0.91, 0.84, uSignalMode)));

  float gray = luminance(color);
  vec3 signalTint = vec3(gray * 1.12, gray * 0.88, gray * 0.62);
  color = mix(color, signalTint, uSignalMode * 0.3);
  color *= 1.0 - scan * 0.045 * uSignalMode;

  vec2 centered = uv - 0.5;
  float vignette = smoothstep(0.34, 0.78, dot(centered, centered));
  color *= 1.0 - vignette * mix(0.68, 0.78, uSignalMode);

  float grain = random(uv * uResolution + fract(uTime) * 97.0) - 0.5;
  color += grain * mix(0.026, 0.052, uSignalMode);
  outColor = vec4(color, 1.0);
}
`

const DUST_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 aPosition;
uniform mat4 uProjection;
uniform mat4 uView;
uniform float uTime;

out float vAlpha;

void main() {
  vec3 position = aPosition;
  position.y = mod(position.y + uTime * (0.025 + fract(position.x * 4.31) * 0.035), 16.2) + 0.2;
  position.x += sin(uTime * 0.19 + position.z * 1.7) * 0.08;
  vec4 viewPosition = uView * vec4(position, 1.0);
  gl_Position = uProjection * viewPosition;
  gl_PointSize = clamp(10.0 / max(-viewPosition.z, 1.0), 1.0, 3.2);
  vAlpha = 1.0 - smoothstep(2.0, 23.0, -viewPosition.z);
}
`

const DUST_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in float vAlpha;
uniform float uSignalMode;
out vec4 outColor;

void main() {
  float distanceToCenter = length(gl_PointCoord - 0.5);
  float alpha = smoothstep(0.5, 0.08, distanceToCenter) * vAlpha;
  vec3 color = mix(vec3(1.0, 0.76, 0.46), vec3(1.0, 0.58, 0.24), uSignalMode);
  outColor = vec4(color, alpha * mix(0.22, 0.34, uSignalMode));
}
`

function addFace(
  vertices: number[],
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  normal: Vec3
) {
  for (const point of [a, b, c, a, c, d]) {
    vertices.push(...point, ...normal)
  }
}

function createCubeVertices() {
  const vertices: number[] = []
  addFace(vertices, [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1])
  addFace(vertices, [0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1])
  addFace(vertices, [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [0, 1, 0])
  addFace(vertices, [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5], [0, -1, 0])
  addFace(vertices, [0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [1, 0, 0])
  addFace(vertices, [-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-1, 0, 0])
  return new Float32Array(vertices)
}

function createMultiRoomObjects(): SceneObject[] {
  const wall: Vec3 = [0.27, 0.235, 0.19]
  const dark: Vec3 = [0.095, 0.075, 0.055]
  const walnut: Vec3 = [0.34, 0.18, 0.085]
  const oak: Vec3 = [0.48, 0.31, 0.16]
  const linen: Vec3 = [0.64, 0.57, 0.46]
  const metal: Vec3 = [0.22, 0.205, 0.18]
  const ink: Vec3 = [0.035, 0.03, 0.025]
  const amber: Vec3 = [0.78, 0.34, 0.075]
  const objects: SceneObject[] = []
  const add = (
    center: Vec3,
    size: Vec3,
    color: Vec3,
    extra: Omit<Partial<SceneObject>, 'center' | 'size' | 'color'> = {}
  ) => objects.push({ center, size, color, ...extra })

  const shell = (x: number, floor: number, width = 14, depth = 19, height = 8) => {
    add([x, floor - 0.25, 0], [width, 0.5, depth], [0.23, 0.205, 0.17], { pattern: 1 })
    add([x, floor + height / 2, -depth / 2], [width, height, 0.3], wall, { pattern: 1 })
    add([x - width / 2, floor + height / 2, 0], [0.3, height, depth], dark, { pattern: 1 })
    add([x + width / 2, floor + height / 2, 0], [0.3, height, depth], dark, { pattern: 1 })
    for (const beamZ of [-7.1, -3.6, -0.1, 3.4, 6.9]) {
      add([x, floor + height - 0.18, beamZ], [width, 0.24, 0.22], ink)
    }
    for (const lampX of [-0.36, 0.36]) {
      add([x + lampX * width, floor + height - 0.72, -3.8], [3, 0.1, 0.18], [0.86, 0.57, 0.28], {
        emissive: [0.3, 0.15, 0.045]
      })
    }
  }

  const picture = (x: number, y: number, z: number, width: number, height: number, image: Vec3) => {
    add([x, y, z], [width + 0.22, height + 0.22, 0.1], ink)
    add([x, y, z + 0.1], [width, height, 0.06], image)
  }

  // 入口层只承担分流：两扇门通往左右房间，木楼梯通往二楼。
  shell(0, 0, 16, 20, 9)
  for (const doorX of [-5.05, 5.05]) {
    add([doorX, 2.65, -9.68], [3.35, 5.3, 0.38], dark)
    add([doorX, 2.65, -9.42], [2.72, 4.72, 0.12], walnut, { pattern: 1 })
    add([doorX, 5.31, -9.18], [3.58, 0.16, 0.34], oak)
    add([doorX < 0 ? doorX + 1.72 : doorX - 1.72, 2.65, -9.18], [0.16, 5.48, 0.34], oak)
    add([doorX + (doorX < 0 ? 0.92 : -0.92), 2.65, -9.05], [0.1, 0.1, 0.1], amber, {
      emissive: [0.2, 0.075, 0.01]
    })
  }
  add([0, 0.035, 2], [7.4, 0.045, 5.2], [0.37, 0.22, 0.12], { pattern: 1 })
  add([-6.55, 1, 3.4], [2.2, 0.55, 0.72], walnut, { pattern: 1 })
  add([-6.55, 1.55, 3.62], [2.2, 0.72, 0.25], linen)
  add([6.55, 0.68, 3.6], [0.78, 1.36, 0.78], [0.19, 0.24, 0.14])
  add([6.55, 1.58, 3.6], [1.35, 0.54, 1.35], [0.31, 0.39, 0.2])
  for (let step = 0; step < 12; step += 1) {
    add([-2.25, 0.27 + step * 0.48, 1.3 - step * 0.68], [3.45, 0.38, 0.78], step % 2 ? [0.26, 0.15, 0.085] : [0.3, 0.18, 0.1], { pattern: 1 })
  }
  for (const side of [-1, 1]) {
    for (let post = 0; post < 6; post += 1) {
      add([-1.6 + side * 2, 1.15 + post * 0.93, 0.9 - post * 1.34], [0.08, 1.75, 0.08], metal)
    }
  }
  // 入口层中部的信息装置与右侧灯箱形成次级视觉中心，避免只靠门洞分割画面。
  add([0.95, 3.15, -9.05], [1.65, 4.35, 0.22], ink)
  add([0.95, 3.28, -8.9], [1.25, 1.75, 0.08], [0.12, 0.16, 0.13], {
    emissive: [0.04, 0.045, 0.025]
  })
  for (const lineY of [2.55, 3.05, 3.55, 4.05]) {
    add([0.95, lineY, -8.82], [0.82 - (lineY - 2.55) * 0.16, 0.035, 0.025], amber, {
      emissive: [0.14, 0.045, 0.006]
    })
  }
  add([5.95, 3.25, -2.2], [1.85, 4.8, 0.28], dark, { rotationY: -0.22 })
  add([5.91, 3.42, -2.02], [1.48, 2.55, 0.08], [0.13, 0.17, 0.14], {
    rotationY: -0.22,
    emissive: [0.035, 0.045, 0.024]
  })

  // 左侧独立荣誉收藏室。
  shell(-16, 0)
  add([-16, 0.04, 0.5], [9.5, 0.05, 7.8], [0.32, 0.19, 0.105], { pattern: 1 })
  add([-16, 5.95, -9.22], [10.6, 0.08, 0.14], amber, { emissive: [0.28, 0.1, 0.018] })
  for (const cabinetX of [-20.4, -18.2, -16, -13.8, -11.6]) {
    add([cabinetX, 3.1, -9.18], [1.78, 5.7, 0.48], walnut, { pattern: 1 })
    add([cabinetX, 3.18, -8.86], [1.38, 5.18, 0.08], [0.19, 0.14, 0.09])
    for (const shelfY of [1.45, 3.1, 4.75]) {
      add([cabinetX, shelfY, -8.72], [1.18, 0.07, 0.36], oak)
      add([cabinetX, shelfY + 0.35, -8.58], [0.18, 0.62, 0.18], [0.72, 0.47, 0.16], {
        emissive: [0.075, 0.035, 0.008]
      })
    }
  }
  for (const frameX of [-19.2, -16, -12.8]) picture(frameX, 3.45, -8.5, 1.12, 1.46, [0.72, 0.65, 0.51])
  add([-16, 0.68, 1.2], [3.8, 0.38, 1.35], walnut, { pattern: 1 })
  add([-16, 1.1, 1.2], [2.6, 0.32, 0.9], linen)

  // 右侧独立创作室。
  shell(16, 0)
  add([16, 0.035, 0.2], [9.4, 0.045, 7.4], [0.29, 0.18, 0.1], { pattern: 1 })
  add([16, 1.5, -4.8], [7.4, 0.3, 2.4], walnut, { pattern: 1 })
  for (const legX of [13.2, 18.8]) {
    for (const legZ of [-5.45, -4.15]) add([legX, 0.7, legZ], [0.24, 1.45, 0.24], metal)
  }
  for (const [screenX, screenWidth, screenColor] of [
    [14.55, 2.3, [0.12, 0.19, 0.15] as Vec3],
    [17.35, 2.1, [0.18, 0.125, 0.08] as Vec3]
  ] as const) {
    add([screenX, 2.52, -5.4], [screenWidth, 1.42, 0.16], ink)
    add([screenX, 2.52, -5.29], [screenWidth - 0.3, 1.12, 0.06], screenColor, { emissive: [0.055, 0.035, 0.018] })
  }
  add([16, 1.72, -3.75], [2.25, 0.08, 0.68], [0.08, 0.068, 0.055])
  for (const shelfX of [12.8, 14.4, 16, 17.6, 19.2]) {
    for (const shelfY of [4.2, 5.25, 6.3]) add([shelfX, shelfY, -9.08], [1.22, 0.12, 0.5], shelfY === 5.25 ? oak : metal)
  }
  add([20.7, 1.3, 1.9], [1.4, 2.6, 1.6], [0.12, 0.105, 0.085])
  add([20.7, 1.75, 1.05], [0.7, 0.12, 0.05], amber, { emissive: [0.2, 0.065, 0.008] })
  add([11.8, 0.9, 2.8], [2.65, 0.55, 1.3], linen)
  add([11.8, 1.55, 3.25], [2.65, 0.9, 0.42], [0.48, 0.39, 0.3])

  // 二楼旅行照片廊，楼梯与入口层保持真实高差。
  shell(0, 9, 16, 20, 8)
  add([0, 9.03, 0.35], [10.8, 0.05, 8], [0.35, 0.225, 0.13], { pattern: 1 })
  add([0, 9.75, 5.4], [9.5, 1.5, 0.18], walnut, { pattern: 1 })
  const photos: Array<[number, number, number, number, Vec3]> = [
    [-5.3, 13.8, 1.5, 1.8, [0.54, 0.4, 0.24]],
    [-3.2, 12.8, 1.8, 1.35, [0.32, 0.42, 0.39]],
    [-0.9, 14.1, 1.55, 2, [0.5, 0.31, 0.25]],
    [1.25, 12.9, 1.75, 1.35, [0.4, 0.36, 0.24]],
    [3.55, 14, 1.65, 1.9, [0.31, 0.39, 0.48]],
    [5.5, 12.8, 1.35, 1.55, [0.58, 0.47, 0.32]],
    [-4.8, 11.4, 2, 1.2, [0.38, 0.28, 0.22]],
    [4.7, 11.45, 2.15, 1.25, [0.46, 0.48, 0.36]]
  ]
  photos.forEach(([x, y, width, height, color]) => picture(x, y, -9.18, width, height, color))
  for (const lampX of [-5.9, -3.9, -1.9, 0.1, 2.1, 4.1, 6.1]) {
    add([lampX, 16.1, -8.9], [1.5, 0.07, 0.15], [0.88, 0.58, 0.3], { emissive: [0.2, 0.085, 0.02] })
  }
  add([-5.8, 10.15, 1.9], [2.4, 0.5, 1.15], linen)
  add([5.8, 10.15, 1.9], [2.4, 0.5, 1.15], linen)
  add([0, 9.08, -4.2], [5.4, 0.04, 3.2], [0.46, 0.29, 0.16], { pattern: 1 })

  // 柔和暖光层，只作氛围。
  for (const [x, y] of [[0, 5], [-16, 4], [16, 4], [0, 13.3]] as const) {
    add([x, y, -4.5], [x === 0 ? 7 : 6, 5.8, 0.52], [0.92, 0.6, 0.3], {
      emissive: [0.28, 0.11, 0.025],
      opacity: 0.022
    })
  }
  return objects
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('无法创建 WebGL shader。')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? '未知 shader 编译错误'
    gl.deleteShader(shader)
    throw new Error(message)
  }
  return shader
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource = VERTEX_SHADER,
  fragmentSource = FRAGMENT_SHADER
) {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource)
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  if (!program) throw new Error('无法创建 WebGL program。')
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  gl.deleteShader(vertexShader)
  gl.deleteShader(fragmentShader)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) ?? '未知 program 链接错误'
    gl.deleteProgram(program)
    throw new Error(message)
  }
  return program
}

function createDustVertices(count = 260) {
  let seed = 0x51f15e
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0xffffffff
  }
  const vertices = new Float32Array(count * 3)
  for (let index = 0; index < count; index += 1) {
    vertices[index * 3] = (random() - 0.5) * 44
    vertices[index * 3 + 1] = random() * 16.2
    vertices[index * 3 + 2] = random() * 18.2 - 8.8
  }
  return vertices
}

function perspective(fovDegrees: number, aspect: number, near: number, far: number) {
  const f = 1 / Math.tan((fovDegrees * Math.PI) / 360)
  const rangeInverse = 1 / (near - far)
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (near + far) * rangeInverse, -1,
    0, 0, near * far * rangeInverse * 2, 0
  ])
}

function normalize(vector: Vec3): Vec3 {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1
  return [vector[0] / length, vector[1] / length, vector[2] / length]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ]
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function lookAt(position: Vec3, target: Vec3): Float32Array {
  const zAxis = normalize(subtract(position, target))
  const xAxis = normalize(cross([0, 1, 0], zAxis))
  const yAxis = cross(zAxis, xAxis)
  return new Float32Array([
    xAxis[0], yAxis[0], zAxis[0], 0,
    xAxis[1], yAxis[1], zAxis[1], 0,
    xAxis[2], yAxis[2], zAxis[2], 0,
    -dot(xAxis, position), -dot(yAxis, position), -dot(zAxis, position), 1
  ])
}

function multiply(a: Float32Array, b: Float32Array) {
  const result = new Float32Array(16)
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      result[column * 4 + row] =
        a[row] * b[column * 4] +
        a[4 + row] * b[column * 4 + 1] +
        a[8 + row] * b[column * 4 + 2] +
        a[12 + row] * b[column * 4 + 3]
    }
  }
  return result
}

function createModelMatrix(object: SceneObject) {
  const angle = object.rotationY ?? 0
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)
  const [scaleX, scaleY, scaleZ] = object.size
  const [x, y, z] = object.center
  return new Float32Array([
    cosine * scaleX, 0, -sine * scaleX, 0,
    0, scaleY, 0, 0,
    sine * scaleZ, 0, cosine * scaleZ, 0,
    x, y, z, 1
  ])
}

function projectPoint(point: Vec3, viewProjection: Float32Array, width: number, height: number) {
  const [x, y, z] = point
  const clipX = viewProjection[0] * x + viewProjection[4] * y + viewProjection[8] * z + viewProjection[12]
  const clipY = viewProjection[1] * x + viewProjection[5] * y + viewProjection[9] * z + viewProjection[13]
  const clipZ = viewProjection[2] * x + viewProjection[6] * y + viewProjection[10] * z + viewProjection[14]
  const clipW = viewProjection[3] * x + viewProjection[7] * y + viewProjection[11] * z + viewProjection[15]
  if (clipW <= 0.01) return null
  const normalizedX = clipX / clipW
  const normalizedY = clipY / clipW
  const normalizedZ = clipZ / clipW
  if (normalizedZ < -1 || normalizedZ > 1) return null
  return {
    x: (normalizedX * 0.5 + 0.5) * width,
    y: (-normalizedY * 0.5 + 0.5) * height,
    visible: Math.abs(normalizedX) < 1.12 && Math.abs(normalizedY) < 1.12
  }
}

function projectBounds(
  bounds: [Vec3, Vec3],
  viewProjection: Float32Array,
  width: number,
  height: number
) {
  const [minimum, maximum] = bounds
  const points: Vec3[] = []
  for (const x of [minimum[0], maximum[0]]) {
    for (const y of [minimum[1], maximum[1]]) {
      for (const z of [minimum[2], maximum[2]]) points.push([x, y, z])
    }
  }
  const projected = points
    .map(point => projectPoint(point, viewProjection, width, height))
    .filter((point): point is NonNullable<typeof point> => Boolean(point?.visible))
  if (projected.length < 2) return null

  const minimumX = Math.max(8, Math.min(...projected.map(point => point.x)))
  const maximumX = Math.min(width - 8, Math.max(...projected.map(point => point.x)))
  const minimumY = Math.max(72, Math.min(...projected.map(point => point.y)))
  const maximumY = Math.min(height - 78, Math.max(...projected.map(point => point.y)))
  if (maximumX <= minimumX || maximumY <= minimumY) return null
  return {
    x: minimumX,
    y: minimumY,
    width: Math.max(96, maximumX - minimumX),
    height: Math.max(76, maximumY - minimumY)
  }
}

function damp(current: number, target: number, smoothing: number, deltaTime: number) {
  return current + (target - current) * (1 - Math.exp(-smoothing * deltaTime))
}

function interpolate(from: number, to: number, amount: number) {
  return from + (to - from) * amount
}

function interpolateVector(from: Vec3, to: Vec3, amount: number): Vec3 {
  return [
    interpolate(from[0], to[0], amount),
    interpolate(from[1], to[1], amount),
    interpolate(from[2], to[2], amount)
  ]
}

function easeInOutCubic(value: number) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2
}

export function BasementScene({ active, mode, onSelect }: BasementSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef(active)
  const modeRef = useRef(mode)
  const pointerRef = useRef({ x: 0, y: 0 })
  const hotspotRefs = useRef<Partial<Record<HotspotDefinition['id'], HTMLButtonElement | null>>>({})
  const [status, setStatus] = useState<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
  const [hoveredHotspot, setHoveredHotspot] = useState<HotspotDefinition['id'] | null>(null)

  useEffect(() => {
    activeRef.current = active
    setHoveredHotspot(null)
  }, [active])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance'
    })

    if (!gl) {
      setStatus('unsupported')
      return
    }

    let sceneProgram: WebGLProgram | null = null
    let postProgram: WebGLProgram | null = null
    let dustProgram: WebGLProgram | null = null
    let animationFrame = 0
    let resizeObserver: ResizeObserver | null = null
    let disposed = false

    const handleContextLost = (event: Event) => {
      event.preventDefault()
      setStatus('error')
    }

    canvas.addEventListener('webglcontextlost', handleContextLost)

    try {
      const renderProgram = createProgram(gl)
      const screenProgram = createProgram(gl, POST_VERTEX_SHADER, POST_FRAGMENT_SHADER)
      const particleProgram = createProgram(gl, DUST_VERTEX_SHADER, DUST_FRAGMENT_SHADER)
      sceneProgram = renderProgram
      postProgram = screenProgram
      dustProgram = particleProgram

      const vertices = createCubeVertices()
      const vertexArray = gl.createVertexArray()
      const vertexBuffer = gl.createBuffer()
      const postVertexArray = gl.createVertexArray()
      const dustVertexArray = gl.createVertexArray()
      const dustBuffer = gl.createBuffer()
      const sceneFramebuffer = gl.createFramebuffer()
      const sceneTexture = gl.createTexture()
      const sceneDepthBuffer = gl.createRenderbuffer()
      if (
        !vertexArray || !vertexBuffer || !postVertexArray || !dustVertexArray ||
        !dustBuffer || !sceneFramebuffer || !sceneTexture || !sceneDepthBuffer
      ) throw new Error('无法创建场景缓冲区。')

      gl.bindVertexArray(vertexArray)
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)

      const positionLocation = gl.getAttribLocation(renderProgram, 'aPosition')
      const normalLocation = gl.getAttribLocation(renderProgram, 'aNormal')
      gl.enableVertexAttribArray(positionLocation)
      gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, 24, 0)
      gl.enableVertexAttribArray(normalLocation)
      gl.vertexAttribPointer(normalLocation, 3, gl.FLOAT, false, 24, 12)

      const dustVertices = createDustVertices()
      gl.bindVertexArray(dustVertexArray)
      gl.bindBuffer(gl.ARRAY_BUFFER, dustBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, dustVertices, gl.STATIC_DRAW)
      const dustPositionLocation = gl.getAttribLocation(particleProgram, 'aPosition')
      gl.enableVertexAttribArray(dustPositionLocation)
      gl.vertexAttribPointer(dustPositionLocation, 3, gl.FLOAT, false, 12, 0)

      const projectionLocation = gl.getUniformLocation(renderProgram, 'uProjection')
      const viewLocation = gl.getUniformLocation(renderProgram, 'uView')
      const modelLocation = gl.getUniformLocation(renderProgram, 'uModel')
      const colorLocation = gl.getUniformLocation(renderProgram, 'uBaseColor')
      const emissiveLocation = gl.getUniformLocation(renderProgram, 'uEmissive')
      const cameraLocation = gl.getUniformLocation(renderProgram, 'uCameraPosition')
      const lightPositionLocation = gl.getUniformLocation(renderProgram, 'uLightPosition[0]')
      const lightColorLocation = gl.getUniformLocation(renderProgram, 'uLightColor[0]')
      const patternLocation = gl.getUniformLocation(renderProgram, 'uPattern')
      const opacityLocation = gl.getUniformLocation(renderProgram, 'uOpacity')
      const dustProjectionLocation = gl.getUniformLocation(particleProgram, 'uProjection')
      const dustViewLocation = gl.getUniformLocation(particleProgram, 'uView')
      const dustTimeLocation = gl.getUniformLocation(particleProgram, 'uTime')
      const dustModeLocation = gl.getUniformLocation(particleProgram, 'uSignalMode')
      const postTextureLocation = gl.getUniformLocation(screenProgram, 'uScene')
      const postResolutionLocation = gl.getUniformLocation(screenProgram, 'uResolution')
      const postTimeLocation = gl.getUniformLocation(screenProgram, 'uTime')
      const postModeLocation = gl.getUniformLocation(screenProgram, 'uSignalMode')
      const roomObjects = createMultiRoomObjects().map(object => ({
        ...object,
        modelMatrix: createModelMatrix(object)
      }))
      const opaqueObjects = roomObjects.filter(object => (object.opacity ?? 1) >= 1)
      const transparentObjects = roomObjects.filter(object => (object.opacity ?? 1) < 1)
      const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

      gl.useProgram(renderProgram)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.disable(gl.CULL_FACE)
      gl.clearColor(0.025, 0.018, 0.012, 1)

      gl.useProgram(screenProgram)
      gl.uniform1i(postTextureLocation, 0)

      let width = 1
      let height = 1
      let drawingWidth = 1
      let drawingHeight = 1
      const resize = () => {
        const bounds = container.getBoundingClientRect()
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75)
        width = Math.max(1, bounds.width)
        height = Math.max(1, bounds.height)
        const nextDrawingWidth = Math.max(1, Math.round(width * pixelRatio))
        const nextDrawingHeight = Math.max(1, Math.round(height * pixelRatio))
        if (
          drawingWidth === nextDrawingWidth && drawingHeight === nextDrawingHeight &&
          canvas.width === nextDrawingWidth && canvas.height === nextDrawingHeight
        ) return

        drawingWidth = nextDrawingWidth
        drawingHeight = nextDrawingHeight
        canvas.width = drawingWidth
        canvas.height = drawingHeight

        gl.bindTexture(gl.TEXTURE_2D, sceneTexture)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, drawingWidth, drawingHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)

        gl.bindRenderbuffer(gl.RENDERBUFFER, sceneDepthBuffer)
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, drawingWidth, drawingHeight)
        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFramebuffer)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTexture, 0)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sceneDepthBuffer)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('地下室离屏画布初始化失败。')
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }

      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(container)
      resize()

      let basePosition: Vec3 = [...CAMERA_PRESETS.room.position]
      let baseTarget: Vec3 = [...CAMERA_PRESETS.room.target]
      let baseFov = CAMERA_PRESETS.room.fov
      let transitionId: BasementRoomId = 'room'
      let transition = {
        fromPosition: [...basePosition] as Vec3,
        fromTarget: [...baseTarget] as Vec3,
        fromFov: baseFov,
        toPosition: [...basePosition] as Vec3,
        toTarget: [...baseTarget] as Vec3,
        toFov: baseFov,
        start: performance.now(),
        duration: 1
      }
      const pointerPosition = { x: 0, y: 0 }
      let previousTime = performance.now()

      const render = (time: number) => {
        if (disposed) return
        const deltaTime = Math.min((time - previousTime) / 1000, 0.05)
        previousTime = time

        const requestedId = activeRef.current
        if (requestedId !== transitionId) {
          const nextPreset = CAMERA_PRESETS[requestedId]
          transitionId = requestedId
          transition = {
            fromPosition: [...basePosition],
            fromTarget: [...baseTarget],
            fromFov: baseFov,
            toPosition: [...nextPreset.position],
            toTarget: [...nextPreset.target],
            toFov: nextPreset.fov,
            start: time,
            duration: reducedMotionQuery.matches ? 0.08 : 1.08
          }
        }

        const transitionProgress = Math.min(1, Math.max(0, (time - transition.start) / (transition.duration * 1000)))
        const easedProgress = easeInOutCubic(transitionProgress)
        basePosition = interpolateVector(transition.fromPosition, transition.toPosition, easedProgress)
        baseTarget = interpolateVector(transition.fromTarget, transition.toTarget, easedProgress)
        baseFov = interpolate(transition.fromFov, transition.toFov, easedProgress)

        const preset = CAMERA_PRESETS[requestedId]
        const pointerSmoothing = reducedMotionQuery.matches ? 22 : 4.6
        pointerPosition.x = damp(pointerPosition.x, pointerRef.current.x, pointerSmoothing, deltaTime)
        pointerPosition.y = damp(pointerPosition.y, pointerRef.current.y, pointerSmoothing, deltaTime)
        const cameraPosition: Vec3 = [
          basePosition[0] + pointerPosition.x * preset.parallax,
          basePosition[1] - pointerPosition.y * preset.parallax * 0.34,
          basePosition[2]
        ]
        const cameraTarget: Vec3 = [
          baseTarget[0] + pointerPosition.x * preset.parallax * 0.18,
          baseTarget[1] - pointerPosition.y * preset.parallax * 0.12,
          baseTarget[2]
        ]

        const projection = perspective(baseFov, width / height, 0.08, 60)
        const view = lookAt(cameraPosition, cameraTarget)
        const viewProjection = multiply(projection, view)
        const signalMode = modeRef.current === 'signal' ? 1 : 0

        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFramebuffer)
        gl.viewport(0, 0, drawingWidth, drawingHeight)
        gl.enable(gl.DEPTH_TEST)
        gl.depthMask(true)
        gl.disable(gl.BLEND)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        gl.useProgram(renderProgram)
        gl.bindVertexArray(vertexArray)
        gl.uniformMatrix4fv(projectionLocation, false, projection)
        gl.uniformMatrix4fv(viewLocation, false, view)
        gl.uniform3fv(cameraLocation, cameraPosition)
        const lightPreset = LIGHT_PRESETS[requestedId]
        gl.uniform3fv(lightPositionLocation, new Float32Array(lightPreset.positions))
        gl.uniform3fv(lightColorLocation, new Float32Array(lightPreset.colors))

        const drawObject = (object: typeof roomObjects[number]) => {
          gl.uniformMatrix4fv(modelLocation, false, object.modelMatrix)
          gl.uniform3fv(colorLocation, object.color)
          gl.uniform3fv(emissiveLocation, object.emissive ?? [0, 0, 0])
          gl.uniform1f(patternLocation, object.pattern ?? 0)
          gl.uniform1f(opacityLocation, object.opacity ?? 1)
          gl.drawArrays(gl.TRIANGLES, 0, 36)
        }
        opaqueObjects.forEach(drawObject)

        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
        transparentObjects.forEach(drawObject)

        gl.useProgram(particleProgram)
        gl.bindVertexArray(dustVertexArray)
        gl.uniformMatrix4fv(dustProjectionLocation, false, projection)
        gl.uniformMatrix4fv(dustViewLocation, false, view)
        gl.uniform1f(dustTimeLocation, time / 1000)
        gl.uniform1f(dustModeLocation, signalMode)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
        gl.drawArrays(gl.POINTS, 0, dustVertices.length / 3)
        gl.depthMask(true)
        gl.disable(gl.BLEND)

        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.viewport(0, 0, drawingWidth, drawingHeight)
        gl.disable(gl.DEPTH_TEST)
        gl.useProgram(screenProgram)
        gl.bindVertexArray(postVertexArray)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, sceneTexture)
        gl.uniform2f(postResolutionLocation, drawingWidth, drawingHeight)
        gl.uniform1f(postTimeLocation, time / 1000)
        gl.uniform1f(postModeLocation, signalMode)
        gl.drawArrays(gl.TRIANGLES, 0, 3)

        for (const hotspot of HOTSPOTS) {
          const element = hotspotRefs.current[hotspot.id]
          if (!element) continue
          if (requestedId !== 'room') {
            element.dataset.visible = 'false'
            continue
          }
          const projected = projectBounds(hotspot.bounds, viewProjection, width, height)
          if (!projected) {
            element.dataset.visible = 'false'
            continue
          }
          element.dataset.visible = 'true'
          element.style.transform = `translate3d(${projected.x}px, ${projected.y}px, 0)`
          element.style.width = `${projected.width}px`
          element.style.height = `${projected.height}px`
        }

        animationFrame = window.requestAnimationFrame(render)
      }

      setStatus('ready')
      animationFrame = window.requestAnimationFrame(render)

      return () => {
        disposed = true
        window.cancelAnimationFrame(animationFrame)
        resizeObserver?.disconnect()
        canvas.removeEventListener('webglcontextlost', handleContextLost)
        gl.deleteBuffer(vertexBuffer)
        gl.deleteBuffer(dustBuffer)
        gl.deleteVertexArray(vertexArray)
        gl.deleteVertexArray(dustVertexArray)
        gl.deleteVertexArray(postVertexArray)
        gl.deleteFramebuffer(sceneFramebuffer)
        gl.deleteTexture(sceneTexture)
        gl.deleteRenderbuffer(sceneDepthBuffer)
        gl.deleteProgram(renderProgram)
        gl.deleteProgram(screenProgram)
        gl.deleteProgram(particleProgram)
      }
    } catch (error) {
      console.error('Basement WebGL scene failed to initialize:', error)
      setStatus('error')
    }

    return () => {
      disposed = true
      window.cancelAnimationFrame(animationFrame)
      resizeObserver?.disconnect()
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      if (sceneProgram) gl.deleteProgram(sceneProgram)
      if (postProgram) gl.deleteProgram(postProgram)
      if (dustProgram) gl.deleteProgram(dustProgram)
    }
  }, [])

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    event.currentTarget.style.setProperty('--basement-cursor-x', `${event.clientX}px`)
    event.currentTarget.style.setProperty('--basement-cursor-y', `${event.clientY}px`)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = event.currentTarget.getBoundingClientRect()
    pointerRef.current = {
      x: ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      y: ((event.clientY - bounds.top) / bounds.height) * 2 - 1
    }
  }

  const cursorHotspot = HOTSPOTS.find(hotspot => hotspot.id === hoveredHotspot)

  return (
    <div
      ref={containerRef}
      className="basement-scene"
      data-status={status}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => { pointerRef.current = { x: 0, y: 0 } }}
    >
      <canvas ref={canvasRef} className="basement-scene__canvas" aria-label="Soyverse 交互式三维地下室" />

      <div className="basement-scene__hotspots" aria-label="地下室可探索区域">
        {HOTSPOTS.map(hotspot => (
          <button
            key={hotspot.id}
            ref={element => { hotspotRefs.current[hotspot.id] = element }}
            type="button"
            className="basement-hotspot"
            data-active={active === hotspot.id ? 'true' : 'false'}
            data-hovered={hoveredHotspot === hotspot.id ? 'true' : 'false'}
            data-visible="false"
            onClick={() => onSelect(hotspot.id)}
            onPointerEnter={() => setHoveredHotspot(hotspot.id)}
            onPointerLeave={() => setHoveredHotspot(current => current === hotspot.id ? null : current)}
            onFocus={() => setHoveredHotspot(hotspot.id)}
            onBlur={() => setHoveredHotspot(current => current === hotspot.id ? null : current)}
            aria-label={hotspot.label}
          >
            <span className="basement-hotspot__ring" aria-hidden="true">
              <span>{hotspot.index}</span>
            </span>
          </button>
        ))}
      </div>

      {cursorHotspot && (
        <div className="basement-scene__cursor-label" aria-hidden="true">
          <TechText
            key={cursorHotspot.id}
            text={cursorHotspot.techLabel}
            fontFamily={'Geist Mono, ui-monospace, monospace'}
            fontWeight={650}
            fontSize={18}
            letterSpacing={-0.025}
            color="#f7ead4"
            accentColor="#e69a5c"
            align="left"
            reach={58}
            softness={0.82}
            dashLength={3}
            dashGap={3}
            strokeWidth={1}
            lineStyle="dashed"
            reveal="letter"
            specks={4}
            selection
            labels={false}
            draggable={false}
            bounce={0.08}
            sweep
            speed={0.7}
            clickKick={false}
            intro="metrics"
            introDuration={0.5}
            guides
          />
          <small>[{cursorHotspot.label}]</small>
        </div>
      )}

      {status !== 'ready' && (
        <div className="basement-scene__fallback" role="status">
          <span>{status === 'loading' ? '正在建立地下空间…' : '当前浏览器无法启动 WebGL2 场景'}</span>
          {status !== 'loading' && (
            <>
              <small>你仍然可以使用下面的可读目录浏览全部空间；也可以检查浏览器硬件加速后重新载入。</small>
              <div className="basement-scene__fallback-nav" aria-label="静态空间目录">
                <button type="button" onClick={() => onSelect('archive')}>01 / 荣誉收藏室</button>
                <button type="button" onClick={() => onSelect('atlas')}>02 / 二楼旅行照片廊</button>
                <button type="button" onClick={() => onSelect('workshop')}>03 / 创作工作室</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
