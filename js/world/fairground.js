// The Castle Fair's ground (World v6 phase 5, docs/WORLD_V6.md 7.1 / 18): paving, the wheel's fence and platform, the
// booth stalls, the bell tower, lanterns. Voxels only (they join the chunk meshes: no extra draw calls); the Ferris wheel,
// the carousel, benches and signs are three.js models in js/fair.js.
//
// ONE anchor places it. The 4x city (World v6 section 6) reserves a paved fair plaza for it: world.city.fair
// = { x, z, y, w, d, x0, z0, x1, z1 } (60 x 49, just outside the inner north gate); the fair then sits in its middle.
// Without that plaza (older city layouts) the anchor is FAIR_OFF from the keep centre, north of the keep.
// Everything below is laid out relative to the anchor (i = east, j = south): the wheel at the back (north), the
// booths at the front (south, towards the gate). The layout is 26 x 28 blocks, so it fits the 60 x 49 plaza.
// city.js calls buildFairground(this, cx, cz, y, add, plaza) once, after its own buildings, so the fair clears its
// rectangle; plaza (optional) = the city's fair plaza, else world.city.fair is used when it is already set.
// The runtime reads world.fair (filled here): anchor, wheel hub, carousel, booth stands, seats, the NPC spot.
import { B } from './blocks.js';

export const FAIR_OFF = [17, -48];              // anchor = keep centre + this (x east, z south)
export const FAIR_RECT = [-13, -14, 12, 13];     // i0, j0, i1, j1 around the anchor (26 x 28 blocks)
// where things stand (anchor-relative). face: the way a hero at the stand looks (dx, dz)
const BOOTHS = {
  hoop: { at: [-10, 8.5], face: [0, 1], cloth: B.WOOL_RED },
  gallery: { at: [-3, 7.5], face: [0, 1], cloth: B.WOOL_BLUE },
  prize: { at: [5, 8.5], face: [0, 1], cloth: B.WOOL_YELLOW },
  pond: { at: [3.5, -2], face: [1, 0], cloth: B.WOOL_GREEN },
  derby: { at: [7.5, 4], face: [1, 0], cloth: B.WOOL_PURPLE },
  bell: { at: [9.5, 11], face: [1, 0], cloth: B.WOOL_RED },
};
export const WHEEL = { at: [0, -8], hub: 14 };   // hub height above the ground; the wheel turns in the x-y plane
export const CAROUSEL = { at: [-6, 1], r: 4.8 };
const BENCHES = [[1.5, -1.5, Math.PI / 2], [1.5, 3.5, Math.PI / 2], [-12, -3, -Math.PI / 2], [-12, 4, -Math.PI / 2]]; // [i, j, yaw the sitter faces]

// the fair's anchor for a world (after buildStructures): { x, y, z } on the ground north of the keep
// a plaza { x, z, y, ... } from the city -> its centre block (the fair's anchor)
const plazaAnchor = (p, y) => (p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: Math.floor(p.x), y: Number.isFinite(p.y) ? p.y : y, z: Math.floor(p.z) } : null);
export function fairAnchor(world) {
  if (world && world.fair) return { x: world.fair.x, y: world.fair.y, z: world.fair.z };
  const pa = plazaAnchor(world && world.city && world.city.fair, world && world.city && world.city.gates && world.city.gates[0] ? world.city.gates[0].y : 27); if (pa) return pa;
  const c = world && world.city && world.city.castle; if (!c) return null;
  return { x: Math.floor(c.x) + FAIR_OFF[0], y: world.city.gates && world.city.gates[0] ? world.city.gates[0].y : 27, z: Math.floor(c.z) + FAIR_OFF[1] };
}

export function buildFairground(w, cx, cz, y, add, plaza) {
  const pa = plazaAnchor(plaza || (w.city && w.city.fair), y);
  if (pa) y = pa.y;
  const ax = pa ? pa.x : cx + FAIR_OFF[0], az = pa ? pa.z : cz + FAIR_OFF[1], [i0, j0, i1, j1] = FAIR_RECT;
  add(ax + i0, az + j0, ax + i1, az + j1, y, (set) => {
    const S = (i, yy, j, id) => set(ax + i, y + yy, az + j, id);
    const box = (a0, b0, a1, b1, yy, id) => { for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) S(i, yy, j, id); };
    // clear the rectangle and pave it: path with a cobble border, flowers and grass inside the wheel's fence
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      for (let k = 0; k <= 16; k++) S(i, k, j, B.AIR);
      const edge = i === i0 || i === i1 || j === j0 || j === j1, wheel = j >= -12 && j <= -5;
      S(i, -2, j, B.DIRT);
      S(i, -1, j, edge ? B.GRASS : wheel ? ((i * 7 + j * 3) % 5 === 0 ? B.TURF : B.GRASS) : (i + j) % 2 ? B.PATH : B.GRAVEL);
    }
    // the Starwheel: fence around its feet with the gate on the south side, a plank platform at the bottom gondola
    for (let i = i0; i <= i1; i++) for (const j of [-13, -5]) if (!(j === -5 && i >= -2 && i <= 2)) S(i, 0, j, B.FENCE);
    for (let j = -13; j <= -5; j++) { S(i0, 0, j, B.FENCE); S(i1, 0, j, B.FENCE); }
    box(-3, -10, 3, -5, -1, B.PLANKS); box(-2, -4, 2, -3, -1, B.PLANKS);
    for (let i = -10; i <= 10; i += 4) for (const j of [-12, -6]) if (Math.abs(i) > 3 && (i * 3 + j) % 2) S(i, 0, j, B.FLOWERS);
    // carousel floor: a marble disc
    { const [ci, cj] = CAROUSEL.at; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const d = Math.hypot(i, j); if (d <= 5.6) S(ci + i, -1, cj + j, d > 4.9 ? B.GOLD : B.MARBLE); } }
    // booths: counter, posts, a striped roof, a back wall in the booth's colour
    const booth = (a0, b0, a1, b1, open, cloth) => { // open: the side the counter faces ('n' = -j, 'w' = -i)
      box(a0, b0, a1, b1, -1, B.PLANKS);
      for (const [i, j] of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) for (let k = 0; k < 3; k++) S(i, k, j, B.LOG);
      for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) S(i, 3, j, (open === 'n' ? i : j) % 2 ? B.WOOL_WHITE : cloth);
      if (open === 'n') { for (let i = a0 + 1; i < a1; i++) { S(i, 0, b0, B.PLANKS); for (let k = 0; k < 3; k++) S(i, k, b1, k === 2 ? B.WOOL_WHITE : cloth); } }
      else { for (let j = b0 + 1; j < b1; j++) { S(a0, 0, j, B.PLANKS); for (let k = 0; k < 3; k++) S(a1, k, j, k === 2 ? B.WOOL_WHITE : cloth); } }
    };
    booth(-12, 10, -8, 12, 'n', B.WOOL_RED);            // Hoop Toss (a peg board of hats at the back)
    S(-11, 1, 11, B.WOOL_YELLOW); S(-9, 1, 11, B.WOOL_BLUE); S(-10, 1, 11, B.FENCE);
    booth(-6, 9, 0, 13, 'n', B.WOOL_BLUE);              // Star Gallery: deep, the balloons float inside it
    booth(2, 10, 8, 12, 'n', B.WOOL_YELLOW);            // Prize Booth: shelves of prizes
    for (let i = 3; i <= 7; i++) S(i, 1, 12, [B.WOOL_RED, B.WOOL_GREEN, B.WOOL_PURPLE, B.WOOL_BLUE, B.WOOL_YELLOW][(i + 2) % 5]);
    S(3, 0, 11, B.CRATE); S(7, 0, 11, B.BARREL);
    booth(9, 2, 12, 6, 'w', B.WOOL_PURPLE);             // Slime Derby: four coloured lanes behind the counter
    for (let i = 10; i <= 11; i++) for (let j = 3; j <= 5; j++) S(i, -1, j, [B.WOOL_GREEN, B.WOOL_BLUE, B.WOOL_YELLOW][j - 3]);
    booth(9, -4, 12, 0, 'w', B.WOOL_GREEN);             // Fair Fishing Pond: the pond in front of it
    box(5, -3, 7, -1, -1, B.WATER); box(5, -3, 7, -1, -2, B.SAND);
    for (let i = 4; i <= 8; i++) for (const j of [-4, 0]) S(i, -1, j, B.MARBLE);
    for (let j = -3; j <= -1; j++) { S(4, -1, j, B.MARBLE); S(8, -1, j, B.MARBLE); }
    // Bell Striker: a striped pole with a golden bell on top and the lever pad
    for (let k = 0; k <= 6; k++) S(11, k, 11, k % 2 ? B.WOOL_WHITE : B.WOOL_RED);
    S(11, 7, 11, B.GOLD); S(10, 0, 11, B.DARKPLANK); S(11, 0, 10, B.LOG); S(11, 0, 12, B.LOG); box(10, 10, 12, 12, -1, B.COBBLE);
    // lanterns on posts around the plaza
    for (const [i, j] of [[-13, -4], [12, -4], [-13, 13], [12, 13], [-13, 6], [1, 13]]) { S(i, 0, j, B.FENCE); S(i, 1, j, B.FENCE); S(i, 2, j, B.LANTERN); }
  });
  // what the runtime needs (js/fair.js)
  const at = (p, yy = y) => ({ x: ax + p[0], y: yy, z: az + p[1] });
  const booths = {}; for (const k in BOOTHS) { const b = BOOTHS[k]; booths[k] = { ...at(b.at), face: b.face }; }
  w.fair = {
    x: ax, y, z: az, rect: [ax + i0, az + j0, ax + i1, az + j1],
    wheel: { ...at(WHEEL.at), hub: y + WHEEL.hub, gate: at([0, -5.5]) },
    carousel: { ...at(CAROUSEL.at), r: CAROUSEL.r },
    booths, pond: { x: ax + 6.5, y: y - 0.1, z: az - 1.5 }, bellTop: { x: ax + 11.5, y: y + 7.5, z: az + 11.5 },
    gallery: { x: ax - 2.5, y: y + 0.6, z: az + 11.5, w: 5.5 },
    benches: BENCHES.map(([i, j, yaw]) => ({ ...at([i, j]), yaw })),
    // signboards over the booths: [text, x, y, z, normal x, normal z, width]
    signs: [['Hoop Toss', ax - 9.5, y + 3.5, az + 10, 0, -1, 4.6], ['Star Gallery', ax - 2.5, y + 3.5, az + 9, 0, -1, 6.4], ['Prize Booth', ax + 5.5, y + 3.5, az + 10, 0, -1, 6.4],
      ['Slime Derby', ax + 9, y + 3.5, az + 4.5, -1, 0, 4.6], ['Fishing Pond', ax + 9, y + 3.5, az - 1.5, -1, 0, 4.6], ['Bell Striker', ax + 11, y + 2.6, az + 11.5, -1, 0, 2.6], ['Starwheel', ax + 0.5, y + 2.6, az - 4.5, 0, 1, 6]],
  };
  w.npcSpots.fairkeeper = [ax + 5.5, y, az + 11.5];
  return w.fair;
}
