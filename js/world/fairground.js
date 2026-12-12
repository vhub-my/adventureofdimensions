// The Castle Fair's ground (World v6 phase 5, docs/WORLD_V6.md 7.1 / 18): paving, the wheel's fence and platform, the
// booth stalls, the bell tower, lanterns. Voxels only (they join the chunk meshes: no extra draw calls); the Ferris wheel,
// the carousel, benches and signs are three.js models in js/fair.js.
//
// ONE anchor places it. The 4x city (World v6 section 6) reserves a paved fair plaza for it: world.city.fair
// = { x, z, y, w, d, x0, z0, x1, z1 } (60 x 49, just outside the inner north gate); the fair then sits in its middle.
// Without that plaza (older city layouts) the anchor is FAIR_OFF from the keep centre, north of the keep.
// Everything below is laid out relative to the anchor (i = east, j = south): the wheel at the back (north), the
// booths in a row across the south half, facing the gate. The layout fills the 60 x 49 plaza (58 x 47 inside its edge).
// city.js calls buildFairground(this, cx, cz, y, add, plaza) once, after its own buildings, so the fair clears its
// rectangle; plaza (optional) = the city's fair plaza, else world.city.fair is used when it is already set.
// The runtime reads world.fair (filled here): anchor, wheel hub, carousel, booth stands, seats, the NPC spot.
import { B } from './blocks.js';

export const FAIR_OFF = [17, -48];              // anchor = keep centre + this (x east, z south)
export const FAIR_RECT = [-29, -23, 28, 23];    // i0, j0, i1, j1 around the anchor: the whole 60 x 49 plaza inside its brick edge
// where things stand (anchor-relative). face: the way a hero at the stand looks (dx, dz). The booths stand in one row
// across the south half, their counters facing the inner gate (south); the promenade (i -3..3) runs from the gate arch
// between them up to the Starwheel at the north end; the carousel is west of it, the fishing pond east.
const BOOTHS = {
  hoop: { at: [-18.5, 14.2], face: [0, -1], cloth: B.WOOL_RED },
  gallery: { at: [-7.5, 14.2], face: [0, -1], cloth: B.WOOL_BLUE },
  prize: { at: [8.5, 14.2], face: [0, -1], cloth: B.WOOL_YELLOW },
  derby: { at: [19.5, 14.2], face: [0, -1], cloth: B.WOOL_PURPLE },
  bell: { at: [25.5, 12.7], face: [0, -1], cloth: B.WOOL_RED },
  pond: { at: [11.5, -3], face: [1, 0], cloth: B.WOOL_GREEN },
};
export const WHEEL = { at: [0, -16], hub: 14 };  // hub height above the ground; the wheel turns in the x-y plane
export const CAROUSEL = { at: [-16, -3], r: 4.8 };
// [i, j, yaw the sitter faces]: yaw 0 = north, PI / 2 = west, -PI / 2 = east, PI = south
const BENCHES = [[-6, 18, -Math.PI / 2], [6, 18, Math.PI / 2], [-7, -3, Math.PI / 2], [16, 3, 0], [-6, -9, 0], [6, -9, 0]];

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
    const post = (i, j) => { S(i, 0, j, B.FENCE); S(i, 1, j, B.FENCE); S(i, 2, j, B.LANTERN); };
    // clear the rectangle and pave it: a path / gravel checker, the promenade with marble edges, lawns
    const lawn = (i, j) => (Math.abs(i) >= 17 && j >= -21 && j <= -12) || (j >= 17 && Math.abs(i) >= 10 && Math.abs(i) <= 27);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      for (let k = 0; k <= 16; k++) S(i, k, j, B.AIR);
      const prom = Math.abs(i) <= 3 && j >= -12, wheel = Math.abs(i) <= 14 && j >= -21 && j <= -13;
      S(i, -2, j, B.DIRT);
      S(i, -1, j, prom ? (Math.abs(i) === 3 ? B.MARBLE : (j % 4 === 0 && i === 0 ? B.GOLD : B.PATH))
        : wheel || lawn(i, j) ? ((i * 7 + j * 3) % 5 === 0 ? B.TURF : B.GRASS) : ((i >> 1) + (j >> 1)) & 1 ? B.PATH : B.GRAVEL);
    }
    // flower beds on the lawns, two little trees on each side of the wheel
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (lawn(i, j) && (i * 5 + j * 3) % 7 === 0 && Math.abs(i) !== 17) S(i, 0, j, B.FLOWERS);
    for (const [ti, tj] of [[-24, -18], [24, -18], [-26, 19], [26, 19]]) {
      for (let k = 0; k < 3; k++) S(ti, k, tj, B.LOG);
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { S(ti + a, 3, tj + c, B.LEAVES); if (!a || !c) S(ti + a, 4, tj + c, B.LEAVES); }
    }
    // the Starwheel: a fence round its lawn with the gate on the south side, a plank platform at the bottom gondola
    for (let i = -14; i <= 14; i++) for (const j of [-21, -13]) if (!(j === -13 && i >= -2 && i <= 2)) S(i, 0, j, B.FENCE);
    for (let j = -21; j <= -13; j++) { S(-14, 0, j, B.FENCE); S(14, 0, j, B.FENCE); }
    box(-3, -18, 3, -13, -1, B.PLANKS); box(-2, -12, 2, -11, -1, B.PLANKS);
    // carousel floor: a marble disc with a golden rim, a ring of gravel round it
    { const [ci, cj] = CAROUSEL.at; for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const d = Math.hypot(i, j); if (d <= 6.6) S(ci + i, -1, cj + j, d > 5.6 ? B.GRAVEL : d > 4.9 ? B.GOLD : B.MARBLE); } }
    // booths: counter, posts, a striped roof, a back wall in the booth's colour. open: the side the counter faces
    const booth = (a0, b0, a1, b1, open, cloth) => {
      box(a0, b0, a1, b1, -1, B.PLANKS);
      for (const [i, j] of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) for (let k = 0; k < 3; k++) S(i, k, j, B.LOG);
      for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) S(i, 3, j, (open === 's' ? i : j) % 2 ? B.WOOL_WHITE : cloth);
      if (open === 's') { for (let i = a0 + 1; i < a1; i++) { S(i, 0, b1, B.PLANKS); for (let k = 0; k < 3; k++) S(i, k, b0, k === 2 ? B.WOOL_WHITE : cloth); } }
      else { for (let j = b0 + 1; j < b1; j++) { S(a0, 0, j, B.PLANKS); for (let k = 0; k < 3; k++) S(a1, k, j, k === 2 ? B.WOOL_WHITE : cloth); } }
    };
    booth(-21, 9, -17, 12, 's', B.WOOL_RED);            // Hoop Toss (a peg board of hats at the back)
    S(-20, 1, 10, B.WOOL_YELLOW); S(-18, 1, 10, B.WOOL_BLUE); S(-19, 1, 10, B.FENCE);
    booth(-11, 8, -5, 12, 's', B.WOOL_BLUE);            // Star Gallery: deep, the balloons float inside it
    booth(5, 9, 11, 12, 's', B.WOOL_YELLOW);            // Prize Booth: shelves of prizes
    for (let i = 6; i <= 10; i++) S(i, 1, 9, [B.WOOL_RED, B.WOOL_GREEN, B.WOOL_PURPLE, B.WOOL_BLUE, B.WOOL_YELLOW][(i + 2) % 5]);
    S(6, 0, 11, B.CRATE); S(10, 0, 11, B.BARREL);
    booth(17, 9, 21, 12, 's', B.WOOL_PURPLE);           // Slime Derby: three coloured lanes behind the counter
    for (let i = 18; i <= 20; i++) for (let j = 10; j <= 11; j++) S(i, -1, j, [B.WOOL_GREEN, B.WOOL_BLUE, B.WOOL_YELLOW][i - 18]);
    // Fair Fishing Pond: the pond with a marble rim, its booth on the far (east) side
    box(13, -6, 19, -1, -1, B.WATER); box(13, -6, 19, -1, -2, B.SAND);
    for (let i = 12; i <= 20; i++) for (const j of [-7, 0]) S(i, -1, j, B.MARBLE);
    for (let j = -6; j <= -1; j++) { S(12, -1, j, B.MARBLE); S(20, -1, j, B.MARBLE); }
    booth(21, -6, 24, -1, 'w', B.WOOL_GREEN);
    // Bell Striker: a striped pole with a golden bell on top and the lever pad, at the east end of the booth row
    box(24, 9, 26, 12, -1, B.COBBLE);
    for (let k = 0; k <= 6; k++) S(25, k, 10, k % 2 ? B.WOOL_WHITE : B.WOOL_RED);
    S(25, 7, 10, B.GOLD); S(25, 0, 11, B.DARKPLANK); S(24, 0, 10, B.LOG); S(26, 0, 10, B.LOG);
    // the welcome arch over the promenade at the gate end (its sign is a fair.js signboard)
    for (const i of [-4, 4]) for (let k = 0; k <= 4; k++) S(i, k, 22, B.LOG);
    for (let i = -4; i <= 4; i++) S(i, 5, 22, i % 2 ? B.WOOL_WHITE : B.WOOL_RED);
    // lanterns on posts: along the promenade, at the plaza corners, by the carousel and the pond
    for (const [i, j] of [[-4, 16], [4, 16], [-4, 7], [4, 7], [-4, -1], [4, -1], [-4, -10], [4, -10], [-28, -23], [28, -23], [-28, 23], [28, 23],
      [-28, 4], [28, 4], [-23, -10], [-9, 3], [11, 1], [22, 1], [-17, -21], [17, -21]]) post(i, j);
  });
  // what the runtime needs (js/fair.js)
  const at = (p, yy = y) => ({ x: ax + p[0], y: yy, z: az + p[1] });
  const booths = {}; for (const k in BOOTHS) { const b = BOOTHS[k]; booths[k] = { ...at(b.at), face: b.face }; }
  w.fair = {
    x: ax, y, z: az, rect: [ax + i0, az + j0, ax + i1, az + j1],
    wheel: { ...at(WHEEL.at), hub: y + WHEEL.hub, gate: at([0, -13.5]) },
    carousel: { ...at(CAROUSEL.at), r: CAROUSEL.r },
    booths, pond: { x: ax + 16.5, y: y - 0.1, z: az - 3 }, bellTop: { x: ax + 25.5, y: y + 7.5, z: az + 10.5 },
    gallery: { x: ax - 7.5, y: y + 0.6, z: az + 9.5, w: 5.5 },
    benches: BENCHES.map(([i, j, yaw]) => ({ ...at([i, j]), yaw })),
    // signboards over the booths: [text, x, y, z, normal x, normal z, width] (at most 8: one canvas row each)
    signs: [['Hoop Toss', ax - 18.5, y + 3.5, az + 13, 0, 1, 4.6], ['Star Gallery', ax - 7.5, y + 3.5, az + 13, 0, 1, 6.4], ['Prize Booth', ax + 8.5, y + 3.5, az + 13, 0, 1, 6.4],
      ['Slime Derby', ax + 19.5, y + 3.5, az + 13, 0, 1, 4.6], ['Fishing Pond', ax + 21, y + 3.5, az - 3, -1, 0, 5.4], ['Bell Striker', ax + 25.5, y + 2.6, az + 11, 0, 1, 2.6],
      ['Starwheel', ax + 0.5, y + 2.6, az - 12.5, 0, 1, 6], ['Castle Fair', ax + 0.5, y + 5.5, az + 23, 0, 1, 8.4]],
  };
  w.npcSpots.fairkeeper = [ax + 8.5, y, az + 11.4]; // just behind the counter: TALK reaches her from the booth front
  return w.fair;
}
