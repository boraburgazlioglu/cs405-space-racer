# Space Racer — CS405 Project 2

GitHub repository: <https://github.com/boraburgazlioglu/cs405-space-racer.git>

A 3D space racer in Three.js r187 (WebGPURenderer + TSL). Fly from the start point to the planet,
shoot the asteroids on the way and reach the planet before you lose your three lives.

## How to run

```
npm install
npm run dev
```

Then open the address Vite prints (normally <http://localhost:5173>) in a current Chrome or Edge.
`three` is pinned to `0.187.0` in `package.json`. All textures are generated in code when the page
loads, so it needs no extra files and works offline once `npm install` has run.

## Controls

| Key | Action |
|---|---|
| ← ↑ → ↓ | steer left / up / right / down |
| W / S | faster / slower (speed stays between 30 and 85 m/s, the ship never stops) |
| Space | fire the laser (hold for auto fire, 0.18 s between shots) |
| C | switch chase / cockpit view (animated along a Bézier curve) |
| P | pause |
| G | God mode: drag to look, W A S D move, Q / E down / up, Shift faster; G again flies back and resumes |
| R | restart without reloading the page |
| Enter | start the game on the start screen (also skips the intro) |

## Game rules

- The planet is 6000 m ahead (radius 400 m). The run is won when the ship enters the sphere of
  1.5 × the planet radius, which is 5400 m from the start: 64 s at full speed, 180 s at minimum speed.
- 90 asteroids between 350 m and 5300 m. Every asteroid destroyed by the laser gives one point.
- An asteroid that hits the ship costs one life and is destroyed; the ship is then invulnerable for
  2 s and blinks. At zero lives the game is over.

## Files

| File | What is in it |
|---|---|
| `src/main.js` | renderer, scene, lights, sky, planet, post-processing, radar, game states, input, game loop |
| `src/ship.js` | the ship's scene graph and its animation |
| `src/asteroids.js` | asteroid field: three instanced meshes, per-instance transforms and colours, radar markers |
| `src/laser.js` | laser bolts, fire rate, swept (segment) hit test against the asteroids |
| `src/collision.js` | sphere–sphere and segment–sphere tests |
| `src/bezier.js` | de Casteljau evaluation, derivative, piecewise C¹ path |
| `src/cameras.js` | intro fly-in, chase camera, cockpit view, view transition, God mode camera |
| `src/effects.js` | explosions: fragments (instanced) and flash sprites |
| `src/textures.js` | all textures, drawn on 2D canvases: sky, planet, city lights, rock + normal map, hull + normal + emissive, laser alpha, flash |
| `src/noise.js` | random numbers and 3D value noise used by the textures and the asteroid shapes |
| `src/hud.js` | HUD and the start / pause / game over / win screens |

## Technique table

| ID | Technique | Where in the code | Where it shows in the game |
|---|---|---|---|
| T1 | UV-mapped textures, correct colour spaces | `textures.js` `colourTexture()` (sRGB) and `dataTexture()` (NoColorSpace = linear); `ship.js` `makeShip()` hull material; `main.js` `rockMat` | panel texture with "SR-7" on the ship, rock texture on the asteroids |
| T2 | Planet: equirectangular texture, spherical mapping from object-space position in TSL, seam fix | `main.js` `sphUV()`, `wrapped()`, `planetMat.colorNode` (uses `positionGeometry`) | the planet ahead; texture stays on the surface while the planet turns, no line at the seam |
| T3 | Sky sphere (stars + nebula) | `textures.js` `paintSky()`; `main.js` `sky` (BackSide, no depth write, follows the camera) | background everywhere, also in God mode |
| T4 | Normal maps | `textures.js` `paintRock()` and `paintHull()` → `heightToNormal()` | craters on the asteroids, panel grooves and rivets on the ship |
| T5 | Mipmaps | `textures.js` `setup()`: `generateMipmaps`, `LinearMipmapLinearFilter`, anisotropy | distant asteroids and the planet do not shimmer |
| T6 | Textures other than base colour | emissive: `paintHull()` emissive map (cockpit lights, orange stripe), `paintPlanet()` city lights as `planetMat.emissiveNode`; alpha: `paintLaser()` (laser `alphaMap`), `paintFlash()` (explosion sprite) | glowing ship lights, city lights on the night side, soft laser bolts, explosion flash |
| S1 | Scene graph ≥ 3 levels with animated parts | `ship.js` root → hull → wing → engine → flame → cone | flames flicker and grow with speed, radar dish turns, hull banks and pitches when steering |
| S2a | Intro fly-in, piecewise cubic Bézier, C¹ at the joint | `bezier.js` `PiecewiseBezier`; `cameras.js` `startIntro()`, `updateIntro()` | after Enter on the start screen |
| S2b | Chase camera: position and look-at trail the ship on Bézier curves | `cameras.js` `follow()`, `update()` | normal play |
| S2c | Second view (cockpit), transition on a Bézier curve in the ship's frame | `cameras.js` `switchView()`, `startTransition()`, `stepTransition()` | key C |
| S3 | Star light + PBR, day/night boundary | `main.js` `sun` (DirectionalLight), `MeshStandardNodeMaterial` everywhere, `star`, `night` node | lit side of the planet, terminator with city lights on the dark side |
| S4 | God mode | `main.js` key G, game clock `dt = 0` when frozen; `cameras.js` `startFree()`, `turnFree()`, `updateFree()`, `startReturn()` | key G |
| 3.3 | Instancing | `asteroids.js` 3 × `InstancedMesh` with `setMatrixAt` / `setColorAt`; `effects.js` fragments; radar markers | the asteroid field (3 draw calls for 90 asteroids) |
| 3.3 | Multi-pass post-processing | `main.js` `RenderPipeline`: scene pass → bloom → speed blur + vignette + red hit flash + radar in the final pass | glow on lasers, engines and star; blur at high speed; red edges when hit |
| 3.3 | Render-to-texture radar | `main.js` `radarRT`, `radarCam` (orthographic, layer 1), markers on layer 1, composited in the final pass | the round radar in the top right corner |
| TSL | Own TSL code | `sphUV`, `wrapped`, `night` mask, all post-processing nodes in `main.js` | planet, sky, screen effects |

## Assets

No downloaded assets. Every texture is drawn in `src/textures.js` on a 2D canvas when the page loads
(value noise, gradients, simple shapes). The ship and the asteroids are built from Three.js geometries
in code.

## Reused code

From the CS405 Week 9 race game (`race/lib.js` and `race/steps/step10.js`):

- `rng` (mulberry32) and `noise3` (3D value noise) in `noise.js`;
- `sphUV` and the seam fix `wrapped` in `main.js`;
- the free camera (yaw / pitch from the current view, drag to look, W A S D / Q / E / Shift) in `cameras.js`;
- the structure of the post-processing pipeline (speed blur, bloom, vignette, minimap composited with `select`) in `main.js`;
- the way a sky texture is painted per texel from a direction (`paintSky`, `paintPlanet` follow `paint.sky`).

## AI use

I used Claude (Anthropic) in VSCode for this project.

| What I asked | What I kept |
|---|---|
| Build the game from the specification on top of the Week 9 race code (ship, asteroids, laser, collisions, Bézier cameras, God mode, textures, post-processing, radar) | Most of the code in `src/` comes from this. I ran and tested it in the browser. |
| Make the game harder: flying straight without input never got hit | Asteroid count 66 → 90 (`asteroids.js`, `main.js`); half of them placed near the centre line instead of about a third (`asteroids.js` `reset`) |
| Make the engine flames smaller: the bloom glow covered half the ship | Flame colour (3.2, 1.4, 0.45) → (1.6, 0.75, 0.3), opacity 0.9 → 0.75, thinner and shorter cones that grow less with speed (`ship.js`) |
| Make the laser bolts visible from behind the ship | Bolt planes 0.7 × 9 m → 1.4 × 14 m, colour (5, 0.6, 0.4) → (8, 1.2, 0.8) so they bloom more (`laser.js`) |
| Fix the red hit flash that stayed on screen in God mode | The flash now fades with real frame time instead of the game `dt`, which is 0 in God mode (`main.js` game loop) |
| Move the chase camera back a little | Chase offset (0, 4.2, 15) → (0, 5, 17) (`cameras.js` `VIEWS`) |
| Draft the report | The first version of the report |
| Explain the code and the maths behind it (Bézier curves, collision tests, spherical mapping, mipmaps, colour spaces, normal maps) | Used to study the code for the demo |