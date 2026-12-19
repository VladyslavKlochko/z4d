# Z4D1 Integration Guide for Developers & Coding Agents

> **Mandatory CI Rule:** After any modification to a Z4D1 encoder or loader, run `python tools/test_z4d_ci.py` and verify exit code `0` before shipping.

## 1. Quickstart (Three.js / WebGL2)

```js
import * as THREE from 'three';
import { Z4DLoader } from '../src/Z4DLoader.js';

const loader = new Z4DLoader();
const buffer = await (await fetch('./model.z4d')).arrayBuffer();
const group = await loader.parse(buffer);
scene.add(group);
```

## 2. Key Implementation Rules

1. **sRGB Color Space (Avoid Double-Gamma):** Upload BaseColor and Emissive WebP bitmaps as `THREE.SRGBColorSpace` (WebGL2) or `rgba8unorm-srgb` (WebGPU). Keep Normal and ORM textures linear (`NoColorSpace` / `rgba8unorm`).
2. **Safe Indices Above 65,535 Vertices:** Always use `Uint32Array` for index buffers and avoid 32-bit bitwise operations on edge keys (`Math.min(u, v) * numVerts + Math.max(u, v)` stays exact up to `2^53`).
3. **NaN-Free Gram-Schmidt Tangents:** Skip degenerate UV triangles (`Math.abs(det) < 1e-10`). When accumulated tangent length is `< 1e-5`, generate an orthonormal fallback `cross(up, N)`. Clamp `NdotV` and `HdotV` to `[0, 1]` before `pow()`.
4. **Two-Pass Alpha Blending:** Render opaque submeshes (`depthWrite: true`) before transparent submeshes (`alpha < 0.99`, `depthWrite: false`, standard `src-alpha / one-minus-src-alpha`).
5. **Three.js `aoMap` Attribute:** When binding an ORM texture to `aoMap`, duplicate `uv` into `uv1` (`geometry.setAttribute('uv1', geometry.attributes.uv)`).
6. **iOS Safari Quick Look (WebAR):** Wrap exported USDZ Blob URLs in an anchor with `rel="ar"` containing an `<img>` element.

## 3. Reproducible Benchmark CLI

```bash
python tools/benchmark_vs_draco.py --out bench_out
```
