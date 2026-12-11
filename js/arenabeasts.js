// Battle Arena boss models (see docs/ARENA_BESTIARY.md and js/arena.js ROSTER). Registered as extra species with defineMob.
// Beasts: Stompjaw, Skyneck, Clubtail, Snapdash, Skyray, Inkwell, Coralcrag, Grizzlord, Rhinorok. Models face +Z, feet at y = 0.
import { defineMob, KIT } from './models.js';
const { B, E, G, pivot, rot, glow, wind, hit, S, C, PI, sg, mesh, cgeo, rgeo, pgeo, shade, BONE, INK } = KIT;

// softened shapes (as in models.js): chamfered / tapered box, rounded box, extruded convex XY profile
const rb = (w, h, d, c, x = 0, y = 0, z = 0, e = 0.03, tw = 1, td = 1, em = 0) => mesh(cgeo(w, h, d, e, tw, td), c, x, y, z, em);
const rr = (w, h, d, c, x = 0, y = 0, z = 0, r = 0.1, tw = 1, td = 1, em = 0) => mesh(rgeo(w, h, d, r, tw, td), c, x, y, z, em);
const poly = (pts, th, c, x = 0, y = 0, z = 0, em = 0) => mesh(pgeo(pts, th), c, x, y, z, em);
const flat = (pts, th, c, x, y, z, em = 0) => rot(poly(pts, th, c, x, y, z, em), PI / 2, 0, 0); // profile (x, forward) laid flat
const spike = (w, h, c, x, y, z, rx = 0, rz = 0, em = 0) => rot(rb(w, h, w, c, x, y, z, 0, 0.15, 0.15, em), rx, 0, rz);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// a cartoon eye that looks along its own +Z (ry turns it): white, coloured iris, pupil, shine
function eyeball(x, y, z, ry, s, iris, rx = 0) {
  return sg(x, y, z, rx, ry, 0, B(s, s, 0.04, 0xffffff, 0, 0, 0), B(s * 0.64, s * 0.72, 0.04, iris, 0, -s * 0.06, 0.012, 0.3), B(s * 0.34, s * 0.42, 0.04, INK, 0, -s * 0.08, 0.022), B(s * 0.2, s * 0.2, 0.04, 0xffffff, s * 0.15, s * 0.14, 0.03, 0.6));
}
// a slanted brow over an eye (k > 0: angry, inner end low; k < 0: worried / smug)
const brow = (x, y, z, ry, w, c, k) => sg(x, y, z, 0, ry, 0, rot(B(w, 0.06, 0.07, c, 0, 0, 0.02), 0, 0, -Math.sign(x) * k));

// ---- A08 Stompjaw, the Thunder Lizard: big-headed two-legged dinosaur, striped back, tiny angry arms -------------
defineMob('stompjaw', 0x5a6a3a, 0xd8c890, 0xff8a2a, (X) => {
  const { c, dark, darker } = X, belly = X.acc ?? 0xd8c890, stripe = shade(c, 0.6), gum = 0x8a2a32, eyeC = 0xff8a2a, hipY = 0.95, g = G();
  const leg = (s) => pivot(s * 0.34, hipY, -0.05, rr(0.42, 0.58, 0.6, c, 0, -0.18, 0.02, 0.14), B(0.08, 0.3, 0.3, stripe, s * 0.21, -0.1, -0.05), rot(B(0.25, 0.48, 0.27, dark, 0, -0.6, -0.06), -0.2, 0, 0),
    rb(0.38, 0.13, 0.52, darker, 0, -0.885, 0.1, 0.04), B(0.07, 0.08, 0.13, BONE, -0.12, -0.9, 0.4), B(0.07, 0.08, 0.15, BONE, 0, -0.9, 0.42), B(0.07, 0.08, 0.13, BONE, 0.12, -0.9, 0.4));
  const legL = leg(-1), legR = leg(1), b = pivot(0, hipY, 0);
  // torso, tilted nose-up, with a pale belly and thunder stripes over the back
  const tor = sg(0, 0.2, 0.05, -0.25, 0, 0, rr(0.92, 0.86, 1.5, c, 0, 0, 0, 0.24), rb(0.66, 0.2, 1.2, belly, 0, -0.38, 0.12, 0.06), rb(0.62, 0.56, 0.16, belly, 0, -0.06, 0.7, 0.06));
  for (let i = 0; i < 4; i++) { const z = 0.48 - i * 0.34; tor.add(rot(B(0.5, 0.07, 0.14, stripe, 0, 0.43, z), 0, 0.35, 0), B(0.07, 0.36, 0.12, stripe, -0.455, 0.22, z), B(0.07, 0.36, 0.12, stripe, 0.455, 0.22, z), rb(0.14, 0.1, 0.18, darker, 0, 0.46, z - 0.17, 0.03)); }
  b.add(tor);
  // head: deep skull, snout, overbite of teeth, angry brows; the jaw is its own pivot
  const jaw = pivot(0, -0.16, 0.06, rb(0.58, 0.18, 0.84, dark, 0, -0.06, 0.4, 0.05, 1, 0.9), rb(0.5, 0.06, 0.72, gum, 0, 0.04, 0.38, 0), B(0.3, 0.04, 0.4, 0xd86070, 0, 0.07, 0.3), rb(0.44, 0.1, 0.6, belly, 0, -0.16, 0.36, 0.03));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) jaw.add(rb(0.07, 0.12, 0.07, BONE, s * 0.23, 0.1, 0.74 - i * 0.2, 0, 0.3, 0.3));
  const head = pivot(0, 0.64, 0.78, rr(0.82, 0.54, 0.86, c, 0, 0.12, 0.3, 0.16), rb(0.68, 0.34, 0.46, c, 0, 0.02, 0.86, 0.06, 0.95, 0.9), rb(0.5, 0.06, 0.5, gum, 0, -0.14, 0.62, 0),
    rb(0.6, 0.1, 0.6, stripe, 0, 0.42, 0.24, 0.04), B(0.06, 0.05, 0.03, INK, -0.14, 0.14, 1.09), B(0.06, 0.05, 0.03, INK, 0.14, 0.14, 1.09), jaw);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) head.add(rot(rb(0.07, 0.13, 0.07, BONE, s * (0.25 - i * 0.01), -0.2, 1.0 - i * 0.2, 0, 0.3, 0.3), PI, 0, 0));
    head.add(eyeball(s * 0.36, 0.28, 0.54, s * 0.85, 0.2, eyeC), brow(s * 0.32, 0.43, 0.56, s * 0.85, 0.28, darker, 0.45), rb(0.12, 0.1, 0.16, darker, s * 0.32, 0.36, 0.12, 0.03));
  }
  const crownP = pivot(0, 0, 0.3); head.add(crownP);
  // tiny angry arms
  const arm = (s) => pivot(s * 0.4, 0.1, 0.62, B(0.13, 0.3, 0.13, c, 0, -0.12, 0), rot(B(0.11, 0.2, 0.11, c, 0, -0.27, 0.07), 0.9, 0, 0), B(0.03, 0.08, 0.03, BONE, -0.03, -0.34, 0.16), B(0.03, 0.08, 0.03, BONE, 0.03, -0.34, 0.16));
  const armL = arm(-1), armR = arm(1);
  // heavy tail of three tapering pivots
  const t3 = pivot(0, 0, -0.62, rb(0.28, 0.26, 0.72, c, 0, 0, -0.32, 0.04, 0.7, 0.8), B(0.3, 0.06, 0.12, stripe, 0, 0.12, -0.2));
  const t2 = pivot(0, 0, -0.66, rb(0.44, 0.4, 0.72, c, 0, 0, -0.3, 0.06, 0.9, 1), B(0.46, 0.07, 0.14, stripe, 0, 0.19, -0.1), B(0.46, 0.07, 0.14, stripe, 0, 0.18, -0.42), t3);
  const t1 = pivot(0, 0.06, -0.6, rr(0.62, 0.58, 0.78, c, 0, 0, -0.3, 0.16), B(0.64, 0.07, 0.15, stripe, 0, 0.27, -0.22), rb(0.42, 0.1, 0.6, belly, 0, -0.26, -0.3, 0.03), t2);
  b.add(head, armL, armR, t1); g.add(legL, legR, b);
  return { g, h: 1.95, r: 0.72, top: [crownP, 0.4, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = 7, q = S(t * sp), a = mv ? q * 0.6 : 0, br = S(t * 1.6);
    legL.rotation.x = a - u * 0.15; legR.rotation.x = -a - u * 0.15;
    b.position.y = hipY + (mv ? Math.abs(q) * 0.06 : br * 0.015) - u * 0.06; b.position.z = -u * 0.12 + v * 0.38;
    b.rotation.x = ch * 0.16 - u * 0.28 + v * 0.34; b.rotation.z = mv ? q * 0.05 : 0; b.rotation.y = mv ? q * 0.06 : 0;
    head.rotation.x = -u * 0.4 + v * 0.3 + ch * 0.2 + br * 0.04; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.28; head.rotation.z = u * S(t * 26) * 0.05;
    jaw.rotation.x = 0.1 + br * 0.04 + u * 0.85 + ch * 0.3;
    const fl = u + ch * 0.6; // the little arms flap in a rage while it winds up
    armL.rotation.x = -0.3 + S(t * 15) * 0.6 * fl + (mv ? q * 0.3 : br * 0.1); armR.rotation.x = -0.3 - S(t * 15) * 0.6 * fl - (mv ? q * 0.3 : br * 0.1);
    armL.rotation.z = -0.2 - fl * 0.3; armR.rotation.z = 0.2 + fl * 0.3;
    const tw = mv ? 0.5 : 1;
    t1.rotation.y = S(t * sp * 0.5 * tw) * 0.14; t2.rotation.y = S(t * sp * 0.5 * tw - 0.8) * 0.2; t3.rotation.y = S(t * sp * 0.5 * tw - 1.6) * 0.28;
    t1.rotation.x = -0.12 + u * 0.25 - v * 0.2; t2.rotation.x = 0.04 + u * 0.1; t3.rotation.x = 0.06;
  } };
}, { s: 1, boss: true });

// ---- A09 Skyneck, the Mountain-Tall Longneck: gentle sleepy giant, neck of 5 pivots, eyes that open red in phase 3 ---
defineMob('skyneck', 0x7a8a6a, 0xc8c8a8, 0xff3a2a, (X) => {
  const { c, dark, darker, light } = X, belly = X.acc ?? 0xc8c8a8, spot = shade(c, 0.74), leafC = 0x5cbf4a, g = G(), legs = [], by = 0.5;
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const l = pivot(sx * 0.4, by + 0.05, sz * 0.58, rr(0.36, by + 0.12, 0.38, c, 0, -by / 2 + 0.04, 0, 0.1), rb(0.42, 0.12, 0.44, darker, 0, -by - 0.0, 0.02, 0.04),
      B(0.09, 0.06, 0.05, belly, -0.12, -by + 0.0, 0.24), B(0.09, 0.06, 0.05, belly, 0, -by + 0.0, 0.245), B(0.09, 0.06, 0.05, belly, 0.12, -by + 0.0, 0.24));
    legs.push(l); g.add(l);
  }
  const b = pivot(0, 0, 0, rr(1.1, 0.72, 1.7, c, 0, by + 0.42, 0, 0.3), rr(0.8, 0.2, 1.3, belly, 0, by + 0.1, 0.02, 0.08), rr(0.9, 0.24, 1.36, shade(c, 1.06), 0, by + 0.7, -0.04, 0.12));
  for (let i = 0; i < 5; i++) b.add(rb(0.12, 0.08, 0.16, spot, 0, by + 0.84, 0.5 - i * 0.28, 0.03));
  for (const [x, z, w] of [[-0.25, 0.4, 0.26], [0.2, 0.1, 0.32], [-0.18, -0.3, 0.3], [0.28, -0.52, 0.22], [0.02, 0.62, 0.18], [-0.38, -0.02, 0.2], [0.42, 0.42, 0.18]])
    b.add(rb(w, 0.06, w * 0.9, spot, x, by + 0.84 - Math.abs(x) * 0.25, z, 0.02));
  for (const s of [-1, 1]) b.add(rb(0.06, 0.2, 0.26, spot, s * 0.55, by + 0.5, 0.3), rb(0.06, 0.16, 0.3, spot, s * 0.55, by + 0.46, -0.3));
  // neck: five pivots that lean forward and up; each one a little thinner
  const neck = []; let par = b;
  for (let i = 0; i < 5; i++) {
    const w = 0.46 - i * 0.04, s = pivot(0, i ? 0.36 : by + 0.62, i ? 0 : 0.7, rr(w, 0.44, w, i % 2 ? shade(c, 0.95) : c, 0, 0.18, 0, w * 0.35), rb(w * 0.6, 0.38, 0.05, belly, 0, 0.18, w / 2 - 0.005, 0.015));
    if (i % 2 === 0) s.add(rb(w * 0.5, 0.05, w * 0.4, spot, 0, 0.3, -w / 2 + 0.03, 0.02));
    neck.push(s); par.add(s); par = s;
  }
  // head: small kind face, sleepy lids, rosy cheeks, a leafy twig from its nap in the treetops
  const lids = pivot(0, 0, 0), red = pivot(0, 0, 0);
  const head = pivot(0, 0.4, 0.02, rr(0.48, 0.38, 0.62, c, 0, 0.12, 0.12, 0.15), rr(0.4, 0.24, 0.3, c, 0, 0.04, 0.42, 0.1), rb(0.3, 0.03, 0.03, INK, 0, -0.04, 0.575, 0),
    rot(B(0.06, 0.03, 0.03, INK, -0.15, -0.02, 0.57), 0, 0, -0.5), rot(B(0.06, 0.03, 0.03, INK, 0.15, -0.02, 0.57), 0, 0, 0.5), B(0.04, 0.04, 0.03, INK, -0.06, 0.1, 0.575), B(0.04, 0.04, 0.03, INK, 0.06, 0.1, 0.575),
    B(0.1, 0.05, 0.03, 0xf0a0a0, -0.17, 0.04, 0.54), B(0.1, 0.05, 0.03, 0xf0a0a0, 0.17, 0.04, 0.54), lids, red,
    rot(B(0.04, 0.22, 0.04, 0x6a4a2a, 0.08, 0.38, 0.0), 0, 0, -0.4), rot(rb(0.16, 0.04, 0.1, leafC, 0.2, 0.46, 0.0, 0.01), 0, 0.4, 0.3), rot(rb(0.14, 0.04, 0.09, shade(leafC, 0.8), 0.06, 0.48, 0.04, 0.01), 0, -0.5, -0.2));
  for (const s of [-1, 1]) {
    head.add(eyeball(s * 0.2, 0.2, 0.36, s * 0.55, 0.13, 0x4a3a2a));
    lids.add(sg(s * 0.205, 0.235, 0.365, 0, s * 0.55, 0, B(0.15, 0.08, 0.05, shade(c, 0.9), 0, 0, 0.01), B(0.15, 0.02, 0.05, darker, 0, -0.04, 0.012)));
    red.add(sg(s * 0.205, 0.2, 0.37, 0, s * 0.55, 0, E(0.14, 0.1, 0.05, 0xff3a2a, 0, 0, 0.02), B(0.16, 0.05, 0.06, darker, 0, 0.07, 0.02)), glow(0.14, 0.12, 0.16, 0xff3a2a, s * 0.22, 0.2, 0.36, 0.35));
  }
  red.visible = false; par.add(head);
  // tail: four pivots sweeping down and back
  const tails = []; par = b;
  for (let i = 0; i < 4; i++) { const w = 0.5 - i * 0.1, s = pivot(0, i ? 0 : by + 0.5, i ? -0.42 : -0.78, rb(w, w * 0.8, 0.48, c, 0, 0, -0.22, 0.06, 0.9, 1)); if (i < 3) s.add(rb(w * 0.4, 0.05, 0.2, spot, 0, w * 0.4, -0.22, 0.02)); tails.push(s); par.add(s); par = s; }
  g.add(b);
  return { g, h: 2.75, r: 0.9, top: [head, 0.32, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = 4.2, q = S(t * sp), br = S(t * 1.2), angry = (st.phase | 0) >= 2;
    const a = mv ? q * 0.36 : 0; legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
    if (u > 0 && !mv) { legs[0].rotation.x = -0.5 * u; legs[1].rotation.x = -0.5 * u; } // rears its front feet for the earthshaker stomp
    b.position.y = (mv ? Math.abs(q) * 0.04 : br * 0.01) + u * 0.12 - v * 0.06; b.rotation.x = -u * 0.14 + v * 0.1 + ch * 0.05; b.rotation.z = mv ? q * 0.035 : 0;
    const sway = mv ? S(t * sp * 0.5) * 0.04 : S(t * 0.5) * 0.06, lean = [0.42, 0.06, -0.08, -0.12, -0.16];
    for (let i = 0; i < 5; i++) {
      const n = neck[i];
      n.rotation.x = lean[i] + S(t * 1.2 - i * 0.5) * 0.025 + (i === 0 ? -u * 0.4 + v * 0.75 + ch * 0.35 : -u * 0.06 + v * 0.06);
      n.rotation.y = sway + (u - v) * (i === 0 ? 0.25 : 0.05) * (st.cast > 0 ? 1 : 0);
    }
    head.rotation.x = -0.12 + u * 0.3 - v * 0.6 - ch * 0.2 + br * 0.03; head.rotation.z = mv || atk > 0 ? 0 : S(t * 0.4) * 0.12; // a sleepy head tilt
    const blink = (t % 4.3) < 0.16 ? 1 : 0;
    lids.visible = !angry; lids.scale.y = 1 + blink * 1.2 - (u + v) * 0.7; red.visible = angry;
    for (let i = 0; i < 4; i++) { tails[i].rotation.y = S(t * 1.4 - i * 0.7) * 0.12 + (mv ? S(t * sp * 0.5 - i) * 0.1 : 0) + v * 0.3; tails[i].rotation.x = i === 0 ? -0.35 : 0.08 + (i === 3 ? 0.1 : 0); }
  } };
}, { s: 1, boss: true });

// ---- A11 Clubtail, the Armoured Rumbler: low armoured dome with studs, soft belly, a happy wagging wrecking-ball tail
defineMob('clubtail', 0x6a6458, 0xd8d0b8, 0xffb040, (X) => {
  const { c, dark, darker, light } = X, stud = X.acc ?? 0xd8d0b8, skin = 0x9a8a5a, skinD = shade(skin, 0.75), clubC = 0x4a4038, soft = 0xe8d8a8, g = G(), legs = [], y = 0.36;
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const l = pivot(sx * 0.52, y + 0.05, sz * 0.62, rr(0.3, y + 0.14, 0.32, skin, 0, -y / 2 + 0.06, 0, 0.08), rb(0.36, 0.1, 0.4, skinD, 0, -y + 0.0, 0.03, 0.03), B(0.07, 0.06, 0.05, BONE, -0.09, -y + 0.0, 0.24), B(0.07, 0.06, 0.05, BONE, 0.09, -y + 0.0, 0.24));
    legs.push(l); g.add(l);
  }
  const b = pivot(0, 0, 0, rr(1.0, 0.36, 1.5, skin, 0, y + 0.2, 0, 0.12), rb(0.8, 0.06, 1.2, soft, 0, y + 0.02, 0.02, 0.02), // soft belly: the weak spot
    rb(1.44, 0.42, 1.86, c, 0, y + 0.42, 0, 0.12, 0.84, 0.86), rb(1.06, 0.2, 1.4, shade(c, 1.12), 0, y + 0.7, -0.02, 0.08, 0.8, 0.84), rb(1.52, 0.08, 1.94, darker, 0, y + 0.22, 0, 0.03));
  for (let i = 0; i < 4; i++) for (const x of [-0.32, 0.32]) b.add(spike(0.16, 0.2, stud, x, y + 0.86, 0.5 - i * 0.34)); // 8 back studs
  for (let i = 0; i < 3; i++) b.add(spike(0.18, 0.26, stud, 0, y + 0.9, 0.34 - i * 0.34));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add(spike(0.16, 0.26, stud, s * 0.74, y + 0.36, 0.56 - i * 0.56, 0, -s * 1.25));
  // head: beaky, armour-capped, round cheerful eyes and little cheek horns
  const head = pivot(0, y + 0.3, 0.92, rr(0.52, 0.38, 0.5, skin, 0, 0.02, 0.18, 0.13), rb(0.36, 0.22, 0.2, skinD, 0, -0.04, 0.46, 0.05, 0.9, 1), rb(0.6, 0.1, 0.44, c, 0, 0.24, 0.12, 0.04, 0.9, 0.9),
    B(0.04, 0.04, 0.03, INK, -0.07, 0.03, 0.565), B(0.04, 0.04, 0.03, INK, 0.07, 0.03, 0.565), B(0.2, 0.03, 0.03, INK, 0, -0.08, 0.565), rot(B(0.05, 0.03, 0.03, INK, -0.11, -0.06, 0.56), 0, 0, -0.6), rot(B(0.05, 0.03, 0.03, INK, 0.11, -0.06, 0.56), 0, 0, 0.6));
  for (const s of [-1, 1]) head.add(eyeball(s * 0.18, 0.12, 0.42, s * 0.35, 0.15, 0xffb040), spike(0.1, 0.18, stud, s * 0.3, 0.02, 0.1, 0, -s * 1.3), spike(0.08, 0.14, stud, s * 0.26, 0.28, 0.0, -0.4, -s * 0.5));
  // tail: three pivots and a double-lobed club
  const club = pivot(0, 0, -0.44, rr(0.76, 0.58, 0.7, clubC, 0, 0, -0.3, 0.22), rr(0.4, 0.48, 0.52, shade(clubC, 1.15), -0.4, 0, -0.3, 0.15), rr(0.4, 0.48, 0.52, shade(clubC, 1.15), 0.4, 0, -0.3, 0.15),
    spike(0.12, 0.18, stud, 0, 0.34, -0.3), spike(0.12, 0.18, stud, -0.62, 0, -0.3, 0, 1.57), spike(0.12, 0.18, stud, 0.62, 0, -0.3, 0, -1.57), spike(0.1, 0.14, stud, 0, 0, -0.68, -1.57, 0));
  const t3 = pivot(0, 0, -0.48, rb(0.24, 0.2, 0.5, skin, 0, 0, -0.22, 0.04), rb(0.28, 0.08, 0.42, c, 0, 0.1, -0.22, 0.02), club);
  const t2 = pivot(0, 0, -0.5, rb(0.36, 0.28, 0.54, skin, 0, 0, -0.24, 0.05), rb(0.42, 0.1, 0.46, c, 0, 0.14, -0.24, 0.03), spike(0.1, 0.16, stud, -0.24, 0.06, -0.24, 0, 1.2), spike(0.1, 0.16, stud, 0.24, 0.06, -0.24, 0, -1.2), t3);
  const t1 = pivot(0, y + 0.36, -0.86, rb(0.52, 0.38, 0.56, skin, 0, 0, -0.24, 0.06), rb(0.6, 0.12, 0.5, c, 0, 0.2, -0.24, 0.04), t2);
  b.add(head, t1); g.add(b);
  const tl = [t1, t2, t3];
  return { g, h: 1.3, r: 0.85, top: [head, 0.3, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = 6, q = S(t * sp), br = S(t * 1.3);
    const a = mv ? q * 0.5 : 0; legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
    b.position.y = mv ? Math.abs(q) * 0.035 : br * 0.01; b.rotation.z = mv ? q * 0.05 : 0; b.rotation.x = ch * 0.08;
    b.rotation.y = u * 0.35 - v * 0.5; // the whole body twists into the tail swing
    head.rotation.x = ch * 0.4 + br * 0.04 - u * 0.15; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.3; head.position.z = 0.92 - ch * 0.12;
    const wag = mv ? S(t * sp * 0.5) * 0.18 : S(t * 3.2) * 0.28, swing = u * 0.75 - v * 1.5; // happy wag at rest, wrecking swing on attack
    for (let i = 0; i < 3; i++) { tl[i].rotation.y = S(t * 3.2 - i * 0.7) * (wag / 0.28) * 0.28 * (atk > 0 ? 0.2 : 1) + swing * (0.5 + i * 0.25); tl[i].rotation.x = i === 0 ? -0.08 + u * 0.15 : 0.05; }
    club.rotation.y = swing * 0.3;
  } };
}, { s: 1, boss: true });

// ---- A12 Snapdash and the Quickfeet: small feathered raptor leader with a red crest and a smug raised brow ---------
defineMob('snapdash', 0x3a8a8a, 0xfff6a0, 0xffd23c, (X) => {
  const { c, dark, darker, light } = X, fth = X.acc ?? 0xfff6a0, crest = 0xff5a3c, eyeC = 0xffd23c, g = G(), hipY = 0.62;
  const leg = (s) => pivot(s * 0.17, hipY, 0, rr(0.2, 0.34, 0.3, c, 0, -0.1, 0.02, 0.08), rot(B(0.1, 0.34, 0.11, dark, 0, -0.38, -0.08), -0.35, 0, 0), B(0.09, 0.2, 0.09, dark, 0, -0.5, -0.1),
    rb(0.16, 0.07, 0.24, darker, 0, -0.585, 0.02, 0.02), spike(0.05, 0.16, BONE, -s * 0.07, -0.46, 0.08, 0.9, 0), B(0.04, 0.05, 0.08, BONE, s * 0.04, -0.6, 0.16));
  const legL = leg(-1), legR = leg(1), b = pivot(0, hipY, 0);
  b.add(sg(0, 0.12, 0.04, -0.2, 0, 0, rr(0.42, 0.4, 0.84, c, 0, 0, 0, 0.14), rb(0.3, 0.08, 0.6, light, 0, -0.18, 0.1, 0.03), B(0.44, 0.05, 0.08, darker, 0, 0.2, 0.18), B(0.44, 0.05, 0.08, darker, 0, 0.2, -0.04), B(0.44, 0.05, 0.08, darker, 0, 0.19, -0.26)));
  // feather ruff around the neck
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45; b.add(rot(rb(0.1, 0.06, 0.28, i % 2 ? fth : shade(fth, 0.9), S(a) * 0.2, 0.32, 0.36 - Math.abs(a) * 0.08, 0.02, 1, 0.4), 0.5, a, 0)); }
  // head: long snout, jaw pivot, red three-feather crest, one smug raised brow
  const jaw = pivot(0, -0.06, 0.04, rb(0.2, 0.07, 0.38, light, 0, -0.03, 0.18, 0.02, 1, 0.9), B(0.03, 0.04, 0.03, BONE, -0.07, 0.02, 0.32), B(0.03, 0.04, 0.03, BONE, 0.07, 0.02, 0.32));
  const head = pivot(0, 0.3, 0.16, rr(0.3, 0.26, 0.34, c, 0, 0.06, 0.06, 0.1), rb(0.22, 0.14, 0.32, c, 0, 0.03, 0.34, 0.04, 0.9, 0.9), B(0.03, 0.03, 0.03, INK, -0.05, 0.08, 0.5), B(0.03, 0.03, 0.03, INK, 0.05, 0.08, 0.5),
    B(0.03, 0.05, 0.03, BONE, -0.08, -0.05, 0.44), B(0.03, 0.05, 0.03, BONE, 0.08, -0.05, 0.44), jaw,
    eyeball(-0.15, 0.11, 0.16, -0.75, 0.12, eyeC), eyeball(0.15, 0.11, 0.16, 0.75, 0.12, eyeC), brow(-0.14, 0.19, 0.18, -0.75, 0.13, darker, 0.4), sg(0.14, 0.23, 0.17, 0, 0.75, 0, rot(B(0.13, 0.05, 0.07, darker, 0, 0, 0.02), 0, 0, 0.35)));
  const crestP = pivot(0, 0.18, 0.0);
  for (let i = 0; i < 3; i++) crestP.add(rot(rb(0.06, 0.34 - i * 0.06, 0.12, i === 1 ? shade(crest, 1.15) : crest, 0, 0.14, -0.06 - i * 0.1, 0.02, 0.5, 0.6), -0.6 - i * 0.25, 0, 0));
  head.add(crestP);
  const neck = pivot(0, 0.24, 0.3, rot(rr(0.2, 0.36, 0.2, c, 0, 0.16, 0.04, 0.07), 0.45, 0, 0), head); b.add(neck);
  // feathered arms with three claws
  const arm = (s) => pivot(s * 0.2, 0.16, 0.32, B(0.08, 0.26, 0.08, c, 0, -0.1, 0.02), rot(rb(0.04, 0.3, 0.26, fth, s * 0.04, -0.12, -0.08, 0.01, 1, 0.6), 0.3, 0, 0), B(0.07, 0.18, 0.07, c, 0, -0.26, 0.08),
    B(0.02, 0.07, 0.02, BONE, -0.025, -0.36, 0.12), B(0.02, 0.07, 0.02, BONE, 0.025, -0.36, 0.12), B(0.02, 0.06, 0.02, BONE, 0, -0.35, 0.14));
  const armL = arm(-1), armR = arm(1);
  // long stiff tail ending in a feather fan
  const t2 = pivot(0, 0, -0.42, rb(0.14, 0.12, 0.46, c, 0, 0, -0.2, 0.03, 0.8, 1), rot(rb(0.3, 0.03, 0.3, fth, -0.1, 0.0, -0.46, 0.01), 0, 0.4, 0), rot(rb(0.3, 0.03, 0.3, fth, 0.1, 0.0, -0.46, 0.01), 0, -0.4, 0), rb(0.14, 0.04, 0.24, crest, 0, 0.02, -0.56, 0.01));
  const t1 = pivot(0, 0.12, -0.38, rb(0.26, 0.22, 0.46, c, 0, 0, -0.2, 0.05, 0.8, 1), B(0.28, 0.04, 0.08, darker, 0, 0.12, -0.14), t2);
  b.add(armL, armR, t1); g.add(legL, legR, b);
  return { g, h: 1.35, r: 0.42, top: [head, 0.2, 0.26], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = 13, q = S(t * sp), a = mv ? q * 0.85 : 0, br = S(t * 2.2);
    legL.rotation.x = a + u * 0.5 - v * 1.1; legR.rotation.x = -a + u * 0.5 - v * 1.0; // crouch on wind-up, both sickle claws kick forward on the pounce
    b.position.y = hipY + (mv ? Math.abs(q) * 0.07 : br * 0.01) - u * 0.14 + v * 0.18; b.position.z = -u * 0.08 + v * 0.42;
    b.rotation.x = (mv ? 0.12 : 0) + ch * 0.15 + u * 0.22 - v * 0.35;
    neck.rotation.x = (mv ? 0.2 : 0) + u * 0.35 - v * 0.15; head.rotation.x = -0.1 - u * 0.2 + v * 0.1 + br * 0.03; head.rotation.y = mv || atk > 0 ? 0 : S(t * 1.1) * 0.45 + (S(t * 0.37) > 0.8 ? 0.4 : 0);
    jaw.rotation.x = 0.06 + Math.max(u * 0.4, v) * 0.75; crestP.rotation.x = -u * 0.3 + S(t * 3) * 0.05;
    armL.rotation.x = -0.6 - u * 0.5 - v * 0.9 + (mv ? q * 0.2 : 0); armR.rotation.x = -0.6 - u * 0.5 - v * 0.9 - (mv ? q * 0.2 : 0); armL.rotation.z = -0.2 - u * 0.8; armR.rotation.z = 0.2 + u * 0.8;
    t1.rotation.y = mv ? q * 0.08 : S(t * 2.4) * 0.25; t2.rotation.y = mv ? q * 0.1 : S(t * 2.4 - 0.8) * 0.3; t1.rotation.x = -0.05 - u * 0.3 + v * 0.2; t2.rotation.x = 0.05;
  } };
}, { s: 1, boss: true });

// ---- A18 Skyray, the Gliding Manta: flat diamond flyer, curled head lobes, glowing spots, whip tail ---------------
defineMob('skyray', 0x2a4a6a, 0xe8f4ff, 0x6ff7ff, (X) => {
  const { c, dark, darker, light } = X, belly = X.acc ?? 0xe8f4ff, bio = 0x6ff7ff, rim = shade(c, 0.7), Y = 1.05, g = G(), b = pivot(0, Y, 0);
  b.add(rr(0.86, 0.3, 1.3, c, 0, 0.02, 0, 0.12), rr(0.72, 0.12, 1.1, belly, 0, -0.1, 0.02, 0.05), rr(0.5, 0.12, 0.8, light, 0, 0.16, -0.04, 0.05),
    E(0.08, 0.04, 0.08, bio, -0.18, 0.2, 0.2), E(0.08, 0.04, 0.08, bio, 0.18, 0.2, 0.2), E(0.06, 0.04, 0.06, bio, -0.12, 0.22, -0.18), E(0.06, 0.04, 0.06, bio, 0.12, 0.22, -0.18), E(0.06, 0.04, 0.06, bio, 0, 0.23, -0.36));
  // face: wide happy mouth, big eyes on the front corners, two curled head lobes
  b.add(rr(0.7, 0.3, 0.3, c, 0, 0.06, 0.56, 0.1), rb(0.5, 0.08, 0.1, 0x1a2a3a, 0, -0.04, 0.7, 0.02), rb(0.4, 0.03, 0.04, 0xf08aa0, 0, -0.07, 0.75, 0), rot(rb(0.1, 0.04, 0.04, 0x1a2a3a, -0.27, -0.01, 0.73, 0), 0, 0, 0.5), rot(rb(0.1, 0.04, 0.04, 0x1a2a3a, 0.27, -0.01, 0.73, 0), 0, 0, -0.5),
    eyeball(-0.2, 0.16, 0.715, -0.25, 0.2, 0x2a7aff), eyeball(0.2, 0.16, 0.715, 0.25, 0.2, 0x2a7aff));
  const lobe = (s) => pivot(s * 0.42, 0.0, 0.62, rb(0.14, 0.1, 0.4, c, 0, 0, 0.16, 0.03), rot(rb(0.13, 0.1, 0.22, c, 0, 0.06, 0.38, 0.03), -1.1, 0, 0), rot(rb(0.12, 0.05, 0.36, belly, 0, -0.06, 0.16, 0.02), 0, 0, 0));
  const lobeL = lobe(-1), lobeR = lobe(1); b.add(lobeL, lobeR);
  // wings: inner and outer pivots, flat triangular membranes laid over the body plane
  const wing = (s) => {
    const outer = pivot(s * 0.62, 0, -0.06, flat([[0, 0.34], [s * 0.6, -0.06], [s * 0.66, -0.16], [0, -0.32]].map(([x, z]) => [x, z]), 0.08, c, 0, 0, 0), flat([[0, 0.3], [s * 0.56, -0.08], [0, -0.28]], 0.04, belly, 0, -0.05, 0),
      E(0.06, 0.03, 0.06, bio, s * 0.2, 0.05, 0.02), E(0.05, 0.03, 0.05, bio, s * 0.34, 0.05, -0.04), rb(0.1, 0.06, 0.08, rim, s * 0.64, 0.0, -0.12, 0.02));
    const inner = pivot(s * 0.38, 0.02, 0, flat([[0, 0.58], [s * 0.64, 0.26], [s * 0.66, -0.4], [0, -0.56]], 0.12, c, 0, 0, 0), flat([[0, 0.5], [s * 0.6, 0.22], [s * 0.6, -0.34], [0, -0.48]], 0.04, belly, 0, -0.07, 0),
      E(0.08, 0.03, 0.08, bio, s * 0.26, 0.07, 0.1), E(0.07, 0.03, 0.07, bio, s * 0.42, 0.07, -0.12), E(0.06, 0.03, 0.06, bio, s * 0.2, 0.07, -0.28), outer);
    b.add(inner); return [inner, outer];
  };
  const [wl, wlo] = wing(-1), [wr, wro] = wing(1);
  // whip tail of three thin pivots, small stinger-free tip that glows
  const t3 = pivot(0, 0, -0.46, B(0.04, 0.04, 0.5, darker, 0, 0, -0.24), E(0.07, 0.07, 0.07, bio, 0, 0, -0.5)), t2 = pivot(0, 0, -0.48, B(0.07, 0.06, 0.5, dark, 0, 0, -0.24), t3), t1 = pivot(0, 0, -0.62, B(0.12, 0.08, 0.5, c, 0, 0, -0.24), t2);
  const fins = pivot(0, 0, -0.6, rot(rb(0.16, 0.04, 0.22, c, -0.14, 0, -0.02, 0.01), 0, 0.5, 0), rot(rb(0.16, 0.04, 0.22, c, 0.14, 0, -0.02, 0.01), 0, -0.5, 0));
  b.add(t1, fins); g.add(b);
  const tl = [t1, t2, t3];
  return { g, h: 1.45, r: 0.9, fly: 'float', top: [b, 0.2, 0.42], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = mv ? 3.4 : 2, f = S(t * sp), f2 = S(t * sp - 1.0);
    const up = u * 0.9 - v * 1.0; // wings lift high on the wind-up and slap down on the strike
    wl.rotation.z = -0.14 + f * 0.32 - up * 0.7; wr.rotation.z = -wl.rotation.z; wlo.rotation.z = -0.1 + f2 * 0.45 - up * 0.4; wro.rotation.z = -wlo.rotation.z;
    b.position.y = Y + S(t * sp + 0.6) * 0.1 + u * 0.18 - v * 0.3; b.position.z = v * 0.4;
    b.rotation.x = (mv ? 0.14 : 0.03) + ch * 0.25 - u * 0.25 + v * 0.45; b.rotation.z = mv ? S(t * 1.1) * 0.12 : S(t * 0.8) * 0.05;
    lobeL.rotation.x = S(t * 2.2) * 0.15 - u * 0.4; lobeR.rotation.x = S(t * 2.2 + 0.5) * 0.15 - u * 0.4; lobeL.rotation.y = 0.1 + u * 0.3; lobeR.rotation.y = -0.1 - u * 0.3;
    for (let i = 0; i < 3; i++) { tl[i].rotation.y = S(t * sp * 1.3 - i * 0.9) * 0.3; tl[i].rotation.x = S(t * sp - i * 0.7) * 0.15 + 0.05 + u * 0.25; }
  } };
}, { s: 1, boss: true, fly: 'float' });

// ---- A21 Inkwell, the Giant Octopus: big dome head, eight curling arms, writes with a feather quill -----------------
defineMob('inkwell', 0x8a3a6a, 0xf0b8c8, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, suck = X.acc ?? 0xf0b8c8, ink = 0x2a1a3a, eyeC = 0xffe060, g = G(), b = pivot(0, 0.42, 0);
  b.add(rr(1.14, 0.66, 1.02, c, 0, 0.34, 0, 0.3), sg(0, 0.98, -0.22, -0.3, 0, 0, rr(1.06, 0.92, 1.04, c, 0, 0, 0, 0.42), rr(0.76, 0.36, 0.76, light, 0, 0.36, -0.04, 0.2)),
    E(0.1, 0.08, 0.04, light, -0.3, 0.7, 0.42), rr(0.14, 0.2, 0.14, dark, 0.56, 0.3, -0.1, 0.05)); // siphon on its side
  for (const [x, y, z, w] of [[-0.3, 1.06, 0.18, 0.12], [0.24, 1.14, 0.08, 0.1], [0.1, 0.86, 0.33, 0.08], [-0.42, 0.78, 0.2, 0.09], [0.38, 0.62, 0.36, 0.09]]) b.add(rb(w, w * 0.6, 0.04, suck, x, y, z, 0.01));
  // face: huge round eyes with heavy lids, a little smile
  for (const s of [-1, 1]) b.add(eyeball(s * 0.26, 0.42, 0.52, s * 0.25, 0.3, eyeC), rot(rb(0.34, 0.08, 0.14, dark, s * 0.26, 0.6, 0.5, 0.03), 0, s * 0.25, s * 0.15));
  b.add(rb(0.2, 0.04, 0.04, darker, 0, 0.14, 0.56, 0), rot(B(0.06, 0.04, 0.04, darker, -0.12, 0.16, 0.555), 0, 0, -0.5), rot(B(0.06, 0.04, 0.04, darker, 0.12, 0.16, 0.555), 0, 0, 0.5));
  // eight arms of three pivots each: they splay out over the ground and curl up at the tips
  const arms = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * PI * 2, s3 = pivot(0, 0, 0.34, rb(0.12, 0.1, 0.42, c, 0, 0, 0.18, 0.03, 0.6, 1), rb(0.08, 0.04, 0.3, suck, 0, -0.06, 0.16, 0.01));
    const s2 = pivot(0, 0, 0.42, rb(0.18, 0.15, 0.44, i % 2 ? dark : c, 0, 0, 0.2, 0.04, 0.8, 1), rb(0.12, 0.04, 0.36, suck, 0, -0.08, 0.2, 0.01), s3);
    const s1 = pivot(S(a) * 0.42, 0.02, C(a) * 0.42, rb(0.26, 0.2, 0.46, c, 0, 0, 0.2, 0.05, 0.85, 1), rb(0.16, 0.04, 0.4, suck, 0, -0.1, 0.2, 0.01), s2);
    s1.rotation.y = a; s1.userData.a = a; arms.push([s1, s2, s3]); b.add(s1);
  }
  // the quill, held up by the front-right arm
  const quill = pivot(0, 0.1, 0.3, rot(B(0.03, 0.62, 0.03, 0xf4f0e0, 0, 0.3, 0), 0, 0, 0), rot(rb(0.14, 0.5, 0.04, 0xffffff, 0.05, 0.42, 0, 0.01, 0.4, 1), 0, 0, -0.08), rot(rb(0.1, 0.36, 0.04, 0xe0e0f0, 0.1, 0.4, 0, 0.01, 0.4, 1), 0, 0, -0.2),
    B(0.04, 0.1, 0.04, ink, 0, -0.02, 0), E(0.06, 0.06, 0.06, 0x6a4ac8, 0, -0.1, 0));
  arms[0][2].add(quill);
  const blot = pivot(0, 0, 0, rb(0.5, 0.02, 0.3, ink, 0.6, 0.01, 0.9, 0), rb(0.24, 0.02, 0.4, ink, 0.86, 0.01, 0.7, 0), rb(0.18, 0.02, 0.18, ink, 0.3, 0.01, 1.04, 0)); // fresh ink scribble on the floor
  g.add(b, blot);
  return { g, h: 1.95, r: 0.85, top: [b, 1.34, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = mv ? 5 : 1.6, br = S(t * 1.4);
    b.position.y = 0.42 + (mv ? Math.abs(S(t * 2.5)) * 0.1 : br * 0.03) + u * 0.18 - v * 0.14; b.rotation.x = ch * 0.15 - u * 0.12 + v * 0.18; b.rotation.y = st.cast > 0 ? t * 2 : 0;
    b.scale.set(1 + br * 0.02 - u * 0.05 + v * 0.06, 1 - br * 0.02 + u * 0.08 - v * 0.08, 1 + br * 0.02);
    for (let i = 0; i < 8; i++) {
      const [s1, s2, s3] = arms[i], ph = t * sp - i * 0.8, front = i === 0 || i === 7 ? 1 : 0, raise = front ? -u * 1.3 + v * 0.5 : u * 0.2;
      s1.rotation.x = 0.28 + S(ph) * (mv ? 0.2 : 0.08) + raise; s2.rotation.x = -0.35 + S(ph - 0.8) * 0.18 + (front ? -u * 0.5 + v * 0.6 : 0); s3.rotation.x = -0.7 + S(ph - 1.6) * 0.25 - (front ? u * 0.3 : 0);
      s1.rotation.y = s1.userData.a + S(t * 1.1 + i) * 0.08;
    }
    if (atk <= 0) { arms[0][0].rotation.x = -0.3 + S(t * 3) * 0.08; arms[0][1].rotation.x = -0.4 + S(t * 6) * 0.15; arms[0][2].rotation.x = -0.2 + S(t * 6 + 1) * 0.2; } // scribbling with the quill
    blot.visible = !mv;
  } };
}, { s: 1, boss: true });

// ---- A24 Coralcrag, the Reef Kaiju: walking reef on rock legs, crab claws, turtle shell, fish in orbit ------------
defineMob('coralcrag', 0xff7a6a, 0xffb04a, 0x6ff7ff, (X) => {
  const { c } = X, c2 = X.acc ?? 0xffb04a, c3 = 0xb48cff, rock = 0x5a5a6a, rockL = shade(rock, 1.25), rockD = shade(rock, 0.7), anem = 0x6ff7ff, shell = 0x4a6a5a, sand = 0xe8d8a8;
  const lh = 0.85, g = G();
  const leg = (s) => pivot(s * 0.48, lh, 0, rr(0.52, 0.5, 0.56, rock, 0, -0.2, 0, 0.12), rr(0.46, 0.46, 0.5, rockD, 0, -0.6, 0.02, 0.1), rb(0.6, 0.14, 0.68, rockD, 0, -0.79, 0.06, 0.05),
    rb(0.14, 0.1, 0.1, sand, -0.18, -0.8, 0.38), rb(0.14, 0.1, 0.1, sand, 0.0, -0.8, 0.4), rb(0.14, 0.1, 0.1, sand, 0.18, -0.8, 0.38), rot(rb(0.1, 0.24, 0.1, c2, s * 0.24, -0.06, 0.12, 0.02, 0.4, 0.4), 0, 0, -s * 0.5));
  const legL = leg(-1), legR = leg(1), tor = pivot(0, lh, 0);
  // body: rock core, sandy plastron, big turtle shell on the back
  tor.add(rr(1.4, 1.2, 1.0, rock, 0, 0.62, 0, 0.3), rr(0.92, 0.94, 0.12, shade(sand, 0.72), 0, 0.56, 0.47, 0.05), rr(0.38, 0.26, 0.08, sand, -0.21, 0.86, 0.53, 0.04), rr(0.38, 0.26, 0.08, sand, 0.21, 0.86, 0.53, 0.04), rr(0.38, 0.26, 0.08, sand, -0.21, 0.56, 0.53, 0.04), rr(0.38, 0.26, 0.08, sand, 0.21, 0.56, 0.53, 0.04), rr(0.34, 0.22, 0.08, sand, -0.19, 0.27, 0.53, 0.04), rr(0.34, 0.22, 0.08, sand, 0.19, 0.27, 0.53, 0.04),
    rr(1.7, 1.4, 0.8, shell, 0, 0.8, -0.42, 0.34), rb(1.0, 0.7, 0.1, shade(shell, 1.25), 0, 0.9, -0.82, 0.04), rb(0.44, 0.44, 0.1, shade(shell, 0.8), -0.46, 0.4, -0.8, 0.04), rb(0.44, 0.44, 0.1, shade(shell, 0.8), 0.46, 0.4, -0.8, 0.04),
    rb(0.4, 0.36, 0.1, shade(shell, 1.1), -0.5, 1.0, -0.8, 0.04), rb(0.4, 0.36, 0.1, shade(shell, 1.1), 0.5, 1.0, -0.8, 0.04), rb(0.36, 0.3, 0.1, shade(shell, 0.85), 0, 0.42, -0.8, 0.04),
    rr(0.16, 0.12, 0.12, 0xd8d0c0, -0.2, 0.7, -0.86, 0.05), rr(0.12, 0.1, 0.1, 0xd8d0c0, 0.62, 0.66, -0.84, 0.04), rr(0.14, 0.12, 0.12, 0xd8d0c0, 0.22, 1.26, -0.82, 0.05));
  // coral branches over the shell and shoulders: tapered prongs in three colours plus glowing anemones
  const br = (x, y, z, hgt, col, rx, rz) => tor.add(sg(x, y, z, rx, 0, rz, rb(0.14, hgt, 0.14, col, 0, hgt / 2, 0, 0.03, 0.7, 0.7), rot(rb(0.1, hgt * 0.5, 0.1, col, 0.06, hgt * 0.62, 0, 0.02, 0.6, 0.6), 0, 0, -0.7), rot(rb(0.09, hgt * 0.4, 0.09, col, -0.06, hgt * 0.5, 0, 0.02, 0.6, 0.6), 0, 0, 0.8)));
  br(-0.6, 1.34, 0.0, 0.6, c, 0.1, 0.3); br(-0.3, 1.46, -0.3, 0.8, c2, -0.2, 0.1); br(0.1, 1.5, -0.2, 0.7, c, 0, -0.1); br(0.46, 1.42, -0.36, 0.62, c3, -0.3, -0.2); br(0.66, 1.3, 0.04, 0.5, c2, 0.2, -0.35);
  br(-0.2, 1.2, -0.84, 0.5, c3, -0.9, 0.1); br(0.36, 1.0, -0.84, 0.44, c, -1.0, -0.2); br(-0.7, 0.9, -0.6, 0.4, c2, -0.6, 0.7);
  for (const [x, y, z, col] of [[-0.08, 1.4, 0.12, anem], [0.4, 1.36, 0.1, c3], [-0.48, 1.2, -0.62, anem], [0.66, 0.9, -0.5, c2], [0.2, 1.42, -0.6, anem]])
    tor.add(rb(0.2, 0.12, 0.2, col, x, y, z, 0.04, 1.2, 1.2, col === anem ? 0.7 : 0), rb(0.06, 0.1, 0.06, 0xffffff, x - 0.05, y + 0.1, z, 0, 1, 1, col === anem ? 0.6 : 0), rb(0.06, 0.1, 0.06, 0xffffff, x + 0.05, y + 0.09, z + 0.04, 0, 1, 1, col === anem ? 0.6 : 0));
  tor.add(rb(0.3, 0.2, 0.2, rockL, -0.62, 1.3, 0.24, 0.06), rb(0.24, 0.18, 0.16, rockL, 0.68, 1.24, 0.22, 0.06), E(0.08, 0.08, 0.03, INK, -0.5, 0.64, -0.85), E(0.1, 0.1, 0.03, INK, 0.3, 0.3, -0.86)); // fish holes
  // head: low and friendly, eyes up on little stalks like a crab
  const head = pivot(0, 1.2, 0.36, rr(0.56, 0.36, 0.4, rockL, 0, 0.04, 0.04, 0.12), rb(0.36, 0.05, 0.04, INK, 0, -0.04, 0.245, 0), rb(0.1, 0.04, 0.04, 0xff8a9a, 0.06, -0.07, 0.245, 0),
    B(0.07, 0.2, 0.07, rockL, -0.16, 0.3, 0.06), B(0.07, 0.2, 0.07, rockL, 0.16, 0.3, 0.06), eyeball(-0.16, 0.46, 0.06, -0.15, 0.2, 0x2aa8ff), eyeball(0.16, 0.46, 0.06, 0.15, 0.2, 0x2aa8ff),
    rb(0.22, 0.12, 0.2, c, -0.16, 0.36, 0.0, 0.03), rb(0.22, 0.12, 0.2, c, 0.16, 0.36, 0.0, 0.03));
  // crab claws: upper arm, forearm, big pincer with a lower finger that snaps
  const arm = (s) => {
    const fing = pivot(0, -0.2, 0.2, rb(0.3, 0.16, 0.52, c2, 0, -0.06, 0.24, 0.05, 1, 0.6), rb(0.08, 0.08, 0.08, 0xffffff, 0, 0.04, 0.44, 0.02));
    const claw = pivot(0, -0.5, 0.1, rr(0.56, 0.5, 0.56, c, 0, -0.04, 0.14, 0.14), rb(0.42, 0.24, 0.62, c, 0, 0.12, 0.56, 0.06, 1, 0.5), rb(0.1, 0.1, 0.1, 0xffffff, 0, 0.0, 0.86, 0.03), rb(0.1, 0.14, 0.1, c2, s * 0.2, 0.26, 0.1, 0.02, 0.4, 0.4), fing);
    const p = pivot(s * 0.92, 1.0, 0.1, rr(0.42, 0.44, 0.44, rock, 0, 0, 0, 0.12), rb(0.3, 0.5, 0.3, c, s * 0.04, -0.32, 0.06, 0.06), rb(0.12, 0.2, 0.12, c3, s * 0.12, 0.26, -0.06, 0.03, 0.5, 0.5), claw);
    p.userData.claw = claw; p.userData.f = fing; return p;
  };
  const armL = arm(-1), armR = arm(1);
  tor.add(head, armL, armR);
  // a school of six tiny fish orbiting the reef
  const fish = pivot(0, lh + 0.9, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, col = i % 3 === 0 ? 0xffe060 : i % 3 === 1 ? 0x3cb8ff : 0xff9a3c, r = 1.25 + (i % 2) * 0.18; fish.add(sg(S(a) * r, (i % 3) * 0.3 - 0.2, C(a) * r, 0, a + PI / 2, 0, B(0.08, 0.1, 0.18, col, 0, 0, 0), rot(B(0.02, 0.1, 0.08, col, 0, 0, -0.12), 0, 0, 0), B(0.03, 0.03, 0.02, INK, 0.04, 0.02, 0.06))); }
  g.add(legL, legR, tor, fish);
  return { g, h: 2.5, r: 1.0, top: [head, 0.6, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, q = S(t * 4), a = mv ? q * 0.38 : 0, b2 = S(t * 1.2);
    legL.rotation.x = a; legR.rotation.x = -a; tor.position.y = lh + (mv ? Math.abs(q) * 0.06 : b2 * 0.015) - u * 0.08; tor.rotation.z = mv ? q * 0.05 : 0;
    tor.rotation.x = 0.04 + ch * 0.18 - u * 0.2 + v * 0.42;
    const up = -2.3 * u - 0.5 * v;
    armL.rotation.x = -0.3 - a * 0.5 + up + ch * -0.7; armR.rotation.x = -0.3 + a * 0.5 + up + ch * -0.7; armL.rotation.z = -0.15 - u * 0.3 + b2 * 0.02; armR.rotation.z = 0.15 + u * 0.3 - b2 * 0.02;
    for (const p of [armL, armR]) { p.userData.f.rotation.x = 0.15 + (atk > 0 ? u * 0.55 * (1 - v) : Math.max(0, S(t * 2.3 + (p === armL ? 0 : 1.6))) * 0.5); p.userData.claw.rotation.x = 0.2 - u * 0.3; } // click-clack
    head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.4; head.rotation.x = u * 0.15;
    fish.rotation.y = t * (0.9 + u * 2); fish.position.y = lh + 0.9 + S(t * 1.5) * 0.08;
  } };
}, { s: 1, boss: true });

// ---- A25 Grizzlord, the Mountain Bear: round-eared bear with a honey pot on its belt; rears up to slam ------------
defineMob('grizzlord', 0x6a4a2a, 0xffc93c, 0x2a1a10, (X) => {
  const { c, dark, darker, light } = X, honey = X.acc ?? 0xffc93c, muzzle = 0xc8a070, belt = 0x5a3a1c, pot = 0xc8743a, y = 0.52, g = G();
  const paw = (sx, sz) => pivot(sx * 0.4, y + 0.06, sz, rr(0.34, y + 0.18, 0.36, c, 0, -y / 2 + 0.04, 0, 0.1), rb(0.38, 0.14, 0.42, dark, 0, -y - 0.0, 0.04, 0.05),
    B(0.05, 0.06, 0.08, BONE, -0.12, -y - 0.02, 0.26), B(0.05, 0.06, 0.08, BONE, 0, -y - 0.02, 0.27), B(0.05, 0.06, 0.08, BONE, 0.12, -y - 0.02, 0.26));
  const hindL = paw(-1, -0.52), hindR = paw(1, -0.52), foreL = paw(-1, 0), foreR = paw(1, 0);
  // the front half hinges at the hips, so it can rear up on its hind legs
  const rear = pivot(0, y + 0.05, -0.55), b = pivot(0, -y - 0.05, 0.55);
  rear.add(b); foreL.position.set(-0.42, y + 0.06, 0.5); foreR.position.set(0.42, y + 0.06, 0.5); b.add(foreL, foreR);
  b.add(rr(1.1, 0.86, 1.5, c, 0, y + 0.46, -0.02, 0.3), rr(1.0, 0.5, 0.6, shade(c, 1.12), 0, y + 0.92, 0.32, 0.2), rr(0.8, 0.3, 1.0, shade(c, 1.15), 0, y + 0.08, 0.0, 0.12), rr(0.92, 0.64, 0.5, c, 0, y + 0.42, -0.56, 0.22));
  // belt with the glowing honey pot
  b.add(rb(1.14, 0.12, 0.12, belt, 0, y + 0.36, 0.72, 0.03), rb(0.12, 0.12, 1.52, belt, -0.56, y + 0.36, 0.0, 0.03), rb(0.12, 0.12, 1.52, belt, 0.56, y + 0.36, 0.0, 0.03), rb(0.14, 0.14, 0.06, 0xe8c040, 0, y + 0.36, 0.785, 0.02));
  const potP = pivot(0.6, y + 0.26, 0.5, rr(0.32, 0.32, 0.32, pot, 0, -0.06, 0, 0.1), rb(0.26, 0.06, 0.26, shade(pot, 0.7), 0, 0.12, 0, 0.02), E(0.22, 0.06, 0.22, honey, 0, 0.14, 0), E(0.08, 0.16, 0.06, honey, 0.0, 0.0, 0.16), E(0.06, 0.08, 0.06, honey, 0.0, -0.12, 0.16),
    glow(0.4, 0.3, 0.4, honey, 0, 0.12, 0, 0.25), rot(B(0.04, 0.3, 0.04, 0xe8d8b0, 0.06, 0.2, -0.04), 0, 0, -0.3));
  b.add(potP);
  // head: round ears, pale muzzle, big nose, honey dribble on the chin
  const jaw = pivot(0, -0.12, 0.22, rb(0.3, 0.1, 0.24, muzzle, 0, -0.04, 0.12, 0.03), E(0.05, 0.1, 0.04, honey, 0.06, -0.1, 0.2));
  const head = pivot(0, y + 0.86, 0.76, rr(0.7, 0.6, 0.56, c, 0, 0.06, 0.06, 0.2), rr(0.38, 0.26, 0.3, muzzle, 0, -0.06, 0.38, 0.1), rr(0.16, 0.1, 0.08, INK, 0, 0.04, 0.53, 0.04), B(0.03, 0.08, 0.03, INK, 0, -0.04, 0.53),
    rr(0.2, 0.2, 0.1, c, -0.3, 0.38, 0.0, 0.06), rr(0.2, 0.2, 0.1, c, 0.3, 0.38, 0.0, 0.06), B(0.11, 0.11, 0.03, muzzle, -0.3, 0.37, 0.05), B(0.11, 0.11, 0.03, muzzle, 0.3, 0.37, 0.05),
    eyeball(-0.17, 0.16, 0.33, -0.15, 0.13, 0x5a3418), eyeball(0.17, 0.16, 0.33, 0.15, 0.13, 0x5a3418), brow(-0.17, 0.27, 0.34, -0.15, 0.16, darker, -0.2), brow(0.17, 0.27, 0.34, 0.15, 0.16, darker, -0.2), jaw);
  b.add(head);
  const tail = pivot(0, y + 0.6, -0.84, rr(0.18, 0.18, 0.14, light, 0, 0, 0, 0.06)); b.add(tail);
  g.add(hindL, hindR, rear);
  return { g, h: 1.75, r: 0.78, top: [head, 0.36, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = 6.5, q = S(t * sp), br = S(t * 1.3);
    const a = mv ? q * 0.5 : 0; foreL.rotation.x = a; hindR.rotation.x = a; foreR.rotation.x = -a; hindL.rotation.x = -a;
    const up = clamp01(u * 1.3) * 1.0 - v * 1.0; // rears up on the wind-up, crashes down on the strike
    rear.rotation.x = -Math.max(-0.1, up) + ch * 0.06; rear.position.y = y + 0.05 + (mv ? Math.abs(q) * 0.05 : br * 0.012);
    if (up > 0) { foreL.rotation.x = -0.9 * up + S(t * 10) * 0.2 * u; foreR.rotation.x = -0.9 * up - S(t * 10) * 0.2 * u; }
    head.rotation.x = up * 0.6 + ch * 0.3 + (mv || atk > 0 ? 0 : br * 0.04); head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.3; head.rotation.z = mv ? q * 0.05 : 0;
    jaw.rotation.x = 0.05 + u * 0.5 + ch * 0.3; tail.rotation.y = S(t * 4) * 0.3;
    potP.rotation.z = (mv ? q * 0.25 : S(t * 1.6) * 0.06) + up * 0.3;
  } };
}, { s: 1, boss: true });

// ---- A26 Rhinorok, the Iron Rhino: grey hide under riveted iron plates, battering-ram horn with a glowing tip -----
defineMob('rhinorok', 0x7a7a80, 0x4a4a54, 0xffa040, (X) => {
  const { c, dark, darker, light } = X, plate = X.acc ?? 0x4a4a54, plateL = shade(plate, 1.25), rivet = 0xc6ced9, hot = 0xffa040, horn = 0xd8d0c0, y = 0.46, g = G(), legs = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const l = pivot(sx * 0.38, y + 0.06, sz * 0.56, rr(0.32, y + 0.16, 0.34, c, 0, -y / 2 + 0.04, 0, 0.08), rb(0.38, 0.12, 0.4, plate, 0, -y + 0.0, 0.02, 0.03), rb(0.36, 0.1, 0.38, plateL, 0, -0.06, 0.0, 0.03));
    legs.push(l); g.add(l);
  }
  const b = pivot(0, 0, 0, rr(1.0, 0.76, 1.5, c, 0, y + 0.38, 0, 0.26), rr(0.8, 0.2, 1.1, light, 0, y + 0.04, 0.0, 0.08), rr(0.9, 0.5, 0.4, c, 0, y + 0.56, 0.62, 0.2));
  // iron plates with rivets: shoulder saddle, back, hips, and side skirts
  for (const [z, w, d, hy] of [[0.5, 1.08, 0.42, 0.78], [0.04, 1.06, 0.44, 0.8], [-0.44, 1.04, 0.42, 0.74]]) {
    b.add(rb(w, 0.12, d, plate, 0, y + hy, z, 0.04, 0.9, 1), rb(w * 0.9, 0.04, d * 0.3, plateL, 0, y + hy + 0.07, z, 0.01));
    for (const x of [-0.36, 0, 0.36]) b.add(B(0.05, 0.04, 0.05, rivet, x, y + hy + 0.07, z + d * 0.32));
  }
  for (const s of [-1, 1]) for (const z of [-0.32, 0.3]) b.add(rb(0.08, 0.32, 0.5, plate, s * 0.5, y + 0.46, z, 0.03), B(0.03, 0.05, 0.05, rivet, s * 0.545, y + 0.56, z - 0.16), B(0.03, 0.05, 0.05, rivet, s * 0.545, y + 0.56, z + 0.16));
  // head: plated brow, big horn with a hot glowing tip, small horn, stubborn eyes, nostrils that puff steam
  const head = pivot(0, y + 0.5, 0.78, rr(0.56, 0.5, 0.62, c, 0, -0.04, 0.22, 0.16), rr(0.44, 0.34, 0.3, light, 0, -0.12, 0.56, 0.1), rb(0.62, 0.1, 0.4, plate, 0, 0.24, 0.16, 0.03, 0.9, 1),
    B(0.05, 0.04, 0.05, rivet, -0.2, 0.3, 0.3), B(0.05, 0.04, 0.05, rivet, 0.2, 0.3, 0.3), B(0.06, 0.06, 0.03, INK, -0.1, -0.12, 0.715), B(0.06, 0.06, 0.03, INK, 0.1, -0.12, 0.715), B(0.16, 0.03, 0.03, darker, 0, -0.24, 0.705),
    rot(rb(0.2, 0.42, 0.22, horn, 0, 0.2, 0.62, 0.04, 0.4, 0.4), 0.55, 0, 0), rot(E(0.08, 0.14, 0.08, hot, 0, 0.42, 0.78), 0.55, 0, 0), glow(0.2, 0.2, 0.2, hot, 0, 0.44, 0.78, 0.3), rot(rb(0.14, 0.2, 0.14, horn, 0, 0.26, 0.36, 0.03, 0.4, 0.4), 0.3, 0, 0),
    rot(rb(0.1, 0.18, 0.06, c, -0.24, 0.3, -0.02, 0.03, 0.5, 1), 0, 0, 0.3), rot(rb(0.1, 0.18, 0.06, c, 0.24, 0.3, -0.02, 0.03, 0.5, 1), 0, 0, -0.3),
    eyeball(-0.27, 0.06, 0.38, -0.85, 0.11, 0x7a3a1a), eyeball(0.27, 0.06, 0.38, 0.85, 0.11, 0x7a3a1a), brow(-0.25, 0.14, 0.4, -0.85, 0.15, plate, 0.4), brow(0.25, 0.14, 0.4, 0.85, 0.15, plate, 0.4));
  const steam = pivot(0, -0.12, 0.76, rr(0.1, 0.1, 0.1, 0xffffff, -0.12, 0, 0.06, 0.04), rr(0.14, 0.14, 0.14, 0xe8eef4, -0.18, 0.02, 0.18, 0.05), rr(0.1, 0.1, 0.1, 0xffffff, 0.12, 0, 0.06, 0.04), rr(0.14, 0.14, 0.14, 0xe8eef4, 0.18, 0.02, 0.18, 0.05));
  head.add(steam);
  const tail = pivot(0, y + 0.6, -0.76, B(0.06, 0.3, 0.06, c, 0, -0.14, 0), rb(0.1, 0.14, 0.1, darker, 0, -0.32, 0, 0.03)); b.add(head, tail); g.add(b);
  return { g, h: 1.45, r: 0.75, top: [head, 0.3, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, sp = ch ? 13 : 8, q = S(t * sp), br = S(t * 1.5);
    const a = mv ? q * (ch ? 0.75 : 0.5) : 0; legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
    if (u > 0) legs[1].rotation.x = -0.4 - S(t * 16) * 0.45 * u; // paws the ground before a charge
    b.position.y = mv ? Math.abs(q) * 0.05 : br * 0.01; b.position.z = -u * 0.14 + v * 0.3; b.rotation.x = ch * 0.1 + u * 0.06 - v * 0.08; b.rotation.z = mv ? q * 0.03 : 0;
    head.rotation.x = ch * 0.4 + u * 0.45 - v * 0.75 + (mv || atk > 0 ? 0 : br * 0.05); head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.5) * 0.25; head.rotation.z = u * S(t * 28) * 0.06;
    const puff = Math.max(u, ch, (t % 3) < 0.5 ? 1 : 0), k = (t * 2.5) % 1;
    steam.visible = puff > 0 && !mv || ch > 0 || u > 0; steam.position.z = 0.76 + k * 0.25; steam.scale.setScalar(0.5 + k * 0.9);
    tail.rotation.z = S(t * 5) * 0.4;
  } };
}, { s: 1, boss: true });
