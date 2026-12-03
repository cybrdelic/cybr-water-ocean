# CYBR WATER · Ocean Lab

An interactive FFT ocean and a shallow-water coast. The shoreline runs up, retreats, and leaves a damp strip where the solver actually put water.

<p align="center">
  <a href="docs/media/retreat.mp4"><img src="docs/media/readme-hero.gif" alt="Shoreline retreat comparison showing original and refined contact meshes" width="100%" /></a><br />
  <sub><b>Shoreline retreat</b> &middot; Matched real solver states, rendered at 2× simulated speed &middot; <a href="docs/media/retreat.mp4">Watch full clip (MP4)</a></sub>
</p>

## Gallery
<table>
  <tr>
    <td align="center" width="33%">
      <a href="docs/media/readme-detail-a.jpg"><img src="docs/media/readme-detail-a.jpg" alt="A receding wave" width="300" /></a><br />
      <b>A receding wave</b><br />
      <sub>Water depth and the wet surface change with the solved flow.</sub>
    </td>
    <td align="center" width="33%">
      <a href="docs/media/readme-detail-b.jpg"><img src="docs/media/readme-detail-b.jpg" alt="The thin film" width="300" /></a><br />
      <b>The thin film</b><br />
      <sub>Conforming refinement keeps the retreating edge visible.</sub>
    </td>
    <td align="center" width="33%">
      <a href="docs/media/bank-occlusion.jpg"><img src="docs/media/bank-occlusion.jpg" alt="Bank geometry" width="300" /></a><br />
      <b>Bank geometry</b><br />
      <sub>The held comparison exposes water the old bank facets covered.</sub>
    </td>
  </tr>
</table>

## Highlights

- **Three offshore wave bands.** Seeded FFT waves drive the open-water surface.
- **A coupled shoreline.** A 2D finite-volume patch carries momentum along and across the coast. Bank facets and water geometry share the same contact line.
- **Wet sand remembers the wash.** The material uses paired sand reflectance measurements; its wetting and drying timing is modeled.

## Quick start

```sh
python3 -m http.server 8000
```

Open [the ocean](http://localhost:8000/) or [the shoreline](http://localhost:8000/?shore=1&view=overhead). Press **Play** to advance the coast and use the depth and lighting controls to inspect it. Add `&contact=refined` to match the right panel. WebGL 2 is the default; `backend=three` selects the local Three.js adapter. No package install or CDN is needed to run the viewer.

## Project layout

- [`src/`](src/) — ocean, shoreline solver, contact mesh, and shaders.
- [`assets/`](assets/) — authored sky and surface inputs.
- [`docs/verification/`](docs/verification/) — frame provenance, measured controls, and check results.

## Verify and inspect

```sh
npm test
```

Node.js 22+ checks exact decompressed assets, original-mesh retention, lake at rest, lateral propagation, positivity and volume closure. Run `npm run test:extended` for the longer wet/receding-bank test. The offline [temporal ownership diagnostic](docs/verification/Shore-Contact-Motion-Verification.json) reports 23 → 4 brief positive-film dropouts over 29 pinned states, with 441,590 deeper samples equal. The shaded comparison above represents nine paired solver states, shown at 2× simulated speed. Neither is a game-performance claim. [Candidate validation](docs/verification/candidate-validation.json) separates the passing CPU and asset checks from browser limitations.

The system does not simulate overturning surf, aerated breakers, sediment migration, or calibrated beach-scale engineering. [Dry-bank optics](docs/verification/Held-Dry-Bank-Optical-Audit.json) and the [directional sand sensitivity](docs/verification/Directional-Wet-Sand-CPU-Verification.json) are research checks, not added shading paths or a measured beach BRDF.

## Provenance

The baseline is the author's [spectral ocean at `water/`](https://github.com/cybrdelic/cybrdelic.github.io/tree/1f7070ad9c38a953fdc4994a1faf6c2630a37c90/water), not Flume or AQUA. The original authored procedural skies and microtexture are losslessly compressed, not replaced. [Three.js license](vendor/THREE-LICENSE.txt) · [paired quartz spectrum](https://doi.org/10.1371/journal.pone.0112151.g005) · [hydrostatic reconstruction](https://doi.org/10.1137/S1064827503431090).
