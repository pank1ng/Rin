import * as THREE from 'three'

export type OriginalMaterialFeatures = {
  glass?: boolean
  godray?: boolean
  fog?: boolean
  matcap?: boolean
  video?: boolean
  outdoor?: boolean
  city?: boolean
}

const ORIGINAL_ENVIRONMENT_MATERIAL = 'soyverse-original-environment'

const VERTEX_SHADER = `
  attribute vec2 uv1;

  varying vec2 vUv;
  varying vec2 vUv2;
  varying vec3 vMvPosition;
  varying vec3 vNormal;
  varying vec3 vViewDirection;

  void main() {
    vUv = uv;
    vUv2 = uv1.x > 0.0 ? uv1 : uv;
    vNormal = normalize(normalMatrix * normal);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vMvPosition = mvPosition.xyz;
    vViewDirection = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`

// This is the normal-rendering path of Basement Studio's public global shader.
// Inspection-only bookkeeping and unrelated route effects are intentionally kept
// outside the material so the local scene can retain its own accessible UI.
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;
  varying vec2 vUv2;
  varying vec3 vMvPosition;
  varying vec3 vNormal;
  varying vec3 vViewDirection;

  uniform vec3 baseColor;
  uniform sampler2D map;
  uniform mat3 mapMatrix;
  uniform vec2 mapRepeat;

  uniform sampler2D lightMap;
  uniform float lightMapIntensity;
  uniform sampler2D lampLightmap;
  uniform bool lightLampEnabled;
  uniform sampler2D aoMap;
  uniform float aoMapIntensity;

  uniform float opacity;
  uniform sampler2D alphaMap;
  uniform mat3 alphaMapTransform;

  uniform vec3 emissive;
  uniform float emissiveIntensity;
  uniform sampler2D emissiveMap;

  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform float fogDepth;

  uniform sampler2D matcap;
  uniform bool glassMatcap;
  uniform sampler2D glassReflex;
  uniform float uGodrayOpacity;
  uniform float uGodrayDensity;
  uniform vec3 uOutdoorTint;
  uniform float uOutdoorEmissive;
  uniform sampler2D nightMap;
  uniform float uCityNight;
  uniform float uCityActivity;
  uniform float uInspectionFactor;
  uniform float uDirectSun;
  uniform sampler2D uFloorAmbient;
  uniform bool uFloorAmbientReady;

  float valueRemap(float value, float minValue, float maxValue, float newMin, float newMax) {
    return (value - minValue) / (maxValue - minValue) * (newMax - newMin) + newMin;
  }

  float basicLight(vec3 normal, vec3 lightDir, float intensity) {
    float lightFactor = dot(lightDir, normalize(normal));
    lightFactor = valueRemap(lightFactor, 0.2, 1.0, 0.1, 1.0);
    lightFactor = clamp(lightFactor, 0.0, 1.0);
    lightFactor = pow(lightFactor, 2.0);
    return lightFactor * intensity + 1.0;
  }

  void main() {
    vec3 normalizedNormal = normalize(vNormal);
    vec3 normalizedViewDir = normalize(vViewDirection);

    #ifdef USE_MAP
      vec2 mapUv = (mapMatrix * vec3(vUv, 1.0)).xy * mapRepeat;
      vec4 mapSample = texture2D(map, mapUv);
    #else
      vec4 mapSample = vec4(1.0);
    #endif

    vec3 color = baseColor * mapSample.rgb;
    #ifdef OUTDOOR
      color *= uOutdoorTint;
    #endif

    #if defined(CITY) && defined(USE_MAP)
      vec4 nightSample = texture2D(nightMap, mapUv);
      float windowGlow = smoothstep(
        0.18,
        0.5,
        dot(nightSample.rgb, vec3(0.2126, 0.7152, 0.0722))
      );
      vec3 nightCity = nightSample.rgb * mix(1.0, uCityActivity, windowGlow);
      color = mix(color, nightCity, uCityNight);
      mapSample.a = mix(mapSample.a, nightSample.a, uCityNight);
    #endif

    vec3 lightMapSample = lightLampEnabled
      ? texture2D(lampLightmap, vUv2).rgb
      : texture2D(lightMap, vUv2).rgb;

    #ifdef WINDOW_SUN_BAKE
      if (uDirectSun < 0.999) {
        if (uFloorAmbientReady) {
          vec4 ambientTexel = texture2D(uFloorAmbient, vUv2);
          vec3 indirect = ambientTexel.rgb / max(vec3(1.0 / 255.0), 1.0 - ambientTexel.rgb);
          lightMapSample = mix(lightMapSample, indirect, ambientTexel.a * (1.0 - uDirectSun));
        } else {
          // Keep a fallback if the optional floor-only texture is unavailable.
          float sunMask = smoothstep(.78, 1.15, lightMapSample.r);
          lightMapSample -= max(lightMapSample - vec3(.54, .43, .40), vec3(0.0))
            * sunMask * (1.0 - uDirectSun);
        }
      }
    #endif

    vec3 irradiance = color;
    #ifdef USE_EMISSIVE
      float effectiveEmissiveIntensity = emissiveIntensity;
      #ifdef OUTDOOR
        effectiveEmissiveIntensity *= uOutdoorEmissive;
      #endif
      irradiance += emissive * effectiveEmissiveIntensity;
    #endif
    #if defined(USE_EMISSIVEMAP) && !defined(DESK_VIDEO)
      vec4 emissiveColor = texture2D(emissiveMap, vUv);
      irradiance *= emissiveColor.rgb * emissiveIntensity;
    #endif
    #ifdef DESK_VIDEO
      // Video frames are display-encoded. Feed linear light into the scene
      // grade once, without also multiplying the television emissive path.
      vec3 videoLinear = mix(mapSample.rgb / 12.92,
        pow((mapSample.rgb + 0.055) / 1.055, vec3(2.4)),
        step(vec3(0.04045), mapSample.rgb));
      irradiance = videoLinear * 1.75;
    #endif

    vec3 inspectionColor = irradiance;
    if (uInspectionFactor > 0.0) {
      inspectionColor *= basicLight(normalizedNormal, normalizedViewDir, 4.0);
      vec3 fillLightDir = normalize(cross(normalizedViewDir, vec3(0.0, 1.0, 0.0)));
      inspectionColor *= basicLight(normalizedNormal, fillLightDir, 2.0);
      vec3 rimLightDir = normalize(-normalizedViewDir + vec3(0.0, 0.5, 0.0));
      inspectionColor *= basicLight(normalizedNormal, rimLightDir, 3.0);

      #ifdef MATCAP
        vec3 nvz = vec3(-normalizedViewDir.z, 0.0, normalizedViewDir.x);
        vec3 x = normalize(nvz);
        vec3 y = cross(normalizedViewDir, x);
        vec2 matcapUv = vec2(dot(x, normalizedNormal), dot(y, normalizedNormal)) * 0.495 + 0.5;
        inspectionColor *= texture2D(matcap, matcapUv).rgb;
      #endif
    }

    #ifndef VIDEO
      if (lightMapIntensity > 0.0) {
        irradiance *= lightMapSample * lightMapIntensity;
      }
    #endif

    if (aoMapIntensity > 0.0) {
      float ambientOcclusion = (texture2D(aoMap, vUv2).r - 1.0) * aoMapIntensity + 1.0;
      irradiance *= ambientOcclusion;
    }

    irradiance = mix(irradiance, inspectionColor, uInspectionFactor);

    float opacityResult = opacity;
    #ifdef IS_TRANSPARENT
      opacityResult *= mapSample.a;
    #endif
    #ifdef USE_ALPHA_MAP
      vec2 alphaMapUv = (alphaMapTransform * vec3(vUv, 1.0)).xy;
      opacityResult *= texture2D(alphaMap, alphaMapUv).r;
    #endif
    if (opacityResult <= 0.0) discard;

    gl_FragColor = vec4(irradiance, opacityResult);

    #if defined(GLASS) || defined(GODRAY) || defined(MATCAP)
      vec2 shiftedFragCoord = gl_FragCoord.xy + vec2(2.0);
      vec2 checkerPos = floor(shiftedFragCoord * 0.5);
      float pattern = mod(checkerPos.x + checkerPos.y, 2.0);
    #endif

    #ifdef GLASS
      const vec2 glassScale = vec2(0.75);
      const vec2 glassOffset = vec2(0.125);
      const vec2 viewDirScale = vec2(-0.25, 0.25);
      vec2 glassUv = vUv * glassScale + normalizedViewDir.xy * viewDirScale + glassOffset;
      vec4 reflexSample = texture2D(glassReflex, glassUv);
      if (reflexSample.a > 0.0) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, reflexSample.rgb, 0.075);
      }
      gl_FragColor.a *= pattern;
    #endif

    #ifdef GODRAY
      gl_FragColor.a *= pattern * uGodrayOpacity * uGodrayDensity;
    #endif

    #ifdef MATCAP
      if (glassMatcap) gl_FragColor.a *= pattern * uInspectionFactor;
    #endif

    #ifdef FOG
      float fogDepthValue = min(vMvPosition.z + fogDepth, 0.0);
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fogDepthValue * fogDepthValue);
      fogFactor = clamp(fogFactor, 0.0, 1.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
    #endif
  }
`

type SourceLikeMaterial = THREE.Material & {
  alphaMap?: THREE.Texture | null
  color?: THREE.Color
  emissive?: THREE.Color
  emissiveIntensity?: number
  emissiveMap?: THREE.Texture | null
  map?: THREE.Texture | null
  opacity?: number
  transparent?: boolean
}

function addDefine(defines: Record<string, string>, enabled: boolean, name: string) {
  if (enabled) defines[name] = ''
}

export function createOriginalEnvironmentMaterial(
  sourceMaterial: THREE.Material,
  features: OriginalMaterialFeatures = {}
) {
  const source = sourceMaterial as SourceLikeMaterial
  source.map?.updateMatrix()
  source.alphaMap?.updateMatrix()

  const defines: Record<string, string> = {}
  addDefine(defines, Boolean(source.map), 'USE_MAP')
  addDefine(defines, Boolean(source.alphaMap), 'USE_ALPHA_MAP')
  addDefine(defines, Boolean(source.alphaMap || source.transparent), 'IS_TRANSPARENT')
  addDefine(defines, Boolean(source.emissiveIntensity && !source.emissiveMap), 'USE_EMISSIVE')
  addDefine(defines, Boolean(source.emissiveMap), 'USE_EMISSIVEMAP')
  addDefine(defines, Boolean(features.glass), 'GLASS')
  addDefine(defines, Boolean(features.godray), 'GODRAY')
  addDefine(defines, features.fog !== false, 'FOG')
  addDefine(defines, Boolean(features.matcap), 'MATCAP')
  addDefine(defines, Boolean(features.video), 'VIDEO')
  addDefine(defines, Boolean(features.outdoor), 'OUTDOOR')
  addDefine(defines, Boolean(features.city), 'CITY')

  const material = new THREE.ShaderMaterial({
    name: ORIGINAL_ENVIRONMENT_MATERIAL,
    defines,
    uniforms: {
      baseColor: { value: source.color?.clone() ?? new THREE.Color(1, 1, 1) },
      map: { value: source.map ?? null },
      mapMatrix: { value: source.map?.matrix.clone() ?? new THREE.Matrix3().identity() },
      mapRepeat: { value: source.map?.repeat.clone() ?? new THREE.Vector2(1, 1) },
      lightMap: { value: null },
      lightMapIntensity: { value: 0 },
      lampLightmap: { value: null },
      lightLampEnabled: { value: false },
      aoMap: { value: null },
      aoMapIntensity: { value: 0 },
      opacity: { value: source.opacity ?? 1 },
      alphaMap: { value: source.alphaMap ?? null },
      alphaMapTransform: { value: source.alphaMap?.matrix.clone() ?? new THREE.Matrix3().identity() },
      emissive: { value: source.emissive?.clone() ?? new THREE.Color(0, 0, 0) },
      emissiveIntensity: { value: source.emissiveIntensity ?? 0 },
      emissiveMap: { value: source.emissiveMap ?? null },
      fogColor: { value: new THREE.Color(0.2, 0.2, 0.2) },
      fogDensity: { value: 0.05 },
      fogDepth: { value: 9 },
      matcap: { value: null },
      glassMatcap: { value: false },
      glassReflex: { value: null },
      uGodrayOpacity: { value: features.godray ? 0.18 : 0 },
      uGodrayDensity: { value: 0.75 },
      uOutdoorTint: { value: new THREE.Color(1, 1, 1) },
      uOutdoorEmissive: { value: 1 },
      nightMap: { value: null },
      uCityNight: { value: 0 },
      uCityActivity: { value: 1 },
      uInspectionFactor: { value: 0 },
      uDirectSun: { value: 1 },
      uFloorAmbient: { value: null },
      uFloorAmbientReady: { value: false }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: source.side,
    transparent: Boolean(
      (source.opacity ?? 1) < 1
      || source.alphaMap
      || source.transparent
      || features.glass
      || features.godray
    ),
    depthWrite: !(features.glass || features.godray),
    blending: source.blending
  })

  material.customProgramCacheKey = () => `${ORIGINAL_ENVIRONMENT_MATERIAL}:${Object.keys(defines).sort().join(',')}`
  return material
}

export function isOriginalEnvironmentMaterial(material: THREE.Material): material is THREE.ShaderMaterial {
  return material instanceof THREE.ShaderMaterial && material.name === ORIGINAL_ENVIRONMENT_MATERIAL
}
