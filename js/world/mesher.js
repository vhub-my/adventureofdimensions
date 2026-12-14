// Chunk meshing and lighting: baked voxel light (sky + block light), the lit world materials, buildMesh / lightAt
// (ChunkMesher, mixed into World). Part of js/world.js (see docs/WORLD_V6.md, "Module map").
// "Living blocks" look (docs/DESIGN.md): the mesher also bakes a per-vertex `edg` attribute (face-local coords, which of the
// four face edges are exposed, wall-foot contact, a stable per-block hash) that the block shader turns into colour variation,
// bright top rims, rounded (bent-normal) edges, foot contact shading, and the water shore foam. No extra geometry.
import * as THREE from 'three';
import { ATLAS_N, B, DEF, N_BLOCKS, OPAQUE } from './blocks.js';
import { NCH, WH, WORLD } from './layout.js';
import { key } from './util.js';

const FACES = [
  { d: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8, t: 1 },
  { d: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8, t: 1 },
  { d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1, t: 0 },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5, t: 2 },
  { d: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.65, t: 1 },
  { d: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.65, t: 1 },
];

// ---------------------------------------------------------------- lighting: baked voxel light + lit materials
// The mesher bakes per vertex: AO (classic side1/side2/corner), sky light (open sky = 15, flood-filled under
// cover, -1 per block, leaves -3) and block light (from glowing blocks, ~10 block reach). js/sky.js drives the
// uniforms in world.lightU and owns the scene lights/shadows.
const PAD_N = 18 * 18 * (WH + 2);
let _padL = null, _padS = null, _padB = null; // scratch buffers shared by every World (were World._padL / _padS / _padB)
const LMAX_BLOCK = 11, LB_SCALE = 255 / (LMAX_BLOCK * 4);
const AO_BYTE = [0.5, 0.67, 0.83, 1].map((v) => Math.round(v * 255));
const LEAFY = [B.LEAVES, B.SPRUCE, B.SNOWLEAF, B.LEAVES_GOLD, B.LEAVES_DARK, B.PALMLEAF];
// fallback glow when a block definition has no `glow` (0..1); unknown `bright` blocks glow 0.5
const GLOW_DEFAULT = {
  [B.LAVA]: 1, [B.GLOW]: 1, [B.LANTERN]: 0.95, [B.MAGMA]: 0.55, [B.CRYS_PINK]: 0.6, [B.CRYS_CYAN]: 0.6, [B.CRYS_PURPLE]: 0.6,
  [B.PORTAL]: 0.8, [B.WAYSTONE]: 0.45, [B.ALTAR]: 0.45, [B.ORE_VOID]: 0.3, [B.GOLD]: 0.2,
  [B.RUNE_EARTH]: 0.4, [B.RUNE_FIRE]: 0.5, [B.RUNE_WATER]: 0.4, [B.RUNE_WIND]: 0.4,
};
const LCOST = new Uint8Array(N_BLOCKS), LEMIT = new Uint8Array(N_BLOCKS), LSELF = new Uint8Array(N_BLOCKS);
const FACE_L = [];
// "Living blocks": ground-fill blocks only get edge rims where the surface really ends; every other block is bevelled per cube
const GROUND = [B.GRASS, B.DIRT, B.SAND, B.SNOW, B.SNOWGRASS, B.TURF, B.PATH, B.SOIL, B.GRAVEL, B.MOSSGRASS, B.DRYGRASS, B.VOIDGRASS, B.MUD, B.ASH, B.QUICKSAND];
const EDGEALL = new Uint8Array(N_BLOCKS).fill(1);
for (const g of GROUND) EDGEALL[g] = 0;
// in-plane tangent steps in the padded grid per face: [A, B] (X faces: z,y; Y faces: x,z; Z faces: x,y) and the face-corner axes
const TAN = [[18, 324, 2, 1], [18, 324, 2, 1], [1, 18, 0, 2], [1, 18, 0, 2], [1, 324, 0, 1], [1, 324, 0, 1]];
const hash3 = (x, y, z) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
// stable per-block shade 0..1: block hash plus a slow value-noise field (soft hand-painted patches over big flat areas)
function blockShade(x, y, z) {
  const u = x * 0.14, v = z * 0.14 + y * 0.31, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
  const a = hash3(i, j, 7), b = hash3(i + 1, j, 7), c = hash3(i, j + 1, 7), d = hash3(i + 1, j + 1, 7);
  const lo = a + (b - a) * su, hi = c + (d - c) * su;
  return Math.min(1, Math.max(0, 0.5 + 1.7 * (0.58 * hash3(x, y, z) + 0.42 * (lo + (hi - lo) * sv) - 0.5)));
}
let lightReady = 0;
function initLight() {
  for (let i = 0; i < N_BLOCKS; i++) {
    const d = DEF[i];
    if (!d) { LCOST[i] = 1; continue; }
    LCOST[i] = d.opaque ? (LEAFY.includes(i) ? 3 : 0) : 1;
    const g = d.glow !== undefined ? +d.glow : GLOW_DEFAULT[i] !== undefined ? GLOW_DEFAULT[i] : d.bright ? 0.5 : 0;
    LEMIT[i] = g > 0 ? Math.max(2, Math.round(g * LMAX_BLOCK)) : 0;
    LSELF[i] = Math.round(255 * Math.min(1, d.bright ? Math.max(0.85, g) : g * 0.8));
  }
  for (const F of FACES) {
    const [dx, dy, dz] = F.d;
    const k = F.c.map((C) => {
      const ox = C[0] * 2 - 1, oy = (C[1] * 2 - 1) * 324, oz = (C[2] * 2 - 1) * 18;
      if (dx) return [oy, oz, oy + oz];
      if (dy) return [ox, oz, ox + oz];
      return [ox, oy, ox + oy];
    });
    FACE_L.push({ o: dx + dz * 18 + dy * 324, n: [dx * 127, dy * 127, dz * 127], k });
  }
  lightReady = 1;
}

// growable typed vertex buffers (reused between meshes)
class MeshBuf {
  constructor() { this.cap = 0; this.nv = 0; this.ni = 0; this.alloc(4096); }
  alloc(cap) {
    const o = this;
    const pos = new Float32Array(cap * 3), uv = new Float32Array(cap * 2), lit = new Uint8Array(cap * 4), edg = new Uint8Array(cap * 4), nrm = new Int8Array(cap * 3), idx = new Uint32Array(cap * 1.5);
    if (o.cap) { pos.set(o.pos); uv.set(o.uv); lit.set(o.lit); edg.set(o.edg); nrm.set(o.nrm); idx.set(o.idx); }
    Object.assign(o, { pos, uv, lit, edg, nrm, idx, cap });
  }
  reset() { this.nv = 0; this.ni = 0; return this; }
  grow() { if (this.nv + 4 > this.cap) this.alloc(this.cap * 2); }
  geometry() {
    const g = new THREE.BufferGeometry(), nv = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, nv * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, nv * 2), 2));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, nv * 3), 3, true));
    g.setAttribute('lit', new THREE.BufferAttribute(this.lit.slice(0, nv * 4), 4, true));
    g.setAttribute('edg', new THREE.BufferAttribute(this.edg.slice(0, nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? this.idx.slice(0, this.ni) : Uint16Array.from(this.idx.subarray(0, this.ni)), 1));
    return g;
  }
}
const MB_SOLID = new MeshBuf(), MB_WATER = new MeshBuf();

// per-chunk heightmap (top opaque y, -1 = none) and emitter list [index, level, ...]; cached by data identity
function chunkLightInfo(n, force) {
  let a = n.lx;
  if (a && a.data === n.data && !force) return a;
  if (!a) a = n.lx = { data: null, hm: new Int8Array(256), em: [] };
  const d = n.data, hm = a.hm, em = a.em;
  hm.fill(-1); em.length = 0;
  for (let i = 0, N = d.length; i < N; i++) {
    const id = d[i];
    if (id === 0) continue;
    if (OPAQUE[id]) hm[i & 255] = i >> 8;
    const e = LEMIT[id];
    if (e) em.push(i, e);
  }
  a.data = d;
  return a;
}

// Flood-fill sky and block light over the 3x3 chunk neighbourhood (48 x 48 x WH grid), then copy the padded
// 18 x 18 window around chunk c into PS/PB (mesher layout) and the chunk interior into c.light (sky << 4 | block).
const LG = 48, LG2 = LG * LG;
let SKYG = null, BLKG = null, HMG = null;
const BK = []; for (let i = 0; i < 16; i++) BK.push([]);
function lightSpread(G, nbs, sky, yMax) {
  for (let L = 15; L >= 2; L--) {
    const q = BK[L];
    for (let qi = 0; qi < q.length; qi++) {
      const g = q[qi];
      if (G[g] !== L) continue;
      const y = (g / LG2) | 0, r = g - y * LG2, gz = (r / LG) | 0, gx = r - gz * LG;
      for (let s = 0; s < 6; s++) {
        let nx = gx, ny = y, nz = gz;
        if (s === 0) { if (gx === LG - 1) continue; nx++; } else if (s === 1) { if (gx === 0) continue; nx--; }
        else if (s === 2) { if (gz === LG - 1) continue; nz++; } else if (s === 3) { if (gz === 0) continue; nz--; }
        else if (s === 4) { if (y >= yMax) continue; ny++; } else { if (y === 0) continue; ny--; }
        const col = nx + nz * LG;
        if (sky && ny > HMG[col]) continue; // open sky: already full
        const d = nbs[(nx >> 4) + (nz >> 4) * 3];
        const cst = LCOST[d ? d[(nx & 15) + ((nz & 15) << 4) + (ny << 8)] : 0];
        if (!cst) continue;
        const nl = L - cst, ng = col + ny * LG2;
        if (nl < 1 || G[ng] >= nl) continue;
        G[ng] = nl;
        if (nl >= 2) BK[nl].push(ng);
      }
    }
    q.length = 0;
  }
}
function bakeLight(c, nbc, nbs, maxY, PS, PB) {
  if (!SKYG) { SKYG = new Uint8Array(LG2 * WH); BLKG = new Uint8Array(LG2 * WH); HMG = new Int8Array(LG2); }
  let HY = 0, nEm = 0;
  const infos = [];
  for (let j = 0; j < 9; j++) {
    const n = nbc[j], ox = (j % 3) * 16, oz = ((j / 3) | 0) * 16;
    if (!n) { for (let z = 0; z < 16; z++) HMG.fill(-1, ox + (oz + z) * LG, ox + (oz + z) * LG + 16); infos.push(null); continue; }
    const info = chunkLightInfo(n, n === c), hm = info.hm;
    infos.push(info);
    for (let z = 0; z < 16; z++) {
      const o = ox + (oz + z) * LG;
      for (let x = 0; x < 16; x++) { const h = hm[x + z * 16]; HMG[o + x] = h; if (h > HY) HY = h; }
    }
    nEm += info.em.length;
  }
  // ---- sky: seeds are covered cells next to an open-sky column, and the top of leaf canopies
  const sky = SKYG;
  sky.fill(0, 0, (HY + 1) * LG2);
  for (let gz = 0; gz < LG; gz++) for (let gx = 0; gx < LG; gx++) {
    const col = gx + gz * LG, h = HMG[col];
    if (h < 1) continue;
    const d = nbs[(gx >> 4) + (gz >> 4) * 3];
    if (!d) continue;
    const cb = (gx & 15) + ((gz & 15) << 4);
    const tc = LCOST[d[cb + (h << 8)]];
    if (tc > 1 && sky[col + h * LG2] < 15 - tc) { sky[col + h * LG2] = 15 - tc; BK[15 - tc].push(col + h * LG2); }
    let lo = h;
    if (gx > 0 && HMG[col - 1] < lo) lo = HMG[col - 1];
    if (gx < LG - 1 && HMG[col + 1] < lo) lo = HMG[col + 1];
    if (gz > 0 && HMG[col - LG] < lo) lo = HMG[col - LG];
    if (gz < LG - 1 && HMG[col + LG] < lo) lo = HMG[col + LG];
    for (let y = lo + 1; y < h; y++) {
      const cst = LCOST[d[cb + (y << 8)]];
      if (!cst) continue;
      // lit only if a horizontal neighbour is open sky at this height
      if (!((gx > 0 && HMG[col - 1] < y) || (gx < LG - 1 && HMG[col + 1] < y) || (gz > 0 && HMG[col - LG] < y) || (gz < LG - 1 && HMG[col + LG] < y))) continue;
      const g = col + y * LG2, lv = 15 - cst;
      if (sky[g] < lv) { sky[g] = lv; BK[lv].push(g); }
    }
  }
  lightSpread(sky, nbs, true, HY);
  // ---- block light from emitters that can reach the centre chunk
  let hasBlock = false, maxE = 0;
  // block light never needs to climb above the neighbourhood's highest block (air there is uniform)
  let yTop = WH - 1;
  if (nEm) {
    for (const info of infos) if (info) for (let k = 0; k < info.em.length; k += 2) { const ey = info.em[k] >> 8; if (ey > maxE) maxE = ey; }
    yTop = Math.min(WH - 1, Math.max(maxY, HY, maxE) + 2);
    BLKG.fill(0, 0, (yTop + 1) * LG2);
    for (let j = 0; j < 9; j++) {
      const info = infos[j];
      if (!info || !info.em.length) continue;
      const ox = (j % 3) * 16, oz = ((j / 3) | 0) * 16, em = info.em;
      for (let k = 0; k < em.length; k += 2) {
        const i = em[k], lv = em[k + 1];
        const gx = ox + (i & 15), gz = oz + ((i >> 4) & 15), y = i >> 8;
        const dist = Math.max(0, 15 - gx, gx - 32) + Math.max(0, 15 - gz, gz - 32);
        if (dist >= lv) continue;
        const g = gx + gz * LG + y * LG2;
        if (BLKG[g] < lv) { BLKG[g] = lv; BK[lv].push(g); hasBlock = true; }
      }
    }
    if (hasBlock) lightSpread(BLKG, nbs, false, yTop);
  }
  // ---- copy out
  const yLim = hasBlock ? yTop : Math.min(WH - 1, Math.max(maxY + 1, HY + 1));
  const L = c.light || (c.light = new Uint8Array(16 * 16 * WH));
  PS.fill(0, 0, 324); PB.fill(0, 0, 324);
  for (let y = 0; y <= yLim; y++) {
    const gy = y * LG2;
    for (let z = -1; z <= 16; z++) {
      let pi = (z + 1) * 18 + (y + 1) * 324, col = 15 + (z + 16) * LG;
      for (let x = -1; x <= 16; x++, pi++, col++) {
        const s = y > HMG[col] ? 15 : sky[col + gy], b = hasBlock ? BLKG[col + gy] : 0;
        PS[pi] = s; PB[pi] = b;
        if (x >= 0 && x < 16 && z >= 0 && z < 16) L[x + z * 16 + y * 256] = (s << 4) | b;
      }
    }
  }
  if (yLim < WH - 1) { PS.fill(15, (yLim + 2) * 324); PB.fill(0, (yLim + 2) * 324); L.fill(15 << 4, (yLim + 1) * 256); }
  else { PS.fill(15, (WH + 1) * 324); PB.fill(0, (WH + 1) * 324); }
  return hasBlock;
}

// Lit world materials: final = albedo x AO x (sky^2 x hemisphere ambient x face shade + sun x N.L x shadow x sky-visibility
// + block x warm torch) with self-lit glowing blocks; water adds depth tint, fresnel sky reflection and a sun glint.
function makeWorldMaterials(tex) {
  const U = {
    uSkyCol: { value: new THREE.Color(0.55, 0.6, 0.68) }, uGndCol: { value: new THREE.Color(0.34, 0.32, 0.28) },
    uTorch: { value: new THREE.Color(1.15, 0.78, 0.45) }, uMinAmb: { value: new THREE.Color(0.06, 0.065, 0.08) },
    uSunComp: { value: 1 }, uSelfK: { value: 1 }, uTime: { value: 0 },
    uSunDirW: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uHorizon: { value: new THREE.Color(0.6, 0.78, 0.95) },
    uEdge: { value: new THREE.Vector3(0, 0, 1e9) }, uBand: { value: 0 }, // loaded-chunk centre x,z + radius, and the width of the dissolve into the far landscape (0 = off)
    uLamp: { value: new THREE.Vector4(0, -999, 0, 0) }, uLampK: { value: 0 }, // a lamp the hero wears (helmets): position, strength; how dark it is (0 day .. 1 night)
  };
  const VS = [
    ['#include <common>', '#include <common>\nattribute vec4 lit;\nattribute vec4 edg;\nvarying vec4 vLit;\nvarying vec4 vEdg;\nvarying vec3 vWN;\nvarying vec3 vWP;'],
    ['#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vEdg = edg; vWN = normal;'],
    ['#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
  ];
  const FS_HEAD = `#include <common>
uniform vec3 uSkyCol, uGndCol, uTorch, uMinAmb, uSunDirW, uSunCol, uHorizon;
uniform float uSunComp, uSelfK, uTime, uLampK, uBand;
uniform vec3 uEdge;
uniform vec4 uLamp;
varying vec4 vLit; varying vec4 vEdg; varying vec3 vWN; varying vec3 vWP;
#if AOD_GFX > 0
float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wH(i), wH(i + vec2(1.0, 0.0)), f.x), mix(wH(i + vec2(0.0, 1.0)), wH(i + vec2(1.0, 1.0)), f.x), f.y); }
#endif`;
  // face-local edge data (mesher 'edg': x,y = position in the face, z = edge flags, w = per-block shade) -> eD (distance to
  // the four face edges, big where the edge is not exposed), eBend (normal bent toward the nearest exposed edge), eRim, eFoot
  const FS_EDGE = `
  vec3 eBend = vec3(0.0); float eRim = 0.0, eFoot = 0.0, eMin = 9.0;
  vec3 gN = normalize(vWN);
  vec4 eD = vec4(vEdg.x, 1.0 - vEdg.x, vEdg.y, 1.0 - vEdg.y);
  {
    int fl = int(vEdg.z * 31.875 + 0.5);
    eD += (1.0 - vec4(float(fl & 1), float((fl >> 1) & 1), float((fl >> 2) & 1), float((fl >> 3) & 1))) * 9.0;
    eFoot = float((fl >> 4) & 1);
    eMin = min(min(eD.x, eD.y), min(eD.z, eD.w));
  }`;
  const FS_SOLID_COLOR = `#include <color_fragment>${FS_EDGE}
  {
    float eh = vEdg.w, e2 = fract(eh * 7.31) - 0.5;
    diffuseColor.rgb *= (0.89 + 0.22 * eh) * vec3(1.0 + e2 * 0.045, 1.0, 1.0 - e2 * 0.045);
    vec4 tt = 1.0 - clamp(eD / 0.22, 0.0, 1.0); tt = tt * tt * (3.0 - 2.0 * tt);
    if (gN.y > 0.5) diffuseColor.rgb *= 1.0 + max(max(tt.x, tt.y), max(tt.z, tt.w)) * 0.45; // bright rim on every top edge
    else if (gN.y > -0.5) diffuseColor.rgb *= 1.0 + tt.w * 0.42 - tt.z * 0.3 - (tt.x + tt.y) * 0.2 - eFoot * (1.0 - smoothstep(0.0, 0.3, vEdg.y)) * 0.3; // walls: lit top edge, dark foot and sides
#if AOD_GFX > 0
    vec3 eA = abs(gN.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 eB = abs(gN.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    eBend = (eA * (tt.y - tt.x) + eB * (tt.w - tt.z)) * 1.6;
#endif
  }`;

  const FS_NORMAL = `#include <normal_fragment_begin>
#if AOD_GFX > 0
  normal = normalize(normal + (viewMatrix * vec4(eBend, 0.0)).xyz);
#endif`;
  const FS_LIGHT = `#include <aomap_fragment>
  float lAo = vLit.x, lSk = vLit.y, lBl = vLit.z;
  vec3 lN = normalize(vWN);
  float lSh = lN.y > 0.5 ? 1.0 : (lN.y < -0.5 ? 0.62 : (abs(lN.x) > 0.5 ? 0.86 : 0.76));
  lN = normalize(lN + eBend);
  vec3 lAmb = mix(uGndCol, uSkyCol, lN.y * 0.5 + 0.5) * lSh * (lSk * lSk) + uMinAmb;
  float lB = lBl * lBl * (3.0 - 2.0 * lBl);
  vec3 lLv = uLamp.xyz - vWP; float lLd = length(lLv);
  lB += uLamp.w * (1.0 - smoothstep(1.5, 10.0, lLd)) * (0.55 + 0.45 * max(dot(lN, lLv / max(lLd, 0.001)), 0.0)) * max(uLampK, 1.0 - lSk);
  reflectedLight.indirectDiffuse = diffuseColor.rgb * (lAmb + uTorch * lB) * lAo;
  reflectedLight.directDiffuse *= uSunComp * smoothstep(0.84, 1.0, lSk) * (0.5 + 0.5 * lAo);`;
  const OUT = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
  // quality level of the renderer (sky.js: 0 = no shadow map, 1 = hard map, 2 = soft map): picks the shader variant
  const gfxOf = (r) => (r.shadowMap.enabled ? (r.shadowMap.type === THREE.PCFSoftShadowMap ? 2 : 1) : 0);
  const patch = (mat, water) => {
    mat.userData.gfx = 0;
    mat.onBeforeRender = (r) => { const g = gfxOf(r); if (g !== mat.userData.gfx) { mat.userData.gfx = g; mat.needsUpdate = true; } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      for (const [a, b] of VS) sh.vertexShader = sh.vertexShader.replace(a, b);
      let f = sh.fragmentShader.replace('#include <common>', FS_HEAD).replace('#include <aomap_fragment>', FS_LIGHT).replace('#include <normal_fragment_begin>', FS_NORMAL);
      // near the edge of the loaded chunks the blocks dissolve (screen-door dither) into the far landscape, which dissolves in
      f = f.replace('void main() {', 'void main() {\n  if (uBand > 0.0) { float eF = clamp((uEdge.z - distance(vWP.xz, uEdge.xy)) / uBand, 0.0, 1.0); if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > eF) discard; }');
      f = `#define AOD_GFX ${mat.userData.gfx}\n` + f;
      if (!water) f = f.replace('#include <color_fragment>', FS_SOLID_COLOR).replace(OUT, OUT + '\n  outgoingLight = max(outgoingLight, diffuseColor.rgb * vLit.w * uSelfK);');
      else {
        f = f.replace('#include <color_fragment>', `#include <color_fragment>${FS_EDGE}
  float wDep = vLit.w < 0.75 ? vLit.w * 2.0 : 0.0;
  diffuseColor.rgb *= mix(1.0, 0.55, wDep);
  diffuseColor.a = min(1.0, diffuseColor.a * mix(0.92, 1.3, wDep));
#if AOD_GFX > 0
  if (gN.y > 0.5 && eMin < 0.7) { // shore foam: a ragged white band along the land edge that breathes, plus a thin outer ring
    vec2 fp = vWP.xz;
    float fn = wN(fp * 4.3 + uTime * 0.12) * 0.6 + wN(fp * 9.1 - uTime * 0.2) * 0.4;
    float breathe = 0.5 + 0.5 * sin(uTime * 1.3 + fn * 6.0);
    float foam = 1.0 - smoothstep(0.14, 0.3 + 0.12 * breathe, eMin + (fn - 0.5) * 0.2);
    float ring = (1.0 - smoothstep(0.0, 0.05, abs(eMin - (0.48 + 0.08 * breathe) - (fn - 0.5) * 0.1))) * 0.45;
    foam = max(foam, ring);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam * 0.85); diffuseColor.a = mix(diffuseColor.a, 1.0, foam);
  }
#endif`);
        f = f.replace(OUT, OUT + `
  float wSelf = step(0.75, vLit.w);
  outgoingLight = max(outgoingLight, diffuseColor.rgb * wSelf * uSelfK);
  {
    vec3 V = normalize(cameraPosition - vWP), N = normalize(vWN);
#if AOD_GFX > 0
    if (N.y > 0.5) { // layered travelling ripples (normal from three moving sine fields)
      vec2 rp = vWP.xz;
      float t = uTime;
      N = normalize(vec3(
        sin(rp.x * 1.9 + rp.y * 0.7 + t * 1.3) * 0.06 + sin(rp.y * 3.1 - t * 1.7) * 0.035 + sin((rp.x + rp.y) * 5.3 + t * 2.3) * 0.02,
        1.0,
        cos(rp.y * 1.7 + rp.x * 0.5 - t * 1.1) * 0.06 + cos(rp.x * 3.7 + t * 1.5) * 0.035 + cos((rp.x - rp.y) * 4.7 - t * 2.0) * 0.02));
    }
#else
    if (N.y > 0.5) { vec2 rp = vWP.xz; N = normalize(vec3(sin(rp.x * 1.9 + rp.y * 0.7 + uTime * 1.3) * 0.07 + sin(rp.y * 3.1 - uTime * 1.7) * 0.04, 1.0, cos(rp.y * 1.7 + rp.x * 0.5 - uTime * 1.1) * 0.07)); }
#endif
    float vis = smoothstep(0.7, 0.98, vLit.y) * (1.0 - wSelf);
    float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0) * vis;
    outgoingLight = mix(outgoingLight, uHorizon, fr * 0.45);
#if AOD_GFX > 0
    float sd = max(dot(N, normalize(uSunDirW + V)), 0.0);
    float sp = (pow(sd, 90.0) * 1.1 + pow(sd, 700.0) * 2.2) * vis; // soft sheen + tiny glitter
    outgoingLight += uSunCol * sp * 2.0;
    diffuseColor.a = min(1.0, diffuseColor.a + sp * 0.8 + fr * 0.3);
#else
    float sp = pow(max(dot(N, normalize(uSunDirW + V)), 0.0), 120.0) * vis;
    outgoingLight += uSunCol * sp * 2.0;
    diffuseColor.a = min(1.0, diffuseColor.a + sp + fr * 0.3);
#endif
  }`);
      }
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => (water ? 'aod-water-lit' : 'aod-solid-lit') + mat.userData.gfx;
    return mat;
  };
  const solid = patch(new THREE.MeshLambertMaterial({ map: tex }), false);
  solid.shadowSide = THREE.FrontSide; // voxel meshes have no back faces: cast from the faces the light sees
  const water = patch(new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }), true);
  return { solid, water, U };
}

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class ChunkMesher {
  // Baked light at a block cell: { sky: 0..1 (1 = open sky), block: 0..1 (glowing blocks nearby) }.
  // Reads the light grid the mesher stored for the chunk; falls back to a heightmap guess for unmeshed chunks.
  lightAt(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (x < 0 || z < 0 || x >= WORLD || z >= WORLD || y >= WH) return { sky: 1, block: 0 };
    if (y < 0) return { sky: 0, block: 0 };
    const c = this.chunks.get(key(x >> 4, z >> 4));
    if (!c || !c.light) {
      if (!c) return { sky: 1, block: 0 };
      const info = chunkLightInfo(c);
      return { sky: y > info.hm[(x & 15) + (z & 15) * 16] ? 1 : 0.35, block: 0 };
    }
    let i = (x & 15) + (z & 15) * 16 + y * 256;
    if (OPAQUE[c.data[i]] && y < WH - 1) i += 256; // inside a block (sunk feet): use the cell above
    const v = c.light[i];
    return { sky: (v >> 4) / 15, block: Math.min(1, (v & 15) / LMAX_BLOCK) };
  }
  buildMesh(c) {
    if (!lightReady) initLight();
    // padded copy of the 3x3 chunk neighbourhood: x,z in -1..16, y in -1..WH (bedrock below, air above)
    const P = _padL || (_padL = new Uint8Array(PAD_N));
    const { cx, cz, data } = c;
    const X0 = cx * 16, Z0 = cz * 16;
    const nbs = [], nbc = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ncx = cx + dx, ncz = cz + dz;
      const n = ncx < 0 || ncz < 0 || ncx >= NCH || ncz >= NCH ? null : (dx === 0 && dz === 0 ? c : this.chunk(ncx, ncz));
      nbc.push(n); nbs.push(n ? n.data : null);
    }
    let maxY = 0;
    P.fill(B.BEDROCK, 0, 324); P.fill(B.AIR, (WH + 1) * 324);
    for (let y = 0; y < WH; y++) for (let z = -1; z <= 16; z++) {
      const nz = z < 0 ? 0 : z > 15 ? 2 : 1, lz = z & 15;
      let pi = (z + 1) * 18 + (y + 1) * 324;
      for (let x = -1; x <= 16; x++, pi++) {
        const nx = x < 0 ? 0 : x > 15 ? 2 : 1;
        const d = nbs[nx + nz * 3];
        const v = d ? d[(x & 15) + lz * 16 + y * 256] : B.AIR;
        P[pi] = v;
        if (v && y > maxY) maxY = y;
      }
    }
    // sky + block light for the padded cells (PS/PB, same layout as P); also stores c.light for lightAt
    const PS = _padS || (_padS = new Uint8Array(PAD_N)), PB = _padB || (_padB = new Uint8Array(PAD_N));
    const hasBlock = bakeLight(c, nbc, nbs, maxY, PS, PB);
    const S = MB_SOLID.reset(), W = MB_WATER.reset();
    const AOB = AO_BYTE, ts = 1 / ATLAS_N, eps = 0.0008;
    const a = [0, 0, 0, 0], ls = [0, 0, 0, 0], lb = [0, 0, 0, 0];
    for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const id = data[x + z * 16 + y * 256];
      if (!id) continue;
      const d = DEF[id];
      const trans = !d.opaque && !d.solid; // water / portal
      const pi = (x + 1) + (z + 1) * 18 + (y + 1) * 324;
      const self = LSELF[id];
      const edgeAll = EDGEALL[id];
      let shade = -1;
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], FL = FACE_L[f];
        const ni = pi + FL.o, nb = P[ni];
        if (trans) { if (nb === id || OPAQUE[nb]) continue; if (id === B.WATER && nb !== B.AIR) continue; }
        else if (OPAQUE[nb]) continue;
        const tile = d.tiles[F.t];
        const u0 = (tile % ATLAS_N) * ts + eps, v0 = 1 - (Math.floor(tile / ATLAS_N) + 1) * ts + eps, us = ts - 2 * eps;
        const M = trans ? W : S;
        const base = M.nv;
        M.grow();
        const topLow = id === B.WATER && P[pi + 324] !== B.WATER ? 0.14 : 0;
        let w4 = self;
        if (trans) {
          // fluids: flat light from the cell in front; water stores its depth (0..0.5) in w, the portal glows (w = 1)
          const s0 = PS[ni], b0 = hasBlock ? PB[ni] : 0;
          for (let k = 0; k < 4; k++) { a[k] = 3; ls[k] = s0 * 4; lb[k] = b0 * 4; }
          if (id === B.WATER) { let dd = 1; while (dd < 8 && P[pi - dd * 324] === B.WATER) dd++; w4 = dd * 16; }
          else w4 = 255;
        } else {
          for (let k = 0; k < 4; k++) {
            // classic voxel AO (side1, side2, corner) + smooth light averaged over the open cells around the vertex
            const o = FL.k[k];
            const i1 = ni + o[0], i2 = ni + o[1], i3 = ni + o[2];
            const s1 = OPAQUE[P[i1]], s2 = OPAQUE[P[i2]], cn = s1 && s2 ? 1 : OPAQUE[P[i3]];
            a[k] = s1 && s2 ? 0 : 3 - s1 - s2 - cn;
            let n = 1, sv = PS[ni], bv = hasBlock ? PB[ni] : 0;
            if (!s1) { n++; sv += PS[i1]; if (hasBlock) bv += PB[i1]; }
            if (!s2) { n++; sv += PS[i2]; if (hasBlock) bv += PB[i2]; }
            if (!cn) { n++; sv += PS[i3]; if (hasBlock) bv += PB[i3]; }
            ls[k] = sv * 4 / n; lb[k] = bv * 4 / n;
            if (self) a[k] = 3;
          }
        }
        // living-blocks edge data: which face edges are exposed (convex), wall-foot contact, stable per-block shade
        const T = TAN[f], sa = T[0], sb = T[1];
        let ef = 0, eh = 0;
        if (trans) {
          if (id === B.WATER && f === 2) { // shore: a water edge where the next cell is not water (land, bank, air): foam
            if (P[pi - sa] !== B.WATER) ef |= 1; if (P[pi + sa] !== B.WATER) ef |= 2; if (P[pi - sb] !== B.WATER) ef |= 4; if (P[pi + sb] !== B.WATER) ef |= 8;
          }
        } else {
          if (shade < 0) shade = blockShade(X0 + x, y, Z0 + z);
          eh = (shade * 255 + 0.5) | 0;
          if (!OPAQUE[P[ni - sa]]) ef |= OPAQUE[P[pi - sa]] ? edgeAll : 1;
          if (!OPAQUE[P[ni + sa]]) ef |= (OPAQUE[P[pi + sa]] ? edgeAll : 1) << 1;
          if (!OPAQUE[P[ni - sb]]) ef |= (OPAQUE[P[pi - sb]] ? edgeAll : 1) << 2;
          if (!OPAQUE[P[ni + sb]]) ef |= (OPAQUE[P[pi + sb]] ? edgeAll : 1) << 3;
          if ((f < 2 || f > 3) && OPAQUE[P[ni - 324]]) ef |= 16;
        }
        const pp = M.pos, uu = M.uv, ll = M.lit, nn = M.nrm, ee = M.edg;
        let p3 = base * 3, p2 = base * 2, p4 = base * 4;
        for (let k = 0; k < 4; k++, p3 += 3, p2 += 2, p4 += 4) {
          const C = F.c[k];
          pp[p3] = X0 + x + C[0]; pp[p3 + 1] = y + C[1] - (C[1] ? topLow : 0); pp[p3 + 2] = Z0 + z + C[2];
          uu[p2] = u0 + (k === 1 || k === 2 ? us : 0); uu[p2 + 1] = v0 + (k >= 2 ? us : 0);
          ll[p4] = AOB[a[k]]; ll[p4 + 1] = (ls[k] * 4.25 + 0.5) | 0; ll[p4 + 2] = Math.min(255, (lb[k] * LB_SCALE + 0.5) | 0); ll[p4 + 3] = w4;
          ee[p4] = C[T[2]] * 255; ee[p4 + 1] = C[T[3]] * 255; ee[p4 + 2] = ef * 8; ee[p4 + 3] = eh;
          nn[p3] = FL.n[0]; nn[p3 + 1] = FL.n[1]; nn[p3 + 2] = FL.n[2];
        }
        // flip the quad diagonal toward the brighter pair so AO/light gradients stay symmetric
        const q0 = a[0] * 24 + ls[0] + lb[0], q1 = a[1] * 24 + ls[1] + lb[1], q2 = a[2] * 24 + ls[2] + lb[2], q3 = a[3] * 24 + ls[3] + lb[3];
        const ix = M.idx; let ii = M.ni;
        if (q0 + q2 < q1 + q3) { ix[ii++] = base + 1; ix[ii++] = base + 2; ix[ii++] = base + 3; ix[ii++] = base + 1; ix[ii++] = base + 3; ix[ii++] = base; }
        else { ix[ii++] = base; ix[ii++] = base + 1; ix[ii++] = base + 2; ix[ii++] = base; ix[ii++] = base + 2; ix[ii++] = base + 3; }
        M.ni = ii; M.nv = base + 4;
      }
    }
    this.dispose(c);
    const mk = (M, mat) => {
      if (!M.ni) return null;
      const g = M.geometry();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.castShadow = mat === this.matSolid; m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    c.mesh = mk(S, this.matSolid) || false;
    c.water = mk(W, this.matWater);
    if (c.water) c.water.renderOrder = 2;
    c.dirty = false; c.queued = false;
  }
}

export { makeWorldMaterials };
