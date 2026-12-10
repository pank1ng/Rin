import * as THREE from 'three'
import { basementDirectSun, classifyBasementPrecipitation } from './basement_weather_state'

export type OriginalWeatherState = {
  isRaining: boolean
  isThunderstorm: boolean
  isSnowing: boolean
  isFoggy: boolean
  rainIntensity: number
  cloudCover: number
  windSpeed: number
  weatherCode: number | null
  temperature: number | null
  fetchedAt: number | null
  source: 'live' | 'fallback' | 'override'
}

export type OriginalSkyFrame = {
  sunElevationDeg: number
  sunAzimuthDeg: number
  daylightFactor: number
  nightFactor: number
  outdoorTint: THREE.Color
  cityActivity: number
  outdoorEmissive: number
  cityNight: number
  cloudCover: number
  rainFactor: number
  lightning: number
}

export const ORIGINAL_WEATHER_FALLBACK: OriginalWeatherState = {
  isRaining: false,
  isThunderstorm: false,
  isSnowing: false,
  isFoggy: false,
  rainIntensity: 0,
  cloudCover: 0.2,
  windSpeed: 10,
  weatherCode: null,
  temperature: null,
  fetchedAt: null,
  source: 'fallback'
}

const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=-38.0055&longitude=-57.5426&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,rain,showers,snowfall,precipitation&timezone=America%2FArgentina%2FBuenos_Aires'
const DEG = Math.PI / 180
const SKY_RADIUS = 300
const SKY_CENTER = new THREE.Vector3(0, 5, 0)
const DAYTIME_SMOOTH_SECONDS = 1.4
const WEATHER_SMOOTH_SECONDS = 3
const CLOUD_DRIFT_X = 0.0012
const CLOUD_DRIFT_Y = 0.0004
const BAKE_SUN_ANGLE_COS = Math.cos(0.15 * DEG)
const BAKE_CLOUD_DELTA = 0.01
const BAKE_RAIN_DELTA = 0.02
const BAKE_MIN_INTERVAL_S = 0.1
const BAKE_TRANSITION_INTERVAL_S = 1 / 30

const smoothstep = (min: number, max: number, value: number) => {
  const x = Math.min(1, Math.max(0, (value - min) / (max - min)))
  return x * x * (3 - 2 * x)
}

const shortestAngleDelta = (from: number, to: number) => ((to - from + 180) % 360 + 360) % 360 - 180

const outdoorStops = [
  { elevation: -40, color: [0.07, 0.08, 0.16] },
  { elevation: -12, color: [0.13, 0.15, 0.25] },
  { elevation: -6, color: [0.45, 0.42, 0.55] },
  { elevation: 0, color: [1.05, 0.85, 0.65] },
  { elevation: 15, color: [1, 1, 1] }
] as const

function outdoorTintForElevation(elevation: number, target: THREE.Color) {
  if (elevation <= outdoorStops[0].elevation) return target.fromArray(outdoorStops[0].color)
  const last = outdoorStops[outdoorStops.length - 1]
  if (elevation >= last.elevation) return target.fromArray(last.color)
  for (let index = 0; index < outdoorStops.length - 1; index += 1) {
    const start = outdoorStops[index]
    const end = outdoorStops[index + 1]
    if (elevation <= end.elevation) {
      const mix = (elevation - start.elevation) / (end.elevation - start.elevation)
      return target.set(
        start.color[0] + (end.color[0] - start.color[0]) * mix,
        start.color[1] + (end.color[1] - start.color[1]) * mix,
        start.color[2] + (end.color[2] - start.color[2]) * mix
      )
    }
  }
  return target.fromArray(last.color)
}

function calculateOriginalSun(date: Date) {
  const days = date.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545
  const anomaly = (357.528 + 0.9856003 * days) * DEG
  const ecliptic = (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * DEG
  const obliquity = (23.439 - 0.0000004 * days) * DEG
  const sinDeclination = Math.sin(obliquity) * Math.sin(ecliptic)
  const declination = Math.asin(sinDeclination)
  const hourAngle = (280.46061837 + 360.98564736629 * days) * DEG
    + -57.5426 * DEG
    - Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic))
  const latitude = -38.0055 * DEG
  const elevation = Math.asin(
    Math.sin(latitude) * sinDeclination
    + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle)
  ) / DEG
  const azimuth = ((
    Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(latitude) - Math.tan(declination) * Math.cos(latitude)
    ) / DEG + 180
  ) % 360 + 360) % 360
  return { elevation, azimuth }
}

function mapRainIntensity(precipitation: number, weatherCode: number) {
  if (weatherCode >= 95) return Math.min(1, 0.75 + precipitation / 8)
  if (weatherCode >= 80) return Math.min(1, 0.55 + precipitation / 10)
  if (weatherCode >= 61) return Math.min(1, 0.45 + precipitation / 8)
  if (weatherCode >= 51) return Math.min(0.55, 0.22 + precipitation / 8)
  return precipitation > 0 ? Math.min(0.45, 0.15 + precipitation / 10) : 0
}

export async function fetchOriginalLiveWeather(signal?: AbortSignal): Promise<OriginalWeatherState> {
  const response = await fetch(WEATHER_URL, { signal })
  if (!response.ok) throw new Error(`Weather request failed with ${response.status}`)
  const payload = await response.json() as {
    current?: {
      temperature_2m?: number
      weather_code?: number
      cloud_cover?: number
      wind_speed_10m?: number
      rain?: number
      showers?: number
      snowfall?: number
      precipitation?: number
    }
  }
  const current = payload.current
  if (!current) throw new Error('Weather response is missing current conditions')
  const weatherCode = current.weather_code ?? 0
  const liquid = (current.rain ?? 0) + (current.showers ?? 0)
  const conditions = classifyBasementPrecipitation(weatherCode, liquid, current.snowfall ?? 0)
  return {
    isRaining: conditions.rain,
    isThunderstorm: weatherCode >= 95,
    isSnowing: conditions.snow,
    isFoggy: conditions.fog,
    rainIntensity: conditions.rain ? mapRainIntensity(Math.max(liquid, current.precipitation ?? 0), weatherCode) : 0,
    cloudCover: Math.min(1, Math.max(0, (current.cloud_cover ?? 20) / 100)),
    windSpeed: Math.max(0, current.wind_speed_10m ?? 10),
    weatherCode,
    temperature: current.temperature_2m ?? null,
    fetchedAt: Date.now(),
    source: 'live'
  }
}

const LUT_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const LUT_FRAGMENT = `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uSunDir;
  uniform float uSunIntensity;
  uniform float uCloudCover;
  uniform float uRainFactor;
  uniform float uNightFactor;
  uniform vec3 uNightAmbient;
  uniform float uTwilight;
  uniform vec3 uTwilightHorizon;
  uniform vec3 uTwilightZenith;
  const float PI = 3.141592653589793;
  const float RG = 6371.0;
  const float RT = 6471.0;
  const float HR = 8.0;
  const float HM = 1.2;
  const vec3 BETA_R = vec3(0.0058, 0.0135, 0.0331);
  const float BETA_M = 0.003;
  const float BETA_M_EXT = 0.00333;
  const vec3 BETA_O = vec3(0.00065, 0.00188, 0.00008);
  const float MIE_G = 0.78;
  const int STEPS_VIEW = 32;
  const int STEPS_LIGHT = 8;
  vec2 raySphere(vec3 ro, vec3 rd, float radius) {
    float b = dot(ro, rd);
    float c = dot(ro, ro) - radius * radius;
    float d = b * b - c;
    if (d < 0.0) return vec2(1.0, -1.0);
    float sq = sqrt(d);
    return vec2(-b - sq, -b + sq);
  }
  float ozoneDensity(float h) { return max(0.0, 1.0 - abs(h - 25.0) / 15.0); }
  void main() {
    float az = vUv.x * 2.0 * PI;
    float t = vUv.y * 2.0 - 1.0;
    float el = sign(t) * t * t * 0.5 * PI;
    vec3 rd = vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
    vec3 ro = vec3(0.0, RG + 0.2, 0.0);
    vec2 atm = raySphere(ro, rd, RT);
    float tMax = max(atm.y, 0.0);
    vec2 gnd = raySphere(ro, rd, RG);
    if (gnd.x > 0.0) tMax = gnd.x;
    float ds = tMax / float(STEPS_VIEW);
    float odR = 0.0; float odM = 0.0; float odO = 0.0;
    vec3 sumR = vec3(0.0); vec3 sumM = vec3(0.0);
    for (int i = 0; i < STEPS_VIEW; i++) {
      vec3 p = ro + rd * ((float(i) + 0.5) * ds);
      float h = length(p) - RG;
      float dR = exp(-h / HR); float dM = exp(-h / HM); float dO = ozoneDensity(h);
      odR += dR * ds; odM += dM * ds; odO += dO * ds;
      vec2 lgnd = raySphere(p, uSunDir, RG);
      if (lgnd.x > 0.0) continue;
      vec2 latm = raySphere(p, uSunDir, RT);
      float lds = max(latm.y, 0.0) / float(STEPS_LIGHT);
      float lodR = 0.0; float lodM = 0.0; float lodO = 0.0;
      for (int j = 0; j < STEPS_LIGHT; j++) {
        vec3 lp = p + uSunDir * ((float(j) + 0.5) * lds);
        float lh = length(lp) - RG;
        lodR += exp(-lh / HR) * lds; lodM += exp(-lh / HM) * lds; lodO += ozoneDensity(lh) * lds;
      }
      vec3 tau = BETA_R * (odR + lodR) + vec3(BETA_M_EXT) * (odM + lodM) + BETA_O * (odO + lodO);
      vec3 attn = exp(-tau);
      sumR += attn * dR * ds; sumM += attn * dM * ds;
    }
    float mu = dot(rd, uSunDir);
    float pR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
    float g2 = MIE_G * MIE_G;
    float pM = 3.0 / (8.0 * PI) * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * MIE_G * mu, 1.5));
    vec3 col = uSunIntensity * (sumR * BETA_R * pR + sumM * vec3(BETA_M) * pM);
    if (uTwilight > 0.001) {
      float sunness = pow(clamp(mu * 0.5 + 0.5, 0.0, 1.0), 2.5);
      float horiz = 1.0 - clamp(abs(rd.y) * 3.0, 0.0, 1.0);
      float band = horiz * horiz;
      vec3 grade = mix(uTwilightZenith, uTwilightHorizon, band * (0.3 + 0.7 * sunness));
      col *= mix(vec3(1.0), grade, uTwilight * mix(0.2, 0.8, band));
      col += uTwilightHorizon * uTwilight * band * (0.08 + 0.4 * sunness);
    }
    col += uNightAmbient * uNightFactor * (0.6 + 0.4 * max(rd.y, 0.0));
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, vec3(luma) * 0.8, uCloudCover * 0.7);
    col *= mix(1.0, 0.5, uRainFactor);
    vec3 tView = exp(-(BETA_R * odR + vec3(BETA_M_EXT) * odM + BETA_O * odO));
    gl_FragColor = vec4(col, dot(tView, vec3(1.0 / 3.0)));
  }
`

const SKY_VERTEX = `
  varying vec3 vWorldPosition;
  void main() {
    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SKY_FRAGMENT = `
  precision highp float;
  varying vec3 vWorldPosition;
  uniform sampler2D uSkyLut;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunDiscIntensity;
  uniform float uSunGlowIntensity;
  uniform float uCloudCover;
  uniform float uRainFactor;
  uniform vec2 uCloudOffset;
  uniform vec3 uCloudColorZenith;
  uniform vec3 uCloudColorHorizon;
  uniform float uNightFactor;
  uniform float uStarBoost;
  uniform vec3 uMoonDir;
  uniform vec3 uMoonTangent;
  uniform vec3 uMoonBitangent;
  uniform float uMoonLight;
  uniform sampler2D uMoonMap;
  uniform float uLightning;
  const float PI = 3.141592653589793;
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }
  float valueNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i); float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0)); float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm4(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * valueNoise(p); p = p * 2.03 + vec2(17.13, 9.71); a *= 0.5; }
    return v;
  }
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec2 dirToLutUv(vec3 rd) {
    float az = atan(rd.x, rd.z); float el = asin(clamp(rd.y, -1.0, 1.0));
    float t = sign(el) * sqrt(abs(el) / (PI * 0.5));
    return vec2(az / (2.0 * PI) + 0.5, 0.5 + 0.5 * t);
  }
  float stars(vec3 rd, float time) {
    vec2 suv = vec2(atan(rd.x, rd.z) / (2.0 * PI) + 0.5, asin(clamp(rd.y, -1.0, 1.0)) / PI + 0.5);
    vec2 grid = suv * vec2(220.0, 110.0); vec2 cell = floor(grid); float h = hash12(cell);
    if (h > 0.06) return 0.0;
    vec2 starPos = hash22(cell) * 0.6 + 0.2; float d = length(fract(grid) - starPos);
    float twinkle = 0.7 + 0.3 * sin(time * (1.0 + h * 40.0) + h * 100.0);
    return (1.0 - smoothstep(0.0, 0.075, d)) * twinkle * (1.0 - smoothstep(0.0, 0.06, h));
  }
  void main() {
    vec3 rd = normalize(vWorldPosition - cameraPosition);
    float below = 1.0 - smoothstep(-0.1, 0.0, rd.y);
    vec3 rdSky = rd.y < 0.015 ? normalize(vec3(rd.x, 0.015, rd.z)) : rd;
    vec4 lut = texture2D(uSkyLut, dirToLutUv(rdSky));
    float skyHeight = smoothstep(-0.10, 0.62, rd.y);
    // Window cameras see primarily the horizon; build a distinctly blue
    // clear horizon in scene-linear values before the shared film grade.
    vec3 daySky = mix(vec3(0.28, 0.57, 1.04), vec3(0.058, 0.26, 0.74), skyHeight);
    vec3 nightSky = mix(vec3(0.035, 0.04, 0.08), vec3(0.004, 0.007, 0.018), skyHeight);
    vec3 col = mix(daySky, nightSky, uNightFactor);
    col = mix(col, clamp(lut.rgb, vec3(.012,.018,.027), vec3(.38,.46,.53)), .09);
    float overcast = smoothstep(.48,.88,uCloudCover);
    vec3 overcastSky = mix(vec3(.36,.388,.422), vec3(.019,.024,.038), uNightFactor);
    col = mix(col, overcastSky, overcast);
    vec3 stormSky = mix(vec3(.17,.20,.25), vec3(.013,.019,.033), uNightFactor);
    col = mix(col,stormSky,uRainFactor*.74);
    float cloudA = 0.0;
    if (rd.y > 0.02) {
      vec2 cuv = rd.xz / (rd.y + 0.12) * 0.62 + uCloudOffset;
      cuv += vec2(fbm4(cuv*.72 + 31.0),fbm4(cuv*.58 - 9.0))*.68;
      float f = fbm4(cuv) * 1.0667;
      float th = mix(0.68, 0.32, uCloudCover);
      float coverage = smoothstep(th, th + 0.18, f);
      cloudA = coverage * smoothstep(0.02, 0.17, rd.y) * smoothstep(0., .34, uCloudCover);
      vec3 cloudCol = mix(uCloudColorHorizon, uCloudColorZenith, clamp(rd.y * 1.5, 0.0, 1.0)) * 0.45;
      float shade = mix(.44,.95,smoothstep(th,th+.32,f));
      cloudCol *= shade * mix(1.0,.43,uRainFactor) * mix(1.0,.59,uNightFactor);
      vec3 wetCloud = (vec3(.072,.085,.107)+shade*vec3(.11,.13,.15)) * mix(1.0,.21,uNightFactor);
      cloudCol = mix(clamp(cloudCol,0.012,0.32), wetCloud,uRainFactor*.95);
      col = mix(col,cloudCol,cloudA*.86);
    }
    if (uLightning > 0.001) col += vec3(0.85, 0.9, 1.1) * uLightning * (0.35 + cloudA * 1.4);
    float cosSun = dot(rd, uSunDir);
    float disc = smoothstep(cos(0.01), cos(0.008), cosSun);
    float glow = pow(max(cosSun, 0.0), 350.0);
    float sunOcclusion = (1.0 - cloudA) * (1.0 - uCloudCover * 0.85);
    col += uSunColor * (disc * uSunDiscIntensity + glow * uSunGlowIntensity) * sunOcclusion;
    float cosMoon = dot(rd, uMoonDir);
    if (uMoonLight > 0.001 && cosMoon > 0.995) {
      vec2 muv = vec2(dot(rd, uMoonTangent), dot(rd, uMoonBitangent));
      float moonR = 0.013; vec2 moonUv = clamp(muv / (2.0 * moonR) + 0.5, 0.0, 1.0);
      vec4 moonTex = texture2D(uMoonMap, moonUv);
      float inDisc = 1.0 - smoothstep(0.9, 1.0, length(muv) / moonR);
      float moonGlow = pow(clamp(cosMoon, 0.0, 1.0), 3200.0);
      col += (moonTex.rgb * moonTex.a * inDisc * 1.7 + vec3(0.45, 0.5, 0.62) * moonGlow * 0.18) * uMoonLight * sunOcclusion;
    }
    if (uNightFactor > 0.001 && rd.y > 0.0) {
      col += vec3(stars(rd, uTime)) * uNightFactor * (1.0 + uStarBoost) * lut.a * (1.0 - cloudA) * smoothstep(0.0, 0.03, rd.y) * 1.5;
    }
    col *= 1.0 - 0.45 * below;
    col += vec3((ign(gl_FragCoord.xy) - 0.5) * (1.0 / 128.0));
    gl_FragColor = vec4(col, 1.0);
  }
`

export function createOriginalSkyController(renderer: THREE.WebGLRenderer, moonTexture: THREE.Texture) {
  const lutTarget = new THREE.WebGLRenderTarget(256, 128, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false
  })
  lutTarget.texture.wrapS = THREE.RepeatWrapping
  const lutMaterial = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunIntensity: { value: 20 },
      uCloudCover: { value: 0.2 },
      uRainFactor: { value: 0 },
      uNightFactor: { value: 0 },
      uNightAmbient: { value: new THREE.Vector3(0.004, 0.006, 0.012) },
      uTwilight: { value: 0 },
      uTwilightHorizon: { value: new THREE.Vector3(1, 0.3, 0.12) },
      uTwilightZenith: { value: new THREE.Vector3(0.62, 0.45, 0.95) }
    },
    vertexShader: LUT_VERTEX,
    fragmentShader: LUT_FRAGMENT
  })
  const lutScene = new THREE.Scene()
  const lutQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lutMaterial)
  lutQuad.frustumCulled = false
  lutScene.add(lutQuad)
  const lutCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  lutCamera.position.z = 1

  moonTexture.colorSpace = THREE.SRGBColorSpace
  moonTexture.wrapS = moonTexture.wrapT = THREE.ClampToEdgeWrapping
  moonTexture.needsUpdate = true
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uSkyLut: { value: lutTarget.texture },
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Vector3(1, 1, 1) },
      uSunDiscIntensity: { value: 60 },
      uSunGlowIntensity: { value: 2 },
      uCloudCover: { value: 0.2 },
      uRainFactor: { value: 0 },
      uCloudOffset: { value: new THREE.Vector2() },
      uCloudColorZenith: { value: new THREE.Vector3(1, 1, 1) },
      uCloudColorHorizon: { value: new THREE.Vector3(1, 1, 1) },
      uNightFactor: { value: 0 },
      uStarBoost: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonTangent: { value: new THREE.Vector3(1, 0, 0) },
      uMoonBitangent: { value: new THREE.Vector3(0, 0, 1) },
      uMoonLight: { value: 0 },
      uMoonMap: { value: moonTexture },
      uLightning: { value: 0 }
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 32, 16), skyMaterial)
  mesh.position.copy(SKY_CENTER)
  mesh.renderOrder = -100
  mesh.frustumCulled = false
  // With no depth writes and before opaque meshes, the sky cannot cover the city.
  mesh.name = 'SOYVERSE_WORLD_SKY_LUT'
  const root = new THREE.Group()
  root.name = 'SOYVERSE_ORIGINAL_DYNAMIC_SKY'
  root.add(mesh)

  const sunDirection = new THREE.Vector3()
  const outdoorTint = new THREE.Color()
  const sunColor = new THREE.Vector3()
  const moonDirection = new THREE.Vector3()
  const moonTangent = new THREE.Vector3()
  const moonBitangent = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const morningHorizon = new THREE.Vector3(1.2, 0.66, 0.52)
  const eveningHorizon = new THREE.Vector3(1.25, 0.55, 0.28)
  const morningZenith = new THREE.Vector3(0.85, 0.75, 1.15)
  const eveningZenith = new THREE.Vector3(0.75, 0.65, 1.1)
  const twilightHorizon = new THREE.Vector3()
  const twilightZenith = new THREE.Vector3()
  const weatherSmooth = { cloud: 0.2, rain: 0, wind: 10, storm: 0 }
  const sunSmooth = { initialized: false, elevation: 0, azimuth: 0, morning: 0 }
  const baked = { ready: false, sunDirection: new THREE.Vector3(), cloud: -1, rain: -1, time: -Infinity }
  const lightning = { nextAt: 0, strikeStart: -Infinity, pulses: [] as { delay: number; amplitude: number }[] }

  const frame: OriginalSkyFrame = {
    sunElevationDeg: 0,
    sunAzimuthDeg: 0,
    daylightFactor: 0,
    nightFactor: 0,
    outdoorTint,
    cityActivity: 1,
    outdoorEmissive: 0,
    cityNight: 0,
    cloudCover: 0.2,
    rainFactor: 0,
    lightning: 0
  }

  const update = (delta: number, elapsed: number, weather: OriginalWeatherState, date = new Date()) => {
    const desiredSun = calculateOriginalSun(date)
    const morning = desiredSun.azimuth < 180 ? 1 : 0
    const firstFrame = !sunSmooth.initialized
    if (firstFrame) {
      sunSmooth.initialized = true
      sunSmooth.elevation = desiredSun.elevation
      sunSmooth.azimuth = desiredSun.azimuth
      sunSmooth.morning = morning
    }
    const daytimeMix = 1 - Math.exp(-delta / DAYTIME_SMOOTH_SECONDS)
    const elevationDelta = desiredSun.elevation - sunSmooth.elevation
    const azimuthDelta = shortestAngleDelta(sunSmooth.azimuth, desiredSun.azimuth)
    const sunTransitioning = Math.abs(elevationDelta) > 0.05 || Math.abs(azimuthDelta) > 0.05
    sunSmooth.elevation += elevationDelta * daytimeMix
    sunSmooth.azimuth += azimuthDelta * daytimeMix
    sunSmooth.morning += (morning - sunSmooth.morning) * daytimeMix
    const elevation = sunSmooth.elevation
    const azimuth = (sunSmooth.azimuth % 360 + 360) % 360
    const azimuthRadians = azimuth * DEG
    const elevationRadians = elevation * DEG
    sunDirection.set(
      Math.cos(elevationRadians) * Math.sin(azimuthRadians),
      Math.sin(elevationRadians),
      Math.cos(elevationRadians) * Math.cos(azimuthRadians)
    )

    const weatherMix = firstFrame ? 1 : 1 - Math.exp(-delta / WEATHER_SMOOTH_SECONDS)
    const targetRain = weather.isRaining ? weather.rainIntensity : 0
    weatherSmooth.cloud += (weather.cloudCover - weatherSmooth.cloud) * weatherMix
    weatherSmooth.rain += (targetRain - weatherSmooth.rain) * weatherMix
    weatherSmooth.wind += (weather.windSpeed - weatherSmooth.wind) * weatherMix
    weatherSmooth.storm += ((weather.isThunderstorm ? 1 : 0) - weatherSmooth.storm) * weatherMix
    const cloud = weatherSmooth.cloud
    const rain = weatherSmooth.rain
    const nightFactor = 1 - smoothstep(-10, -2, elevation)
    const starBoost = 1 - smoothstep(-40, -15, elevation)
    const daylightFactor = basementDirectSun(elevation, cloud, weather.isRaining, weather.isSnowing, weather.isFoggy)

    moonDirection.copy(sunDirection).multiplyScalar(-1)
    const moonElevation = Math.asin(Math.min(1, Math.max(-1, moonDirection.y)))
    if (moonElevation > 0) {
      const moonAngle = 0.15 + 0.11 * smoothstep(0.1, 1, moonElevation)
      const moonAzimuth = -0.2 - 0.2 * smoothstep(0.1, 1, moonElevation)
      moonDirection.set(
        Math.cos(moonAngle) * Math.sin(moonAzimuth),
        Math.sin(moonAngle),
        Math.cos(moonAngle) * Math.cos(moonAzimuth)
      )
    }
    moonTangent.copy(up).cross(moonDirection).normalize()
    moonBitangent.copy(moonDirection).cross(moonTangent).normalize()

    const twilight = (1 - smoothstep(2, 12, elevation)) * smoothstep(-9, -3, elevation) * (1 - 0.6 * rain)
    twilightHorizon.copy(eveningHorizon).lerp(morningHorizon, sunSmooth.morning)
    twilightZenith.copy(eveningZenith).lerp(morningZenith, sunSmooth.morning)

    let lightningValue = 0
    if (weather.isThunderstorm && weatherSmooth.storm > 0.3) {
      if (elapsed >= lightning.nextAt) {
        lightning.strikeStart = elapsed
        lightning.pulses = [{ delay: 0, amplitude: 0.7 + 0.3 * Math.random() }]
        if (Math.random() < 0.7) lightning.pulses.push({ delay: 0.08 + 0.15 * Math.random(), amplitude: 0.4 + 0.5 * Math.random() })
        if (Math.random() < 0.35) lightning.pulses.push({ delay: 0.25 + 0.2 * Math.random(), amplitude: 0.3 + 0.4 * Math.random() })
        lightning.nextAt = elapsed + 3 + 9 * Math.random()
      }
    } else {
      lightning.nextAt = elapsed + 1 + 4 * Math.random()
    }
    for (const pulse of lightning.pulses) {
      const time = elapsed - lightning.strikeStart - pulse.delay
      if (time >= 0) lightningValue = Math.max(lightningValue, pulse.amplitude * Math.exp(-12 * time))
    }
    lightningValue *= weatherSmooth.storm

    outdoorTintForElevation(elevation, outdoorTint)
    const weatherDimming = 1 - 0.4 * Math.min(1, 0.5 * cloud + 0.3 * rain)
    outdoorTint.multiplyScalar(weatherDimming * (1 + 1.2 * lightningValue))

    const horizon = elevation * DEG
    const cosElevation = Math.cos(horizon)
    const sinElevation = Math.sin(horizon)
    const rg = 6371
    const rt = 6471
    const origin = rg + 0.2
    const projected = origin * sinElevation
    const groundDiscriminant = projected * projected - (origin * origin - rg * rg)
    if (groundDiscriminant >= 0 && -projected - Math.sqrt(groundDiscriminant) > 0) {
      sunColor.set(0, 0, 0)
    } else {
      const stepLength = (-projected + Math.sqrt(projected * projected - (origin * origin - rt * rt))) / 8
      let rayleigh = 0
      let mie = 0
      let ozone = 0
      for (let index = 0; index < 8; index += 1) {
        const distance = (index + 0.5) * stepLength
        const horizontal = cosElevation * distance
        const vertical = origin + sinElevation * distance
        const height = Math.sqrt(horizontal * horizontal + vertical * vertical) - rg
        rayleigh += Math.exp(-height / 8) * stepLength
        mie += Math.exp(-height / 1.2) * stepLength
        ozone += Math.max(0, 1 - Math.abs(height - 25) / 15) * stepLength
      }
      sunColor.set(
        Math.exp(-(0.0058 * rayleigh + 0.00333 * mie + 0.00065 * ozone)),
        Math.exp(-(0.0135 * rayleigh + 0.00333 * mie + 0.00188 * ozone)),
        Math.exp(-(0.0331 * rayleigh + 0.00333 * mie + 0.00008 * ozone))
      ).multiplyScalar(smoothstep(-0.6, 0, elevation))
    }

    const uniforms = skyMaterial.uniforms
    uniforms.uTime.value = elapsed
    uniforms.uSunDir.value.copy(sunDirection)
    uniforms.uSunColor.value.copy(sunColor)
    uniforms.uCloudCover.value = cloud
    uniforms.uRainFactor.value = rain
    uniforms.uNightFactor.value = nightFactor
    uniforms.uStarBoost.value = 0.8 * starBoost
    uniforms.uMoonDir.value.copy(moonDirection)
    uniforms.uMoonTangent.value.copy(moonTangent)
    uniforms.uMoonBitangent.value.copy(moonBitangent)
    uniforms.uMoonLight.value = 1 - smoothstep(-10, -6, elevation)
    uniforms.uLightning.value = lightningValue
    const cloudDistance = delta * weatherSmooth.wind
    uniforms.uCloudOffset.value.x += cloudDistance * CLOUD_DRIFT_X
    uniforms.uCloudOffset.value.y += cloudDistance * CLOUD_DRIFT_Y
    uniforms.uCloudColorZenith.value.copy(outdoorTint).multiplyScalar(0.7).lerp(twilightZenith, 0.6 * twilight)
    uniforms.uCloudColorHorizon.value.copy(outdoorTint).multiplyScalar(0.85).lerp(twilightHorizon, 0.7 * twilight)

    const needsBake = !baked.ready
      || baked.sunDirection.dot(sunDirection) < BAKE_SUN_ANGLE_COS
      || Math.abs(cloud - baked.cloud) > BAKE_CLOUD_DELTA
      || Math.abs(rain - baked.rain) > BAKE_RAIN_DELTA
    const bakeInterval = sunTransitioning ? BAKE_TRANSITION_INTERVAL_S : BAKE_MIN_INTERVAL_S
    if (needsBake && elapsed - baked.time > bakeInterval) {
      const lutUniforms = lutMaterial.uniforms
      lutUniforms.uSunDir.value.copy(sunDirection)
      lutUniforms.uCloudCover.value = cloud
      lutUniforms.uRainFactor.value = rain
      lutUniforms.uNightFactor.value = nightFactor
      lutUniforms.uNightAmbient.value.set(0.004, 0.006, 0.012).multiplyScalar(1 - 0.65 * starBoost)
      lutUniforms.uTwilight.value = twilight
      lutUniforms.uTwilightHorizon.value.copy(twilightHorizon)
      lutUniforms.uTwilightZenith.value.copy(twilightZenith)
      const previousTarget = renderer.getRenderTarget()
      renderer.setRenderTarget(lutTarget)
      renderer.render(lutScene, lutCamera)
      renderer.setRenderTarget(previousTarget)
      baked.ready = true
      baked.sunDirection.copy(sunDirection)
      baked.cloud = cloud
      baked.rain = rain
      baked.time = elapsed
    }

    frame.sunElevationDeg = elevation
    frame.sunAzimuthDeg = azimuth
    frame.daylightFactor = daylightFactor
    frame.nightFactor = nightFactor
    frame.cityActivity = 1 - 0.45 * starBoost
    frame.outdoorEmissive = 1 - smoothstep(-6, -1, elevation)
    frame.cityNight = 1 - smoothstep(-7, -1, elevation)
    frame.cloudCover = cloud
    frame.rainFactor = rain
    frame.lightning = lightningValue
    return frame
  }

  return {
    mesh:root,
    update,
    dispose() {
      mesh.geometry.dispose()
      skyMaterial.dispose()
      lutQuad.geometry.dispose()
      lutMaterial.dispose()
      lutTarget.dispose()
    }
  }
}
