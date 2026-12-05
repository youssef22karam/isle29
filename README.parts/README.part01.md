# Isle 28 — the beach, the sun, the river mouths and the deep

An endless procedural archipelago rendered entirely with WebGPU (React + Vite + Tailwind shell, single-file build).

```
npm install
npm run build        # -> dist/index.html (everything inlined)
```

This revision fixes five things. None of them adds a pass, a render target or a texture lookup on the open sea.

| what was seen | what it was | what it is now |
| --- | --- | --- |
| **Surf in ruled stripes across a flat beach, puddles of swash with no way to the sea, lines under the first trees** | The swash asked one question of the sand: *how high is it?* Anything lower than the run-up was under water — a whole flat at once, with nothing left to tell one point from the next but the front's lobes, which depend only on the place along the swell's crest: stripes. A hollow behind the berm flooded through the sand. | The shore field now carries, for every land cell, **how far the water has to travel to get there**: a shortest-path walk from the still water line whose cost is the way over the sand, never less than the height at the beach's slope, and which pays for every rise it crosses (`world/ShoreField.js`). The shader takes the larger of that and the sand's exact height (`shoreSwashAt`). Steep beach: nothing changes (the check tool's swash is the same to the centimetre). Flat beach: the front runs a wave's reach and stops, lobed. Behind a berm: dry until the berm is overrun. |
| **The sun was a white dot** | It was drawn the true size, half a degree, and nothing else. | The disc, limb-darkened, plus the glare an eye or a lens lays round it: a bloom that swallows the disc's rim, a 1/angle² corona, soft rays (`SKY_SUN_WGSL` in `sky/Sky.js`). Arithmetic only, within 23° of the sun; every other sky pixel leaves at the first comparison, *before* the transmittance lookup the old disc made for all of them. |
| **A ruled line where a river meets the sea; waves vanishing at it** | Estuary cells counted as river outright, so the sea's sheet ended across the mouth with half its foam still on it; each sheet laid its own ripples at its own strength; and the surf's exposure was read from 10 m body-code blocks. | The estuary is a wide gradient held just under a half (`InlandWater.js`): brackish water of the sea's sheet, along which swell, surf and foam die out and the colour turns. Both sheets work the surface out by **one expression** across the hand-over — both waters' ripples weighed by one number, the same roughness, no foam (`waterHandOver`, `waterSeaShare`). The surf's exposure is blurred over ~20 m. |
| **The sea was 40 m deep, everywhere** | The islands' datum: a plain at −40 m. | Where the islands' own apron has sunk below 22 m, [seakelp2](https://github.com/youssef22karam/seakelp2)'s bathymetry takes over (`ArchipelagoData.deepSea`): basins at 60 – 70 m, canyons past 100 m, trenches to about 215 m. Its seamounts never raise the floor, so no beach changes. The kelp world already had the deep-water plants and the terrain-following chunks; a faint blue twilight keeps the deep dim rather than black. |
| **Sand as white as paper** | Coral-sand albedo of 0.5 – 0.7 under a tropical sun burns out. | Warm quartz-and-shell sand at a third to a half (`SAND` in `TerrainShading.js`; albedo 0.28 – 0.51, it was 0.59 – 0.83), and the marks a beach carries: tonal drifts, hand-span wind ripples with a lee face that stand up in the light, heavy-mineral streaks along the contours, crab pits, single dark grains and shell (`SAND_MARKS`). In the ground shader that is actually drawn (`GROUND_SURFACE`, `terrain/ReliableSurface.js`) they read other channels of the four detail samples it already took: not one lookup more. The far islands' beaches (`HorizonTerrain.js`) take the same colour. |

Checked without a GPU: `tools/water-check.mjs` (every water shader through Dawn, the wave module executed in an
interpreter) and `tools/marine-check.mjs` pass; the sun and the ground surface were compiled through Dawn on their own.
Not run in a browser here — see the notes that came with this revision.

---

# Isle 27 (the previous revision's notes, kept)


An endless procedural archipelago rendered entirely with WebGPU (React + Vite + Tailwind shell, single-file build).

```
npm install
npm run build        # -> dist/index.html (everything inlined)
```

This revision changes no feature and adds one switch. It fixes four things the storm sea did wrong, and takes most
of the cost out of the water — which is where the frame was going.

## What was wrong, and why

| what was seen | what it was | what it is now |
| --- | --- | --- |
| **A faded veil of dots over the tops of big waves** | Whitecaps came from three sources; the third laid foam over the whole upper part of every tall wave in a storm, at one fixed thinness — and foam at a fixed thinness is exactly the foam texture's cell pattern: dots. | That source is gone. The other two (the wind's chop, crests about to fold) now cover by their own amount, as the surf's foam does: whole where dense, breaking into lace at the edge. |
| **Kelp standing out of the sea in every trough** | The plants were held 18 cm under the *still* water line. The surface drops metres below that. | Every point of a plant rides the orbit of the water round it — the same wave trains the sheet is moved by — fully near the surface, less with depth, not at all at the holdfast; what would still stand above is laid over, as a canopy lies on the water, trailing down the swell. The kelp sways with the swell and stays under it (`seaOrbit`). |
| **Water and foam on the banks of lakes and rivers, in the grass** | It was never the lake: it was the *sea's swash*. A wave's run-up was `2.1 x amplitude`, a rule written for one small beach. At a storm's amplitudes it climbed **4 – 7 m** above sea level, so every low bank within reach of the coast was "beach". | The run-up bends over toward 1.0 m for large waves, as on a real beach (`swashRunup`). And the swash is the sea's alone: none of it where the ground belongs to a lake, river or marsh. |
| **Surf running into the forest, in lines** | The same 4 – 7 m: the first trees stand at 1.35 m. The lines were its three-wave trail drawn along the height contours of the whole island. | The swash tops out at 1.07 m in the heaviest storm (it reaches 0.80 m in the check below); its trail is on the beach face. |

## Where the frame was going

Found by reading what each pixel is asked to do, then confirmed by counting it (`tools/water-check.mjs`):

1. **Every pixel of the sea took the sine and cosine of all 22 wave trains** to find its slope — although the
   vertices round it, a few centimetres apart next to the eye, had just taken the very same ones to move the water.
   The slope is now shared out: a train with 20 or more vertices along each of its waves is the mesh's (summed
   per vertex from sines it takes anyway, carried to the pixels by the rasteriser); a train with fewer than 10 is
   the pixel's; between, they hand over. From a boat a pixel now takes **1.2 trains on Light, 0.8 on Balanced,
   0.5 on High — of 22**. The sum is the same to 1e-7 (checked).
2. **Every pixel of dry sand under the "beach stand-in" ran the whole water shader and was then thrown away** —
   the waves, the reflections, the refraction lookups, the scattering — on its very last line. With the swash
   allowed 7 m up the island that was most of the screen on any beach. Those pixels now leave before any of it,
   and the stand-in covers ground to 1.26 m instead of 6.96 m.
3. **The surf asked for the same sand bar three or four times per pixel** (five sines each), and shaped every
   wave as a breaker. Asked once now; and well outside the break — most of a surf zone's width — the wave is
   its plain trochoid, with no whitewater to look for. These are identities, not approximations: the shader still
   agrees with the processor's copy to 0.1 mm.
4. **Six always-visible controls blurred the 3D canvas behind them** (`backdrop-filter`): the page has to read
   the canvas back and filter it again for each of them, every frame. They are plain translucent panels now. The
   HUD also wrote the same styles and texts to the page every frame; it writes them when they change.

What was looked at and left alone: the terrain already takes a cheap path for the seabed; the environment probe
already spreads its refresh one step a frame; sun shadows are already off on Light.

## Dynamic resolution (menu -> Quality; off by default)

A switch, remembered once chosen. On, the tier's height (720 / 1080 / 1440 lines) is the *most* the frame is drawn
at: when frames take longer than 30 a second allows, the height comes down — as far as it takes, never under half —
and goes back up when there is room. It averages frame times over ~0.7 s, ignores hitches, moves in steps of 1/24
of the tier's height, and — because a 60 Hz display shows "30" for anything between 17 and 33 ms of work — probes
one step up after a few steady seconds, backing off if that costs the frame rate (`core/DynamicResolution.js`).

## Checked without a GPU

```
npm i --no-save webgpu wgsl_reflect
node tools/water-check.mjs        # 36 checks; the new ones are below
```

Besides compiling every water and kelp shader through Dawn and drawing whole frames, the tool now **executes the
new shader code** and holds it against the references:

- *the surface shared out between the mesh and the pixels is `seaSurface`'s own* — at 140 places and mesh spacings
  from 5 cm to 8 km: the same parcel, the slope to 9e-8, the Jacobian to 1e-7;
- *a storm's swash climbs the beach, not the island* — at storm x 2.5, over three waves: no water, wet sand or
  stranded foam above 1.13 m; the run-up rule is the same in the shader and on the processor;
- *the kelp under the waves* — the plants' own shader code, fed what the page feeds it, against the processor's
  copy of the drawn surface: 7,700 points of plants in 4 – 48 m of water, from a clear day to storm x 2.5 — none
  above the surface (the closest 0.36 m under it), none under its own bed, and the holdfasts do not move (a
  plant leans from the bed up). Held under the still water line as before, a tenth of them stood out of the sea.

What a check cannot show is the picture: the whitecaps' new look and the frame rate on a given phone are to be
judged on the device.

| file | what changed |
| --- | --- |
| `src/isle/water/WaveWGSL.js` | `seaDisplaceV` / `seaSurfaceF` (the shared-out surface), `shoreRunup`, the surf's shortcuts; `seaDisplace` / `seaSurface` stay as the references |
| `src/isle/water/SheetMaterial.js` | vertex: one walk over the trains for motion and slope; fragment: early leave for empty stand-in pixels, swash kept off fresh water, whitecaps |
| `src/isle/water/SeaState.js` | trains listed longest first; `swashRunup`, `SHORE.runupMax` |
| `src/isle/water/WaterSheets.js` | `kelpSea()`: the open sea as the kelp's shaders take it |
| `src/isle/marine/SeakelpShaders.js`, `Marine.js` | `seaOrbit`, and its wave fields in the kelp's uniform block |
| `src/isle/core/DynamicResolution.js`, `islands/Hud.js`, `islands-main.js` | the switch and what it drives |
| `index.html`, `src/App.tsx` | chrome without `backdrop-filter` |

---

# Isle 26 — Tropical Archipelago Explorer: storm seas and breaking surf

An endless procedural archipelago rendered entirely with WebGPU (React + Vite + Tailwind shell, single-file build).

```
npm install
npm run build        # -> dist/index.html (everything inlined)
```

## The waves (this revision)

The sea used to be three small sine trains that only moved up and down (1.2 m at most, flattened 200 m from the eye)
and "surf" drawn as stripes along the depth contours — which is why it never got high, and why surf popped up as
rings and spots over every bump of the bed. Both are gone. The sea is now two real wave systems, each copied from
the project that had it right, blended by depth and steered by two bars:

| | where it comes from | what is kept exactly |
| --- | --- | --- |
| **the open sea** | [sea1](https://github.com/youssef22karam/sea1): a JONSWAP wind sea + swell, one storm value, one wave-height factor | its heights: significant wave height `Hs = 4 sqrt(m0)` — **3.5 m clear, 5.9 m rough, 8.5 m in a full storm**, times the wave-height bar (0.2 – 2.5); its storm drive (wind sea 11 → 19 m/s over 120 → 300 km, swell 6 → 12 m/s over 600 → 900 km, choppiness 0.9 → 2, eased for big seas); its easing (storm ~5 s, height ~0.8 s); whitecaps on folding crests (those laid over the tips of storm waves were a veil of dots: removed in Isle 27) |
| **the surf** | [water](https://github.com/youssef22karam/water) (Tidewater's `ocean/ShoreWaves.js`): waves on a baked travel-time field | its heights: offshore amplitude **0.34 m / 0.56 m / 0.90 m** and period 9 / 8.5 / 12 s at storm 0 / 50 / 100 % (its Breezy / Choppy / Storm), i.e. **breakers 1.4 m / 2.0 m / 2.9 m** tall; sets of seven, peaks that peel, rip channels; Green's-law shoaling, breaking at `H > gamma d`, the plunging face, the bore; the swash run-up `R(t)` and **its trail on the beach** |

**Gerstner, not FFT, no wake.** sea1 draws its spectrum with an FFT; here the same spectrum is cut into 22 fixed
frequency bands (385 m to 13 m long) and each band is one Gerstner (trochoidal) wave train; together they carry
exactly sea1's energy (`SeaState.js: seaAmplitudes`). Frequencies and headings never change — a rising storm moves energy into the long
trains — so nothing slides or re-rolls when a bar moves. The surf is Tidewater's cross-section, itself a trochoid
that steepens into a wall and collapses into a bore; its lip sheet, spray particles and foam simulation are not
used: whitewater, the lace a bore leaves behind and the foam on the sand are closed-form functions of place and time.

**Where this departs from the two projects, and why.** (1) The trains end at ~13 m of wavelength: in a
spectrum's tail every band has the same slope, so one train per band would draw the short chop as a regular weave —
that scale is left to the baked wind-sea texture, which is irregular. (2) Tidewater knows which part of a crest it
is by `dot(place, perp(local direction))`; on its one straight beach that is fine, on curved island shores the
direction turns while the place acts as a lever arm, squeezing the along-shore pattern into streaks and tearing it
where two refracted wave families meet. Here a crest is known by its place along the *incoming swell's* crest: a
continuous function of place, the same whatever the floating origin. (3) Tidewater's per-wave random number
(`fract(sin(x) * 43758)`) depends on the last bits of a sine: a 32-bit shader and the 64-bit physics would disagree
about how tall each wave is. Replaced by one that is exact in both. (4) The trough floor and the film below the
still-water line (next paragraph) are additions: the references let a trough draw the sea off the sand.

**The blend.** Each open-sea train dies out toward the beach over the depth at which it starts to feel the bottom
(long trains first: 36 m for the swell, under 2 m for the chop); the surf fades in between 26 m and 13 m of water.
Three rules make the sea bed impossible to uncover, whatever the bars say (checked below at storm × 2.5):
all the open sea's troughs together may take at most 42 % of the depth; no trough of the sum takes more than 80 %
of it; and from the surf up to the highest the swash can climb the sheet never goes under the ground at all.

**The beach.** Thin water cannot be a mesh a few centimetres above the sand — it would cut in and out of the terrain
along its triangles. There the sheet stands clear of the ground as a stand-in, and each of its pixels finds the
point of the ground behind it (the frame's own depth copy) and asks the swash function *there*: under the run-up
sheet (how thick, where is its leading edge, the foam riding it)? or under one of the last three waves, and how
long ago — **wet sand that dries over half a minute, its sheen, and the foam line stranded at each high-water
mark**, washed away by the next wave that runs over it. The sheet is judged against the sand's own height, so
water is never painted up a leg, a rock or a trunk; there is no run-up sheet on steep rock. Pixels with neither
water nor trail are discarded. The leading edge is exact to the pixel at any distance.

**The two bars** (menu → *The sea*): **Storm intensity** 0 – 100 % and **Wave height** × 0.2 – 2.5, with a read-out
of what they come to (open-sea Hs, breaker height, period). Wind, choppiness, whitecaps and surf period follow the
storm bar until their own slider is moved; the cloud deck draws over and the water clouds up with the storm. The
four presets are starting points: Calm (× 0.53), Breezy (0 %), Choppy (50 %), Storm (100 %).

**Continuity.** Wave state is kept in double precision on the processor and wrapped: a floating-origin shift, a
change of wind direction (the trains turn about the eye), a change of surf period and a refilled shore field (both
taken up at the eye's own shore) leave the water near the eye exactly where it was.

**Physics.** `WaterSheets.surfaceAt()` is the processor's copy of the drawn surface — the trains solved back to the
parcel standing at the asked place, the shore wave, the trough floor, the film — so the boat, the swimmer and the
camera's waterline ride the very waves that are drawn.

| file | what it is |
| --- | --- |
| `src/isle/water/SeaState.js` | the numbers: sea1's spectrum and storm drive, Tidewater's surf tables, the Gerstner trains, the processor's copies of the shore-wave functions, the shore field's preparation (runs in Node) |
| `src/isle/water/WaveWGSL.js` | the waves as WGSL: `seaDisplace` / `seaSurface` (trains: displacement, analytic normal, Jacobian), `shoreWave` (Tidewater's wave), `shoreSwashAt` (run-up sheet and the trail on the beach) |
| `src/isle/water/SheetMaterial.js` | the sheets' material: vertex stage (the displaced sea, the beach stand-in), fragment stage (optics unchanged; foam, swash and wet sand new) |
| `src/isle/water/WaterSheets.js` | the finer sea fan (a few per cent of distance between vertices out to 1.6 km), the wave state each frame, `surfaceAt()` |
| `src/isle/islands/EnvControls.js`, `Hud.js` | the two bars, what follows them, the read-out |

### Checked without a GPU

```
npm i --no-save webgpu wgsl_reflect     # Dawn's node bindings + a WGSL interpreter (both optional)
node tools/water-check.mjs [outDir]      # outDir: also pictures of the sea from above and through the surf
```

Besides validating every shader and whole frames through Dawn (below), the tool now **executes the wave module's
own WGSL on the processor** (wgsl_reflect's interpreter, fed the very uniform block the page uploads) and checks:
sea1's heights (3.47 / 5.86 / 8.54 m; the 22 trains carry exactly that energy; 4 sigma measured on the running sea is
Hs); Tidewater's amplitudes and breaker heights; shader = processor (trains to 0.01 mm, shore wave to 0.3 mm); the
trains' analytic normal equals the displaced surface's own (finite differences); the shore wave's slope has the
right sign everywhere across the surf zone; **the bed is never uncovered** from the deep to the sand at clear × 1,
storm × 1 and storm × 2.5; the surf's clock holds through a period change and a refilled field; and over three waves
of swash nothing pops: the film changes by under 2 cm per 0.1 s, wet sand dries smoothly, stranded foam is continuous
across the draining edge, and nothing ever appears where the sheet has not been.

What is still not here: Tidewater's thrown lip sheet and spray particles, the boat's wake, screen-space
reflections of props.

---

# The water underneath (isle25's baked water, kept)

The rest of this file describes the water these waves were added to: its optics, its two baked textures and its
lighting are unchanged. Where it speaks of "three sine trains" and of surf "fronts that run up the depth contours",
read the section above: those are fresh water's swell now, and gone, respectively.

This revision gives isle25 the water of [isle23](https://github.com/youssef22karam/isle23) — the sea, the lakes, the
rivers and the wetlands, the light under them and the view from inside them — **without any of isle23's per-frame
machinery**. Nothing is simulated. Everything the water needs is baked once at load or was already in the frame.

```
npm install
npm run build        # -> dist/index.html (everything inlined)
```

Sources over 30 KB are mirrored as byte parts in `<file>.parts/` (`node tools/split.mjs` after editing a whole file,
`node tools/reassemble.mjs` to rebuild the wholes from the parts; the build runs the latter itself).

## What isle23 did every frame, and what stands in for it here

| isle23 (per frame) | isle25 (this revision) |
| --- | --- |
| Ocean FFT: 4 cascades of displacement, derivatives and foam (compute) | **One 256² texture baked on the CPU at load** (~0.2 s): a short-crested wind sea's slopes, height and breaking crests. Read 3× per pixel (2× on Light and on fresh water) at three sizes, each sliding downwind at its own speed. |
| CDLOD ocean grid displaced by the FFT | One fan of rings round the eye + one merged mesh for every lake, river and marsh: **2 draw calls**. Three sine trains in the vertex shader (the swell), shoaling toward the beach, stilled inland. |
| Refraction pass (the scene drawn a second time, clipped under the water) | The opaque colour + depth copy the scene renderer **already made** before the late pass, read at the refracted ray's end point (1 sample + 1–2 depth loads). |
| Screen-space reflection march (7 steps + 2 refinements, per pixel) | The sky from the scene's environment probe (1 cube sample), the sun's GGX glint, and the **land traced over the terrain's height texture** (5 widening steps, only for rays near the horizon), showing that hill's own image from the frame. Balanced / High only. |
| Shore waves + shore simulation + surf foam + breakers + spray (compute, particles) | Surf **fronts that run up the depth contours** and dissolve into a baked foam lace; a lace line where water meets sand; whitecaps where two layers' baked crest maps coincide. Arithmetic on values already fetched. |
| Caustics: light splatted through the live surface (compute); fresh water's net iterated per pixel | **A caustic net baked once** (Hoskins' tileable caustic, as isle23's `FreshLight`), read twice at two sizes drifting two ways — the darker of the two looks dances like the real thing. Traced up the refracted sun ray, so it lies true on bed, rocks, hull and plants. Mean of one: it moves light, adds none. |
| Underwater light maps: 4 camera-centred maps re-baked every frame (compute) | Two lighting hooks: Beer–Lambert down the refracted sun path per colour channel, by each water's own optics. Above the water they are **one comparison**. |
| Swamp algae: eleven octaves of lattice noise per pixel | Two lookups of the baked fx texture (mats / clumps); its mipmaps do the footprint filtering isle23 weighed by hand. |
| Underwater view: 14-step march per pixel with a shadow-map lookup each | The murk already in every material, now per colour channel and direction-aware (3 lines of arithmetic), plus **screen-space shafts of sun** in the present pass: 3 sines, 1 `atan2`, 1 depth load — only while the eye is under. |
| GPU water query + asynchronous read-back for buoyancy | The same three sines **on the CPU**: 64 points cost a few hundred multiplications; no latency. |

What is **not** carried over: breakers, spray, the boat's wake and bow spray, the wet-sand swash film, true
screen-space reflections of props, and isle23's above-water wetland mist ("dread") grade.

### What a water pixel costs

3 (+1 foam) samples of the baked maps · 4 texel loads of the terrain height texture (ground height *and* whose water
it is, in one bilinear lookup) · 1 cube sample · 1 colour sample + 1–2 depth loads of the frame's existing copy ·
4 loads for the island's own shadow · arithmetic. Balanced / High add the clouds' shadow (4 loads), one shadow-map
tap within 120 m, anisotropic filtering, and the land trace on near-horizon rays.

Per frame on the CPU: ~40 numbers written into one uniform block (`WaterSheets._advance`), the eye's water, and the
physics query. **No extra pass, no render target, no compute dispatch.** One pass was removed: the half-float depth
copy that only fed isle23's reflection march is no longer rendered (`SceneRenderer.depthHalf = false`).

## The look, and where it comes from

No colour is painted on the water. Sand goes turquoise in the shallows and the open sea ink-blue because the bed is
dimmed per colour channel along the refracted path through the water and the light the water scatters back is added
in closed form (isle23's single-scattering integral, term for term). A lake is teal, a river olive, a marsh
tea-black because each has its own absorption and scattering (`islands/InlandWater.js`), blended by the same type
weights that already ride in the terrain's height texture. Swamps are darker, glassier mirrors with floating algae.

What mipmaps filter out of the wave texture with distance comes back as roughness (Cox–Munk slope variance by wind
speed), so the far sea glitters wide under the sun instead of turning into a mirror.

From below: Snell's window onto the sky with the sun in it, whatever stands above the water inside the window, and
total internal reflection of the water's own colour around it. Everything fades into that colour by distance — the
sky, every material, the water's underside and the kelp world's own shaders use the same function
(`murkTint` in `engine/render/wgsl/common.js`), brighter toward the surface, with a glow toward the sun, red lost
first on the way.

## Files

| file | what it is |
| --- | --- |
| `src/isle/water/WaterBake.js` | the two textures, baked once on the CPU (pure functions: runnable in Node) |
| `src/isle/water/SheetMaterial.js` | the water shading: one shared uniform block and module, sea and fresh variants, three Quality tiers |
| `src/isle/water/WaterSheets.js` | the two meshes, the wave state per frame, `surfaceAt()` (the CPU's copy of the swell), the eye's water and murk |
| `src/isle/water/WaterLight.js` | lighting hooks: water-column tint and caustics on everything under water |
| `src/isle/water/WaterQuery.js` | isle23's `WaterQuery` interface for the player and the boat, analytic |
| `src/isle/water/UnderwaterPresent.js` | the frame's last pass: tonemap; under water also shafts, waver, mask, eye adaptation |
| `tools/water-check.mjs` | checks that run without a GPU (below) |

Touched outside `water/`: `engine/render/Frame.js` (two murk fields), `wgsl/common.js` (`murkTint`, `murkCast`),
`MeshShader.js` (murk block), `SceneRenderer.js` (`depthHalf` switch), `sky/Sky.js`, the kelp world's `fog()` and its
uniform (so it fades into the same colour), `islands/Hud.js` (hint text) and `islands-main.js` (wiring).

## Controls that drive it

The menu's weather panel now moves the water again, through the same objects it drove in isle23:

| control | effect |
| --- | --- |
| Wind speed / direction | heading and speed of all wave layers, ripple steepness, glitter width (roughness) |
| Ocean swell, Fetch | height of the three-sine swell (what the boat and the swimmer ride) |
| Chop | steepness of the baked wind sea |
| Whitecaps | how readily crests break into foam |
| Surf, Period | strength and rhythm of the surf fronts at the beach |
| Clarity | the sea's absorption and scattering (colour and visibility) |
| Caustics intensity | strength of the caustic net |

Quality tiers: **Light** 2 wave layers, trilinear, no land reflection / cloud shadow / shadow-map tap ·
