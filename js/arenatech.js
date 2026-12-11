// Battle Arena boss models (see docs/ARENA_BESTIARY.md and js/arena.js ROSTER). Registered as extra species with defineMob.
// Robots, aliens and bugs: ampletron, zorbleflux, blipblorp, nullmaw, crumbs, scythara, moonmoth.
import { defineMob, KIT } from './models.js';
const { B, E, G, pivot, rot, glow, gel, wind, hit, S, C, PI, lerp, shade, sg, bugC, scuttle, bipC, bipMove, BONE, INK, GOLD } = KIT;

// flat octagon from four crossed slabs (d wide, h thick); returns the boxes
const disc = (d, h, c, x = 0, y = 0, z = 0, em = 0) => [
  B(d, h, d * 0.414, c, x, y, z, em), B(d * 0.414, h, d, c, x, y, z, em),
  rot(B(d, h, d * 0.414, c, x, y, z, em), 0, PI / 4, 0), rot(B(d * 0.414, h, d, c, x, y, z, em), 0, PI / 4, 0)];
// white eye with a pupil and a glint, facing +z
const goggle = (x, y, z, w, h, pup = INK) => [B(w, h, 0.04, 0xffffff, x, y, z), B(w * 0.5, h * 0.55, 0.04, pup, x, y - h * 0.1, z + 0.012), B(w * 0.2, h * 0.2, 0.03, 0xffffff, x + w * 0.12, y + h * 0.08, z + 0.026, 0.8)];

// ---- Ampletron, the Storm Engine: a giant robot with a thunderstorm in its glass chest ------------------------
defineMob('ampletron', 0x3a4a6a, 0xfff26a, 0x7ae0ff, (X) => {
  const { c, dark, darker, light } = X, zap = X.acc, sil = 0xc6ced9, silD = 0x8a94a4, vis = 0x7ae0ff, cop = 0xd8843a;
  const P = bipC(X, { lh: 0.62, lw: 0.28, tw: 0.92, th: 0.78, td: 0.58, aw: 0.3, al: 0.8, hw: 0.42, hh: 0.34, hd: 0.42, lx: 0.24, leg: dark, foot: darker, sh: 0.14 });
  const { t, head, armL, armR, legL, legR } = P;
  // torso: armour plates, belt, chest window frame, back turbine
  t.add(B(0.98, 0.18, 0.62, sil, 0, 0.7, 0), B(0.7, 0.12, 0.6, darker, 0, 0.04, 0), B(0.74, 0.06, 0.62, zap, 0, 0.13, 0, 0.6),
    B(0.62, 0.06, 0.06, silD, 0, 0.66, 0.3), B(0.62, 0.06, 0.06, silD, 0, 0.18, 0.3), B(0.06, 0.48, 0.06, silD, -0.31, 0.42, 0.3), B(0.06, 0.48, 0.06, silD, 0.31, 0.42, 0.3),
    B(0.56, 0.42, 0.04, 0x1a2234, 0, 0.42, 0.29),
    B(0.6, 0.5, 0.14, darker, 0, 0.42, -0.34), B(0.08, 0.42, 0.06, sil, -0.16, 0.42, -0.42), B(0.08, 0.42, 0.06, sil, 0.16, 0.42, -0.42), E(0.14, 0.3, 0.04, zap, 0, 0.42, -0.42),
    B(0.14, 0.26, 0.14, silD, -0.2, 0.86, -0.3), B(0.14, 0.26, 0.14, silD, 0.2, 0.86, -0.3), B(0.18, 0.06, 0.18, INK, -0.2, 1.0, -0.3), B(0.18, 0.06, 0.18, INK, 0.2, 1.0, -0.3));
  const dome = gel(0.32, B(0.54, 0.42, 0.16, 0xdff8ff, 0, 0.42, 0.37), B(0.42, 0.3, 0.06, 0xdff8ff, 0, 0.42, 0.47));
  const storm = pivot(0, 0.42, 0.33);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; storm.add(rot(E(0.3, 0.07, 0.05, i % 2 ? zap : 0xffffff, C(a) * 0.08, S(a) * 0.08, 0), 0, 0, a + 0.6)); }
  storm.add(E(0.12, 0.12, 0.06, 0xffffff, 0, 0, 0.02), rot(E(0.06, 0.2, 0.04, zap, 0.12, -0.08, 0.03), 0, 0, 0.5));
  const core = glow(0.52, 0.4, 0.2, zap, 0, 0.42, 0.38, 0.28);
  t.add(dome, storm, core);
  // shoulder tesla coils (the power cores)
  const coils = [];
  for (const s of [-1, 1]) {
    const k = pivot(s * 0.38, 0.79, -0.04, B(0.26, 0.08, 0.26, silD, 0, 0, 0), B(0.14, 0.12, 0.14, cop, 0, 0.1, 0), B(0.26, 0.05, 0.26, sil, 0, 0.18, 0), B(0.12, 0.1, 0.12, cop, 0, 0.26, 0), B(0.2, 0.05, 0.2, sil, 0, 0.33, 0), E(0.16, 0.16, 0.16, zap, 0, 0.44, 0));
    const sp = pivot(0, 0.44, 0, rot(E(0.04, 0.24, 0.04, 0xffffff, 0.12, 0.06, 0), 0, 0, -0.7), rot(E(0.04, 0.2, 0.04, zap, -0.1, 0.1, 0.04), 0, 0, 0.8), glow(0.26, 0.26, 0.26, zap, 0, 0, 0, 0.25));
    k.add(sp); k.userData.sp = sp; coils.push(k); t.add(k);
  }
  // head: helmet, wide visor, grille mouth, lightning crest
  head.add(B(0.48, 0.08, 0.46, sil, 0, 0.36, 0), B(0.46, 0.14, 0.06, darker, 0, 0.21, 0.21), E(0.4, 0.1, 0.03, vis, 0, 0.21, 0.245), E(0.1, 0.06, 0.03, 0xffffff, -0.1, 0.22, 0.26), E(0.1, 0.06, 0.03, 0xffffff, 0.1, 0.22, 0.26),
    B(0.24, 0.08, 0.03, INK, 0, 0.07, 0.215), B(0.03, 0.08, 0.035, silD, -0.06, 0.07, 0.218), B(0.03, 0.08, 0.035, silD, 0.06, 0.07, 0.218),
    B(0.08, 0.16, 0.16, silD, -0.24, 0.18, 0), B(0.08, 0.16, 0.16, silD, 0.24, 0.18, 0),
    rot(E(0.07, 0.2, 0.06, zap, 0, 0.48, 0.06), 0, 0, -0.4), rot(E(0.07, 0.18, 0.06, zap, 0.02, 0.62, 0.02), 0, 0, 0.5), rot(E(0.06, 0.16, 0.05, zap, -0.02, 0.76, -0.02), 0, 0, -0.4));
  // arms: shoulder pads, silver bands, big fists with glowing knuckles
  for (const [ar, s] of [[armL, -1], [armR, 1]]) ar.add(B(0.4, 0.22, 0.42, sil, s * 0.03, 0.1, 0), B(0.42, 0.05, 0.44, zap, s * 0.03, -0.02, 0, 0.5), B(0.34, 0.08, 0.34, silD, 0, -0.32, 0),
    B(0.4, 0.34, 0.4, darker, 0, -0.66, 0.02), B(0.42, 0.08, 0.06, zap, 0, -0.62, 0.23, 0.7), B(0.08, 0.2, 0.14, darker, s * -0.2, -0.6, 0.12));
  // legs: knee guards, rocket nozzles on the heels
  const jets = [];
  for (const l of [legL, legR]) {
    const j = pivot(0, -0.5, -0.24, glow(0.2, 0.3, 0.2, 0xffb03c, 0, -0.18, 0, 0.5), E(0.12, 0.18, 0.12, zap, 0, -0.1, 0));
    l.add(B(0.32, 0.18, 0.1, sil, 0, -0.3, 0.16), B(0.36, 0.22, 0.36, sil, 0, -0.46, 0.02), B(0.2, 0.12, 0.12, silD, 0, -0.42, -0.2), B(0.14, 0.04, 0.14, INK, 0, -0.49, -0.2), j);
    jets.push(j);
  }
  return { g: P.g, h: 2.3, r: 0.62, top: [head, 0.4, 0.48], anim(tm, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0;
    bipMove(P, tm, mv, u, v, 5.5, 0.45, cs > 0 ? 3 : ch ? 2 : 0);
    t.rotation.x = ch * 0.22 - u * 0.18 + v * 0.42; t.position.z = v * 0.12; t.rotation.z = mv ? S(tm * 5.5) * 0.04 : 0;
    if (ch) { armL.rotation.x = 0.6; armR.rotation.x = 0.6; armL.rotation.z = -0.35; armR.rotation.z = 0.35; }
    armL.rotation.z -= u * 0.3; armR.rotation.z += u * 0.3;
    storm.rotation.z = -tm * (3 + u * 9 + cs * 9 + ch * 4); storm.scale.setScalar(1 + S(tm * 9) * 0.08 + u * 0.3 + cs * 0.25);
    core.scale.setScalar(1 + S(tm * 7) * 0.05 + u * 0.1 + v * 0.15 + cs * 0.12);
    const fl = S(tm * 31) + S(tm * 47);
    for (let i = 0; i < 2; i++) { const k = coils[i], sp = k.userData.sp; sp.visible = atk > 0 || cs > 0 || ch ? S(tm * 50 + i) > -0.5 : fl > 0.9 - i * 0.4; sp.rotation.y = Math.floor(tm * 8 + i * 3) * 2.2; sp.scale.setScalar(1 + u * 0.4 + cs * 0.4); k.position.y = 0.79 + u * 0.06; }
    for (let i = 0; i < 2; i++) { const j = jets[i]; j.visible = !!(mv || ch); j.scale.set(1, (ch ? 1.6 : 1) + S(tm * 40 + i) * 0.25 + v * 1.4, 1); }
    head.rotation.y = mv || atk > 0 || ch ? 0 : S(tm * 0.7) * 0.35; head.rotation.x = -u * 0.12 + v * 0.1 - cs * 0.2;
  } };
}, { s: 1, boss: true });

// ---- Zorbleflux, the Saucer Squid: a friendly squid pilot in a flying saucer with a tractor beam ---------------
defineMob('zorbleflux', 0xc6ced9, 0x7affc8, 0x2a2a3a, (X) => {
  const { c, dark, darker, light } = X, lt = X.acc, lt2 = 0xff7ae0, sq = 0x7ac858, sqL = 0xa8e080, sqD = 0x4e9a3a;
  const g = G(), b = pivot(0, 1.25, 0), hull = pivot(0, 0, 0);
  hull.add(...disc(2.0, 0.12, c, 0, 0, 0), ...disc(1.5, 0.12, light, 0, 0.1, 0), ...disc(1.7, 0.1, dark, 0, -0.1, 0), ...disc(0.9, 0.1, darker, 0, -0.19, 0),
    ...disc(0.5, 0.04, lt, 0, -0.245, 0, 0.6), B(0.06, 0.06, 0.3, darker, 0, 0.18, -0.7), B(0.2, 0.18, 0.04, darker, 0, 0.26, -0.82));
  const rim = pivot(0, 0, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; rim.add(rot(E(0.22, 0.12, 0.12, i % 2 ? lt2 : lt, S(a) * 1.04, 0, C(a) * 1.04), 0, a, 0)); }
  // the pilot under a glass dome
  const pilot = pivot(0, 0.16, 0, B(0.4, 0.36, 0.34, sq, 0, 0.2, 0), B(0.3, 0.14, 0.28, sq, 0, 0.44, 0), B(0.16, 0.1, 0.16, sqL, 0, 0.54, 0), B(0.42, 0.06, 0.36, sqD, 0, 0.36, -0.01),
    B(0.08, 0.06, 0.06, sqD, -0.1, 0.3, 0.17), B(0.08, 0.06, 0.06, sqD, 0.12, 0.42, 0.13),
    ...goggle(-0.09, 0.2, 0.175, 0.14, 0.16), ...goggle(0.09, 0.2, 0.175, 0.14, 0.16), B(0.12, 0.03, 0.03, 0x2a5a24, 0, 0.07, 0.175), B(0.03, 0.04, 0.03, 0x2a5a24, -0.06, 0.09, 0.175), B(0.03, 0.04, 0.03, 0x2a5a24, 0.06, 0.09, 0.175));
  const wave = pivot(0.2, 0.18, 0.05, B(0.07, 0.24, 0.07, sq, 0, 0.12, 0), B(0.06, 0.06, 0.06, sqL, 0, 0.26, 0));
  pilot.add(wave);
  const dome = pivot(0, 0.16, 0, gel(0.3, ...disc(0.84, 0.34, 0x9fe8f4, 0, 0.22, 0), ...disc(0.6, 0.18, 0x9fe8f4, 0, 0.47, 0), B(0.3, 0.08, 0.3, 0x9fe8f4, 0, 0.6, 0)), B(0.08, 0.06, 0.03, 0xffffff, -0.22, 0.42, 0.33, 0.6));
  // four tentacles hanging from the hatch, three links each
  const tent = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * PI * 2 + PI / 4, l3 = pivot(0, -0.24, 0, B(0.08, 0.24, 0.08, sq, 0, -0.12, 0), E(0.1, 0.08, 0.1, lt, 0, -0.26, 0)), l2 = pivot(0, -0.26, 0, B(0.11, 0.26, 0.11, sq, 0, -0.13, 0), B(0.04, 0.04, 0.03, sqL, 0, -0.08, 0.06), l3);
    const l1 = pivot(S(a) * 0.24, -0.2, C(a) * 0.24, B(0.15, 0.28, 0.15, sq, 0, -0.13, 0), B(0.05, 0.05, 0.03, sqL, 0, -0.1, 0.08), l2);
    l1.userData.a = a; l1.userData.k = [l2, l3]; tent.push(l1); b.add(l1);
  }
  const beam = pivot(0, -0.26, 0, glow(0.46, 0.3, 0.46, lt, 0, -0.15, 0, 0.3), glow(0.62, 0.4, 0.62, lt, 0, -0.5, 0, 0.22), glow(0.8, 0.4, 0.8, lt, 0, -0.9, 0, 0.16));
  b.add(hull, rim, pilot, dome, beam); g.add(b);
  return { g, h: 2.0, r: 0.9, fly: 'float', top: [b, 0.82, 0.3], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0, p = S(t * 2.4);
    b.position.y = 1.25 + S(t * 1.7) * 0.08 + u * 0.12 - v * 0.1; b.rotation.x = (mv ? 0.12 : 0) + ch * 0.12 - u * 0.2 + v * 0.3; b.rotation.z = S(t * 1.3) * 0.06;
    rim.rotation.y = t * (1.5 + u * 6 + ch * 5 + cs * 5);
    pilot.position.y = 0.16 + Math.abs(S(t * 3)) * 0.03; pilot.rotation.y = atk > 0 || mv ? 0 : S(t * 0.8) * 0.4; pilot.rotation.z = S(t * 1.6) * 0.06;
    wave.rotation.z = -0.4 - (atk > 0 ? 0.2 : S(t * 7) * 0.5); wave.rotation.x = -u * 0.8;
    for (let i = 0; i < 4; i++) {
      const tl = tent[i], a = tl.userData.a, [l2, l3] = tl.userData.k, sw = 0.15 + p * 0.1 + u * 0.5 - v * 0.2, ph = t * 3 + i * 1.6;
      tl.rotation.x = -C(a) * sw + (mv || ch ? 0.45 : 0) - v * 0.8 * (C(a) > 0 ? 1 : 0.3); tl.rotation.z = S(a) * sw;
      l2.rotation.x = S(ph) * 0.3 + u * 0.4; l2.rotation.z = C(ph) * 0.2; l3.rotation.x = S(ph - 0.8) * 0.4 + u * 0.5; l3.rotation.z = C(ph - 0.8) * 0.3;
    }
    const bk = Math.max(u, v, cs);
    beam.visible = bk > 0.05; beam.scale.set(0.6 + bk * 0.6 + S(t * 20) * 0.05, 0.4 + bk * 1.0, 0.6 + bk * 0.6);
  } };
}, { s: 1, boss: true, fly: 'float' });

// ---- Blipblorp, the Brain in a Jar: a smug brain with a monocle, riding a six-legged robot ---------------------
defineMob('blipblorp', 0x9fe8f4, 0xff8ad0, 0xffffff, (X) => {
  const jar = X.c, br = X.acc, brD = shade(br, 0.72), brL = shade(br, 1.25), mt = 0x6a6a74, mtD = 0x4a4a54, mtL = 0x9aa0ac, ant = 0xfff26a;
  const P = bugC(X, 3, { bx: 0.32, by: 0.44, z0: 0.26, dz: 0.26, span: 0.5, th: 0.1, leg: mt, leg2: mtD, fan: 0.7 }), b = P.b;
  // robot base
  b.add(B(0.84, 0.28, 0.84, mt, 0, 0.5, 0), B(0.92, 0.08, 0.92, mtD, 0, 0.38, 0), B(0.88, 0.06, 0.88, mtL, 0, 0.66, 0), B(0.4, 0.12, 0.03, INK, 0, 0.5, 0.425),
    B(0.03, 0.12, 0.035, mtL, -0.1, 0.5, 0.43), B(0.03, 0.12, 0.035, mtL, 0, 0.5, 0.43), B(0.03, 0.12, 0.035, mtL, 0.1, 0.5, 0.43),
    E(0.06, 0.06, 0.03, 0xff5a5a, -0.3, 0.52, 0.425), E(0.06, 0.06, 0.03, 0x7aff7a, 0.3, 0.52, 0.425), E(0.06, 0.06, 0.03, ant, 0.3, 0.52, -0.425), B(0.3, 0.16, 0.08, mtD, 0, 0.5, -0.46),
    // jar collar and lid
    B(0.86, 0.1, 0.86, mtD, 0, 0.74, 0), B(0.86, 0.1, 0.86, mt, 0, 1.6, 0), B(0.6, 0.08, 0.6, mtL, 0, 1.69, 0), B(0.06, 0.04, 0.88, ant, 0, 1.6, 0, 0.4), B(0.88, 0.04, 0.06, ant, 0, 1.6, 0, 0.4));
  b.add(gel(0.28, B(0.78, 0.8, 0.78, jar, 0, 1.18, 0), B(0.7, 0.04, 0.7, 0xffffff, 0, 1.18, 0)), B(0.05, 0.5, 0.03, 0xffffff, -0.34, 1.2, 0.4, 0.5), B(0.05, 0.16, 0.03, 0xffffff, -0.26, 1.4, 0.4, 0.5),
    B(0.5, 0.1, 0.5, 0x7ab8c8, 0, 0.84, 0));
  const ant1 = pivot(0.18, 1.73, -0.1, B(0.04, 0.3, 0.04, mtL, 0, 0.15, 0), rot(B(0.04, 0.16, 0.04, mtL, 0.04, 0.34, 0), 0, 0, -0.4), E(0.12, 0.12, 0.12, ant, 0.08, 0.44, 0));
  const blink = glow(0.24, 0.24, 0.24, ant, 0.08, 0.44, 0, 0.45);
  ant1.add(blink); b.add(ant1);
  // the brain: two lumpy halves with folds, a stem, and a rude little face
  const brain = pivot(0, 1.16, 0.02, B(0.3, 0.4, 0.54, br, -0.155, 0.02, 0), B(0.3, 0.4, 0.54, br, 0.155, 0.02, 0), B(0.56, 0.3, 0.44, br, 0, 0.08, 0), B(0.03, 0.36, 0.5, brD, 0, 0.14, 0),
    B(0.2, 0.05, 0.04, brD, -0.16, 0.2, 0.18), B(0.14, 0.05, 0.04, brD, 0.18, 0.12, -0.12), B(0.04, 0.05, 0.2, brD, -0.2, 0.23, -0.12), B(0.04, 0.05, 0.2, brD, 0.16, 0.23, 0.06), B(0.2, 0.05, 0.04, brD, 0.12, 0.23, -0.2),
    B(0.04, 0.16, 0.04, brD, -0.31, 0.04, 0.1), B(0.04, 0.12, 0.04, brD, 0.31, 0.02, -0.1), B(0.14, 0.1, 0.14, brL, 0.12, 0.27, -0.02), B(0.12, 0.1, 0.12, brL, -0.14, 0.27, 0.08),
    B(0.12, 0.2, 0.12, brD, 0, -0.24, -0.04),
    ...goggle(-0.12, 0.02, 0.28, 0.13, 0.13), ...goggle(0.12, 0.02, 0.28, 0.15, 0.15),
    rot(B(0.16, 0.04, 0.04, 0x8a2a5a, -0.12, 0.13, 0.29), 0, 0, -0.35), rot(B(0.16, 0.04, 0.04, 0x8a2a5a, 0.13, 0.14, 0.29), 0, 0, 0.25),
    B(0.2, 0.025, 0.03, GOLD, 0.12, 0.105, 0.3), B(0.2, 0.025, 0.03, GOLD, 0.12, -0.065, 0.3), B(0.025, 0.17, 0.03, GOLD, 0.03, 0.02, 0.3), B(0.025, 0.17, 0.03, GOLD, 0.215, 0.02, 0.3),
    B(0.02, 0.22, 0.02, GOLD, 0.22, -0.15, 0.29), B(0.14, 0.035, 0.03, 0x8a2a5a, -0.02, -0.13, 0.285), B(0.04, 0.05, 0.03, 0x8a2a5a, 0.07, -0.11, 0.285));
  const halo = glow(0.68, 0.52, 0.62, br, 0, 0.06, 0, 0.22);
  brain.add(halo);
  const bub = pivot(0, 0.9, 0, E(0.05, 0.05, 0.05, 0xffffff, -0.24, 0, 0.18), E(0.04, 0.04, 0.04, 0xffffff, 0.26, 0.2, -0.16), E(0.06, 0.06, 0.06, 0xffffff, 0.2, 0.42, 0.22), E(0.04, 0.04, 0.04, 0xffffff, -0.22, 0.56, -0.2));
  const wave = pivot(0, 1.72, 0);
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; wave.add(rot(E(0.2, 0.05, 0.06, i % 2 ? br : 0xffffff, S(a) * 0.5, 0, C(a) * 0.5), 0, a + PI / 2, 0)); }
  b.add(brain, bub, wave);
  return { g: P.g, h: 2.0, r: 0.6, top: [b, 1.73, 0.6], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0;
    scuttle(P.sets, t, mv, 10, 0.32);
    b.position.y = mv ? Math.abs(S(t * 10)) * 0.03 : S(t * 2) * 0.01; b.rotation.x = ch * 0.06 - u * 0.12 + v * 0.18; b.rotation.z = mv ? S(t * 5) * 0.03 : 0; b.position.z = v * 0.15;
    const pl = 1 + S(t * 3.2) * 0.04 + u * 0.14 - v * 0.06 + cs * 0.08;
    brain.scale.set(pl, pl, pl); brain.rotation.y = atk > 0 || mv ? 0 : S(t * 0.7) * 0.35; brain.rotation.z = S(t * 1.1) * 0.05; brain.position.y = 1.16 + S(t * 1.6) * 0.03 + u * 0.04;
    halo.visible = u > 0 || v > 0 || cs > 0; halo.scale.setScalar(1 + u * 0.08 + cs * 0.1 + S(t * 25) * 0.03);
    bub.position.y = 0.9 + (t * 0.35) % 0.3; ant1.rotation.z = S(t * 4) * 0.15 + u * 0.3; blink.visible = (t * 2) % 1 > 0.5 || atk > 0 || cs > 0;
    const wk = Math.max(v, cs > 0 ? (t * 1.5) % 1 : 0); wave.visible = wk > 0; wave.scale.set(0.6 + wk * 1.6, 1, 0.6 + wk * 1.6); wave.position.y = 1.72 + wk * 0.2; wave.rotation.y = t * 2;
  } };
}, { s: 1, boss: true });

// ---- Nullmaw, the Hungry Black Hole: a grinning dark core with starlight teeth and a spinning accretion disc ----
defineMob('nullmaw', 0x14101c, 0xff8a2c, 0xff8a2c, (X) => {
  const { c, dark, light } = X, hot = X.acc, pur = 0xb44cff, g = G(), b = pivot(0, 1.25, 0);
  const core = pivot(0, 0, 0, B(0.92, 0.92, 0.92, c, 0, 0, 0), B(1.1, 0.62, 0.7, c, 0, 0, 0), B(0.7, 1.1, 0.7, c, 0, 0, 0), B(0.84, 0.72, 1.04, c, 0, -0.02, 0), B(0.6, 0.6, 1.0, c, 0, 0.1, -0.04),
    B(0.3, 0.3, 0.06, 0x2a1e3a, -0.3, 0.42, 0.5), B(0.2, 0.2, 0.06, 0x2a1e3a, 0.36, -0.4, 0.5));
  // eyes: hungry glowing slits with a starry glint
  core.add(rot(E(0.24, 0.16, 0.04, hot, -0.22, 0.25, 0.53), 0, 0, -0.25), rot(E(0.24, 0.16, 0.04, hot, 0.22, 0.25, 0.53), 0, 0, 0.25), B(0.1, 0.1, 0.04, INK, -0.2, 0.24, 0.55), B(0.1, 0.1, 0.04, INK, 0.2, 0.24, 0.55),
    E(0.04, 0.04, 0.03, 0xffffff, -0.17, 0.27, 0.57), E(0.04, 0.04, 0.03, 0xffffff, 0.23, 0.27, 0.57));
  // the mouth: a starfield inside, star teeth above, a jaw that drops open
  const mouth = pivot(0, -0.1, 0.5, E(0.72, 0.24, 0.03, 0x3a0a5a, 0, -0.06, 0), E(0.04, 0.04, 0.03, 0xffffff, -0.2, -0.04, 0.01), E(0.03, 0.03, 0.03, 0xffffff, 0.12, -0.12, 0.01), E(0.04, 0.04, 0.03, 0xfff6a0, 0.26, 0.0, 0.01));
  for (let i = 0; i < 6; i++) { const x = -0.3 + i * 0.12; mouth.add(rot(E(0.07, 0.07, 0.04, i % 2 ? 0xffffff : 0xfff6a0, x, 0.02, 0.03), 0, 0, PI / 4)); }
  const jaw = pivot(0, -0.1, 0.5, B(0.82, 0.1, 0.06, c, 0, -0.22, 0.01));
  for (let i = 0; i < 5; i++) { const x = -0.24 + i * 0.12; jaw.add(rot(E(0.07, 0.07, 0.04, i % 2 ? 0xfff6a0 : 0xffffff, x, -0.14, 0.03), 0, 0, PI / 4)); }
  core.add(mouth, jaw);
  // accretion disc: hot outer ring, violet inner ring
  const disk = pivot(0, -0.05, 0), ringO = pivot(0, 0, 0), ringI = pivot(0, 0, 0), cols = [hot, 0xffd060, 0xffffff, pur];
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; ringO.add(rot(E(0.36, 0.06, 0.16, cols[i % 4], S(a) * 1.1, 0, C(a) * 1.1), 0, a + PI / 2, 0)); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; ringI.add(rot(E(0.26, 0.05, 0.1, i % 2 ? pur : hot, S(a) * 0.82, 0, C(a) * 0.82), 0, a + PI / 2, 0)); }
  disk.add(ringO, ringI); disk.rotation.x = 0.42; disk.rotation.z = 0.12;
  // things it is slurping in: two rocks and a little star
  const junk = pivot(0, 0.1, 0, B(0.16, 0.14, 0.16, 0x7a7a84, 1.3, 0.3, 0), rot(E(0.18, 0.05, 0.05, 0xfff6a0, -1.2, -0.2, 0.4), 0, 0, 0.4), rot(E(0.05, 0.18, 0.05, 0xfff6a0, -1.2, -0.2, 0.4), 0, 0, 0.4),
    B(0.12, 0.1, 0.12, 0x5a5a64, 0.3, 0.45, -1.2));
  const aura = glow(1.1, 1.1, 1.1, pur, 0, 0, 0, 0.12);
  b.add(core, disk, junk, aura); g.add(b);
  return { g, h: 2.05, r: 0.75, fly: 'float', top: [b, 0.6, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0, q = S(t * 2.6);
    b.position.y = 1.25 + S(t * 1.5) * 0.1; b.position.z = v * 0.3 - u * 0.1; b.rotation.x = (mv ? 0.1 : 0) + ch * 0.2 - u * 0.15 + v * 0.2;
    core.scale.setScalar(0.88 * (1 + q * 0.03 + u * 0.08 - v * 0.05)); core.rotation.z = S(t * 0.9) * 0.06;
    const gape = Math.max(u, cs * 0.7, 0.15 + S(t * 1.3) * 0.1) * (1 - v);
    jaw.position.y = -0.1 - gape * 0.26; mouth.scale.set(1 + gape * 0.1, 1 + gape * 1.6, 1);
    ringO.rotation.y = t * (1.2 + u * 5 + cs * 4 + ch * 3); ringI.rotation.y = -t * (2 + u * 6 + cs * 5); disk.rotation.z = 0.12 + S(t * 0.7) * 0.08;
    junk.rotation.y = t * 1.4; const jk = 1 - ((t * 0.12) % 1) * 0.6 - u * 0.3; junk.scale.set(jk, 1, jk);
    aura.scale.setScalar(1 + q * 0.03 + u * 0.08 + cs * 0.1 + v * 0.06);
  } };
}, { s: 1, boss: true, fly: 'float' });

// ---- Colonel Crumbs, the Army Ant General: officer's cap, walrus moustache, medal, baton and a giant crumb ----
defineMob('crumbs', 0x8a2a1a, 0xffc93c, 0xffffff, (X) => {
  const { c, dark, darker, light } = X, gold = X.acc, legC = 0x3a1a10, hat = 0x2a3a6a, hatD = 0x1c2848, mus = 0xe8dcc8, cookie = 0xd8a050, choc = 0x4a2a18;
  const P = bugC(X, 2, { bx: 0.2, by: 0.4, z0: 0.06, dz: 0.42, span: 0.52, th: 0.09, leg: legC, leg2: 0x24100a, fan: 0.5 }), b = P.b;
  // gaster (big striped bottom), waist nodes
  const gaster = pivot(0, 0.52, -0.42, B(0.56, 0.5, 0.66, c, 0, 0.04, -0.22), B(0.46, 0.4, 0.82, c, 0, 0.04, -0.24), B(0.58, 0.06, 0.6, dark, 0, 0.18, -0.24), B(0.58, 0.06, 0.6, dark, 0, -0.04, -0.24), B(0.3, 0.14, 0.3, light, -0.08, 0.28, -0.26), B(0.12, 0.12, 0.1, darker, 0, -0.02, -0.66));
  b.add(gaster, B(0.18, 0.18, 0.2, dark, 0, 0.56, -0.2), B(0.14, 0.14, 0.14, dark, 0, 0.6, -0.06));
  // upright thorax with uniform touches
  const tx = pivot(0, 0.52, 0.04, B(0.36, 0.56, 0.32, c, 0, 0.26, 0), B(0.3, 0.2, 0.3, dark, 0, 0.02, 0), B(0.37, 0.05, 0.33, gold, 0, 0.12, 0, 0.2),
    B(0.06, 0.12, 0.03, 0xc83a3a, -0.08, 0.4, 0.165), B(0.06, 0.12, 0.03, 0x3a5aa8, -0.02, 0.4, 0.165), B(0.1, 0.1, 0.03, gold, -0.05, 0.3, 0.17, 0.4), B(0.04, 0.04, 0.03, 0xffffff, -0.05, 0.3, 0.185, 0.6),
    B(0.06, 0.06, 0.03, gold, 0.1, 0.34, 0.165, 0.3), B(0.06, 0.06, 0.03, gold, 0.1, 0.22, 0.165, 0.3));
  tx.rotation.x = -0.15; b.add(tx);
  // epaulettes
  for (const s of [-1, 1]) tx.add(B(0.18, 0.06, 0.22, gold, s * 0.22, 0.54, 0, 0.2), B(0.04, 0.08, 0.2, gold, s * 0.3, 0.48, 0, 0.2));
  // arms (front legs): right carries a baton, left a giant cookie crumb
  const arm = (s) => pivot(s * 0.22, 0.48, 0.02, B(0.1, 0.32, 0.1, legC, 0, -0.14, 0), B(0.08, 0.28, 0.08, legC, 0, -0.4, 0.06), B(0.12, 0.08, 0.12, 0x24100a, 0, -0.56, 0.08));
  const armL = arm(-1), armR = arm(1);
  armR.add(sg(0, -0.56, 0.1, 1.2, 0, 0, B(0.05, 0.56, 0.05, 0x5a3a24, 0, 0.1, 0), B(0.07, 0.08, 0.07, gold, 0, 0.4, 0, 0.3), B(0.07, 0.06, 0.07, gold, 0, -0.18, 0, 0.3)));
  armL.add(sg(0, -0.6, 0.14, 0.3, 0.2, 0, B(0.3, 0.26, 0.2, cookie, 0, 0, 0), B(0.2, 0.2, 0.26, cookie, 0.04, 0.02, 0), B(0.06, 0.06, 0.04, choc, -0.06, 0.05, 0.11), B(0.06, 0.06, 0.04, choc, 0.08, -0.05, 0.11), B(0.05, 0.05, 0.04, choc, 0.04, 0.1, 0.12)));
  tx.add(armL, armR);
  // head: big, with mandibles, eyes, eyebrows, moustache, peaked cap and antennae
  const head = pivot(0, 0.58, 0.06, B(0.5, 0.4, 0.44, c, 0, 0.2, 0.02), B(0.42, 0.3, 0.06, light, 0, 0.18, 0.24), B(0.3, 0.1, 0.3, c, 0, -0.02, 0.06),
    ...goggle(-0.12, 0.26, 0.275, 0.12, 0.13), ...goggle(0.12, 0.26, 0.275, 0.12, 0.13),
    rot(B(0.16, 0.05, 0.04, 0xf0f0f0, -0.12, 0.36, 0.28), 0, 0, -0.3), rot(B(0.16, 0.05, 0.04, 0xf0f0f0, 0.12, 0.36, 0.28), 0, 0, 0.3),
    B(0.08, 0.06, 0.05, darker, 0, 0.16, 0.29), rot(B(0.22, 0.08, 0.06, mus, -0.11, 0.09, 0.3), 0, 0, 0.25), rot(B(0.22, 0.08, 0.06, mus, 0.11, 0.09, 0.3), 0, 0, -0.25),
    rot(B(0.08, 0.1, 0.06, mus, -0.24, 0.1, 0.29), 0, 0, -0.6), rot(B(0.08, 0.1, 0.06, mus, 0.24, 0.1, 0.29), 0, 0, 0.6),
    // officer's cap
    B(0.5, 0.14, 0.48, hat, 0, 0.46, 0), B(0.58, 0.1, 0.56, hat, 0, 0.56, -0.01), B(0.52, 0.05, 0.5, gold, 0, 0.41, 0, 0.2), B(0.46, 0.04, 0.2, hatD, 0, 0.38, 0.3), B(0.3, 0.03, 0.04, gold, 0, 0.42, 0.39, 0.3),
    rot(E(0.12, 0.12, 0.03, gold, 0, 0.53, 0.29), 0, 0, PI / 4), E(0.05, 0.05, 0.03, 0xffffff, 0, 0.53, 0.3));
  const antL = pivot(-0.2, 0.42, 0.1, B(0.04, 0.24, 0.04, legC, 0, 0.12, 0), rot(B(0.04, 0.24, 0.04, legC, -0.08, 0.3, 0.06), 0.4, 0, 0.6), B(0.07, 0.07, 0.07, darker, -0.16, 0.38, 0.12));
  const antR = pivot(0.2, 0.42, 0.1, B(0.04, 0.24, 0.04, legC, 0, 0.12, 0), rot(B(0.04, 0.24, 0.04, legC, 0.08, 0.3, 0.06), 0.4, 0, -0.6), B(0.07, 0.07, 0.07, darker, 0.16, 0.38, 0.12));
  antL.rotation.z = 0.5; antR.rotation.z = -0.5;
  const mand = (s) => pivot(s * 0.12, 0.02, 0.2, rot(B(0.08, 0.06, 0.2, darker, 0, 0, 0.08), 0, -s * 0.5, 0), rot(B(0.07, 0.05, 0.12, darker, -s * 0.06, 0, 0.18), 0, s * 0.6, 0));
  const mL = mand(-1), mR = mand(1);
  head.add(antL, antR, mL, mR); tx.add(head);
  return { g: P.g, h: 1.75, r: 0.56, top: [head, 0.62, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0, q = S(t * 10);
    scuttle(P.sets, t, mv, 10, 0.35);
    b.position.y = mv ? Math.abs(q) * 0.03 : 0; b.position.z = -u * 0.1 + v * 0.2;
    tx.rotation.x = -0.15 + ch * 0.4 - u * 0.25 + v * 0.45 - cs * 0.1; tx.rotation.z = mv ? q * 0.05 : S(t * 1.2) * 0.02;
    gaster.rotation.x = mv ? q * 0.06 : S(t * 1.5) * 0.04; gaster.rotation.y = mv ? S(t * 5) * 0.1 : 0;
    // baton: marching swing, raised on wind-up, chopped down on the strike, pointed forward on charge, held high to rally
    armR.rotation.x = (mv ? q * 0.35 : -0.1) - u * 2.4 + v * 1.4; armR.rotation.z = 0.1 + u * 0.2;
    if (ch) armR.rotation.x = -1.5;
    if (cs > 0) { armR.rotation.x = -2.7 - S(t * 8) * 0.15; armR.rotation.z = 0.25; }
    armL.rotation.x = (mv ? -q * 0.35 : -0.25 + S(t * 1.5) * 0.06) - u * 0.4; armL.rotation.z = -0.1;
    head.rotation.x = -u * 0.2 + v * 0.25 - cs * 0.25; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.3; head.rotation.z = mv ? -q * 0.04 : 0;
    const bite = Math.max(u, cs) * 0.5 - v * 0.3; mL.rotation.y = -bite; mR.rotation.y = bite;
    antL.rotation.x = S(t * 3.1) * 0.2 - u * 0.3; antR.rotation.x = S(t * 3.4 + 1) * 0.2 - u * 0.3;
  } };
}, { s: 1, boss: true });

// ---- Scythara, the Orchid Mantis: a flower that stands up, with petal legs and folding blade arms -------------
defineMob('scythara', 0xffb0d8, 0xffffff, 0x9aff5a, (X) => {
  const { c, dark, darker, light } = X, wht = X.acc, eye = 0x9aff5a, bl = 0xff7ab8, blD = 0xd8508a, legC = shade(c, 0.85), g = G(), b = pivot(0, 0, 0);
  // four petal-lobed walking legs
  const legs = [];
  for (const [sx, z] of [[-1, 0.06], [1, 0.06], [-1, -0.26], [1, -0.26]]) {
    const lg = pivot(sx * 0.1, 0.6, z, rot(B(0.42, 0.06, 0.06, legC, sx * 0.19, 0.08, 0), 0, 0, sx * 0.4), rot(B(0.34, 0.03, 0.2, z > 0 ? c : wht, sx * 0.2, 0.12, 0), 0, 0, sx * 0.4),
      rot(B(0.16, 0.035, 0.12, z > 0 ? wht : c, sx * 0.3, 0.17, 0), 0, 0, sx * 0.4), B(0.05, 0.76, 0.05, legC, sx * 0.39, -0.22, 0), B(0.08, 0.05, 0.12, dark, sx * 0.39, -0.575, 0.03));
    lg.userData.z = z; legs.push(lg); b.add(lg);
  }
  // abdomen curled up behind, flattened like petals
  const ab = pivot(0, 0.64, -0.1, B(0.28, 0.2, 0.54, c, 0, 0, -0.26), B(0.7, 0.04, 0.48, wht, 0, 0.11, -0.28), B(0.54, 0.04, 0.34, c, 0, 0.14, -0.54), B(0.34, 0.04, 0.22, light, 0, 0.16, -0.72), rot(B(0.26, 0.03, 0.3, light, -0.32, 0.1, -0.3), 0, 0, 0.4), rot(B(0.26, 0.03, 0.3, light, 0.32, 0.1, -0.3), 0, 0, -0.4),
    B(0.04, 0.03, 0.4, shade(c, 0.9), 0, 0.125, -0.3), B(0.16, 0.12, 0.16, dark, 0, -0.02, -0.52));
  ab.rotation.x = 0.45;
  // upright body
  const tx = pivot(0, 0.64, 0.06, B(0.22, 0.22, 0.24, c, 0, 0.06, 0), B(0.15, 0.62, 0.15, c, 0, 0.42, 0), B(0.34, 0.04, 0.2, wht, 0, 0.18, -0.02), B(0.08, 0.5, 0.03, light, 0, 0.42, 0.07),
    rot(B(0.3, 0.03, 0.18, wht, -0.12, 0.66, -0.06), 0.2, 0, 0.5), rot(B(0.3, 0.03, 0.18, wht, 0.12, 0.66, -0.06), 0.2, 0, -0.5));
  tx.rotation.x = 0.22;
  // head: wide triangle, big green eyes, cone tip, long antennae
  const head = pivot(0, 0.76, 0.02, B(0.4, 0.14, 0.18, c, 0, 0.04, 0), B(0.24, 0.12, 0.16, c, 0, -0.08, 0.01), B(0.1, 0.1, 0.12, light, 0, -0.18, 0.03), B(0.06, 0.03, 0.03, blD, 0, -0.2, 0.09),
    E(0.14, 0.18, 0.16, eye, -0.22, 0.08, 0), E(0.14, 0.18, 0.16, eye, 0.22, 0.08, 0), B(0.05, 0.07, 0.03, INK, -0.22, 0.07, 0.09), B(0.05, 0.07, 0.03, INK, 0.22, 0.07, 0.09),
    E(0.03, 0.03, 0.03, 0xffffff, -0.2, 0.11, 0.1), E(0.03, 0.03, 0.03, 0xffffff, 0.24, 0.11, 0.1), rot(B(0.08, 0.16, 0.08, wht, 0, 0.17, -0.02), -0.2, 0, 0));
  const antL = pivot(-0.06, 0.12, 0.04, rot(B(0.025, 0.5, 0.025, blD, -0.08, 0.24, 0.06), 0.25, 0, 0.3)), antR = pivot(0.06, 0.12, 0.04, rot(B(0.025, 0.5, 0.025, blD, 0.08, 0.24, 0.06), 0.25, 0, -0.3));
  head.add(antL, antR); tx.add(head);
  // raptorial arms: upper part hangs from the shoulder, the blade folds back up against it
  const arms = [];
  for (const s of [-1, 1]) {
    const lo = pivot(0, -0.42, 0, B(0.07, 0.46, 0.09, bl, 0, 0.22, 0.02), B(0.04, 0.42, 0.04, 0xffffff, 0, 0.22, 0.07, 0.3), B(0.05, 0.06, 0.05, wht, 0, 0.5, 0.06), B(0.04, 0.05, 0.08, wht, 0, 0.32, 0.1), B(0.04, 0.05, 0.08, wht, 0, 0.14, 0.1));
    const up = pivot(s * 0.11, 0.5, 0.06, B(0.1, 0.46, 0.12, bl, 0, -0.2, 0), rot(B(0.03, 0.3, 0.18, wht, s * 0.06, -0.2, -0.02), 0, 0, 0), B(0.05, 0.06, 0.06, wht, 0, -0.1, 0.08), B(0.05, 0.06, 0.06, wht, 0, -0.26, 0.08), lo);
    up.userData.lo = lo; arms.push(up); tx.add(up);
  }
  // bloom collar around the waist (six petals)
  const bloom = pivot(0, 0.66, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; bloom.add(sg(S(a) * 0.16, 0, C(a) * 0.16, 0, a, 0, rot(B(0.18, 0.03, 0.28, i % 2 ? wht : light, 0, 0, 0.12), 0.35, 0, 0))); }
  b.add(ab, tx, bloom); g.add(b);
  return { g, h: 1.9, r: 0.5, top: [head, 0.24, 0.36], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), vv = Math.min(1, v * 2.5), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0, q = S(t * 8);
    for (let i = 0; i < 4; i++) { const lg = legs[i], ph = (i === 0 || i === 3) ? 1 : -1; lg.rotation.x = mv ? q * 0.35 * ph : 0; lg.position.y = 0.6 + (mv ? Math.max(0, q * ph) * 0.03 : 0); }
    // the swaying flower dance at rest
    const sway = mv || atk > 0 ? 0 : S(t * 1.3) * 0.08;
    b.position.y = mv ? Math.abs(q) * 0.03 : 0; b.position.z = -u * 0.12 + v * 0.3; b.rotation.z = sway * 0.5;
    tx.rotation.x = 0.22 + ch * 0.2 - u * 0.3 + v * 0.55; tx.rotation.z = sway;
    ab.rotation.x = 0.45 + S(t * 1.7) * 0.05 - u * 0.15; ab.rotation.z = -sway * 0.8;
    head.rotation.z = mv || atk > 0 ? 0 : S(t * 0.9) * 0.3; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.3; head.rotation.x = -u * 0.2;
    antL.rotation.x = S(t * 7) * 0.15; antR.rotation.x = S(t * 7.7 + 1) * 0.15; antL.rotation.z = S(t * 13) * 0.06; antR.rotation.z = -S(t * 11) * 0.06;
    for (let i = 0; i < 2; i++) {
      const up = arms[i], lo = up.userData.lo, s = i ? 1 : -1;
      let ux = -0.9 - S(t * 1.3 + i) * 0.05, lx = 0.35; // folded, praying
      ux = lerp(ux, -2.3, u); lx = lerp(lx, 0.15, u); // raise and cock the blades
      ux = lerp(ux, -1.55, vv); lx = lerp(lx, 2.7, vv); // snap them out
      if (ch) { ux = -1.5; lx = 2.0; }
      if (cs > 0) { ux = lerp(ux, -2.7, cs); lx = lerp(lx, 2.6, cs); }
      up.rotation.x = ux; lo.rotation.x = lx; up.rotation.z = s * (0.15 + u * 0.25 - v * 0.15 + (cs ? 0.4 : 0));
    }
    bloom.rotation.y = S(t * 0.8) * 0.15; bloom.scale.setScalar(1 + u * 0.2 + cs * 0.3);
  } };
}, { s: 1, boss: true });

// ---- Moonmoth Lumina: a soft, fluffy moth with crescent-moon wings and feather antennae -----------------------
defineMob('moonmoth', 0xe8e0d0, 0xb8c8ff, 0x2a2a4a, (X) => {
  const { c, dark, darker, light } = X, wg = X.acc, wgD = shade(wg, 0.72), wgL = shade(wg, 1.25), moon = 0xfff6a0, g = G(), b = pivot(0, 1.05, 0);
  // fluffy body and ruff
  b.add(B(0.38, 0.38, 0.42, c, 0, 0, 0), B(0.54, 0.3, 0.22, light, 0, 0.02, 0.18), B(0.46, 0.4, 0.14, light, 0, 0, 0.24), B(0.3, 0.1, 0.3, light, 0, 0.22, 0),
    B(0.04, 0.16, 0.04, dark, -0.1, -0.24, 0.14), B(0.04, 0.16, 0.04, dark, 0.1, -0.24, 0.14), B(0.04, 0.14, 0.04, dark, -0.12, -0.24, -0.02), B(0.04, 0.14, 0.04, dark, 0.12, -0.24, -0.02));
  const head = pivot(0, 0.06, 0.34, B(0.32, 0.28, 0.2, c, 0, 0, 0), B(0.2, 0.12, 0.06, light, 0, -0.08, 0.1),
    B(0.13, 0.15, 0.08, 0x2a2a4a, -0.13, 0.03, 0.08), B(0.13, 0.15, 0.08, 0x2a2a4a, 0.13, 0.03, 0.08), E(0.04, 0.05, 0.02, 0xffffff, -0.1, 0.07, 0.125), E(0.04, 0.05, 0.02, 0xffffff, 0.16, 0.07, 0.125), E(0.03, 0.03, 0.02, wg, -0.15, 0.0, 0.125), E(0.03, 0.03, 0.02, wg, 0.11, 0.0, 0.125),
    B(0.06, 0.03, 0.02, darker, 0, -0.08, 0.135));
  const ant = (s) => pivot(s * 0.08, 0.13, 0.04, rot(B(0.03, 0.4, 0.03, dark, s * 0.06, 0.19, 0.04), 0.3, 0, -s * 0.35), rot(B(0.13, 0.3, 0.025, 0xf0e2b0, s * 0.08, 0.24, 0.05), 0.3, 0, -s * 0.35), rot(B(0.07, 0.38, 0.03, 0xf8eecc, s * 0.08, 0.23, 0.055), 0.3, 0, -s * 0.35), E(0.05, 0.05, 0.05, moon, s * 0.15, 0.4, 0.12));
  const antL = ant(-1), antR = ant(1);
  head.add(antL, antR);
  const abd = pivot(0, -0.02, -0.18, B(0.32, 0.3, 0.26, c, 0, 0, -0.12), B(0.3, 0.28, 0.08, wgD, 0, 0, -0.24), B(0.26, 0.24, 0.2, c, 0, -0.02, -0.36), B(0.24, 0.22, 0.06, wgD, 0, -0.02, -0.46), B(0.16, 0.16, 0.14, light, 0, -0.04, -0.54));
  abd.rotation.x = 0.25;
  // wings: big forewings and smaller hindwings, each with a crescent moon
  const crescent = (s, x, z, r) => [E(r, 0.05, r, moon, s * x, 0.01, z), B(r * 0.8, 0.055, r * 0.8, wg, s * (x + r * 0.3), 0.013, z - r * 0.15), B(r * 1.3, 0.045, r * 1.3, wgD, s * x, 0.006, z)];
  const wing = (s) => {
    const fw = pivot(s * 0.16, 0.12, 0.06, B(0.95, 0.04, 0.62, wg, s * 0.5, 0, -0.08), B(0.5, 0.04, 0.46, wg, s * 0.9, 0, -0.26), B(1.0, 0.06, 0.07, wgL, s * 0.5, 0.01, 0.24), B(0.26, 0.05, 0.26, wgL, s * 1.1, 0.01, -0.4),
      B(0.4, 0.045, 0.05, wgD, s * 0.56, 0.005, -0.36), ...crescent(s, 0.62, -0.06, 0.28), E(0.07, 0.05, 0.07, moon, s * 0.98, 0.01, 0.12));
    const hw = pivot(s * 0.14, 0.04, -0.1, rot(B(0.7, 0.04, 0.52, wgL, s * 0.34, 0, -0.3), 0, s * 0.35, 0), rot(B(0.16, 0.04, 0.46, wgL, s * 0.5, 0, -0.72), 0, s * 0.2, 0), rot(E(0.1, 0.05, 0.12, moon, s * 0.54, 0.01, -0.92), 0, s * 0.2, 0), ...crescent(s, 0.36, -0.32, 0.17));
    return [fw, hw];
  };
  const [fwL, hwL] = wing(-1), [fwR, hwR] = wing(1);
  const dust = pivot(0, -0.2, 0);
  for (const [x, y, z] of [[-0.4, 0, 0.1], [0.3, -0.2, -0.1], [-0.1, -0.4, 0.2], [0.5, -0.5, 0.05], [-0.5, -0.65, -0.15]]) dust.add(E(0.05, 0.05, 0.05, moon, x, y, z));
  const shine = glow(0.5, 0.46, 0.56, moon, 0, 0, 0.02, 0.22);
  b.add(head, abd, fwL, fwR, hwL, hwR, dust, shine); g.add(b);
  return { g, h: 1.75, r: 0.6, fly: 'fly', top: [head, 0.16, 0.3], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), ch = st.charge ? 1 : 0, cs = st.cast > 0 ? Math.min(1, st.cast) : 0, sp = mv || ch ? 9 : 6, f = S(t * sp), f2 = S(t * sp - 0.6);
    const lift = u * 1.0 - v * 1.3, fold = ch ? 0.5 : 0;
    fwL.rotation.z = -(f * 0.5 + 0.3 + lift); fwR.rotation.z = -fwL.rotation.z; fwL.rotation.y = -fold - u * 0.3; fwR.rotation.y = -fwL.rotation.y; fwL.rotation.x = fwR.rotation.x = hwL.rotation.x = hwR.rotation.x = -0.3;
    hwL.rotation.z = -(f2 * 0.4 + 0.2 + lift * 0.8); hwR.rotation.z = -hwL.rotation.z; hwL.rotation.y = -fold * 0.6; hwR.rotation.y = -hwL.rotation.y;
    b.position.y = 1.05 + f * 0.05 + S(t * 1.6) * 0.08 + u * 0.15 - v * 0.1; b.position.x = S(t * 1.1) * 0.06; b.position.z = v * 0.2;
    b.rotation.x = (mv ? 0.2 : 0.05) + ch * 0.1 - u * 0.25 + v * 0.3; b.rotation.z = C(t * 1.1) * 0.06;
    abd.rotation.x = 0.25 + S(t * 2) * 0.06 - u * 0.2; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.25;
    antL.rotation.x = S(t * 2.5) * 0.12 - u * 0.3; antR.rotation.x = S(t * 2.5 + 0.6) * 0.12 - u * 0.3;
    dust.position.y = -0.2 - ((t * 0.5) % 1) * 0.4; dust.rotation.y = t * 0.6; dust.visible = !ch;
    shine.visible = cs > 0; shine.scale.setScalar(1 + cs * 0.2 + S(t * 6) * 0.05);
  } };
}, { s: 1, boss: true, fly: 'fly' });
