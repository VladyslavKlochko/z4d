# Z4D1 — Zero-WASM 4D Asset Format

**Z4D1 (`.z4d`)** is a lightweight, zero-WASM container for single-epoch and multi-epoch (4D) 3D assets targeting mobile browsers and WebAR. This repository ships the minimal standalone single-epoch decoder (`src/Z4DLoader.js`, **7.13 KB raw / 2.29 KB gzipped**). The full 4D WebWorker runtime used in the Dataset A benchmark is **17.5 KB gzipped**—eliminating the **97.5 KB gzipped** Draco WebAssembly decoder on cold start.

## Verified Real-Disk Benchmarks

All sizes below are measured directly from serialized files on disk (`os.path.getsize`) against official `@gltf-transform/cli draco --quantize-position 12 --quantize-normal 7 --quantize-texcoord 12`.

### Dataset A: 21-Model Multi-Epoch Architectural Pack (4 multi-epoch landmarks, 8 standalone buildings)

| Pipeline | Assets Only | Runtime (gzip) | Cold-Start Total | vs Raw `.glb` |
|---|---:|---:|---:|---:|
| Raw `.glb` | 12,114.7 KB | 0.0 KB | 12,114.7 KB | 1.0x |
| Official `glTF + Draco` | 876.4 KB | 97.5 KB (WASM) | 974.0 KB | 12.4x |
| **Z4D1 (`.z4d`)** | **670.6 KB** | **17.5 KB (JS, 0 WASM)** | **688.0 KB** | **17.6x** |

- Assets-only vs Official Draco: **1.31x smaller**
- Mobile cold-start vs Official Draco + WASM: **1.42x smaller**

### Public CC0 Khronos Textured PBR Models (Pure-CPU Encoder, `preset=balanced`, `q=76`, `1024x1024`)

Quality is measured with true 11x11 Gaussian windowed SSIM (`sigma = 1.5`).

| Model | Raw `.glb` | Z4D1 `.z4d` | Ratio | Albedo PSNR | SSIM 11x11 | CPU Encode |
|---|---:|---:|---:|---:|---:|---:|
| WaterBottle | 8,756.5 KB | 73.9 KB | 118.5x | 43.56 dB | 0.9850 | 1.8 s |
| BoomBox | 10,365.4 KB | 155.5 KB | 66.6x | 43.17 dB | 0.9923 | 1.5 s |
| BarramundiFish | 12,195.5 KB | 202.8 KB | 60.1x | 37.60 dB | 0.9641 | 1.4 s |
| Corset | 13,175.2 KB | 259.4 KB | 50.8x | 36.89 dB | 0.9366 | 1.6 s |
| AntiqueCamera | 17,129.2 KB | 506.5 KB | 33.8x | 38.27 dB | 0.9584 | 2.9 s |
| DamagedHelmet | 3,685.5 KB | 366.6 KB | 10.1x | 36.02 dB | 0.9396 | 1.6 s |

## Honest Limitations

- For dense photographic PBR textures, neural residual codecs lost BD-Rate (+30% to +61%) against fair 3-map ORM-packed WebP during zero-trust 4-point RD testing. Z4D1 therefore uses pure-CPU Voronoi-padded WebP (`MAT_TYPE_ORM_WEBP`) rather than neural textures.
- Skinned skeletal animations and morph targets are not stored in Z4D1 v1.0; static and multi-epoch discrete keyframe geometry are the primary targets.
- Transparent `alphaMode: BLEND` and `KHR_materials_transmission` are approximated with alpha blending (`depthWrite: false`) rather than screen-space refraction.

## Repository Layout

- `src/Z4DLoader.js` — Minimal standalone single-epoch Three.js WebGL2 ES module loader (7.13 KB raw / 2.29 KB gzip, 0 WASM).
- `spec/Z4D_SPEC.md` — Exact `Z4D1` v1.0 binary format specification.
- `spec/Z4D_AGENT_GUIDE.md` — Concise integration guide for developers and coding agents.
- `tools/reproduce_draco_baseline.py` — Reproduces the official `@gltf-transform/cli draco` baseline on public Khronos CC0 models for comparison against the bundled `demo/samples/*.z4d` files.
- `tools/test_z4d_ci.py` — Binary format integrity verifier for `.z4d` files.
- `demo/index.html` — Minimal drag-and-drop Three.js preview page with bundled CC0 samples (`demo/samples/`).
- `paper/z4d1_paper.tex` — LaTeX technical report (`article` class, ready for Overleaf / alphaXiv).

## License

MIT License — see [LICENSE](LICENSE).
