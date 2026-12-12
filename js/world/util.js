// Shared helpers for every world module: noise (hash2, vnoise, sn, sn2), smooth / lerp, the chunk key, and the
// block-stamping helpers the builders use (fill, column, blobTree, palmTree).
// Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';

// ---------------------------------------------------------------- noise
function hash2(x, z, s) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
// signed fbm, roughly -1..1
function sn(x, z, s) {
  return (vnoise(x, z, s) * 0.57 + vnoise(x * 2.1, z * 2.1, s + 50) * 0.29 + vnoise(x * 4.3, z * 4.3, s + 99) * 0.14 - 0.5) * 2.4;
}
// cheaper two-octave version for broad shapes
function sn2(x, z, s) {
  return (vnoise(x, z, s) * 0.68 + vnoise(x * 2.3, z * 2.3, s + 50) * 0.32 - 0.5) * 2.4;
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- world
const key = (cx, cz) => cx * 4096 + cz;
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

function fill(set, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, y, z, id);
}
function column(set, x, y0, y1, z, id) { for (let y = y0; y <= y1; y++) set(x, y, z, id); }
// round canopy tree used by structures and features (soft = only into air)
function blobTree(set, x, y, z, trunk, leaf, th, rad) {
  for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
  for (let k = th - 2; k <= th + 1; k++) {
    const rr = k >= th ? rad - 1 : rad;
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) {
      if (Math.abs(i) === rr && Math.abs(j) === rr && rr > 0 && (k === th + 1 || hash2(x + i, z + j, k) < 0.5)) continue;
      set(x + i, y + k, z + j, leaf, true);
    }
  }
}
function palmTree(set, x, y, z, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, B.LOG);
  for (let i = -3; i <= 3; i++) {
    const dy = Math.abs(i) === 3 ? -2 : Math.abs(i) === 2 ? -1 : 0;
    set(x + i, y + th + dy, z, B.PALMLEAF, true); set(x, y + th + dy, z + i, B.PALMLEAF, true);
    if (Math.abs(i) === 1) { set(x + i, y + th, z + i, B.PALMLEAF, true); set(x + i, y + th, z - i, B.PALMLEAF, true); }
  }
}

export { DIRS, blobTree, column, fill, hash2, key, lerp, palmTree, smooth, sn, sn2, vnoise };
