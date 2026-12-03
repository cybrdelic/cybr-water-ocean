# CYBR WATER / Ocean Lab

An interactive spectral ocean and a separate shallow-water shoreline. The shoreline carries momentum along the coast, runs up and recedes, and leaves damp sand behind based on where the solver actually put water.

[![Matched rendered retreat. Original facets on the left, conforming refinement on the right.](docs/media/retreat.jpg)](docs/media/retreat.mp4)

[Watch the rendered retreat comparison (MP4)](docs/media/retreat.mp4) · [Source frame/state receipts](docs/verification/Matched-Shaded-Retreat-Verification.json)

## Run

Serve this folder over HTTP; no package install or asset download is required.

```sh
python3 -m http.server 8000
```

- [Open ocean](http://localhost:8000/): original three FFT wave bands, seeded spectra, and the offshore material.
- [Shoreline](http://localhost:8000/?shore=1&view=overhead): solved 2D coastal run-up, measured moisture-based sand and corrected bank geometry. Starts paused; press **Play** to advance the simulation. The coastal controls switch transport layers and show diagnostic depth.
- [Refined shoreline](http://localhost:8000/?shore=1&view=overhead&contact=refined): the fixed-camera mesh used in the right side of the comparison. `contact=light` is a cheaper optional setting with some additional flicker.
- Native WebGL 2 is the default. Add `backend=three` for the vendored Three.js adapter. Both run from the local server, with no CDN or sign-in. The optional smoke script targets the native route; the latest cloud SwiftShader process did not finish startup.

## What changed

1. **One connected solver.** The old independent strips are replaced by a 0.25 × 1 m wet/dry finite-volume patch. A directional boundary supplies long-wave components from the existing ocean; the model measures both components of momentum rather than faking alongshore transport by blending strips.
2. **The water owns the contact line.** Coarse terrain had hidden an already-solved film. Local terrain remeshing restored all 558 audited occluded water pixels without recoloring sand or water. A separate conforming water-mesh option reduces remaining millimetre-film speckle.
3. **Real moisture memory.** The optics use a digitized paired quartz-sand reflectance curve; wetting and drying time constants are assumed, not lab kinetics. No extra foam was added to the shoreline.

![Held comparison of the coarse terrain hiding water and the corrected dry bank exposing it](docs/media/bank-occlusion.jpg)

## Verify and inspect

```sh
npm test
```

Node.js 22+ checks exact decompressed assets, original-mesh retention, lake at rest, lateral propagation, positivity and volume closure. Run `npm run test:extended` for the longer wet/receding-bank test. The offline [temporal ownership diagnostic](docs/verification/Shore-Contact-Motion-Verification.json) reports 23 → 4 brief positive-film dropouts over 29 pinned states, with 441,590 deeper samples equal. The shaded comparison above represents nine paired solver states, shown at 2× simulated speed. Neither is a game-performance claim. [Candidate validation](docs/verification/candidate-validation.json) separates the passing CPU and asset checks from browser limitations.

The system does not simulate overturning surf, aerated breakers, sediment migration, or calibrated beach-scale engineering. [Dry-bank optics](docs/verification/Held-Dry-Bank-Optical-Audit.json) and the [directional sand sensitivity](docs/verification/Directional-Wet-Sand-CPU-Verification.json) are research checks, not added shading paths or a measured beach BRDF.

## Provenance

The baseline is the author's [spectral ocean at `water/`](https://github.com/cybrdelic/cybrdelic.github.io/tree/1f7070ad9c38a953fdc4994a1faf6c2630a37c90/water), not Flume or AQUA. The original authored procedural skies and microtexture are losslessly compressed, not replaced. [Three.js license](vendor/THREE-LICENSE.txt) · [paired quartz spectrum](https://doi.org/10.1371/journal.pone.0112151.g005) · [hydrostatic reconstruction](https://doi.org/10.1137/S1064827503431090).
