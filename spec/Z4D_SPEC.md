# Z4D1 v1.0 Binary Format Specification

All multi-byte integers and IEEE-754 floating-point values are **little-endian**.

## 1. File Header (12 bytes)

| Offset | Size | Type | Field | Description |
|---:|---:|---|---|---|
| 0 | 4 | ASCII | `magic` | `"Z4D1"` |
| 4 | 2 | `uint16` | `num_epochs` | `1` for single-epoch assets, `N > 1` for 4D archives |
| 6 | 2 | `uint16` | `num_mats` | Number of material records |
| 8 | 2 | `uint16` | `num_geoms` | Number of geometry records |
| 10 | 2 | `uint16` | `pos_bits` | Position quantization depth (default `12`) |

## 2. Material Records (`num_mats`)

Each record begins with `uint8 mat_type`:

### `mat_type = 0` (`CONST`)
- `float16[9]`: `r, g, b, alpha_eff, roughness, metalness, emi_r, emi_g, emi_b`.
- `alpha_eff` incorporates `KHR_materials_transmission` when present: `alpha_eff = clamp(opacity * (1.0 - 0.85 * transmission), 0.05, 1.0)`.
- When `alpha_eff < 0.99`, the material uses alpha blending (`depthWrite = false`, rendered after opaque geometry).

### `mat_type = 2` (`ORM_WEBP`)
- `uint16 tex_res`: capped texture resolution (never upscaled above source resolution).
- `uint8 map_flags`: bit `0` = BaseColor WebP, bit `1` = Normal WebP, bit `2` = ORM (`R=AO, G=Roughness, B=Metallic`) WebP, bit `3` = Emissive WebP.
- `float16[3] const_rma`: fallback `(roughness, metalness, ao)` when ORM is omitted.
- For each set bit in `map_flags` (ascending order): `uint32 byte_len` followed by raw WebP bytes.

Dead UV gutters are padded with exact Euclidean Voronoi nearest-edge extension before WebP encoding to avoid bilinear seam bleeding.

## 3. Geometry Records (`num_geoms`)

Each record stores `uint32 comp_len` followed by a `zlib`-compressed stream containing:

- `uint32 nv`: vertex count (supports `nv > 65,535`; indices are 32-bit).
- `uint32 nf`: triangle count (`ni = nf * 3`).
- `float32[3] pmin`, `float32[3] span`: world-space axis-aligned bounding box after baking all recursive glTF 2.0 node transforms (`M_world = M_parent * M_local`, flipping triangle winding when `det(M[:3,:3]) < 0`).
- `uint8 geom_flags`:
  - bit `0` (`HAS_UV`): delta-free quantized `uint16[nv*2]` UV stream (`[0, 4095]`).
  - bit `1` (`HAS_NORMALS`): conditional 8-bit octahedral normal stream (`scale = 127.0`), stored as planar modulo-256 delta streams `uint8 dx[nv]`, `uint8 dy[nv]`. Omitted (`0` extra bytes) on purely flat-faceted meshes.
- `int16[nv*3]`: delta-coded quantized vertex positions in `[0, (1 << pos_bits) - 1]`.
- `int32[nf*3]`: delta-coded triangle vertex indices.
- Optional `uint16[nv*2]` UVs (`if geom_flags & 1`).
- Optional `uint8[nv] dx`, `uint8[nv] dy` octahedral normal deltas (`if geom_flags & 2`).

## 4. 4D Multi-Epoch Archives

Multi-epoch archives store an I-Frame/P-Frame forest where unchanged triangles across historical keyframes reuse their parent epoch's exact vertex indices and RDO-quantized positions, reducing multi-epoch architectural packs by 1.31x vs official Draco (assets only) and 1.42x on mobile cold start (including decoder runtime).
