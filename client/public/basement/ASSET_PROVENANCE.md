# Soyverse Basement asset provenance

This directory contains assets used by the local `/basement` prototype.

## Authorization

On 2026-12-07, the project owner explicitly confirmed that the referenced
Basement Studio assets may be copied, modified, branded as Soyverse material,
and published as part of this project. Keep the underlying permission or
license record with the project owner; this file does not replace that record.

## Model mapping

| Local file | Source | Soyverse treatment |
|---|---|---|
| `assets/soyverse-office.glb` | `https://basement.studio/3d/models/office-077b4007.glb` | Architectural geometry and the primary coordinate system. |
| `assets/officeItems-d6e81382.glb` | `https://basement.studio/3d/models/officeItems-d6e81382.glb` | Office props and display objects. |
| `assets/officeWireframe-d770f1ee.glb` | `https://basement.studio/3d/models/officeWireframe-d770f1ee.glb` | Exact loading-only voxel/wireframe geometry; rendered locally with the recovered reveal and pointer-flow shaders. |
| `assets/outdoor-7e5bd72e.glb` | `https://basement.studio/3d/models/outdoor-7e5bd72e.glb` | Exterior environment visible through the office openings. |
| `assets/godrays-f4cbda2b.glb` | `https://basement.studio/3d/models/godrays-f4cbda2b.glb` | Transparent additive light-volume geometry. |
| `assets/outdoorCars-d9030620.glb` | `https://basement.studio/3d/models/outdoorCars-d9030620.glb` | Exterior car geometry. |
| `assets/routingElements-dbc4fd71.glb` | `https://basement.studio/3d/models/routingElements-dbc4fd71.glb` | Preserved locally for route-bound verification; hidden because Soyverse uses accessible DOM hotspots. |
| `assets/character-model-daed86d4.glb` | `https://basement.studio/3d/models/character-model-daed86d4.glb` | Reconstructed as eight skinned actors at the public source-space placements, with the matching clips, face/body morphs, hair/lens variants and local texture atlases. |
| `assets/pet-model-6725223c.glb` | `https://basement.studio/3d/models/pet-model-6725223c.glb` | Pet geometry, public textures and the `PURE-Idle` / `BOSTON-Idle` clips; Boston retains the source `0.4` idle speed. |
| `assets/basketball-net.glb`, `assets/basketball.glb` | Public Basement Studio basketball assets | Used by the local 24-second basketball game; scores remain local and are never submitted to the source leaderboard. |

The source model SHA-256 at import time is
`077B4007A299E1C8395A5F0BD0C70431FCF1F70BFC948503719F67B52D1A2350`.

Every copied resource, byte size and SHA-256 is recorded in
`ORIGINAL_ASSET_MANIFEST.json`. It currently covers 73 environment resources:
models, 18 KTX2 bake groups and their AO maps, matcaps/reflections, screen video
files, character/pet textures, supporting environment textures and the two
original Geist Latin font subsets used by the canvas interface.

## Loading animation mapping

- The public app does not use a loading video. It starts an OffscreenCanvas
  worker, loads `officeWireframe-d770f1ee.glb`, and renders `SM_Solid_1` with
  a GLSL3 voxel/noise reveal plus a 1024px half-float pointer-flow feedback
  buffer. When the main scene reports ready, `uScreenReveal` removes the
  wireframe over one second before the loading canvas is released.
- Soyverse keeps that model, shader math, camera presets, 0.2-second reveal
  delay, one-second exit and interactive pointer wave. The implementation runs
  in its own local Three.js canvas rather than importing the source Next.js
  worker chunks, avoiding a runtime dependency on another deployment.

## Lighting and postprocessing mapping

- `bakes/` contains the source KTX2 lightmaps and AO images. Their exact mesh
  mapping is represented by `basement_original_config.ts`.
- Runtime lightmaps use `NoColorSpace`, linear filtering and intensity `1`,
  matching the public implementation's bake setup.
- The local postprocessing pass reproduces the public values: contrast `1`,
  brightness `0.31`, exposure `0.54`, gamma `0.73`, vignette `0.8/0.75`, and
  bloom strength `0.15`. Ambient bloom is skipped because the source threshold
  is `10` (visually inactive); the local `GLOW` mode enables the stronger pass.
- The main render target now matches the public pipeline: `HalfFloatType` with
  `LinearSRGBColorSpace`, nearest filtering, no renderer tone mapping, then an
  explicit `SRGBColorSpace` screen output.
- Environment meshes use a local reconstruction of the public global shader's
  normal path: base map, emissive, KTX2 lightmap, AO, glass reflection,
  Godrays, video, fog and inspection/matcap branches. The previous local
  desaturation and per-channel warm balance have been removed so Ambient mode
  follows the public shader's color math directly.
- The exact public `doubleSideElements` list is applied before material
  reconstruction. This is required for the reverse sides of stair, ceiling and
  upper-floor meshes to remain visible from every recovered camera preset.
- The source `GR_Home` and `GR_About` volumes retain the public route-dependent
  0.5-second ease-in-out visibility rule. `SM_06_01` through `SM_06_07` use
  `textures/lamp-extraLightmap-94076bfb.ktx2`, matching the public BLOG lamp
  target list and restoring the warm depth visible beyond the HOME staircase.
- `textures/arcade-idleScreen-7c248ce4.mp4` is the public idle cabinet video.
  The local arcade screen uses the recovered orange tint, brightness,
  scanlines and horizontal interference while remaining non-interactive.
- Weather is session-driven rather than user-controlled: each new browser
  session chooses `clear` or `rain` once and keeps it for that session. Local
  time selects `day` from 06:00–17:59 and `night` otherwise; the former manual
  CLEAR / RAIN / NIGHT controls are no longer rendered.
- Rain uses the public scene's three source-space planes (`[3,3,-2]`,
  `[0,5,2]`, `[1,5,5]`), repeat scales `2/4` and vertical speeds `1.5/3`.
  Office geometry therefore occludes it and rain appears through exterior
  windows instead of as a full-screen postprocessing pass.
- Soyverse UI, copy, navigation, basketball scoring and staircase content remain
  local even where the authorized rendering logic is reproduced.

## Camera and hotspot mapping

- Seven local camera presets are transformed from the public scene
  configuration into the centered and scaled Soyverse model coordinate system:
  Home/FOYER, Services, Showcase, Lab, People, Basketball and Blog.
- All 16 usable route regions are calculated at runtime from the exact named
  meshes in `routingElements-dbc4fd71.glb`; the routing model remains visually
  hidden while accessible DOM buttons project every source triangle into an
  invisible SVG hit surface. Hover visuals are rendered from cloned source
  geometry with the public routing vertex/fragment shaders, the original
  `0.16s circOut` border reveal and the original 8px plus-point shader.
- `Game_Hover` opens Basketball and `Laboratory_Hover` opens Lab. Two separate
  Services entrances and both Lab return surfaces remain separate hit regions.
- `BASKETBALL` uses the public camera `[5.2, 1.65, -7.7]`, target
  `[5.2, 2.2, -12]`, FOV `50`, plus local scoring and the source hoop,
  backboard geometry and board art.
- The public Showcase, Services, People, Blog and Lab camera presets and route
  topology are preserved before any later Soyverse content redesign.

## DCC editing

- All ten GLBs can be imported directly into Blender 4.2+ and already share one
  source coordinate system. `tools/blender/import_basement_scene.py` imports and
  groups them into a single `.blend` scene without recentering individual files.
- External KTX2 lightmaps and the web global Shader require a Blender-side node
  reconstruction or texture conversion; they are not silently baked into GLB.

## Decoder mapping

The Basis and Draco decoder files under `decoders/` come from
`three@0.180.0/examples/jsm/libs`. Three.js is MIT licensed. These decoder
files are runtime dependencies for the GLB's `KHR_texture_basisu` and
`KHR_draco_mesh_compression` extensions.

## Interface component provenance

- `fonts/geist-latin.woff2` and `fonts/geist-mono-latin.woff2` are the exact
  public font subsets requested by the source page. Route cursor labels use the
  source `Geist 600 / 13px / 16px` template and original `Go to ...` copy.
- The top-left and in-scene replacement brand text is `Soy-Verse`; the main
  source Basement logo remains replaced. The architectural `Signal` door sign,
  `SM_Signals` glass-room wayfinding and small basketball board retain their
  source art because they are part of the restored environmental detail.
- The in-scene sign keeps the original `SM_LogoBasement` plane transform and
  public material behavior: transparent map, white emissive color and emissive
  strength `10` through the reconstructed global Shader. Its local text mask
  uses the source Geist face with an outlined/dithered light treatment.
- `client/src/components/reactbits/SplitFlapText.tsx` and
  `SplitFlapText.css` are adapted from the MIT-licensed ReactBits Split Flap
  Text component: `https://reactbits.dev/text-animations/split-flap-text`.
- These files remain available from the earlier prototype but are no longer
  mounted by route hotspots after the exact original cursor template replaced
  the interim split-flap label.

## Maintenance rules

- Do not restore hidden source-brand meshes without reviewing the page in all
  seven Soyverse camera states.
- Keep public filenames stable; the loader and production cache depend on them.
- When replacing the model, update the source URL, SHA-256, node filtering,
  camera presets, screenshots, and production bundle evidence together.
