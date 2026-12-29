# Graphics overhaul v1.5: analysis, art direction, engine decision

## 1. Why v1.4 looked dated
Found by reading the renderer and by comparing pictures of the running game with the four references.

| What one saw | Cause in the code of v1.4 | What v1.5 does |
|---|---|---|
| Flat, "game engine 2005" light | `WebGLRenderer` drew straight into an 8-bit canvas. Fixed exposure 1.2, no high dynamic range, no post-processing | The scene is drawn into 16-bit floating-point targets, the eye adapts, AgX tone curve at the very end |
| Shade without form | One hemisphere light for all shade | Light of the sky measured from the physical sky, occlusion by horizon search, one bounce of light from the previous frame |
| Blurred or missing shadows past a few houses | One 104 m shadow box | Up to three nested maps (13, 52 and 210 m half width on High) blended with a dither |
| Painted sky, black reflections | Colour gradient, 2D noise clouds; the sky sphere (4900 m) was clipped by the reflection camera (3000 m) | Rayleigh, Mie and ozone scattering, ray-marched clouds with their own shadow on the land, sun disc, moon with phases, stars, ranges of mountains on the horizon |
| Plastic people | Heads and bodies modelled from lofted ellipses, painted texture | Scanned geometry with photographed skin and cloth, hair strands, eyes with cornea, skin that lets light through at the ears and nose |
| Repeating, synthetic walls and ground | Twenty surfaces computed from noise | Twenty-four photographed surfaces with measured relief; ground blended by height with ruts, hoofprints and puddles |
| Cartoon trees | Leaves drawn with canvas strokes | Boughs, leaves, grass and flowers photographed from scanned plants; trunks grown limb by limb |
| Shimmering edges | MSAA of the canvas only | Temporal anti-aliasing with history clipping; FXAA and MSAA stay available |

## 2. Art direction
Year 1895, a fictional county. The four supplied pictures decide mood, wear, density of props and faces; they are references, not textures.

* **Palette** (linear values derive from these): weathered wood `#78654F`, dry earth `#967D60`, wet mud `#514035`, dry grass `#A99B68`, grass `#65704A`, pine `#364B39`, sandstone `#B28B69`, rust `#80533E`, charcoal `#302D29`, sky `#7FA9CA`.
* **Light.** The sun and the sky are the only light by day; no coloured fill. Warm lamps against a dark blue night. White balance is slightly cool so that dust and wood do not turn sepia.
* **Wear.** Nothing is new. Paint peels where rain reaches it, mud climbs the lowest boards, roads are bare where wheels and hoofs go.
* **People.** Pores, wrinkles, asymmetry, stubble, dirt on cuffs and knees. No smooth plastic skin, no glamour.
* **Avoid.** Cartoon shapes, saturated colours, generic houses, visible tiling, things popping into view, effects that call attention to themselves.

## 3. What the engine can and cannot do
The game runs on three.js 0.188 over WebGL 2, in the browser and, packaged with Electron, as a Windows program. **It is not Unreal Engine**: there is no Nanite, no Lumen, no MetaHuman, no hardware ray tracing and no DLSS or FSR here, and none of them is claimed anywhere in the game.

| Asked for | In v1.5 | Honest limit |
|---|---|---|
| PBR | Metal/roughness model for every material, measured relief | Tiled surfaces of 1024 px per 2 m; no unique texture per building |
| Global illumination | One bounce from what the screen shows, light of the sky, daylight through windows into the room one stands in | Light from things outside the picture is missing; not a full solution as in Lumen |
| Reflections | Search in the picture on wet ground, glass, water and polished wood; the sky behind it | What is not on screen cannot be mirrored |
| Ambient occlusion | Horizon search with a bitmask in half resolution, filtered over time | Thin objects can leave a faint halo |
| Shadows | Nested maps up to 4096 px, soft edges | Lamps and fires cast no shadow maps |
| Fog and shafts | March through the sun's shadow map, halo of lamps | Air has no smoke simulation |
| Sky | Scattering table and ray-marched clouds spread over frames | Clouds are a picture on a dome; one cannot fly into them |
| Temporal smoothing | Jitter, reprojection, clipping of the history | Moving people, horses and carts are followed as whole bodies (fourteen at once); their limbs have no motion vectors of their own |
| Cloth | Skirts, coats and hair follow with springs | No collision of cloth with cloth |
| Streaming | Look-ahead by speed, time budget per frame, one dithered change of detail | JavaScript builds geometry on the main thread |

## 4. Proposal for a change of engine (needs approval, nothing was migrated)
**A. Stay on WebGL 2 (this version).** Everything above works in every current browser. Ceiling: no compute shaders, so culling, clustered lights, virtual geometry and denoisers stay on the processor or are impossible.

**B. three.js with WebGPU.** Same code base, saves, missions and world. The shaders of materials, sky and post-processing (about 1200 lines of GLSL) must be rewritten in TSL or WGSL. Gains: compute shaders, culling and grass on the graphics card, clustered lamps with shadows, better filtered global illumination. Risk: WebGPU is still missing on some systems, so the WebGL path has to live on beside it. Estimate for one developer: 6 to 10 weeks.

**C. Unreal Engine 5.** The only one of the three that gives Nanite, Lumen, virtual shadow maps and MetaHuman. The simulation (TypeScript), interface, missions, dialogue and all content pipelines would have to be written again; the browser version would end, and saves would need a converter. Needs a licence agreement, a Windows workstation with a strong graphics card and people who make characters, animation and environments. Estimate: 9 to 18 months for a small team before it reaches the content of today.

**Recommendation.** Keep A as the released game. If the goal is a real AAA picture and not the best possible browser picture, decide for C on its own merits with a separate prototype of one street; B is worth it only if the browser stays the main platform.
