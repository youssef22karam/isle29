**Balanced** 3 layers, 4× anisotropic, all of them · **High** the same with 16× anisotropic.

## Physics

The boat floats and the walker swims and dives again (Space rises, C sinks, or the page's Dive / Surface buttons):
both read `SheetQuery`, i.e. the very swell that is drawn, including its shoaling at the beach. The sea is kept out
of the boat's hull by the scene renderer's hull mask. Add `?dry` to the URL to keep the physics dry as isle25 had it
(the water is still drawn; walker and boat keep to the ground).

## Checks that run without a GPU

```
npm i --no-save webgpu                 # Dawn's node bindings (optional; without it only the bake is checked)
node tools/water-check.mjs out/        # out/: the baked channels as PNGs, to look at
```

1. Bakes both textures as the page does and checks them (slope range unclipped, caustic mean).
2. Builds every water shader with the engine's own composer and has Tint validate it through Dawn's null backend, as
   a render pipeline: both sheets in all three tiers, a lit material carrying the lighting hooks in each of its
   modes, a blended material in the murk, the presentation pass, and the kelp world's 18 shader modules.
3. Draws whole frames through the engine's real `MeshRenderer` / `SceneRenderer` over a made-up island with a lake,
   a river and a marsh — from the air and from under the sea and the lake — with every pipeline, bind group, pass
   and draw validated; checks the eye's state in each; and checks that the swell is identical across a
   floating-origin shift.

Dawn's null backend validates but does not rasterise: these checks prove the shaders and the frame are valid WebGPU,
not what the picture looks like. Colours and strengths follow isle23's constants; they were not tuned by eye here.

## Assumption worth knowing

isle25's hydrology keeps every lake, river and marsh at sea level (`data.fLevel` is identically 0). The sheets are
built per body at its own level regardless, but the underwater lighting hooks test against the one sea level. If a
future generator raises lakes above the sea, give `WaterLight.js` a level lookup.
