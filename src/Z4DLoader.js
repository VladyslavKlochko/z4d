/**
 * Z4DLoader.js - Standalone Zero-WASM Three.js (WebGL2) loader for Z4D1 (.z4d).
 * Zero WebAssembly dependencies. Uses native DecompressionStream and createImageBitmap.
 * MIT License.
 */
import * as THREE from 'three';

function f16ToF32(h) {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7C00) >> 10;
  const f = h & 0x03FF;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : (s ? -1 : 1) * Infinity;
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

async function decompressZlib(bytes) {
  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

function decodeOct8Normals(decomp, offset, nv) {
  let accX = 0;
  let accY = 0;
  const ox = new Int8Array(nv);
  const oy = new Int8Array(nv);
  let go = offset;
  for (let i = 0; i < nv; i++) {
    accX = (accX + decomp[go++]) & 255;
    ox[i] = accX > 127 ? accX - 256 : accX;
  }
  for (let i = 0; i < nv; i++) {
    accY = (accY + decomp[go++]) & 255;
    oy[i] = accY > 127 ? accY - 256 : accY;
  }
  const nrm = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    let px = ox[i] / 127.0;
    let py = oy[i] / 127.0;
    const pz = 1.0 - Math.abs(px) - Math.abs(py);
    if (pz < 0.0) {
      const tx = px;
      const ty = py;
      px = (1.0 - Math.abs(ty)) * (tx >= 0.0 ? 1.0 : -1.0);
      py = (1.0 - Math.abs(tx)) * (ty >= 0.0 ? 1.0 : -1.0);
    }
    const len = Math.hypot(px, py, pz) || 1.0;
    nrm[i * 3] = px / len;
    nrm[i * 3 + 1] = py / len;
    nrm[i * 3 + 2] = pz / len;
  }
  return { nrm, nextOffset: go };
}

export class Z4DLoader {
  async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
    return this.parse(await res.arrayBuffer());
  }

  async parse(arrayBuffer) {
    const raw = new Uint8Array(arrayBuffer);
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const magic = String.fromCharCode(raw[0], raw[1], raw[2], raw[3]);
    if (magic !== 'Z4D1') {
      throw new Error(`Unsupported magic '${magic}', expected 'Z4D1'`);
    }

    const numMats = dv.getUint16(6, true);
    const numGeoms = dv.getUint16(8, true);
    const posBits = dv.getUint16(10, true) || 12;
    const posMax = (1 << posBits) - 1;
    let off = 12;

    const materials = [];
    for (let m = 0; m < numMats; m++) {
      const matType = raw[off++];
      if (matType === 0) {
        const vals = [];
        for (let i = 0; i < 9; i++) {
          vals.push(f16ToF32(dv.getUint16(off, true)));
          off += 2;
        }
        const alpha = vals[3];
        const color = new THREE.Color().setRGB(vals[0], vals[1], vals[2], THREE.SRGBColorSpace);
        const emissive = new THREE.Color().setRGB(vals[6], vals[7], vals[8], THREE.SRGBColorSpace);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: vals[4],
          metalness: vals[5],
          emissive,
          side: THREE.DoubleSide,
          transparent: alpha < 0.99,
          opacity: alpha,
          depthWrite: alpha >= 0.99
        });
        materials.push(mat);
      } else if (matType === 2) {
        off += 2; // tex_res
        const mapFlags = raw[off++];
        const cR = f16ToF32(dv.getUint16(off, true)); off += 2;
        const cM = f16ToF32(dv.getUint16(off, true)); off += 2;
        off += 2; // const_ao
        const readTex = async (isSRGB) => {
          const blen = dv.getUint32(off, true);
          off += 4;
          const blob = new Blob([raw.subarray(off, off + blen)], { type: 'image/webp' });
          off += blen;
          const bmp = await createImageBitmap(blob);
          const tex = new THREE.Texture(bmp);
          tex.flipY = false;
          tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.needsUpdate = true;
          return tex;
        };
        const map = (mapFlags & 1) ? await readTex(true) : null;
        const normalMap = (mapFlags & 2) ? await readTex(false) : null;
        const ormMap = (mapFlags & 4) ? await readTex(false) : null;
        const emissiveMap = (mapFlags & 8) ? await readTex(true) : null;
        const mat = new THREE.MeshStandardMaterial({
          map,
          normalMap,
          roughnessMap: ormMap,
          metalnessMap: ormMap,
          aoMap: ormMap,
          emissiveMap,
          emissive: emissiveMap ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
          roughness: ormMap ? 1.0 : cR,
          metalness: ormMap ? 1.0 : cM,
          side: THREE.DoubleSide
        });
        materials.push(mat);
      } else {
        throw new Error(`Unsupported Z4D1 mat_type ${matType}`);
      }
    }

    const group = new THREE.Group();
    group.name = 'Z4D1Asset';

    for (let g = 0; g < numGeoms; g++) {
      const compLen = dv.getUint32(off, true);
      off += 4;
      const decomp = await decompressZlib(raw.subarray(off, off + compLen));
      off += compLen;
      const gd = new DataView(decomp.buffer, decomp.byteOffset, decomp.byteLength);
      let go = 0;
      const nv = gd.getUint32(go, true); go += 4;
      const nf = gd.getUint32(go, true); go += 4;
      const pmin = [gd.getFloat32(go, true), gd.getFloat32(go + 4, true), gd.getFloat32(go + 8, true)]; go += 12;
      const span = [gd.getFloat32(go, true), gd.getFloat32(go + 4, true), gd.getFloat32(go + 8, true)]; go += 12;
      const geomFlags = decomp[go++];
      const hasUV = (geomFlags & 1) !== 0;
      const hasNormals = (geomFlags & 2) !== 0;

      const pos = new Float32Array(nv * 3);
      let qx = 0, qy = 0, qz = 0;
      for (let i = 0; i < nv; i++) {
        qx += gd.getInt16(go, true); go += 2;
        qy += gd.getInt16(go, true); go += 2;
        qz += gd.getInt16(go, true); go += 2;
        pos[i * 3] = pmin[0] + (qx / posMax) * span[0];
        pos[i * 3 + 1] = pmin[1] + (qy / posMax) * span[1];
        pos[i * 3 + 2] = pmin[2] + (qz / posMax) * span[2];
      }

      const ni = nf * 3;
      const idx = new Uint32Array(ni);
      let curI = 0;
      for (let i = 0; i < ni; i++) {
        curI += gd.getInt32(go, true); go += 4;
        idx[i] = curI >>> 0;
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geom.setIndex(new THREE.BufferAttribute(idx, 1));

      if (hasUV) {
        const uv = new Float32Array(nv * 2);
        for (let i = 0; i < nv; i++) {
          uv[i * 2] = gd.getUint16(go, true) / 4095.0; go += 2;
          uv[i * 2 + 1] = gd.getUint16(go, true) / 4095.0; go += 2;
        }
        const uvAttr = new THREE.BufferAttribute(uv, 2);
        geom.setAttribute('uv', uvAttr);
        geom.setAttribute('uv1', uvAttr);
      }

      if (hasNormals) {
        const { nrm } = decodeOct8Normals(decomp, go, nv);
        geom.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      } else {
        geom.computeVertexNormals();
      }

      const mat = materials[Math.min(g, materials.length - 1)];
      const mesh = new THREE.Mesh(geom, mat);
      if (mat.transparent) mesh.renderOrder = 2;
      group.add(mesh);
    }

    return group;
  }
}
