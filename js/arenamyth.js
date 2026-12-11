// Battle Arena boss models (see docs/ARENA_BESTIARY.md and js/arena.js ROSTER). Registered as extra species with defineMob.
// Mythic & wildcard bosses: talonmane, riddlepaw, mazehorn, chompetal, calliope, jackbox and the finale kaleidrax.
import { defineMob, KIT } from './models.js';
const { THREE, B, E, G, pivot, rot, glow, gel, mesh, cgeo, rgeo, pgeo, wind, hit, S, C, PI, lerp, shade, eyes, BONE, INK, GOLD, EGEM } = KIT;

// local shape helpers (same as models.js): chamfered box, rounded box, hanging feather / leaf plate, extruded profile
const rb = (w, h, d, c, x = 0, y = 0, z = 0, e = 0.03, tw = 1, td = 1, em = 0, ec) => mesh(cgeo(w, h, d, e, tw, td), c, x, y, z, em, ec);
const rr = (w, h, d, c, x = 0, y = 0, z = 0, r = 0.1, tw = 1, td = 1, em = 0, ec) => mesh(rgeo(w, h, d, r, tw, td), c, x, y, z, em, ec);
const leaf = (len, wid, th, c, x = 0, y = 0, z = 0, em = 0, k = 0.7) => { const w = wid / 2; return mesh(pgeo([[-w, 0], [w, 0], [w * 0.9, -len * k], [0, -len], [-w * 0.9, -len * k]], th), c, x, y, z, em); };
const poly = (pts, th, c, x = 0, y = 0, z = 0, em = 0) => mesh(pgeo(pts, th), c, x, y, z, em);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// eye with a white, a pupil and a sparkle (kid-friendly, expressive)
const eyeW = (p, x, y, z, w, h, iris, look = 0) => p.add(B(w, h, 0.03, 0xffffff, x, y, z), B(w * 0.55, h * 0.62, 0.03, iris, x + look, y - h * 0.08, z + 0.012, 0.5), B(w * 0.3, h * 0.36, 0.03, INK, x + look, y - h * 0.1, z + 0.02), B(w * 0.16, h * 0.18, 0.03, 0xffffff, x + look - w * 0.12, y + h * 0.12, z + 0.025, 1));

// ======================================================================================
// Talonmane, the Griffin Lord: eagle front (white head, feathered chest, golden talons), lion back and tail,
// a crown of tan crest feathers and huge feathered wings. Always airborne; rears up and pounces.
// ======================================================================================
defineMob('talonmane', 0xf4f0e0, 0xc8a070, 0x3cb8ff, (X) => {
  const white = X.c, tan = X.acc ?? 0xc8a070, lion = 0xd8a048, lionD = shade(lion, 0.72), lionL = shade(lion, 1.2), beak = 0xffc93c, beakD = shade(beak, 0.7), eyeC = 0x3cb8ff, tuft = 0x8a5a2a;
  const whiteD = shade(white, 0.86), g = G(), b = pivot(0, 0.66, 0);
  // lion barrel and hindquarters, feathered eagle chest
  b.add(rr(0.56, 0.5, 0.82, lion, 0, 0.02, -0.22, 0.16), rr(0.5, 0.14, 0.62, lionL, 0, -0.2, -0.2, 0.06), rr(0.64, 0.62, 0.5, white, 0, 0.1, 0.3, 0.18),
    rr(0.5, 0.36, 0.2, whiteD, 0, -0.06, 0.52, 0.1));
  for (let i = 0; i < 5; i++) b.add(rot(leaf(0.3, 0.16, 0.05, i % 2 ? white : whiteD, (i - 2) * 0.12, -0.02, 0.4 - Math.abs(i - 2) * 0.03), 0.25, 0, (i - 2) * 0.12)); // chest feathers drooping over the belly
  for (let i = 0; i < 4; i++) b.add(rot(leaf(0.24, 0.14, 0.04, i % 2 ? tan : shade(tan, 1.15), (i - 1.5) * 0.15, 0.3, 0.12), -1.75, 0, (i - 1.5) * 0.3)); // tan ruff where feathers meet fur
  // head: white eagle head with a big golden hooked beak and a crest crown
  const head = pivot(0, 0.36, 0.5), jaw = pivot(0, 0.02, 0.3, rb(0.14, 0.06, 0.16, beakD, 0, -0.02, 0.06, 0.02, 0.7, 1));
  head.add(rr(0.42, 0.4, 0.44, white, 0, 0.14, 0.06, 0.15), rr(0.34, 0.14, 0.2, whiteD, 0, 0.0, 0.2, 0.06),
    rot(rb(0.2, 0.2, 0.28, beak, 0, 0.1, 0.38, 0.04, 0.6, 1), 0.15, 0, 0), rot(rb(0.12, 0.14, 0.1, beak, 0, 0.0, 0.52, 0.03, 0.6, 1), 0.6, 0, 0), B(0.05, 0.03, 0.03, beakD, -0.06, 0.14, 0.48), B(0.05, 0.03, 0.03, beakD, 0.06, 0.14, 0.48), jaw);
  eyeW(head, -0.13, 0.2, 0.28, 0.12, 0.12, eyeC, 0.01); eyeW(head, 0.13, 0.2, 0.28, 0.12, 0.12, eyeC, -0.01);
  head.add(rot(B(0.16, 0.05, 0.05, tan, -0.13, 0.3, 0.28), 0, 0, -0.35), rot(B(0.16, 0.05, 0.05, tan, 0.13, 0.3, 0.28), 0, 0, 0.35)); // proud brows
  const crest = pivot(0, 0.32, -0.04);
  for (let i = 0; i < 5; i++) { // a crown of crest feathers fanned up and back, gold tipped
    const f = (i - 2) * 0.38, l = 0.44 - Math.abs(i - 2) * 0.08, th = PI - 0.6, x0 = f * 0.1, d = [S(f), -C(f) * C(th), -C(f) * S(th)];
    crest.add(rot(leaf(l, 0.13, 0.05, i % 2 ? tan : white, x0, 0, 0, 0, 0.75), th, 0, f), rot(B(0.07, 0.1, 0.06, beak, x0 + d[0] * l, d[1] * l, d[2] * l, 0.35), th - PI, 0, f));
  }
  head.add(crest);
  // wings: tan coverts, white flight feathers with tan tips
  const wing = (s) => {
    const outer = pivot(s * 0.6, 0, 0, rb(0.62, 0.07, 0.3, white, s * 0.3, 0, -0.02, 0.02), B(0.6, 0.08, 0.1, tan, s * 0.3, 0.01, 0.12));
    for (let j = 0; j < 5; j++) outer.add(rot(leaf(0.7 - j * 0.04, 0.17, 0.04, j % 2 ? whiteD : white, s * (0.08 + j * 0.13), -0.01, 0), PI / 2, 0, s * (0.1 + j * 0.17)), rot(leaf(0.16, 0.14, 0.045, tan, s * (0.1 + j * 0.13) + s * S(0.1 + j * 0.17) * 0.55, -0.005, -C(0.1 + j * 0.17) * 0.55), PI / 2, 0, s * (0.1 + j * 0.17)));
    const inner = pivot(s * 0.24, 0.28, 0.24, rb(0.62, 0.1, 0.16, tan, s * 0.31, 0, 0.1, 0.03), rb(0.62, 0.07, 0.4, white, s * 0.31, 0, -0.1, 0.02), outer);
    for (let j = 0; j < 4; j++) inner.add(rot(leaf(0.5, 0.2, 0.04, j % 2 ? white : whiteD, s * (0.1 + j * 0.15), -0.015, -0.14), PI / 2, 0, 0));
    b.add(inner); return [inner, outer];
  };
  const [wl, wlo] = wing(-1), [wr, wro] = wing(1);
  // legs: eagle talons in front, lion legs behind
  const front = (s) => pivot(s * 0.2, -0.12, 0.4, rr(0.18, 0.26, 0.2, white, 0, -0.06, 0, 0.07), B(0.1, 0.26, 0.1, beak, 0, -0.3, 0.02), B(0.2, 0.07, 0.22, beak, 0, -0.46, 0.06),
    B(0.04, 0.09, 0.07, INK, -0.07, -0.5, 0.18), B(0.04, 0.09, 0.07, INK, 0, -0.5, 0.19), B(0.04, 0.09, 0.07, INK, 0.07, -0.5, 0.18), B(0.04, 0.08, 0.06, INK, 0, -0.48, -0.06));
  const back = (s) => pivot(s * 0.2, -0.06, -0.44, rr(0.2, 0.34, 0.3, lion, 0, -0.1, 0, 0.08), B(0.14, 0.28, 0.14, lion, 0, -0.36, 0.03), rb(0.2, 0.08, 0.22, lionD, 0, -0.52, 0.06, 0.02));
  const legs = [front(-1), front(1), back(-1), back(1)];
  for (const l of legs) b.add(l);
  const tail = pivot(0, 0.12, -0.62, rot(B(0.07, 0.07, 0.42, lion, 0, 0, -0.2), 0, 0, 0), rr(0.16, 0.16, 0.2, tuft, 0, 0, -0.44, 0.06));
  b.add(head, tail); g.add(b);
  return { g, h: 1.85, r: 0.62, fly: 'fly', top: [head, 0.34, 0.42], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), sp = mv ? 6 : 3.2, f = S(t * sp), f2 = S(t * sp - 1.1), cast = st.cast > 0 ? 1 : 0, ch = st.charge ? 1 : 0;
    // wings: slow hover beats at rest, strong strokes while moving, raised high on the wind-up, swept forward on the strike
    const amp = (mv ? 0.7 : 0.45) * (1 - u) * (1 - v * 0.6) * (1 - ch * 0.7);
    wl.rotation.z = -0.3 - f * amp - u * 0.9 + ch * 0.3; wr.rotation.z = -wl.rotation.z; wlo.rotation.z = -f2 * amp * 0.8 + u * 0.4 - 0.1; wro.rotation.z = -wlo.rotation.z;
    wl.rotation.y = 0.15 - v * 0.8 + ch * 0.9; wr.rotation.y = -wl.rotation.y;
    b.position.y = 0.66 + f * 0.05 + u * 0.12; b.position.z = -u * 0.2 + v * 0.45;
    b.rotation.x = (mv ? 0.18 : 0) - u * 0.55 + v * 0.45 + ch * 0.25;
    head.rotation.x = (mv ? -0.2 : 0) + u * 0.35 - v * 0.2 - cast * 0.5; head.rotation.y = mv || atk > 0 || cast ? 0 : S(t * 0.9) * 0.4;
    jaw.rotation.x = 0.05 + Math.max(u * 0.5, v * 0.7, cast * 0.8);
    crest.rotation.x = -u * 0.3 + cast * 0.2 + S(t * 4) * 0.04;
    const tuck = mv ? 0.5 : 0.15; // talons dangle while hovering, reach forward to grab on the strike
    legs[0].rotation.x = legs[1].rotation.x = -tuck * 0.4 - u * 1.2 - v * 0.6 + S(t * 2) * 0.05; legs[2].rotation.x = legs[3].rotation.x = tuck + u * 0.3 - v * 0.2;
    tail.rotation.y = S(t * 2.4) * 0.35; tail.rotation.x = -0.4 + S(t * 1.7) * 0.15 + u * 0.3;
  } };
}, { s: 1, boss: true, fly: 'fly' });

// ======================================================================================
// Riddlepaw, the Sky Sphinx: sandstone lion-cat with a blue-and-gold striped headdress, a calm stone face with
// glowing eyes, folded feathered wings and four floating rune tiles that light up in turn (its riddle).
// ======================================================================================
defineMob('riddlepaw', 0xd8b878, 0x2a5a9a, 0x7ae0ff, (X) => {
  const sand = X.c, blue = X.acc ?? 0x2a5a9a, gold = 0xffc93c, wingC = 0xe8d8a8, eyeC = 0x7ae0ff, sandD = shade(sand, 0.75), sandL = shade(sand, 1.18), blueL = shade(blue, 1.3);
  const g = G(), b = pivot(0, 0.5, 0);
  b.add(rr(0.6, 0.5, 1.1, sand, 0, 0.06, -0.1, 0.14), rr(0.64, 0.58, 0.44, sand, 0, 0.14, 0.38, 0.15), rr(0.46, 0.12, 0.8, sandL, 0, -0.2, -0.06, 0.05),
    rb(0.7, 0.1, 0.48, blue, 0, 0.36, 0.42, 0.03), rb(0.72, 0.05, 0.5, gold, 0, 0.3, 0.42, 0.02), rb(0.5, 0.08, 0.06, gold, 0, 0.26, 0.66, 0.02), E(0.1, 0.1, 0.05, eyeC, 0, 0.24, 0.68),
    B(0.06, 0.04, 0.7, sandD, -0.2, 0.32, -0.3), B(0.06, 0.04, 0.7, sandD, 0.2, 0.32, -0.3)); // carved stone seams along the back
  // head: cat face in a striped royal headdress
  const head = pivot(0, 0.44, 0.56);
  head.add(rr(0.42, 0.4, 0.36, sand, 0, 0.12, 0.06, 0.1), rr(0.26, 0.14, 0.12, sandL, 0, 0.0, 0.25, 0.05), B(0.08, 0.05, 0.03, 0x8a5a3a, 0, 0.06, 0.315),
    B(0.12, 0.03, 0.03, sandD, 0, -0.04, 0.3), // calm smile line
    rb(0.52, 0.16, 0.46, blue, 0, 0.32, 0.0, 0.04, 0.85, 0.9), rb(0.5, 0.06, 0.06, gold, 0, 0.27, 0.22, 0.02), E(0.08, 0.08, 0.04, eyeC, 0, 0.29, 0.25),
    rot(rb(0.12, 0.16, 0.08, sand, -0.15, 0.44, 0.02, 0.02, 0.2, 0.6), 0, 0, 0.15), rot(rb(0.12, 0.16, 0.08, sand, 0.15, 0.44, 0.02, 0.02, 0.2, 0.6), 0, 0, -0.15), // cat ears through the headdress
    rb(0.46, 0.34, 0.12, blue, 0, 0.12, -0.2, 0.03)); // back flap
  head.add(B(0.535, 0.035, 0.44, gold, 0, 0.29, 0.0), B(0.49, 0.035, 0.4, gold, 0, 0.35, -0.01)); // headdress stripes
  for (const s of [-1, 1]) { // side lappets falling over the shoulders, striped
    head.add(rb(0.13, 0.5, 0.14, blue, s * 0.27, -0.02, 0.06, 0.03, 1, 1));
    for (let i = 0; i < 3; i++) head.add(B(0.14, 0.04, 0.15, gold, s * 0.27, 0.12 - i * 0.14, 0.06));
  }
  head.add(rb(0.08, 0.2, 0.06, blue, 0, -0.14, 0.22, 0.02, 0.8, 1), B(0.09, 0.04, 0.07, gold, 0, -0.1, 0.22), B(0.09, 0.04, 0.07, gold, 0, -0.18, 0.22)); // braided beard
  for (const s of [-1, 1]) head.add(B(0.14, 0.04, 0.03, INK, s * 0.1, 0.2, 0.245), E(0.1, 0.07, 0.03, eyeC, s * 0.1, 0.16, 0.245), B(0.04, 0.05, 0.03, INK, s * 0.1, 0.155, 0.255), rot(B(0.06, 0.03, 0.03, INK, s * 0.18, 0.13, 0.245), 0, 0, s * 0.5));
  const eyeGlow = pivot(0, 0.16, 0.26, glow(0.34, 0.14, 0.06, eyeC, 0, 0, 0, 0.45)); head.add(eyeGlow);
  // folded wings swept up and back
  const wing = (s) => { // folded wings rising up and back from the shoulders: a fan of feathers in the body's side plane
    const w = pivot(s * 0.3, 0.3, 0.26);
    w.add(rot(rb(0.1, 0.16, 0.46, blue, 0, 0.06, -0.12, 0.03), 0.5, 0, 0));
    for (let j = 0; j < 5; j++) {
      const th = PI - 0.35 - j * 0.24, l = 0.78 - j * 0.08, z0 = -j * 0.07, d = [0, -C(th), -S(th)];
      w.add(KIT.sg(s * (0.01 + j * 0.012), 0.04, z0, th, 0, 0, rot(leaf(l, 0.2, 0.05, j === 0 ? blueL : j % 2 ? wingC : shade(wingC, 0.88), 0, 0, 0), 0, PI / 2, 0)),
        B(0.06, 0.1, 0.1, gold, s * (0.01 + j * 0.012), 0.04 + d[1] * l * 0.92, z0 + d[2] * l * 0.92));
    }
    b.add(w); return w;
  };
  const wl = wing(-1), wr = wing(1);
  // lion legs with blue-and-gold anklets
  const leg = (sx, sz) => pivot(sx * 0.21, -0.04, sz * (sz > 0 ? 0.42 : 0.46), rr(0.2, 0.32, 0.26, sand, 0, -0.08, 0, 0.07), B(0.15, 0.24, 0.15, sand, 0, -0.3, 0.02), B(0.17, 0.06, 0.17, sz > 0 ? gold : blue, 0, -0.3, 0.02), rb(0.22, 0.09, 0.26, sandL, 0, -0.42, 0.06, 0.03),
    B(0.04, 0.04, 0.03, sandD, -0.05, -0.43, 0.195), B(0.04, 0.04, 0.03, sandD, 0.05, -0.43, 0.195));
  const legs = [leg(-1, 1), leg(1, 1), leg(-1, -1), leg(1, -1)];
  for (const l of legs) b.add(l);
  const tail = pivot(0, 0.16, -0.64, rot(B(0.07, 0.07, 0.36, sand, 0, 0.04, -0.16), -0.5, 0, 0), rot(B(0.07, 0.07, 0.24, sand, 0, 0.28, -0.3), -1.3, 0, 0), rr(0.14, 0.18, 0.14, blue, 0, 0.42, -0.32, 0.05), B(0.15, 0.04, 0.15, gold, 0, 0.36, -0.32));
  b.add(head, tail); g.add(b);
  // the riddle: four rune tiles hovering in an arc above its back, lit one after another
  const RC = [gold, eyeC, 0xff7ab8, 0x8fd14f], runes = pivot(0, 1.42, -0.15), tiles = [];
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.5, tl = pivot(S(a) * 0.62, -Math.abs(i - 1.5) * 0.08, C(a) * 0.08, rb(0.24, 0.24, 0.05, sandL, 0, 0, 0, 0.02), E(0.16, 0.16, 0.055, RC[i], 0, 0, 0), B(0.04, 0.12, 0.06, sandD, i % 2 ? 0.03 : -0.03, 0, 0), B(0.1, 0.04, 0.06, sandD, 0, i < 2 ? 0.04 : -0.04, 0));
    const lit = glow(0.36, 0.36, 0.12, RC[i], 0, 0, 0, 0.45); tl.add(lit); tl.rotation.y = a; tiles.push([tl, lit]); runes.add(tl);
  }
  g.add(runes);
  return { g, h: 1.75, r: 0.6, top: [head, 0.42, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), cast = st.cast > 0 ? 1 : 0, ch = st.charge ? 1 : 0, q = mv ? S(t * 7) : 0, a = q * 0.6;
    legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
    b.position.y = 0.5 + (mv ? Math.abs(q) * 0.04 : S(t * 1.6) * 0.01) + u * 0.1; b.position.z = -u * 0.12 + v * 0.3;
    b.rotation.x = -u * 0.45 + v * 0.3 + ch * 0.15 - cast * 0.12;
    if (atk > 0) { legs[0].rotation.x = legs[1].rotation.x = -1.3 * u + v * 0.5; legs[2].rotation.x = legs[3].rotation.x = 0.4 * u - v * 0.2; }
    head.rotation.x = (mv ? 0.1 : 0) + u * 0.25 - v * 0.1 - cast * 0.3; head.rotation.z = mv || atk > 0 ? 0 : S(t * 0.7) * 0.14; // a thoughtful head tilt at rest
    const open = Math.max(u, cast, ch * 0.5);
    wl.rotation.z = open * 1.1 + S(t * 1.3) * 0.03; wr.rotation.z = -wl.rotation.z; wl.rotation.x = wr.rotation.x = -open * 0.4 - v * 0.3;
    eyeGlow.visible = cast > 0 || u > 0.3 || S(t * 0.9) > 0.85; eyeGlow.scale.setScalar(1 + cast * 0.5 + S(t * 20) * 0.08 * cast);
    tail.rotation.y = S(t * 1.8) * 0.4; tail.rotation.x = S(t * 1.2) * 0.1 - u * 0.3;
    const sp = cast ? 4 : 1.2, k = Math.floor(t * sp) % 4;
    runes.rotation.y = S(t * 0.5) * 0.25 + (cast ? t * 2 : 0); runes.position.y = 1.42 + S(t * 1.4) * 0.05 + cast * 0.15;
    for (let i = 0; i < 4; i++) { const [tl, lit] = tiles[i]; lit.visible = i === k || cast > 0 && S(t * 12 + i) > 0; tl.position.y = -Math.abs(i - 1.5) * 0.08 + (i === k ? 0.08 : 0); }
  } };
}, { s: 1, boss: true });

// ======================================================================================
// Mazehorn, the Labyrinth Bull: towering bull-headed warrior in bronze armour with a glowing maze emblem on the chest,
// a glowing nose ring, great pale horns and a double-bladed maze axe.
// ======================================================================================
defineMob('mazehorn', 0x5a3a2a, 0xf4f0e0, 0xffe060, (X) => {
  const fur = X.c, furL = 0xc8987a, furD = shade(fur, 0.7), horn = X.acc ?? 0xf4f0e0, hornT = shade(horn, 0.7), bronze = 0xc8823c, bronzeD = shade(bronze, 0.7), ring = 0xffe060, hoof = 0x2a2024, leather = 0x4a3020, steel = 0xd8dce4;
  const P = KIT.bipC(X, { lh: 0.6, lw: 0.28, tw: 0.84, th: 0.74, td: 0.48, aw: 0.26, al: 0.74, hw: 0.46, hh: 0.42, hd: 0.46, lx: 0.22, leg: furD, foot: hoof, hz: 0.1, sh: 0.12 });
  const { t: T, head, armL, armR } = P;
  // armour: bronze breastplate with the maze emblem, belt, leather straps
  T.add(rb(0.88, 0.5, 0.08, bronze, 0, 0.46, 0.25, 0.03), rb(0.6, 0.2, 0.06, furL, 0, 0.74, 0.25, 0.03), rb(0.9, 0.14, 0.52, leather, 0, 0.07, 0, 0.03), rb(0.18, 0.14, 0.06, bronze, 0, 0.07, 0.27, 0.02),
    rr(0.86, 0.3, 0.3, furD, 0, 0.68, -0.18, 0.1)); // shoulder hump of fur
  for (const [w, h, x, y] of [[0.36, 0.035, 0, 0.62], [0.035, 0.36, -0.165, 0.46], [0.3, 0.035, -0.02, 0.3], [0.035, 0.24, 0.13, 0.4], [0.18, 0.035, 0.05, 0.52], [0.035, 0.12, -0.04, 0.46], [0.08, 0.035, 0.0, 0.4]]) T.add(E(w, h, 0.03, ring, x, y, 0.3)); // labyrinth emblem
  for (let i = 0; i < 4; i++) T.add(rb(0.17, 0.3, 0.06, i % 2 ? leather : bronzeD, -0.3 + i * 0.2, -0.13, 0.24, 0.02)); // war skirt
  for (let i = 0; i < 3; i++) T.add(rb(0.2, 0.28, 0.06, leather, -0.24 + i * 0.24, -0.12, -0.24, 0.02));
  // arms: bronze pauldrons and bracers, big furry fists
  for (const [ar, s] of [[armL, -1], [armR, 1]]) ar.add(rb(0.38, 0.16, 0.44, bronze, s * 0.04, 0.12, 0, 0.04), rb(0.4, 0.05, 0.46, bronzeD, s * 0.04, 0.04, 0, 0.02), E(0.06, 0.06, 0.04, ring, s * 0.04, 0.14, 0.23),
    rb(0.3, 0.2, 0.3, bronze, 0, -0.42, 0, 0.03), rr(0.3, 0.24, 0.3, furD, 0, -0.66, 0.02, 0.08));
  // axe in the right fist: a long haft with a double crescent blade
  const axe = pivot(0, -0.68, 0.06, B(0.07, 1.4, 0.07, 0x7a5a36, 0, 0.4, 0), B(0.09, 0.08, 0.09, bronze, 0, -0.28, 0), B(0.11, 0.14, 0.11, bronze, 0, 1.0, 0), B(0.05, 0.2, 0.05, bronze, 0, 1.14, 0));
  const blade = [[0, 0.1], [0.2, 0.22], [0.36, 0.34], [0.42, 0], [0.36, -0.34], [0.2, -0.22], [0, -0.1]];
  for (const s of [-1, 1]) axe.add(poly(s > 0 ? blade : blade.map(([x, y]) => [-x, y]).reverse(), 0.05, steel, 0, 0.86, 0), B(0.05, 0.5, 0.06, bronze, s * 0.4, 0.86, 0), E(0.03, 0.4, 0.065, ring, s * 0.44, 0.86, 0));
  axe.rotation.x = 0.5; armR.add(axe);
  // bull head: broad muzzle, nose ring, angry brows, sweeping horns
  head.add(rr(0.4, 0.26, 0.24, furL, 0, 0.12, 0.3, 0.08), B(0.06, 0.04, 0.03, INK, -0.08, 0.16, 0.425), B(0.06, 0.04, 0.03, INK, 0.08, 0.16, 0.425),
    E(0.16, 0.04, 0.04, ring, 0, 0.0, 0.43), E(0.04, 0.1, 0.04, ring, -0.08, 0.04, 0.43), E(0.04, 0.1, 0.04, ring, 0.08, 0.04, 0.43),
    rr(0.5, 0.14, 0.4, furD, 0, 0.42, -0.02, 0.06), rr(0.22, 0.14, 0.16, furD, 0, 0.47, 0.18, 0.05)); // forelock
  for (const s of [-1, 1]) {
    head.add(B(0.12, 0.12, 0.03, 0xffffff, s * 0.12, 0.3, 0.235), B(0.06, 0.08, 0.03, 0xff5a2a, s * 0.11, 0.29, 0.248, 0.6), B(0.04, 0.05, 0.03, INK, s * 0.11, 0.285, 0.256), rot(B(0.18, 0.05, 0.05, INK, s * 0.13, 0.38, 0.24), 0, 0, s * 0.35),
      rot(rb(0.16, 0.08, 0.12, furD, s * 0.3, 0.3, -0.02, 0.02), 0, 0, s * -0.4), // ears
      rot(rb(0.3, 0.13, 0.13, horn, s * 0.36, 0.42, 0, 0.03, 1, 1), 0, 0, s * 0.15), rot(rb(0.12, 0.3, 0.12, horn, s * 0.52, 0.58, 0.02, 0.03, 0.6, 0.6), 0.2, 0, s * -0.35), rot(rb(0.07, 0.14, 0.07, hornT, s * 0.6, 0.77, 0.06, 0.02, 0.4, 0.4), 0.3, 0, s * -0.6),
      B(0.15, 0.05, 0.15, bronze, s * 0.3, 0.42, 0)); // bronze horn bands
  }
  const tail = pivot(0, 0.1, -0.24, rot(B(0.05, 0.05, 0.4, fur, 0, -0.14, -0.14), 0.9, 0, 0), rr(0.1, 0.16, 0.1, furD, 0, -0.32, -0.28, 0.04)); T.add(tail);
  for (const l of [P.legL, P.legR]) l.add(rb(0.3, 0.06, 0.32, bronze, 0, -0.36, 0.02, 0.02), B(0.06, 0.1, 0.06, INK, 0, -0.56, 0.21));
  const snort = pivot(0, 0.12, 0.46); for (const s of [-1, 1]) snort.add(glow(0.08, 0.08, 0.16, 0xffffff, s * 0.08, 0, 0.04, 0.5)); head.add(snort);
  return { g: P.g, h: 2.0, r: 0.56, top: [head, 0.5, 0.48], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cast = st.cast > 0 ? 1 : 0;
    const q = KIT.bipMove(P, t, mv, u, v, ch ? 9 : 5.5, ch ? 0.75 : 0.5, 1), br = S(t * 1.6);
    // two-handed axe chop: raised over the head on the wind-up (blade behind), brought down in front on the strike
    armR.rotation.x = (atk > 0 ? -0.5 - u * 2.4 - v * 0.7 : -0.5 + br * 0.03 - ch * 0.6 + (mv ? q * 0.2 : 0)); armL.rotation.x = atk > 0 ? armR.rotation.x + 0.15 : (mv ? -q * 0.4 : -0.15) - ch * 0.4;
    axe.rotation.x = 0.5 - u * 0.25 + v * 2.4 + ch * 0.6;
    armL.rotation.z = -0.2 - u * 0.1; armR.rotation.z = 0.12;
    T.rotation.x = 0.08 - u * 0.25 + v * 0.55 + ch * 0.45 + (mv ? 0.08 : 0); T.rotation.y = mv ? q * 0.06 : 0;
    head.rotation.x = -0.05 + u * 0.1 + ch * 0.35 - cast * 0.3; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.25;
    tail.rotation.z = S(t * 3) * 0.3; tail.rotation.x = S(t * 2) * 0.1;
    snort.visible = ch > 0 || (S(t * 0.8) > 0.9) || v > 0.3; snort.scale.setScalar(1 + ((t * 3) % 1) * 1.5);
  } };
}, { s: 1, boss: true });

// ======================================================================================
// Chompetal, the Giant Flytrap: rooted on a skirt of big leaves, a bendy three-part stem, a toothy trap head with a
// pink mouth, cute-grumpy eyes on top and two grabbing vines. Never walks; lunges and snaps.
// ======================================================================================
defineMob('chompetal', 0x3f9a3a, 0xff5a7a, 0xffe060, (X) => {
  const stem = X.c, stemD = shade(stem, 0.72), stemL = shade(stem, 1.25), jaw = 0x7ac858, jawD = shade(jaw, 0.72), pink = X.acc ?? 0xff6a8a, pinkD = shade(pink, 0.72), spike = BONE, soil = 0x6a4a2a;
  const g = G();
  // ground: dirt mound and a rosette of big leaves
  g.add(rr(0.7, 0.16, 0.7, soil, 0, 0.04, 0, 0.06), rr(0.4, 0.12, 0.4, shade(soil, 1.2), 0.1, 0.1, -0.06, 0.05));
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.3; g.add(KIT.sg(S(a) * 0.16, 0.08, C(a) * 0.16, 0, a, 0, rot(leaf(0.85, 0.42, 0.06, i % 2 ? stem : stemD, 0, 0, 0, 0, 0.55), -PI / 2 + 0.14, 0, 0), rot(B(0.05, 0.03, 0.5, stemL, 0, -0.01, 0.32), 0.14, 0, 0))); }
  // stem: three bendy segments
  const s1 = pivot(0, 0.12, 0, rr(0.24, 0.56, 0.24, stem, 0, 0.28, 0, 0.08)), s2 = pivot(0, 0.54, 0, rr(0.2, 0.52, 0.2, stem, 0, 0.26, 0, 0.07)), s3 = pivot(0, 0.5, 0, rr(0.18, 0.36, 0.18, stem, 0, 0.18, 0, 0.06));
  s1.add(rot(leaf(0.4, 0.22, 0.05, stemL, 0.1, 0.36, 0), 0, 0, 2.2), s2); s2.add(rot(leaf(0.36, 0.2, 0.05, stemL, -0.08, 0.3, 0.02), 0, 0, -2.3), s3); g.add(s1);
  // head: hinged trap; both jaws hinge at the back
  const headP = pivot(0, 0.34, 0); s3.add(headP);
  headP.add(rr(0.36, 0.3, 0.3, jawD, 0, 0.02, -0.12, 0.1));
  const low = pivot(0, 0, -0.2), up = pivot(0, 0.02, -0.2);
  low.add(rr(0.86, 0.2, 0.7, jaw, 0, -0.1, 0.34, 0.08), rr(0.7, 0.12, 0.42, jawD, 0, -0.2, 0.28, 0.05), B(0.72, 0.04, 0.56, pink, 0, 0.005, 0.34), rr(0.34, 0.07, 0.3, pinkD, 0, 0.03, 0.3, 0.03)); // tongue
  up.add(rr(0.88, 0.26, 0.72, jaw, 0, 0.13, 0.34, 0.1), rr(0.6, 0.1, 0.48, stemL, 0, 0.27, 0.3, 0.05), B(0.74, 0.04, 0.58, pink, 0, 0.0, 0.34));
  for (let i = 0; i < 6; i++) { // teeth all round the rim: up from the lower jaw, down from the upper
    const k = (i - 2.5) / 2.5, x = k * 0.36, z = 0.66 - k * k * 0.1;
    low.add(rot(rb(0.06, 0.16, 0.06, spike, x, 0.06, z, 0.01, 0.2, 0.2), 0, 0, 0)); up.add(rot(rb(0.06, 0.16, 0.06, spike, x + 0.035, -0.06, z - 0.02, 0.01, 0.2, 0.2), PI, 0, 0));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { low.add(rb(0.06, 0.14, 0.06, spike, s * 0.42, 0.04, 0.42 - i * 0.22, 0.01, 0.2, 0.2)); up.add(rot(rb(0.06, 0.14, 0.06, spike, s * 0.42, -0.05, 0.32 - i * 0.22, 0.01, 0.2, 0.2), PI, 0, 0)); }
  for (const [x, z, w] of [[-0.22, 0.5, 0.1], [0.24, 0.56, 0.08], [0.06, 0.62, 0.07], [0.3, 0.22, 0.07]]) up.add(B(w, 0.03, w, pink, x, 0.265, z)); // pink freckles on top
  // eyes on stalks on the upper jaw, with grumpy-cute brows
  const eyeP = pivot(0, 0.24, 0.12); up.add(eyeP);
  for (const s of [-1, 1]) {
    eyeP.add(rr(0.09, 0.16, 0.09, jawD, s * 0.18, 0.06, 0, 0.03), rr(0.26, 0.26, 0.2, jaw, s * 0.18, 0.22, 0, 0.09));
    eyeW(eyeP, s * 0.18, 0.22, 0.105, 0.19, 0.2, 0x3a8a3a, -s * 0.015);
    eyeP.add(rot(B(0.2, 0.05, 0.05, stemD, s * 0.18, 0.36, 0.1), 0, 0, s * 0.35));
  }
  headP.add(low, up);
  // two grabbing vines from the base
  const vine = (s) => {
    const a = pivot(s * 0.14, 0.3, 0.08), b2 = pivot(0, 0, 0.34), c2 = pivot(0, 0, 0.3);
    a.add(B(0.11, 0.11, 0.36, stemD, 0, 0, 0.17), b2); b2.add(B(0.1, 0.1, 0.32, stem, 0, 0, 0.15), c2);
    c2.add(B(0.08, 0.08, 0.18, stemL, 0, 0, 0.08), rot(leaf(0.22, 0.16, 0.04, stemL, 0, 0, 0.16), -PI / 2, 0, 0), rot(leaf(0.16, 0.12, 0.04, stemL, s * 0.06, 0, 0.12), -PI / 2, s * 0.8, 0));
    a.rotation.y = s * 0.7; g.add(a); return [a, b2, c2];
  };
  const vl = vine(-1), vr = vine(1);
  return { g, h: 2.05, r: 0.62, top: [up, 0.3, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), cast = st.cast > 0 ? 1 : 0, ch = st.charge ? 1 : 0, sw = S(t * 1.3), sw2 = S(t * 1.3 - 0.8);
    // stem sways like a curious plant; wind-up rears the head back, the strike lunges it forward
    s1.rotation.x = sw * 0.04 - u * 0.12 + v * 0.3; s2.rotation.x = sw2 * 0.06 - u * 0.3 + v * 0.45 - cast * 0.15; s3.rotation.x = 0.15 - u * 0.25 + v * 0.35 - cast * 0.25;
    s1.rotation.z = S(t * 0.9) * 0.04; s2.rotation.z = S(t * 0.9 - 0.7) * 0.06 + ch * S(t * 30) * 0.05; s3.rotation.z = S(t * 0.9 - 1.4) * 0.05;
    headP.rotation.x = 0.1 - u * 0.2 + v * 0.2 - cast * 0.45; headP.rotation.y = atk > 0 || cast ? 0 : S(t * 0.6) * 0.35;
    const open = clamp(0.12 + S(t * 2.2) * 0.06 + u * 0.75 - v * 0.9 + cast * 0.5 + ch * 0.3, 0, 1);
    up.rotation.x = -open * 0.95; low.rotation.x = open * 0.35;
    eyeP.rotation.x = open * 0.7; // eyes stay upright when the mouth gapes
    const reach = Math.max(u, cast * 0.3);
    for (const [V, s] of [[vl, -1], [vr, 1]]) { const w = S(t * 2 + s) * 0.15; V[0].rotation.x = -0.7 + reach * 0.75 + w * 0.2; V[0].rotation.y = s * (0.8 - reach * 0.6); V[1].rotation.x = 0.7 - reach * 0.7 + w; V[2].rotation.x = 0.9 - reach * 0.9 + w * 0.6 + v * 0.9; V[1].rotation.y = s * w; }
  } };
}, { s: 1, boss: true });

// ======================================================================================
// Phantom Calliope, the Haunted Carousel: a gliding merry-go-round with a striped tiered canopy, rim lights, golden
// poles carrying see-through ghost horses, a friendly ghost face on the centre column and a music box on top.
// ======================================================================================
defineMob('calliope', 0xff7ab8, 0x9fe8f4, 0x9fe8f4, (X) => {
  const pink = X.c, pinkD = shade(pink, 0.78), ghost = X.acc ?? 0x9fe8f4, gold = 0xffc93c, base = 0x6a4a9a, baseD = shade(base, 0.7), white = 0xfff4fa, bulb = 0xfff2a0;
  const g = G(), spin = pivot(0, 0, 0), bob = pivot(0, 0.12, 0); bob.add(spin); g.add(bob);
  const oct = (w, h, c, y, em = 0) => [B(w, h, w * 0.42, c, 0, y, 0, em), rot(B(w, h, w * 0.42, c, 0, y, 0, em), 0, PI / 4, 0), rot(B(w, h, w * 0.42, c, 0, y, 0, em), 0, PI / 2, 0), rot(B(w, h, w * 0.42, c, 0, y, 0, em), 0, 3 * PI / 4, 0)];
  // turning platform
  spin.add(...oct(1.8, 0.16, base, 0.08), ...oct(1.86, 0.05, gold, 0.18), ...oct(1.5, 0.05, baseD, 0.22));
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8; spin.add(rot(E(0.12, 0.08, 0.05, i % 2 ? bulb : ghost, S(a) * 0.86, 0.08, C(a) * 0.86), 0, a, 0)); }
  // canopy: tiered octagons in stripes, scalloped rim with lights
  const cy = 1.62;
  spin.add(...oct(2.0, 0.12, pink, cy), ...oct(1.7, 0.12, white, cy + 0.12), ...oct(1.32, 0.12, pink, cy + 0.24), ...oct(0.9, 0.12, white, cy + 0.36), ...oct(0.46, 0.14, pink, cy + 0.49));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * PI * 2, r = 0.96;
    spin.add(rot(rb(0.4, 0.2, 0.05, i % 2 ? white : pink, S(a) * r, cy - 0.14, C(a) * r, 0.02, 0.85, 1), 0, a, 0), rot(E(0.08, 0.08, 0.08, i % 2 ? bulb : 0xffffff, S(a) * (r + 0.02), cy - 0.27, C(a) * (r + 0.02)), 0, a, 0));
    spin.add(rot(B(0.12, 0.03, 0.6, i % 2 ? pink : white, S(a + PI / 8) * 0.62, cy + 0.065, C(a + PI / 8) * 0.62), 0, a + PI / 8, 0)); // radial stripe on the first tier
  }
  // golden poles and ghost horses riding up and down
  const horses = [], NP = 4;
  for (let i = 0; i < NP; i++) {
    const a = i / NP * PI * 2 + PI / 4, r = 0.72, x = S(a) * r, z = C(a) * r;
    spin.add(B(0.05, cy - 0.22, 0.05, gold, x, 0.22 + (cy - 0.22) / 2, z), B(0.09, 0.06, 0.09, gold, x, cy - 0.05, z), B(0.09, 0.06, 0.09, gold, x, 0.26, z));
    const hp = pivot(x, 0.8, z); hp.rotation.y = a + PI / 2; // horses face along the turning direction
    hp.add(gel(0.6, B(0.2, 0.22, 0.5, ghost, 0, 0, 0), B(0.14, 0.26, 0.14, ghost, 0, 0.18, 0.22), B(0.14, 0.14, 0.26, ghost, 0, 0.3, 0.32), B(0.06, 0.28, 0.06, ghost, -0.06, -0.2, 0.18), B(0.06, 0.28, 0.06, ghost, 0.06, -0.2, 0.18),
      B(0.06, 0.24, 0.06, ghost, -0.06, -0.18, -0.2), B(0.06, 0.24, 0.06, ghost, 0.06, -0.18, -0.2), B(0.06, 0.3, 0.1, ghost, 0, 0.0, -0.3)),
    B(0.16, 0.06, 0.26, i % 2 ? pink : gold, 0, 0.13, 0), B(0.04, 0.2, 0.18, 0xffffff, 0, 0.3, 0.1), E(0.04, 0.04, 0.04, 0x2a3a6a, -0.075, 0.33, 0.38), E(0.04, 0.04, 0.04, 0x2a3a6a, 0.075, 0.33, 0.38));
    spin.add(hp); horses.push(hp);
  }
  // fixed centre column with a friendly ghost face (always looks forward)
  const face = pivot(0, 0, 0);
  face.add(rb(0.46, 1.4, 0.46, white, 0, 0.92, 0, 0.06), rb(0.52, 0.12, 0.52, gold, 0, 0.3, 0, 0.03), rb(0.52, 0.12, 0.52, gold, 0, 1.56, 0, 0.03),
    B(0.04, 1.1, 0.48, ghost, 0, 0.92, 0, 0.4), B(0.48, 1.1, 0.04, ghost, 0, 0.92, 0, 0.4));
  const fz = 0.235;
  face.add(rr(0.14, 0.2, 0.04, 0x2a1a4a, -0.1, 1.12, fz, 0.04), rr(0.14, 0.2, 0.04, 0x2a1a4a, 0.1, 1.12, fz, 0.04), E(0.06, 0.08, 0.03, ghost, -0.09, 1.14, fz + 0.02), E(0.06, 0.08, 0.03, ghost, 0.11, 1.14, fz + 0.02),
    E(0.03, 0.03, 0.03, 0xffffff, -0.12, 1.17, fz + 0.03), E(0.03, 0.03, 0.03, 0xffffff, 0.08, 1.17, fz + 0.03),
    rr(0.2, 0.1, 0.04, 0x2a1a4a, 0, 0.9, fz, 0.04), B(0.06, 0.04, 0.03, 0xff7ab8, 0, 0.87, fz + 0.02), B(0.06, 0.03, 0.03, 0xff9ac8, -0.2, 0.98, fz), B(0.06, 0.03, 0.03, 0xff9ac8, 0.2, 0.98, fz));
  const eyeGlow = pivot(0, 1.13, fz + 0.04, glow(0.42, 0.24, 0.08, ghost, 0, 0, 0, 0.4)); face.add(eyeGlow);
  bob.add(face);
  // the phantom itself: a little sheet ghost peeking out of a golden crest at the front of the canopy (fixed, faces forward)
  const boo = pivot(0, cy + 0.02, 1.0), gw = 0xeafcff, dk = 0x2a1a4a;
  boo.add(rb(0.78, 0.62, 0.06, gold, 0, 0.02, -0.06, 0.03), rb(0.66, 0.5, 0.07, pink, 0, 0.02, -0.03, 0.03), rr(0.5, 0.46, 0.12, gw, 0, 0.06, 0.02, 0.14, 1, 1, 0.25, ghost),
    rr(0.14, 0.12, 0.1, gw, -0.18, -0.18, 0.02, 0.05, 1, 1, 0.25, ghost), rr(0.14, 0.12, 0.1, gw, 0, -0.2, 0.02, 0.05, 1, 1, 0.25, ghost), rr(0.14, 0.12, 0.1, gw, 0.18, -0.18, 0.02, 0.05, 1, 1, 0.25, ghost),
    rr(0.1, 0.15, 0.04, dk, -0.1, 0.12, 0.08, 0.04), rr(0.1, 0.15, 0.04, dk, 0.1, 0.12, 0.08, 0.04), B(0.04, 0.04, 0.03, 0xffffff, -0.12, 0.16, 0.1), B(0.04, 0.04, 0.03, 0xffffff, 0.08, 0.16, 0.1),
    rr(0.08, 0.1, 0.04, dk, 0, -0.03, 0.08, 0.03), B(0.06, 0.03, 0.03, 0xff9ac8, -0.17, 0.03, 0.08), B(0.06, 0.03, 0.03, 0xff9ac8, 0.17, 0.03, 0.08),
    rot(rb(0.1, 0.16, 0.06, gw, -0.3, 0.02, 0.04, 0.03), 0, 0, 0.9), rot(rb(0.1, 0.16, 0.06, gw, 0.3, 0.02, 0.04, 0.03), 0, 0, -0.9)); // little waving arms
  const booGlow = glow(0.62, 0.56, 0.2, ghost, 0, 0.04, 0.02, 0.3); boo.add(booGlow); bob.add(boo);
  // music box on top (the weak spot): lid that pops open and a turning winding key
  const mbox = pivot(0, cy + 0.56, 0, rb(0.36, 0.22, 0.28, 0x8a5adb, 0, 0.11, 0, 0.03), B(0.38, 0.04, 0.3, gold, 0, 0.2, 0), E(0.08, 0.08, 0.03, 0xffffff, 0, 0.11, 0.145));
  const lid = pivot(0, 0.22, -0.14, rb(0.38, 0.06, 0.3, pink, 0, 0.03, 0.15, 0.02)), key = pivot(0.2, 0.11, 0, B(0.08, 0.04, 0.04, gold, 0.04, 0, 0), B(0.04, 0.16, 0.06, gold, 0.09, 0.05, 0), B(0.04, 0.16, 0.06, gold, 0.09, -0.05, 0));
  const dancer = pivot(0, 0.2, 0.02, gel(0.7, B(0.08, 0.14, 0.06, ghost, 0, 0.08, 0), B(0.2, 0.03, 0.04, ghost, 0, 0.14, 0), B(0.07, 0.07, 0.07, 0xffffff, 0, 0.2, 0)));
  mbox.add(lid, key, dancer); bob.add(mbox);
  // ghostly music notes circling the canopy
  const notes = pivot(0, 1.2, 0);
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; notes.add(pivot(S(a) * 1.15, i * 0.18, C(a) * 1.15, E(0.12, 0.09, 0.05, ghost, 0, 0, 0), E(0.03, 0.26, 0.04, ghost, 0.045, 0.14, 0), E(0.1, 0.04, 0.04, ghost, 0.08, 0.26, 0), glow(0.22, 0.34, 0.1, ghost, 0.03, 0.12, 0, 0.18))); }
  bob.add(notes);
  let lastT = 0, ang = 0;
  return { g, h: 2.4, r: 1.0, top: [mbox, 0.24, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), cast = st.cast > 0 ? 1 : 0, ch = st.charge ? 1 : 0, dt = clamp(t - lastT, 0, 0.1); lastT = t;
    const speed = 0.6 + (mv ? 0.5 : 0) + u * 2.5 + v * 5 + cast * 1.5 + ch * 2 + (st.phase | 0) * 0.4; // the music speeds up each phase
    ang += dt * speed; spin.rotation.y = ang;
    bob.position.y = 0.12 + S(t * 2) * 0.04 + u * 0.06 - v * 0.08; bob.rotation.x = (mv ? 0.06 : 0) + S(t * 1.3) * 0.02; bob.rotation.z = S(t * 1.1) * 0.025;
    for (let i = 0; i < NP; i++) horses[i].position.y = 0.82 + S(t * 3 + i * PI / 2 + ang) * 0.18;
    face.rotation.y = -0; face.position.y = S(t * 2.5) * 0.02;
    eyeGlow.visible = cast > 0 || u > 0.2 || S(t * 1.1) > 0.92; eyeGlow.scale.setScalar(1 + cast * 0.4);
    const pk = Math.max(u, cast); boo.position.z = 1.0 + pk * 0.12 + v * 0.1; boo.scale.setScalar(1 + pk * 0.2 + v * 0.15); boo.rotation.z = S(t * 2.2) * 0.08; booGlow.visible = pk > 0.1 || S(t * 1.7) > 0.6;
    lid.rotation.x = -(0.15 + Math.max(cast, u) * 1.4 + S(t * 3) * 0.05); key.rotation.x = ang * 2; dancer.rotation.y = t * 3; dancer.position.y = 0.2 + Math.max(cast, u) * 0.14;
    notes.rotation.y = -t * (0.8 + speed * 0.3); notes.children.forEach((n, i) => { n.position.y = i * 0.18 + S(t * 2.4 + i * 2) * 0.12; n.rotation.y = -notes.rotation.y; });
  } };
}, { s: 1, boss: true });

// ======================================================================================
// Jack-in-the-Boxer: a hopping blue toy box with gold corners, a turning crank and a springy clown with big red gloves.
// Hides in the box (burrow), pops out and punches.
// ======================================================================================
defineMob('jackbox', 0x3a5ad8, 0xffc93c, 0x3a3a8a, (X) => {
  const blue = X.c, blueD = shade(blue, 0.7), blueL = shade(blue, 1.25), gold = X.acc ?? 0xffc93c, spr = 0xc6ced9, sprD = shade(spr, 0.75), red = 0xff4a4a, redD = shade(red, 0.72), face = 0xfff8f0, hair = 0x3ad8a0, pinkC = 0xffa0b8;
  const g = G(), root = pivot(0, 0, 0); g.add(root);
  const bx = pivot(0, 0, 0); root.add(bx);
  const W = 0.92, H = 0.86, y0 = 0.1;
  bx.add(rb(W, H, W, blue, 0, y0 + H / 2, 0, 0.03));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx.add(B(0.1, H + 0.02, 0.1, gold, sx * W / 2, y0 + H / 2, sz * W / 2), rr(0.16, 0.14, 0.16, gold, sx * 0.34, 0.06, sz * 0.34, 0.06)); // corner posts and round feet
  bx.add(B(W + 0.04, 0.06, W + 0.04, gold, 0, y0 + 0.03, 0), B(W + 0.04, 0.06, W + 0.04, gold, 0, y0 + H - 0.03, 0));
  // front: a big star, sides: polka dots
  bx.add(E(0.3, 0.3, 0.04, gold, 0, y0 + H / 2, W / 2 + 0.005), rot(E(0.3, 0.3, 0.04, gold, 0, y0 + H / 2, W / 2 + 0.01), 0, 0, PI / 4), B(0.12, 0.12, 0.04, 0xffffff, 0, y0 + H / 2, W / 2 + 0.02));
  for (const [x, y, c] of [[-0.24, 0.28, red], [0.26, 0.74, hair], [-0.26, 0.76, 0xffffff], [0.24, 0.26, 0xffffff]]) bx.add(B(0.1, 0.1, 0.03, c, x, y + y0 - 0.06, W / 2 + 0.01));
  for (const [y, z, c] of [[0.3, -0.2, red], [0.62, 0.18, 0xffffff], [0.7, -0.26, hair], [0.24, 0.24, 0xffffff]]) bx.add(B(0.03, 0.1, 0.1, c, -W / 2 - 0.01, y + y0, z), B(0.03, 0.1, 0.1, c, W / 2 + 0.01, y + y0 + 0.04, -z));
  for (const [y, z, c] of [[0.3, -0.2, hair], [0.62, 0.18, red], [0.4, 0.2, gold]]) bx.add(B(0.1, 0.1, 0.03, c, z, y + y0, -W / 2 - 0.01));
  const crank = pivot(W / 2 + 0.04, y0 + H * 0.55, 0, B(0.08, 0.06, 0.06, spr, 0.04, 0, 0), B(0.04, 0.24, 0.05, spr, 0.08, 0.1, 0), rr(0.08, 0.08, 0.12, red, 0.08, 0.22, 0.06, 0.03));
  bx.add(crank);
  // lid hinged at the back edge
  const lid = pivot(0, y0 + H, -W / 2, rb(W + 0.04, 0.08, W + 0.04, blue, 0, 0.04, W / 2, 0.02), B(W + 0.06, 0.04, 0.06, gold, 0, 0.04, W + 0.02), E(0.14, 0.05, 0.14, gold, 0, 0.09, W / 2));
  bx.add(lid);
  // spring: stacked coils that stretch
  const spring = pivot(0, y0 + H - 0.1, 0), coils = [];
  for (let i = 0; i < 6; i++) { const c = pivot(0, 0, 0, rot(B(0.3, 0.05, 0.3, i % 2 ? spr : sprD, 0, 0, 0), 0, i % 2 ? 0.4 : -0.4, 0)); coils.push(c); spring.add(c); } // each coil its own pivot so it can move
  bx.add(spring);
  // the clown: ruff collar, round head, red nose, party hat, accordion arms with boxing gloves
  const clown = pivot(0, 0, 0); spring.add(clown);
  clown.add(rr(0.38, 0.24, 0.3, red, 0, 0.12, 0, 0.08), B(0.39, 0.04, 0.31, 0xffffff, 0, 0.1, 0), B(0.39, 0.04, 0.31, 0xffffff, 0, 0.18, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; clown.add(rot(rb(0.2, 0.08, 0.12, i % 2 ? gold : 0xffffff, S(a) * 0.2, 0.28, C(a) * 0.17, 0.02), 0, a, 0)); }
  const head = pivot(0, 0.32, 0.02); clown.add(head);
  head.add(rr(0.48, 0.44, 0.42, face, 0, 0.22, 0, 0.16), rr(0.14, 0.13, 0.12, red, 0, 0.2, 0.22, 0.06, 1, 1, 0.25),
    rr(0.26, 0.09, 0.04, INK, 0, 0.08, 0.205, 0.03), B(0.2, 0.04, 0.03, red, 0, 0.11, 0.215), B(0.06, 0.04, 0.03, 0xffffff, -0.05, 0.065, 0.218), B(0.06, 0.04, 0.03, 0xffffff, 0.05, 0.065, 0.218), // big grin with teeth
    B(0.08, 0.06, 0.03, pinkC, -0.17, 0.14, 0.2), B(0.08, 0.06, 0.03, pinkC, 0.17, 0.14, 0.2));
  eyeW(head, -0.1, 0.3, 0.215, 0.1, 0.12, 0x3a5ad8); eyeW(head, 0.1, 0.3, 0.215, 0.1, 0.12, 0x3a5ad8);
  head.add(rot(B(0.1, 0.03, 0.03, INK, -0.1, 0.39, 0.215), 0, 0, 0.25), rot(B(0.1, 0.03, 0.03, INK, 0.1, 0.39, 0.215), 0, 0, -0.25));
  for (const s of [-1, 1]) head.add(rr(0.16, 0.16, 0.16, hair, s * 0.27, 0.3, -0.04, 0.06), rr(0.12, 0.12, 0.12, hair, s * 0.3, 0.18, 0.02, 0.05), rr(0.12, 0.12, 0.12, shade(hair, 0.8), s * 0.25, 0.4, -0.1, 0.05));
  const hat = pivot(0.04, 0.42, -0.02, rb(0.26, 0.1, 0.26, blue, 0, 0.05, 0, 0.02, 0.8, 0.8), rb(0.2, 0.1, 0.2, gold, 0, 0.14, 0, 0.02, 0.7, 0.7), rb(0.14, 0.1, 0.14, blue, 0, 0.23, 0, 0.02, 0.6, 0.6), rr(0.12, 0.12, 0.12, red, 0, 0.33, 0, 0.05));
  hat.rotation.z = -0.2; head.add(hat);
  const arm = (s) => {
    const sh = pivot(s * 0.2, 0.14, 0.02), ext = pivot(0, 0, 0.2), lnk = pivot(0, 0, 0, B(0.07, 0.07, 1, spr, 0, 0, 0.5), B(0.1, 0.1, 0.1, red, 0, 0, 0.25), B(0.1, 0.1, 0.1, 0xffffff, 0, 0, 0.5), B(0.1, 0.1, 0.1, red, 0, 0, 0.75)); // stretchy spring arm
    sh.add(lnk, ext); sh.userData.lnk = lnk;
    ext.add(rr(0.26, 0.24, 0.28, red, 0, 0, 0.1, 0.1), rr(0.1, 0.12, 0.12, redD, -s * 0.13, 0.06, 0.04, 0.04), B(0.24, 0.08, 0.08, 0xffffff, 0, 0, -0.06), B(0.06, 0.04, 0.03, 0xffffff, s * 0.06, 0.06, 0.245));
    clown.add(sh); return [sh, ext];
  };
  const [al, el] = arm(-1), [ar, er] = arm(1);
  return { g, h: 2.15, r: 0.56, top: [head, 0.44, 0.48], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), bur = st.burrow || 0, ch = st.charge ? 1 : 0, cast = st.cast > 0 ? 1 : 0;
    // box hops when moving; idle the clown bobs on its spring
    const hop = mv ? Math.abs(S(t * 6)) * 0.22 : 0; root.position.y = hop; root.rotation.z = mv ? S(t * 6) * 0.06 : 0;
    bx.scale.set(1 + (mv && hop < 0.03 ? 0.06 : 0), 1 - (mv && hop < 0.03 ? 0.08 : 0), 1 + (mv && hop < 0.03 ? 0.06 : 0));
    const out = clamp(1 - bur * 1.6, 0, 1); // how far the clown is out of the box
    const gap = (0.08 + S(t * 3.2) * 0.012 - u * 0.05 + v * 0.07 + ch * 0.02) * out;
    for (let i = 0; i < coils.length; i++) coils[i].position.set(S(t * 4 + i) * 0.01 * out, i * gap, 0);
    clown.position.y = coils.length * gap - 0.04 + (1 - out) * -0.5; clown.visible = out > 0.05;
    clown.rotation.z = S(t * 2.6) * 0.12 * (1 - u) + (mv ? S(t * 6 + 1) * 0.15 : 0); clown.rotation.x = -u * 0.3 + v * 0.45;
    lid.rotation.x = -lerp(0.1, 1.95, out) + S(t * 5) * 0.03 * out;
    head.rotation.z = S(t * 1.9) * 0.08; head.rotation.x = cast * -0.2;
    // punches: right glove winds back, then springs far forward; left guards
    al.rotation.x = 0.25 + S(t * 3) * 0.1 - u * 0.3; al.rotation.y = 0.2;
    ar.rotation.x = 0.25 + S(t * 3 + 1) * 0.1 + u * 0.2 - v * 0.4; ar.rotation.y = -0.2 - u * 0.6 + v * 0.2;
    el.position.z = 0.2 - u * 0.12 + v * 0.75 + cast * 0.1; er.position.z = 0.2 - u * 0.25 + v * 1.1;
    el.position.y = 0.04; er.position.y = u * 0.08; al.userData.lnk.scale.z = el.position.z; al.userData.lnk.rotation.x = -Math.atan2(el.position.y, el.position.z); ar.userData.lnk.scale.z = Math.hypot(er.position.y, er.position.z); ar.userData.lnk.rotation.x = -Math.atan2(er.position.y, er.position.z);
    crank.rotation.x = t * (2 + u * 6 + ch * 8);
  } };
}, { s: 1, boss: true });

// ======================================================================================
// Kaleidrax, the Thousand-Form Titan (final boss). A mirror-glass crystal titan with four arms, glass-pane wings,
// a spinning kaleidoscope core and a crown of arena banners. Its shard plates, eyes, core ring and wing spars glow in
// its CURRENT element (st.elem if the game passes it, else X.elem) and blend to the new colour when it changes.
// Forms by boss phase (max of X.phase and st.phase): 0 Beast (horns, crystal tail, claws), 1 Machine (shoulder
// cannons, visor, gear halo), 2 Cosmic (floats, star halo, wide wings, comet trail). Each form keeps getting grander.
// ======================================================================================
defineMob('kaleidrax', 0xd8e4f0, 0xff5a5a, 0xffffff, (X) => {
  const glass = X.c, glassD = shade(glass, 0.74), glassL = shade(glass, 1.2), acc = X.acc ?? 0xff5a5a, rim = 0x8a9ab8, rimD = shade(rim, 0.6);
  const QC = [0xff5a5a, 0xffe060, 0x3cb8ff, 0x7dff8a]; // the four kaleidoscope colours
  const ecol = (e) => (e && EGEM[e] ? EGEM[e] : acc);
  // element material: white boxes merged into one mesh whose material colour follows the current element
  const cur = new THREE.Color(ecol(X.elem)), tgt = new THREE.Color(ecol(X.elem));
  const dm = new THREE.MeshLambertMaterial({ vertexColors: true, color: cur.clone(), emissive: cur.clone(), emissiveIntensity: 0.55 });
  const dyn = (...boxes) => { const m = gel(1, ...boxes); m.material = dm; m.renderOrder = 0; m.userData.noShadow = false; return m; };
  const W = 0xffffff;
  const P = KIT.bipC(X, { lh: 0.66, lw: 0.28, tw: 0.8, th: 0.84, td: 0.46, aw: 0.24, al: 0.8, hw: 0.42, hh: 0.42, hd: 0.42, lx: 0.22, leg: glassD, foot: rimD, arm: glass, hz: 0.02, sh: 0.12 });
  const { t: T, head, armL, armR, legL, legR } = P;
  // mirror-glass torso: a broad faceted chest tapering to the waist, softly lit from inside, with white glints
  const lum = 0xcfefff;
  T.add(rb(0.6, 0.3, 0.42, rimD, 0, 0.12, 0, 0.04), rb(0.76, 0.6, 0.52, glass, 0, 0.56, 0, 0.06, 1.38, 1.05, 0.3, lum), rb(1.1, 0.14, 0.58, glassL, 0, 0.9, 0, 0.04, 0.85, 0.9, 0.3, lum),
    rb(0.44, 0.3, 0.12, rimD, 0, 0.44, 0.24, 0.03), rot(E(0.03, 0.3, 0.02, W, -0.36, 0.64, 0.27), 0, 0, 0.5), rot(E(0.03, 0.18, 0.02, W, -0.3, 0.6, 0.27), 0, 0, 0.5), rot(E(0.03, 0.24, 0.02, W, 0.34, 0.5, 0.27), 0, 0, 0.5));
  T.add(dyn(poly([[0, 0], [0.26, 0.04], [0.2, -0.26]], 0.05, W, -0.48, 0.78, 0.25), poly([[0, 0], [-0.2, -0.26], [-0.26, 0.04]], 0.05, W, 0.48, 0.78, 0.25),
    B(0.62, 0.04, 0.46, W, 0, 0.26, 0.02), rot(B(0.1, 0.1, 0.05, W, 0, 0.16, 0.22), 0, 0, PI / 4)));
  // kaleidoscope core: a white heart inside three turning rings (four colours / current element / white)
  const core = pivot(0, 0.44, 0.3), r1 = pivot(0, 0, 0), r2 = pivot(0, 0, 0), r3 = pivot(0, 0, 0);
  core.add(E(0.14, 0.14, 0.14, W, 0, 0, 0), rot(E(0.12, 0.12, 0.12, W, 0, 0, 0), PI / 4, PI / 4, 0), glow(0.36, 0.36, 0.2, W, 0, 0, 0, 0.35), r1, r2, r3);
  const rq = [], r2b = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; rq.push(rot(E(0.05, 0.09, 0.04, QC[i % 4], S(a) * 0.17, C(a) * 0.17, 0.02), 0, 0, -a)); r2b.push(rot(B(0.05, 0.07, 0.04, W, S(a) * 0.24, C(a) * 0.24, 0.0), 0, 0, -a)); r3.add(rot(E(0.03, 0.06, 0.03, W, S(a) * 0.3, C(a) * 0.3, -0.02), 0, 0, -a)); }
  r1.add(...rq); r2.add(dyn(...r2b)); T.add(core);
  // head: crystal helm, glowing element eyes, crown of arena banners
  head.add(rb(0.46, 0.46, 0.46, glass, 0, 0.21, 0, 0.08, 0.9, 0.9, 0.3, lum), rb(0.4, 0.14, 0.06, rimD, 0, 0.24, 0.215, 0.02), rb(0.5, 0.08, 0.5, rim, 0, 0.44, 0, 0.02), rb(0.18, 0.12, 0.08, glassL, 0, 0.08, 0.22, 0.03, 0.7, 1));
  head.add(dyn(B(0.12, 0.07, 0.04, W, -0.1, 0.24, 0.245), B(0.12, 0.07, 0.04, W, 0.1, 0.24, 0.245), rot(B(0.1, 0.18, 0.06, W, 0, 0.56, 0.18), 0, PI / 4, 0), B(0.05, 0.05, 0.05, W, 0, 0.36, 0.24)));
  head.add(E(0.04, 0.04, 0.03, W, -0.08, 0.255, 0.27), E(0.04, 0.04, 0.03, W, 0.12, 0.255, 0.27));
  const crown = pivot(0, 0.46, 0);
  for (let i = 0; i < 6; i++) { // banners: a pole and a little pennant in a kaleidoscope colour
    const a = i / 6 * PI * 2 + PI / 6, x = S(a) * 0.24, z = C(a) * 0.22, c = QC[i % 4];
    crown.add(B(0.03, 0.34, 0.03, GOLD, x, 0.17, z), E(0.05, 0.05, 0.05, W, x, 0.35, z), rot(poly([[0, 0], [0.16, -0.05], [0, -0.12]], 0.02, c, x, 0.32, z, 0.35), 0, a + PI / 2, 0));
  }
  head.add(crown);
  // arms: four of them. main arms with shard pauldrons and crystal fists; a smaller lower pair with blade hands
  const arms = [];
  for (const [ar, s] of [[armL, -1], [armR, 1]]) {
    ar.add(rb(0.38, 0.22, 0.42, glassL, s * 0.04, 0.12, 0, 0.05, 1, 1, 0.3, lum), rb(0.28, 0.32, 0.3, glass, 0, -0.5, 0, 0.04), rb(0.32, 0.26, 0.32, rimD, 0, -0.76, 0.02, 0.05), rot(E(0.02, 0.2, 0.02, W, s * 0.1, -0.5, 0.155), 0, 0, 0.4));
    ar.add(dyn(rot(B(0.14, 0.24, 0.14, W, s * 0.16, 0.3, 0), 0, PI / 4, -s * 0.45), B(0.3, 0.05, 0.32, W, 0, -0.36, 0)));
  }
  const lower = (s) => {
    const a = pivot(s * 0.44, 0.3, 0.02, rb(0.18, 0.5, 0.18, glass, 0, -0.2, 0, 0.04), rb(0.2, 0.12, 0.2, rim, 0, 0.02, 0, 0.03));
    a.add(dyn(rot(B(0.06, 0.4, 0.12, W, 0, -0.62, 0.05), 0.2, 0, 0), B(0.2, 0.05, 0.2, W, 0, -0.42, 0)));
    T.add(a); arms.push(a); return a;
  };
  const lal = lower(-1), lar = lower(1);
  for (const l of [legL, legR]) l.add(rb(0.32, 0.22, 0.34, glassL, 0, -0.22, 0.02, 0.04), dyn(B(0.2, 0.2, 0.05, W, 0, -0.22, 0.2), B(0.34, 0.05, 0.36, W, 0, -0.56, 0.02)));
  // glass-pane wings: a fan of translucent panes between element-coloured crystal spars, a crystal at each spar tip
  const wing = (s) => {
    const w = pivot(s * 0.26, 0.74, -0.3), A = [1.3, 0.85, 0.4, -0.05, -0.5], L = [1.15, 1.35, 1.25, 1.0, 0.7], panes = [], spars = [];
    for (let i = 0; i < 5; i++) {
      const a = A[i], l = L[i];
      spars.push(rot(B(l, 0.05, 0.05, W, s * C(a) * l * 0.5, S(a) * l * 0.5, 0), 0, 0, s * a), rot(B(0.1, 0.1, 0.1, W, s * C(a) * l, S(a) * l, 0), PI / 4, PI / 4, 0));
      if (i < 4) { const p1 = [s * C(a) * l, S(a) * l], p2 = [s * C(A[i + 1]) * L[i + 1], S(A[i + 1]) * L[i + 1]], tri = [[0, 0], p1, p2]; panes.push(poly(s > 0 ? tri : tri.reverse(), 0.02, i % 2 ? 0xcfe8ff : 0xf0f8ff, 0, 0, -0.03)); }
    }
    w.add(dyn(...spars), gel(0.5, ...panes), rb(0.2, 0.2, 0.14, rimD, 0, 0, 0, 0.03));
    T.add(w); return w;
  };
  const wl = wing(-1), wr = wing(1);
  // ---- form parts
  // Beast: great crystal horns, a segmented crystal tail, claws on the main fists
  const horns = pivot(0, 0, 0);
  for (const s of [-1, 1]) horns.add(rot(rb(0.13, 0.44, 0.13, glassL, s * 0.38, 0.4, -0.02, 0.03, 0.75, 0.75, 0.3, lum), 0, 0, -s * 1.05), rot(rb(0.1, 0.36, 0.1, glass, s * 0.6, 0.66, -0.04, 0.02, 0.45, 0.45, 0.3, lum), 0, 0, -s * 0.3));
  horns.add(dyn(rot(B(0.07, 0.16, 0.07, W, -0.66, 0.88, -0.04), 0, 0, 0.15), rot(B(0.07, 0.16, 0.07, W, 0.66, 0.88, -0.04), 0, 0, -0.15), rot(B(0.12, 0.08, 0.05, W, 0, 0.0, 0.24), 0, 0, 0)));
  head.add(horns);
  const tail = pivot(0, 0.1, -0.24), tsegs = [];
  let tp = tail;
  for (let i = 0; i < 4; i++) { const sz = 0.2 - i * 0.035, sgp = pivot(0, 0, i ? -0.24 : 0, rb(sz, sz, 0.28, i % 2 ? glass : glassL, 0, 0, -0.12, 0.03)); if (i === 3) sgp.add(dyn(rot(B(0.04, 0.2, 0.12, W, 0, 0.06, -0.3), -0.6, 0, 0), rot(B(0.04, 0.16, 0.1, W, 0, -0.04, -0.3), 0.7, 0, 0))); tp.add(sgp); tsegs.push(sgp); tp = sgp; }
  T.add(tail);
  const claws = []; for (const ar of [armL, armR]) { const c = pivot(0, -0.9, 0.08, rot(rb(0.05, 0.16, 0.05, glassL, -0.09, 0, 0, 0.01, 0.3, 0.3), 0.3, 0, 0), rot(rb(0.05, 0.16, 0.05, glassL, 0, 0, 0.02, 0.01, 0.3, 0.3), 0.3, 0, 0), rot(rb(0.05, 0.16, 0.05, glassL, 0.09, 0, 0, 0.01, 0.3, 0.3), 0.3, 0, 0)); ar.add(c); claws.push(c); }
  // Machine: shoulder cannons, a visor band and a turning gear halo
  const cannons = [];
  for (const [ar, s] of [[armL, -1], [armR, 1]]) { const c = pivot(s * 0.06, 0.3, 0, rb(0.2, 0.2, 0.46, rimD, 0, 0, 0.06, 0.04), B(0.24, 0.05, 0.1, rim, 0, 0, -0.1), B(0.14, 0.14, 0.06, INK, 0, 0, 0.31)); c.add(dyn(B(0.08, 0.08, 0.04, W, 0, 0, 0.34), B(0.22, 0.04, 0.04, W, 0, 0.1, 0.18))); ar.add(c); cannons.push(c); }
  const visor = pivot(0, 0, 0, rb(0.5, 0.1, 0.1, rimD, 0, 0.3, 0.21, 0.02), B(0.06, 0.24, 0.06, rim, -0.24, 0.5, 0), B(0.06, 0.24, 0.06, rim, 0.24, 0.5, 0)); head.add(visor);
  const gear = pivot(0, 0.72, -0.4);
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; gear.add(rot(B(0.16, 0.1, 0.06, rim, S(a) * 0.52, C(a) * 0.52, 0), 0, 0, -a), rot(B(0.1, 0.2, 0.06, i % 2 ? rimD : GOLD, S(a) * 0.64, C(a) * 0.64, 0), 0, 0, -a)); }
  gear.add(dyn(...[0, 1, 2, 3].map((i) => rot(B(0.04, 0.9, 0.04, W, 0, 0, 0.02), 0, 0, i * PI / 4))));
  T.add(gear);
  const star = pivot(0, 0.72, 0); // cosmic crest: a tall star crystal rising from the crown
  star.add(dyn(rot(B(0.18, 0.64, 0.18, W, 0, 0.32, 0), 0, PI / 4, 0), rot(B(0.1, 0.3, 0.1, W, -0.16, 0.18, 0), 0, PI / 4, 0.5), rot(B(0.1, 0.3, 0.1, W, 0.16, 0.18, 0), 0, PI / 4, -0.5)), glow(0.4, 0.7, 0.4, W, 0, 0.3, 0, 0.2));
  head.add(star);
  // Cosmic: a halo of orbiting star shards, comet trail under the feet, extra wing tips
  const halo = pivot(0, 1.3, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; halo.add(rot(E(0.08, 0.22, 0.08, i % 2 ? W : QC[i / 2 | 0], S(a) * 0.95, (i % 2) * 0.1, C(a) * 0.95), 0.5, a, 0.6)); }
  const halo2 = pivot(0, 0.6, 0), hb = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; hb.push(rot(B(0.12, 0.12, 0.12, W, S(a) * 1.15, 0, C(a) * 1.15), 0.6, a, 0.6)); }
  halo2.add(dyn(...hb));
  const trail = pivot(0, 0.0, 0, glow(0.7, 0.5, 0.7, W, 0, 0.1, 0, 0.18), gel(0.5, rot(B(0.3, 0.3, 0.3, 0xd8f0ff, 0, 0.08, 0), PI / 4, PI / 4, 0), rot(B(0.18, 0.18, 0.18, 0xffffff, 0, -0.18, 0), PI / 4, 0, PI / 4)));
  P.g.add(halo, halo2, trail);
  let lastT = 0, form = -1, flash = 0;
  const setForm = (f) => {
    form = f;
    horns.visible = tail.visible = f === 0; for (const c of claws) c.visible = f === 0;
    for (const c of cannons) c.visible = f === 1; visor.visible = f === 1; gear.visible = f >= 1; star.visible = f >= 2;
    halo.visible = halo2.visible = trail.visible = f >= 2;
    crown.scale.setScalar(1 + f * 0.25);
    const ws = 0.85 + f * 0.2; wl.scale.setScalar(ws); wr.scale.setScalar(ws);
  };
  setForm(Math.min(2, X.phase | 0));
  return { g: P.g, h: 2.75, r: 0.6, top: [head, 0.62, 0.5], anim(t, mv, atk, st) {
    const dt = clamp(t - lastT, 0, 0.1); lastT = t;
    const ph = Math.min(2, Math.max(X.phase | 0, st.phase | 0)); if (ph !== form) { setForm(ph); flash = 1; }
    // element colour: blend toward the current element; flare when it changes
    const want = ecol(st.elem || X.elem); if (tgt.getHex() !== want) { tgt.setHex(want); flash = 1; }
    cur.lerp(tgt, Math.min(1, dt * 5)); dm.color.copy(cur); dm.emissive.copy(cur); flash = Math.max(0, flash - dt * 1.5);
    const u = wind(atk), v = hit(atk), cast = st.cast > 0 ? 1 : 0, ch = st.charge ? 1 : 0, k = Math.max(u, v);
    dm.emissiveIntensity = 0.5 + S(t * 3) * 0.1 + flash * 0.6 + cast * 0.3 + k * 0.2;
    const float = form >= 2;
    const q = KIT.bipMove(P, t, mv && !float, u, v, form === 0 ? 6.5 : 5, form === 0 ? 0.55 : 0.4, form === 1 ? 3 : 0), br = S(t * 1.4);
    if (atk <= 0 && !cast) { armL.rotation.x = -0.15 + br * 0.04 - (mv ? q * 0.4 : 0); armR.rotation.x = -0.15 - br * 0.04 + (mv ? q * 0.4 : 0); }
    if (form === 1 && atk > 0) { armL.rotation.x = -1.5 - u * 0.2 + v * 0.3; armR.rotation.x = -1.5 - u * 0.2 + v * 0.3; } // machine: cannons aim forward
    if (cast) { armL.rotation.x = armR.rotation.x = -2.6; }
    armL.rotation.z = -0.2 - k * 0.3 - cast * 0.3; armR.rotation.z = 0.2 + k * 0.3 + cast * 0.3;
    lal.rotation.x = -0.3 - u * 1.2 + v * 0.6 + S(t * 1.7) * 0.08; lar.rotation.x = -0.3 - u * 1.2 + v * 0.6 - S(t * 1.7) * 0.08; lal.rotation.z = -0.35 - k * 0.3; lar.rotation.z = 0.35 + k * 0.3;
    T.rotation.x = 0.04 - u * 0.2 + v * 0.35 + ch * 0.18 + (form === 0 && mv ? 0.12 : 0); T.rotation.y = -u * 0.3 + v * 0.4;
    head.rotation.x = -0.04 + u * 0.15 - cast * 0.25; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.25;
    if (float) { const lift = 0.36 + S(t * 1.6) * 0.07; P.t.position.y = P.lh + lift; legL.position.y = legR.position.y = P.lh + lift; legL.rotation.x = 0.35 + br * 0.06; legR.rotation.x = 0.1 - br * 0.06; trail.position.y = lift * 0.6; trail.rotation.y = t * 2; }
    else { legL.position.y = legR.position.y = P.lh; }
    const fl = S(t * (form >= 2 ? 1.8 : 2.4)) * 0.12 + k * 0.35 + cast * 0.3 + (form >= 2 ? 0.2 : 0);
    wl.rotation.y = 0.35 + fl; wr.rotation.y = -wl.rotation.y; wl.rotation.z = -fl * 0.4; wr.rotation.z = fl * 0.4;
    r1.rotation.z = t * 1.6 * (1 + k * 3 + cast * 2); r2.rotation.z = -t * 2.2 * (1 + k * 2); r3.rotation.z = t * 0.8; r2.rotation.y = S(t * 0.9) * 0.6; r3.rotation.x = S(t * 0.7) * 0.6;
    core.scale.setScalar(1 + S(t * 4) * 0.06 + cast * 0.35 + flash * 0.3);
    crown.rotation.y = S(t * 0.5) * 0.15;
    if (tail.visible) tsegs.forEach((s, i) => { s.rotation.y = S(t * 2.2 - i * 0.6) * 0.22 + (i === 0 ? u * 0.4 : 0); s.rotation.x = i === 0 ? 0.35 : -0.1 - v * 0.2; });
    if (gear.visible) gear.rotation.z = t * (0.6 + k * 3);
    if (halo.visible) { halo.rotation.y = t * 0.9; halo2.rotation.y = -t * 1.4; halo.position.y = 1.3 + S(t * 1.2) * 0.06 + (float ? 0.36 : 0); }
  } };
}, { s: 1, boss: true });
