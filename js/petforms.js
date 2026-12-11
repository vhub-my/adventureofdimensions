// Synergy forms: for a short time a Companion pet grows into a heroic, humanoid version of itself.
// Used by the Pet Synergy form (js/main.js, docs/PET_SYNERGY.md).  Preview them with tools/petview.html?forms=...
//   formModel(kind) -> THREE.Group facing +Z, feet at y = 0, about 1.3x a hero's height (2.4 - 2.8 units).
//   userData.{ kind, form, h, r, fly, parts, anim(t, moving, act, st) }
//     act 0..1  basic attack (wind-up to 0.45, strike to 0.7, recover after)
//     st.skill  1 or 2 holds that skill's pose (st.k 0..1 blends it in, default 1)
// Colours come from each pet's petModel (js/models.js PET) so the two read as the same creature.
import * as THREE from 'three';
import { KIT } from './models.js';

const { PI, S, C, lerp, box: B, glow, mesh, cgeo, rgeo, pivot, rot, shade, GOLD, ICE, INK } = KIT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// bevelled box (tw / td taper the top), rounded box, emissive box
const rb = (w, h, d, c, x = 0, y = 0, z = 0, e = 0.04, tw = 1, td = 1, em = 0) => mesh(cgeo(w, h, d, e, tw, td), c, x, y, z, em);
const rr = (w, h, d, c, x = 0, y = 0, z = 0, r = 0.1, tw = 1, td = 1, em = 0) => mesh(rgeo(w, h, d, r, tw, td), c, x, y, z, em);
const E = (w, h, d, c, x = 0, y = 0, z = 0, k = 1) => B(w, h, d, c, x, y, z, k);
// soft rounded glow volume (bubbles, auras); plain alpha blending so transparent PNG sprites stay correct
const auraMats = new Map();
function aura(w, h, d, c, x = 0, y = 0, z = 0, op = 0.22, r) {
  const key = c + '_' + op; let m = auraMats.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false }); auraMats.set(key, m); }
  const o = new THREE.Mesh(rgeo(w, h, d, r ?? Math.min(w, h, d) * 0.48), m);
  o.position.set(x, y, z); o.renderOrder = 2; o.userData.noShadow = true;
  return o;
}
const gem45 = (s, c, x, y, z, k = 1) => rot(B(s, s, s, c, x, y, z, k), PI / 4, PI / 4, 0);

export const FORM_INFO = {
  pebble: { name: 'Bastion, the Stone Knight', elem: 'earth', skills: ['Stone Wall', 'Quake Slam'] },
  skyclaw: { name: 'Skye, the Griffin Paladin', elem: 'earth', skills: ['Sky Lance Charge', 'Dawn Wings'] },
  cinder: { name: 'Cinder, the Nine-Tail Ranger', elem: 'fire', skills: ['Flame Volley', 'Nine-Tail Blaze'] },
  fizzle: { name: 'Fizzle, the Magma Brawler', elem: 'fire', skills: ['Magma Fists', 'Eruption Roar'] },
  nimbus: { name: 'Nimbus, the Storm Sage', elem: 'wind', skills: ['Thunderhead', 'Gale Ward'] },
  shelly: { name: 'Shelly, the Tide Guardian', elem: 'water', skills: ['Shell Fortress', 'Tidal Surge'] },
  glint: { name: 'Glint, the Prism Mage', elem: 'wind', skills: ['Prism Beam', 'Dazzle Burst'] },
  sleet: { name: 'Sleet, the Frost Wolf Warrior', elem: 'water', skills: ['Blizzard Fangs', 'Howl of Winter'] },
};
export const FORM_KINDS = Object.keys(FORM_INFO);

// big glossy pet eyes with a heroic brow
function eyes(head, x, y, z, s, col = INK, brow = null, tilt = 0.28) {
  head.add(B(s, s * 1.2, 0.03, col, -x, y, z), B(s, s * 1.2, 0.03, col, x, y, z),
    B(s * 0.42, s * 0.42, 0.02, 0xffffff, -x + s * 0.17, y + s * 0.26, z + 0.02, 0.3), B(s * 0.42, s * 0.42, 0.02, 0xffffff, x + s * 0.17, y + s * 0.26, z + 0.02, 0.3));
  if (brow != null) head.add(rot(B(s * 1.35, s * 0.3, 0.04, brow, -x, y + s * 0.9, z), 0, 0, -tilt), rot(B(s * 1.35, s * 0.3, 0.04, brow, x, y + s * 0.9, z), 0, 0, tilt));
}

// ---------------------------------------------------------------------------------------
// shared rig: g > root (bob / lean) > legL, legR, torso > armL, armR (> handL, handR), head
// arms use Euler order YXZ: rx swings the arm forward (negative) / back, ry then aims it left / right
// ---------------------------------------------------------------------------------------
function rig(o) {
  const g = new THREE.Group(), root = pivot(0, 0, 0); g.add(root);
  const hip = o.hip, lw = o.legW;
  const leg = (s) => pivot(s * o.legX, hip, 0,
    rb(lw, hip * 0.56, lw + 0.04, o.thighC, 0, -hip * 0.27, 0, 0.05),
    rb(lw * 0.9, hip * 0.46, lw * 0.95, o.shinC, 0, -hip * 0.7, 0, 0.04),
    rb(lw + 0.06, 0.15, lw + 0.2, o.footC, 0, -hip + 0.075, 0.07, 0.04));
  const legL = leg(-1), legR = leg(1);
  const torso = pivot(0, hip, 0);
  const aw = o.armW, al = o.armL, hw = o.handW ?? aw + 0.04;
  const arm = (s) => {
    const hand = pivot(0, -al, 0.02, rb(hw, 0.2, hw, o.handC, 0, 0, 0, 0.05));
    const a = pivot(s * (o.tw / 2 + aw * 0.42), o.th - 0.12, 0,
      rb(aw, al * 0.52, aw + 0.02, o.upperC, 0, -al * 0.24, 0, 0.05),
      rb(aw * 0.96, al * 0.5, aw, o.foreC, 0, -al * 0.7, 0, 0.04), hand);
    a.rotation.order = 'YXZ';
    return [a, hand];
  };
  const [armL, handL] = arm(-1), [armR, handR] = arm(1);
  const head = pivot(0, o.th, o.headZ || 0);
  torso.add(armL, armR, head);
  root.add(legL, legR, torso);
  return { g, root, torso, legL, legR, armL, armR, handL, handR, head, hip, fx: { 1: [], 2: [] }, glows: [], spin: [], restL: [-0.12, 0, -0.1], restR: [-0.12, 0, 0.1], hover: 0, ph: 0 };
}
// skill effects: visible only while that skill is shown
function fx(P, n, parent, ...kids) { const o = pivot(0, 0, 0, ...kids); parent.add(o); P.fx[n].push(o); return o; }
// attack timeline: u = wind-up weight, v = strike weight (u + v <= 1)
function swing(a) {
  if (a <= 0) return { u: 0, v: 0 };
  if (a < 0.45) return { u: sm(a / 0.45), v: 0 };
  if (a < 0.7) { const k = sm((a - 0.45) / 0.25); return { u: 1 - k, v: k }; }
  return { u: 0, v: 1 - sm((a - 0.7) / 0.3) };
}
const mix3 = (rest, wind, strike, u, v) => rest + (wind - rest) * u + (strike - rest) * v;
// aim a held pole/blade: its world pitch becomes `ang` (0 = straight up for poles held along +y)
const aimHand = (hand, arm, ang) => { hand.rotation.x = ang - arm.rotation.x; };
const setArm = (a, rx, ry, rz) => a.rotation.set(rx, ry, rz);

// ---------------------------------------------------------------------------------------
// the eight forms
// ---------------------------------------------------------------------------------------
const FORM = {
  // Bastion, the Stone Knight: stocky armadillo knight, banded plate, rounded shell back, tower shield + stone mace
  pebble() {
    const sh = 0x9a9286, sh2 = 0x7e776c, top = 0xb4ad9f, belly = 0xe6c8a0, skin = 0xd8a888, moss = 0x6cb04a, gem = 0x8fd14f, lea = 0x5a4a3a;
    const P = rig({ hip: 0.72, legX: 0.21, legW: 0.34, thighC: sh2, shinC: sh, footC: lea, tw: 0.98, th: 0.8, armW: 0.3, armL: 0.72, upperC: sh2, foreC: sh, handC: skin });
    const T = P.torso;
    T.add(rb(0.98, 0.32, 0.58, sh, 0, 0.16, 0, 0.06), rb(1.02, 0.28, 0.62, sh2, 0, 0.44, 0, 0.06), rb(0.98, 0.26, 0.6, sh, 0, 0.69, 0, 0.06, 0.94, 0.94),
      B(0.84, 0.05, 0.05, top, 0, 0.31, 0.31), B(0.86, 0.05, 0.05, top, 0, 0.58, 0.32),
      rb(0.46, 0.44, 0.06, belly, 0, 0.36, 0.3, 0.03), E(0.13, 0.13, 0.05, gem, 0, 0.66, 0.31, 0.9),
      B(1.04, 0.1, 0.64, lea, 0, 0.03, 0), B(0.16, 0.13, 0.04, GOLD, 0, 0.03, 0.33),
      rr(1.06, 1.0, 0.46, sh, 0, 0.46, -0.42, 0.2), B(1.04, 0.06, 0.34, top, 0, 0.22, -0.5), B(1.06, 0.06, 0.36, top, 0, 0.5, -0.52), B(1.0, 0.06, 0.32, top, 0, 0.78, -0.5),
      rb(0.3, 0.06, 0.2, moss, -0.18, 0.97, -0.4), B(0.14, 0.05, 0.12, shade(moss, 1.2), 0.2, 0.95, -0.5));
    for (const s of [-1, 1]) T.add(rr(0.44, 0.28, 0.52, sh, s * 0.6, 0.78, 0, 0.1), B(0.32, 0.05, 0.44, top, s * 0.6, 0.93, 0), B(0.16, 0.05, 0.14, moss, s * 0.62, 0.96, -0.06));
    const tail = pivot(0, 0.06, -0.55, rb(0.24, 0.2, 0.3, sh2, 0, 0, -0.12), rb(0.16, 0.14, 0.24, sh, 0, -0.05, -0.34));
    T.add(tail); P.tail = tail;
    const H = P.head;
    H.add(rr(0.56, 0.5, 0.5, skin, 0, 0.26, 0.04, 0.13), rb(0.28, 0.18, 0.24, skin, 0, 0.15, 0.34), B(0.13, 0.08, 0.04, 0x4a3a3a, 0, 0.2, 0.465),
      rb(0.64, 0.15, 0.58, sh, 0, 0.5, 0.0, 0.05), B(0.42, 0.06, 0.32, top, 0, 0.6, 0), rb(0.64, 0.3, 0.16, sh2, 0, 0.36, -0.2),
      rot(B(0.13, 0.22, 0.05, skin, -0.27, 0.6, -0.04), 0, 0, 0.4), rot(B(0.13, 0.22, 0.05, skin, 0.27, 0.6, -0.04), 0, 0, -0.4),
      B(0.06, 0.08, 0.02, 0xf2a0a0, -0.1, 0.12, 0.29), B(0.06, 0.08, 0.02, 0xf2a0a0, 0.1, 0.12, 0.29), E(0.1, 0.1, 0.04, gem, 0, 0.5, 0.3, 0.9));
    eyes(H, 0.13, 0.28, 0.295, 0.1, INK, sh2);
    // tower shield (left), kept facing forward by its hand
    const shield = pivot(-0.06, 0.22, 0.24, rb(0.78, 1.12, 0.12, sh, 0, 0, 0, 0.04), B(0.84, 0.08, 0.15, GOLD, 0, 0.55, 0), B(0.84, 0.08, 0.15, GOLD, 0, -0.55, 0),
      B(0.08, 1.12, 0.15, GOLD, -0.41, 0, 0), B(0.08, 1.12, 0.15, GOLD, 0.41, 0, 0), rr(0.36, 0.36, 0.1, sh2, 0, 0.06, 0.08, 0.06), E(0.15, 0.15, 0.06, gem, 0, 0.06, 0.14, 0.9),
      B(0.62, 0.05, 0.04, top, 0, 0.32, 0.07), B(0.2, 0.05, 0.04, moss, 0.22, -0.4, 0.07));
    shield.rotation.y = -0.25; P.handL.add(shield);
    // stone mace (right), resting up and forward
    const mace = pivot(0, 0, 0, B(0.09, 0.09, 0.72, 0x6a5040, 0, 0, 0.26), B(0.13, 0.13, 0.1, GOLD, 0, 0, -0.12), rr(0.34, 0.34, 0.34, sh2, 0, 0, 0.7, 0.08),
      B(0.46, 0.1, 0.12, top, 0, 0, 0.7), B(0.12, 0.46, 0.12, top, 0, 0, 0.7), E(0.12, 0.12, 0.08, gem, 0, 0, 0.9, 0.9));
    mace.rotation.x = -0.9; P.handR.add(mace); P.mace = mace;
    // fx 1: earthen barrier in front of the shield;  fx 2: cracked ground and leaping rocks
    fx(P, 1, P.g, aura(1.6, 1.8, 0.2, gem, -0.1, 1.05, 1.05, 0.2, 0.09), E(1.4, 0.04, 0.06, gem, -0.1, 0.22, 1.05, 0.8), rot(rr(0.22, 0.2, 0.2, sh, -0.75, 0.35, 0.95, 0.06), 0.3, 0.4, 0), rot(rr(0.18, 0.16, 0.18, sh2, 0.55, 0.3, 1.0, 0.05), 0.2, 0.7, 0));
    const f2 = fx(P, 2, P.g);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.3; f2.add(rot(E(0.9, 0.03, 0.06, gem, S(a) * 0.65, 0.02, C(a) * 0.65, 0.8), 0, a + PI / 2, 0), rot(rr(0.2, 0.2, 0.2, i % 2 ? sh : sh2, S(a) * 1.25, 0.25 + (i % 3) * 0.15, C(a) * 1.25, 0.05), i, i * 0.7, 0)); }
    f2.add(E(0.12, 0.12, 0.12, gem, 0.2, 2.55, 0.3, 1), E(0.09, 0.09, 0.09, 0xc8ff90, 0.65, 2.4, 0.1, 1), E(0.08, 0.08, 0.08, gem, 0.35, 2.85, 0.0, 1));
    P.restL = [-0.18, 0, -0.08]; P.restR = [-0.3, 0, 0.12];
    P.pose = (t, a, sk, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], -2.7, -0.45, u, v), 0, mix3(0.12, -0.05, 0.05, u, v));
      T.rotation.y = u * 0.25 - v * 0.3;
      P.handL.rotation.x = -P.armL.rotation.x; // shield face stays forward
      P.tail.rotation.y = S(t * 2) * 0.15;
      if (sk === 1) { // Stone Wall: crouch behind the raised shield
        P.root.position.y -= 0.1 * k; P.legL.rotation.x = -0.35 * k; P.legR.rotation.x = 0.35 * k;
        setArm(P.armL, -1.35 * k - 0.18 * (1 - k), 0, 0.3 * k); P.handL.rotation.x = -P.armL.rotation.x; P.handL.rotation.y = 0.15 * k;
        setArm(P.armR, -0.2, 0, 0.25); T.rotation.x = 0.12 * k;
      } else if (sk === 2) { // Quake Slam: mace high, green power gathering
        setArm(P.armR, lerp(P.restR[0], -2.85, k), 0, -0.05); T.rotation.x = -0.12 * k; P.head.rotation.x = -0.15 * k;
        setArm(P.armL, -0.3, 0, -0.35); P.mace.scale.setScalar(1 + 0.15 * k);
      } else P.mace.scale.setScalar(1);
    };
    P.r = 0.75;
    return { P, h: 2.45 };
  },

  // Skye, the Griffin Paladin: eagle head, white-and-gold plate, feathered wings, lion tail, sky lance
  skyclaw() {
    const fur = 0xd8a058, dark = 0xb07a3a, fea = 0xf6efe0, beak = 0xf2c230, tal = 0xe8b040, wing = 0xe0cfb0, sky = 0x7ad0ff;
    const P = rig({ hip: 0.88, legX: 0.16, legW: 0.25, thighC: fur, shinC: fur, footC: tal, tw: 0.72, th: 0.84, armW: 0.23, armL: 0.78, upperC: fea, foreC: GOLD, handC: tal });
    const T = P.torso;
    T.add(rb(0.72, 0.84, 0.42, fea, 0, 0.42, 0, 0.06, 1.12), rb(0.62, 0.44, 0.1, 0xfffaf0, 0, 0.54, 0.21, 0.04), B(0.66, 0.06, 0.12, GOLD, 0, 0.77, 0.21), B(0.06, 0.44, 0.12, GOLD, 0, 0.54, 0.22),
      E(0.13, 0.15, 0.05, sky, 0, 0.58, 0.28, 0.8), B(0.78, 0.1, 0.46, dark, 0, 0.06, 0), B(0.14, 0.12, 0.04, GOLD, 0, 0.06, 0.24),
      B(0.34, 0.44, 0.05, 0xfaf4e4, 0, -0.18, 0.23), B(0.34, 0.05, 0.06, GOLD, 0, -0.4, 0.23), E(0.08, 0.08, 0.03, sky, 0, -0.18, 0.26, 0.6));
    for (const s of [-1, 1]) T.add(rr(0.34, 0.22, 0.38, GOLD, s * 0.46, 0.8, 0, 0.08), rot(B(0.1, 0.26, 0.3, fea, s * 0.6, 0.72, 0), 0, 0, s * 0.5));
    // back wings: a bone with five feathers hanging from it; rz raises, ry sweeps back
    const mkW = (s) => {
      const w = pivot(s * 0.18, 0.7, -0.24, rb(1.0, 0.14, 0.12, fea, s * 0.5, 0, 0, 0.04));
      for (let i = 0; i < 5; i++) { const len = 0.5 + i * 0.13; w.add(B(0.19, len, 0.05, i % 2 ? wing : shade(wing, 0.92), s * (0.14 + i * 0.19), -len / 2 + 0.04, -0.02)); }
      w.add(E(0.19, 0.16, 0.06, sky, s * 0.9, -0.97, -0.02, 0.6));
      w.rotation.order = 'YXZ'; T.add(w); return w;
    };
    P.wingL = mkW(-1); P.wingR = mkW(1);
    const tail = pivot(0, 0.04, -0.22, rot(B(0.09, 0.09, 0.62, fur, 0, -0.15, -0.28), -0.5), rb(0.22, 0.24, 0.22, dark, 0, -0.32, -0.56, 0.05));
    T.add(tail); P.tail = tail;
    const H = P.head;
    H.add(rr(0.52, 0.5, 0.5, fea, 0, 0.27, 0.02, 0.15), rb(0.22, 0.16, 0.24, beak, 0, 0.2, 0.34, 0.04), rot(B(0.13, 0.12, 0.1, shade(beak, 0.75), 0, 0.12, 0.45), 0.5),
      rb(0.56, 0.08, 0.54, GOLD, 0, 0.45, 0.02, 0.02), E(0.08, 0.08, 0.03, sky, 0, 0.45, 0.3, 0.8),
      rot(B(0.08, 0.36, 0.08, fea, -0.12, 0.62, -0.2), -0.75, 0, 0.25), rot(B(0.09, 0.42, 0.09, fea, 0, 0.66, -0.22), -0.8), rot(B(0.08, 0.36, 0.08, fea, 0.12, 0.62, -0.2), -0.75, 0, -0.25),
      rot(E(0.05, 0.16, 0.06, sky, 0, 0.84, -0.42, 0.7), -0.8), B(0.06, 0.04, 0.02, 0xf2a0a0, -0.17, 0.16, 0.27), B(0.06, 0.04, 0.02, 0xf2a0a0, 0.17, 0.16, 0.27));
    eyes(H, 0.12, 0.3, 0.275, 0.1, INK, 0xc8a070);
    // sky lance along +y of the right hand
    const lance = pivot(0, 0, 0, B(0.09, 0.4, 0.09, 0xfaf4e4, 0, -0.2, 0), B(0.12, 0.08, 0.12, GOLD, 0, -0.42, 0), mesh(cgeo(0.36, 0.34, 0.36, 0.03, 0.3, 0.3), GOLD, 0, 0.22, 0),
      mesh(cgeo(0.16, 1.15, 0.16, 0.02, 0.35, 0.35), 0xfaf4e4, 0, 0.96, 0), mesh(cgeo(0.08, 0.32, 0.08, 0, 0.1, 0.1), sky, 0, 1.68, 0, 0.7),
      B(0.03, 0.2, 0.34, sky, 0, 1.3, -0.2, 0.3), B(0.035, 0.08, 0.36, GOLD, 0, 1.18, -0.21));
    P.handR.add(lance); P.lance = lance;
    P.handL.add(E(0.1, 0.1, 0.05, sky, 0, 0.18, 0.13, 0.7));
    fx(P, 1, P.lance, aura(0.3, 0.6, 0.3, 0xd8f4ff, 0, 1.72, 0, 0.45));
    fx(P, 1, P.g, ...[-0.5, 0, 0.5].map((x, i) => E(0.05, 0.05, 0.9, 0xffffff, x, 1.0 + i * 0.4, -1.0, 0.6)));
    const halo = fx(P, 2, T);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; halo.add(rot(E(0.08, i % 2 ? 0.22 : 0.36, 0.05, i % 2 ? GOLD : 0xfff6c0, S(a) * 0.9, 0.95 + C(a) * 0.9, -0.5, 0.9), 0, 0, -a)); }
    halo.add(E(0.7, 0.06, 0.05, 0xfff6c0, 0, 0.95, -0.52, 0.5), E(0.06, 0.7, 0.05, 0xfff6c0, 0, 0.95, -0.52, 0.5));
    
    P.restR = [-0.35, 0, 0.12];
    P.pose = (t, a, sk, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], 0.25, -1.45, u, v), 0, 0.12);
      aimHand(P.handR, P.armR, mix3(0, -0.2, PI / 2, u, v));
      T.rotation.y = u * 0.2 - v * 0.25; P.root.position.z = v * 0.15;
      const fl = S(t * 1.7) * 0.05; let th = 0.95 + fl, sw = 0.55;
      P.tail.rotation.y = S(t * 2.3) * 0.3; P.tail.rotation.x = 0;
      if (sk === 1) { // Sky Lance Charge: lean in, lance level, wings swept back
        P.root.rotation.x = 0.22 * k; P.legL.rotation.x = -0.5 * k; P.legR.rotation.x = 0.4 * k;
        setArm(P.armR, lerp(P.restR[0], -1.25, k), 0, 0.1); aimHand(P.handR, P.armR, lerp(0, PI / 2 - 0.45, k));
        setArm(P.armL, 0.5 * k, 0, -0.2); th = lerp(th, 0.3, k); sw = lerp(sw, 1.05, k); P.head.rotation.x = -0.15 * k;
      } else if (sk === 2) { // Dawn Wings: rise on open wings, lance to the sky
        P.root.position.y += 0.2 * k; setArm(P.armR, lerp(P.restR[0], -2.35, k), 0, 0.1); aimHand(P.handR, P.armR, 0.4 * k);
        setArm(P.armL, -0.5, 0, -0.9 * k); th = lerp(th, 0.55, k) + S(t * 6) * 0.08; sw = lerp(sw, 0.1, k); P.head.rotation.x = -0.2 * k;
        P.legL.rotation.x = 0.3 * k; P.legR.rotation.x = -0.1 * k;
      }
      P.wingL.rotation.set(0, -sw, -th); P.wingR.rotation.set(0, sw, th);
    };
    P.r = 0.7;
    return { P, h: 2.7 };
  },

  // Cinder, the Nine-Tail Ranger: slim fox archer, nine flame-tipped tails fanned behind, a fire bow
  cinder() {
    const c = 0xe8642c, dark = 0xb8441c, cr = 0xfff0d8, paw = 0x3a2420, lea = 0x6a3a24, f1 = 0xff9a28, f2 = 0xffd050, f3 = 0xfff6c0;
    const P = rig({ hip: 0.92, legX: 0.14, legW: 0.22, thighC: c, shinC: dark, footC: paw, tw: 0.58, th: 0.78, armW: 0.18, armL: 0.74, upperC: c, foreC: dark, handC: paw, handW: 0.2 });
    const T = P.torso;
    T.add(rb(0.58, 0.78, 0.36, c, 0, 0.39, 0, 0.05, 1.12), rb(0.34, 0.42, 0.06, cr, 0, 0.5, 0.18, 0.03), rot(B(0.08, 0.96, 0.04, lea, 0, 0.42, 0.2), 0, 0, 0.62),
      B(0.62, 0.09, 0.4, lea, 0, 0.05, 0), E(0.1, 0.1, 0.04, f2, 0, 0.05, 0.21, 0.8), rr(0.66, 0.16, 0.44, cr, 0, 0.78, 0, 0.07),
      B(0.12, 0.42, 0.05, f1, 0.16, 0.56, -0.21, 0.6), B(0.1, 0.16, 0.05, f2, 0.17, 0.3, -0.21, 0.8));
    P.armL.add(E(0.2, 0.06, 0.2, f1, 0, -0.5, 0, 0.6)); P.armR.add(E(0.2, 0.06, 0.2, f1, 0, -0.5, 0, 0.6));
    // nine tails fanned behind the hips
    const tails = pivot(0, 0.08, -0.16); T.add(tails); P.tails = [];
    for (let i = 0; i < 9; i++) {
      const tl = pivot(0, 0, 0, mesh(cgeo(0.15, 0.78, 0.15, 0.03, 1.5, 1.5), c, 0, 0.39, 0), B(0.2, 0.06, 0.2, cr, 0, 0.8, 0), mesh(cgeo(0.22, 0.3, 0.22, 0.04, 0.35, 0.35), i % 2 ? f1 : f2, 0, 0.98, 0, 0.75));
      tl.userData.a = (i - 4) / 4; tails.add(tl); P.tails.push(tl);
    }
    const H = P.head;
    H.add(rr(0.5, 0.44, 0.46, c, 0, 0.24, 0.02, 0.12), rb(0.22, 0.16, 0.26, cr, 0, 0.13, 0.3, 0.04, 0.75), B(0.08, 0.06, 0.04, INK, 0, 0.2, 0.44),
      rb(0.14, 0.15, 0.12, cr, -0.26, 0.1, 0.1, 0.03), rb(0.14, 0.15, 0.12, cr, 0.26, 0.1, 0.1, 0.03),
      rot(mesh(cgeo(0.18, 0.34, 0.08, 0.02, 0.25, 1), c, -0.15, 0.6, -0.02), 0, 0, 0.22), rot(mesh(cgeo(0.18, 0.34, 0.08, 0.02, 0.25, 1), c, 0.15, 0.6, -0.02), 0, 0, -0.22),
      rot(B(0.07, 0.16, 0.02, 0xffc0a0, -0.15, 0.56, 0.025), 0, 0, 0.22), rot(B(0.07, 0.16, 0.02, 0xffc0a0, 0.15, 0.56, 0.025), 0, 0, -0.22),
      E(0.06, 0.13, 0.03, f2, 0, 0.41, 0.25, 0.85), B(0.05, 0.03, 0.02, 0xf2a0a0, -0.17, 0.12, 0.25), B(0.05, 0.03, 0.02, 0xf2a0a0, 0.17, 0.12, 0.25));
    eyes(H, 0.11, 0.28, 0.255, 0.09, INK, dark, 0.32);
    // fire bow in the left hand: limbs curve back toward the archer (local -z), string at the back
    const bow = pivot(0, 0.05, 0.06, B(0.08, 0.22, 0.1, lea, 0, 0, 0), rot(B(0.07, 0.56, 0.08, dark, 0, 0.36, -0.07), -0.3), rot(B(0.07, 0.56, 0.08, dark, 0, -0.36, -0.07), 0.3),
      rot(E(0.05, 0.3, 0.04, f1, 0, 0.36, -0.03, 0.7), -0.3), rot(E(0.05, 0.3, 0.04, f1, 0, -0.36, -0.03, 0.7), 0.3),
      E(0.1, 0.12, 0.1, f2, 0, 0.64, -0.17, 0.9), E(0.1, 0.12, 0.1, f2, 0, -0.64, -0.17, 0.9), E(0.015, 1.22, 0.015, f3, 0, 0, -0.18, 0.8));
    P.handL.add(bow); P.bow = bow;
    // flame arrow in the right hand (shown while drawing)
    const arrow = pivot(0, 0, 0, E(0.04, 0.04, 0.8, f3, 0, 0, 0.3, 0.6), E(0.1, 0.1, 0.16, f2, 0, 0, 0.72, 1), aura(0.24, 0.24, 0.34, f2, 0, 0, 0.72, 0.4), E(0.12, 0.02, 0.14, f1, 0, 0, -0.06, 0.7));
    P.handR.add(arrow); P.arrow = arrow;
    const vol = fx(P, 1, P.g);
    for (let i = 0; i < 3; i++) vol.add(rot(pivot((i - 1) * 0.35, 2.35 + (i % 2) * 0.22, 1.0, E(0.05, 0.05, 0.6, f3, 0, 0, 0, 0.6), E(0.12, 0.12, 0.18, f2, 0, 0, 0.36, 1), aura(0.28, 0.28, 0.56, f2, 0, 0, 0.2, 0.35)), -0.7, 0, 0));
    const orbs = fx(P, 2, P.g); orbs.position.y = 1.0; P.spin.push([orbs, 2.2, 'y']);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; orbs.add(E(0.14, 0.18, 0.14, i % 2 ? f2 : f1, S(a) * 0.85, S(a * 2) * 0.12, C(a) * 0.85, 1), aura(0.32, 0.36, 0.32, f2, S(a) * 0.85, S(a * 2) * 0.12, C(a) * 0.85, 0.35)); }
    P.restL = [-0.1, 0, -0.12]; P.restR = [-0.05, 0, 0.1];
    // archer stance: left shoulder toward the target, right hand drawn to the chest
    const draw = (k, pitch, pull) => {
      T.rotation.y = 0.95 * k; P.head.rotation.y = -0.85 * k;
      setArm(P.armL, lerp(P.restL[0], -1.57 - pitch, k), -0.95 * k, -0.12 * (1 - k)); aimHand(P.handL, P.armL, lerp(0, -pitch, k)); P.handL.rotation.y = 0;
      setArm(P.armR, lerp(P.restR[0], -1.57 - pitch * 0.8, k), lerp(0, -1.25 - pull * 0.35, k), 0.1 * (1 - k)); P.handR.rotation.set(0, 1.25 * k, 0);
      P.legL.rotation.x = -0.25 * k; P.legR.rotation.x = 0.25 * k;
    };
    P.pose = (t, a, sk, k) => {
      const fan = 1.2, lift = 0.5; let spread = 1, bright = 1;
      P.arrow.visible = false; P.handL.rotation.set(0, 0, 0); P.handR.rotation.set(0, 0, 0);
      if (a > 0) { const { u, v } = swing(a); draw(1, 0.05, u); P.arrow.visible = a < 0.6; P.root.position.z = -v * 0.08; }
      if (sk === 1) { draw(k, 0.45, 1); P.arrow.visible = true; }
      else if (sk === 2) { // Nine-Tail Blaze: tails flare into a full fan, arms thrown wide
        spread = 1 + 0.45 * k; bright = 1 + 0.35 * k; P.head.rotation.x = -0.12 * k;
        setArm(P.armL, -0.3, 0, -1.25 * k); setArm(P.armR, -0.3, 0, 1.25 * k); P.root.position.y += 0.08 * k;
      }
      for (const tl of P.tails) {
        const q = tl.userData.a, w = S(t * 2.5 + q * 2) * 0.06;
        tl.rotation.set(-lift + Math.abs(q) * 0.2 + (spread - 1) * 0.5, 0, q * fan * spread + w);
        tl.children[2].scale.setScalar(bright + S(t * 7 + q * 5) * 0.06);
      }
    };
    P.r = 0.65;
    return { P, h: 2.6 };
  },

  // Fizzle, the Magma Brawler: hunched salamander bruiser, lava-crack skin, spiky glowing crest, magma gauntlets
  fizzle() {
    const c = 0xd8402a, bl = 0xffc860, sp = 0xffd040, cr = 0xffa020, lava = 0xff6a20, rock = 0x4a2a24;
    const P = rig({ hip: 0.72, legX: 0.24, legW: 0.32, thighC: c, shinC: shade(c, 0.85), footC: bl, tw: 0.94, th: 0.8, armW: 0.27, armL: 0.66, upperC: c, foreC: c, handC: rock, handW: 0.3, headZ: 0.1 });
    const T = P.torso;
    T.add(rb(0.94, 0.8, 0.56, c, 0, 0.4, 0, 0.07, 1.16), rb(0.58, 0.56, 0.06, bl, 0, 0.34, 0.29, 0.03), B(0.5, 0.03, 0.02, shade(bl, 0.8), 0, 0.26, 0.325), B(0.5, 0.03, 0.02, shade(bl, 0.8), 0, 0.42, 0.325),
      rot(E(0.05, 0.32, 0.03, lava, -0.38, 0.56, 0.29, 0.9), 0, 0, 0.5), rot(E(0.05, 0.22, 0.03, lava, -0.33, 0.3, 0.29, 0.9), 0, 0, -0.4), rot(E(0.05, 0.3, 0.03, lava, 0.37, 0.5, 0.29, 0.9), 0, 0, -0.45),
      B(0.12, 0.03, 0.12, sp, -0.34, 0.81, 0.05), B(0.1, 0.03, 0.1, sp, 0.3, 0.81, -0.12), B(0.98, 0.1, 0.6, shade(c, 0.6), 0, 0.03, 0), E(0.14, 0.12, 0.04, cr, 0, 0.03, 0.31, 0.8));
    for (let i = 0; i < 4; i++) T.add(rot(E(0.07, 0.3 - i * 0.04, 0.16, i % 2 ? sp : cr, 0, 0.76 - i * 0.2, -0.3, 0.8), -0.7, 0, 0));
    T.add(rot(E(0.05, 0.36, 0.03, lava, 0.28, 0.42, -0.29, 0.9), 0, 0, 0.6));
    T.rotation.x = 0.12;
    const tail = pivot(0, 0.08, -0.3, rb(0.32, 0.26, 0.52, c, 0, -0.08, -0.22, 0.06), rb(0.22, 0.18, 0.44, c, 0, -0.16, -0.62, 0.05), E(0.06, 0.12, 0.14, cr, 0, 0.08, -0.3, 0.8), E(0.05, 0.1, 0.12, sp, 0, -0.03, -0.66, 0.8), E(0.1, 0.1, 0.1, 0xffe070, 0, -0.18, -0.88, 1));
    T.add(tail); P.tail = tail;
    const H = P.head;
    const jaw = pivot(0, 0.06, 0.06, rb(0.56, 0.1, 0.46, bl, 0, -0.02, 0.1, 0.03)); P.jaw = jaw;
    H.add(rb(0.64, 0.32, 0.52, c, 0, 0.22, 0.1, 0.07), jaw, rb(0.2, 0.18, 0.18, c, -0.2, 0.42, 0.16, 0.05), rb(0.2, 0.18, 0.18, c, 0.2, 0.42, 0.16, 0.05),
      B(0.42, 0.03, 0.02, shade(c, 0.45), 0, 0.1, 0.362), B(0.07, 0.05, 0.02, 0xff8a8a, -0.22, 0.17, 0.362), B(0.07, 0.05, 0.02, 0xff8a8a, 0.22, 0.17, 0.362),
      E(0.07, 0.32, 0.22, cr, 0, 0.48, -0.02, 0.85), E(0.06, 0.24, 0.16, sp, 0, 0.44, -0.2, 0.85), rot(E(0.04, 0.2, 0.07, sp, -0.36, 0.26, 0.02, 0.8), 0, 0, 0.8), rot(E(0.04, 0.2, 0.07, sp, 0.36, 0.26, 0.02, 0.8), 0, 0, -0.8));
    eyes(H, 0.2, 0.41, 0.255, 0.11, INK, shade(c, 0.6), 0.35);
    // magma gauntlets
    for (const hd of [P.handL, P.handR]) hd.add(rb(0.46, 0.44, 0.46, rock, 0, -0.1, 0.02, 0.07), E(0.48, 0.09, 0.12, cr, 0, -0.03, 0.22, 0.9), rot(E(0.05, 0.34, 0.03, lava, 0.12, -0.12, 0.25, 0.9), 0, 0, 0.4),
      rb(0.4, 0.12, 0.4, 0x3a201c, 0, 0.16, 0, 0.03), E(0.42, 0.04, 0.42, lava, 0, 0.23, 0, 0.6), E(0.09, 0.14, 0.09, sp, 0, 0.17, 0.12, 0.8));
    P.fists = [P.handL, P.handR];
    fx(P, 1, P.g, ...[[-0.45, 2.6, 0.4, 0.14], [0.05, 2.78, 0.5, 0.12], [0.5, 2.55, 0.3, 0.13], [-0.1, 2.45, 0.7, 0.1], [0.3, 2.88, 0.2, 0.09]].map(([x, y, z, s2], i) => E(s2, s2, s2, i % 2 ? 0xffe070 : cr, x, y, z, 1)));
    const ring = fx(P, 2, P.g);
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; const x = S(a) * 1.15, z = C(a) * 1.15, fh = 0.45 + (i % 3) * 0.18; ring.add(rot(pivot(x, 0, z, B(0.34, fh * 0.45, 0.34, lava, 0, fh * 0.22, 0, 1), B(0.24, fh * 0.4, 0.24, cr, 0.03, fh * 0.62, 0.02, 1), B(0.13, fh * 0.32, 0.13, 0xffe070, -0.02, fh * 0.95, 0.03, 1)), 0, i * 0.7, 0.12 * S(i * 2))); }
    P.restL = [-0.3, 0, -0.25]; P.restR = [-0.3, 0, 0.25];
    P.pose = (t, a, sk, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], 0.7, -1.6, u, v), 0, mix3(0.25, 0.35, 0.05, u, v));
      setArm(P.armL, mix3(P.restL[0], -1.1, -0.2, u, v), 0, P.restL[2]);
      T.rotation.y = u * 0.35 - v * 0.4; P.root.position.z = v * 0.15;
      P.legL.rotation.z = -0.1; P.legR.rotation.z = 0.1; P.jaw.rotation.x = 0;
      P.tail.rotation.set(-0.25, S(t * 1.8) * 0.25, 0);
      let fs = 1;
      if (sk === 1) { // Magma Fists: both gauntlets raised overhead, white-hot
        setArm(P.armL, -2.6 * k + P.restL[0] * (1 - k), 0, -0.3 * k); setArm(P.armR, -2.6 * k + P.restR[0] * (1 - k), 0, 0.3 * k); P.handL.rotation.x = P.handR.rotation.x = 2.3 * k; fs = 1 + 0.2 * k; P.head.rotation.x = -0.25 * k;
      } else if (sk === 2) { // Eruption Roar: arms wide, head back, crest blazing
        setArm(P.armL, -0.35, 0, -1.3 * k); setArm(P.armR, -0.35, 0, 1.3 * k); P.head.rotation.x = -0.45 * k; P.jaw.rotation.x = 0.35 * k; T.rotation.x = 0.12 - 0.2 * k;
      }
      for (const f of P.fists) f.scale.setScalar(fs);
    };
    P.r = 0.8;
    return { P, h: 2.45 };
  },

  // Nimbus, the Storm Sage: owl sage in cloud-puff robes, round owl face, staff topped with a tiny thundercloud
  nimbus() {
    const cl = 0xf4f8ff, cl2 = 0xd4e2f4, face = 0xffffff, beak = 0xf2c230, storm = 0x6a7ec8, bolt = 0xfff27a, wood = 0x8a6a4a, gray = 0x9aa8c0;
    const L = 0.22; // soft self-light so the clouds read white in shade
    const P = rig({ hip: 0.62, legX: 0.14, legW: 0.2, thighC: cl2, shinC: cl2, footC: beak, tw: 0.7, th: 0.82, armW: 0.24, armL: 0.68, upperC: cl, foreC: cl2, handC: beak, handW: 0.2 });
    const T = P.torso;
    T.add(rb(0.7, 0.82, 0.5, cl, 0, 0.41, 0, 0.06, 0.92, 0.92, L), mesh(cgeo(0.98, 0.66, 0.7, 0.05, 0.7, 0.7), cl2, 0, -0.26, 0, L), B(1.0, 0.07, 0.72, storm, 0, -0.56, 0),
      rb(0.42, 0.5, 0.06, face, 0, 0.38, 0.25, 0.03, 1, 1, L), rot(E(0.08, 0.98, 0.04, bolt, 0, 0.42, 0.27, 0.7), 0, 0, 0.62),
      rr(0.94, 0.26, 0.62, cl, 0, 0.8, 0, 0.12, 1, 1, L), rr(0.3, 0.26, 0.3, cl2, -0.44, 0.84, 0.0, 0.12, 1, 1, L), rr(0.3, 0.26, 0.3, cl2, 0.44, 0.84, 0.0, 0.12, 1, 1, L),
      rr(0.4, 0.24, 0.32, cl, -0.34, -0.54, 0.24, 0.11, 1, 1, L), rr(0.4, 0.24, 0.32, cl, 0.36, -0.52, 0.22, 0.11, 1, 1, L), rr(0.46, 0.26, 0.34, cl, 0, -0.54, -0.3, 0.12, 1, 1, L));
    for (const [s, a] of [[-1, P.armL], [1, P.armR]]) a.add(rb(0.34, 0.36, 0.36, cl2, 0, -0.5, 0, 0.05, 1, 1, L), B(0.06, 0.52, 0.32, cl, s * 0.17, -0.42, -0.06, L), B(0.36, 0.05, 0.38, storm, 0, -0.66, 0));
    const H = P.head;
    H.add(rr(0.74, 0.62, 0.62, cl, 0, 0.3, 0, 0.22, 1, 1, L), rr(0.62, 0.46, 0.06, face, 0, 0.28, 0.3, 0.04, 1, 1, L),
      B(0.23, 0.23, 0.03, 0xffd860, -0.14, 0.32, 0.33, 0.25), B(0.23, 0.23, 0.03, 0xffd860, 0.14, 0.32, 0.33, 0.25), rb(0.11, 0.13, 0.12, beak, 0, 0.17, 0.35, 0.03),
      rot(mesh(cgeo(0.14, 0.28, 0.12, 0.03, 0.35, 1), cl2, -0.27, 0.66, 0, L), 0, 0, 0.45), rot(mesh(cgeo(0.14, 0.28, 0.12, 0.03, 0.35, 1), cl2, 0.27, 0.66, 0, L), 0, 0, -0.45),
      B(0.06, 0.04, 0.02, 0xf4b0c0, -0.24, 0.15, 0.32), B(0.06, 0.04, 0.02, 0xf4b0c0, 0.24, 0.15, 0.32));
    eyes(H, 0.14, 0.31, 0.35, 0.11, INK, storm, 0.2);
    // staff with a little thundercloud on top
    const cloud = pivot(0, 1.34, 0, rr(0.44, 0.24, 0.34, gray, 0, 0, 0, 0.1, 1, 1, 0.1), rr(0.26, 0.22, 0.26, 0xb8c4d8, -0.12, 0.13, 0, 0.1, 1, 1, 0.1), rr(0.22, 0.2, 0.22, 0xb8c4d8, 0.13, 0.1, 0.03, 0.09, 1, 1, 0.1),
      rot(E(0.06, 0.18, 0.04, bolt, 0.04, -0.2, 0.05, 1), 0, 0, -0.5), rot(E(0.06, 0.14, 0.04, bolt, 0.0, -0.32, 0.05, 1), 0, 0, 0.5));
    const staff = pivot(0, 0, 0, B(0.08, 1.7, 0.08, wood, 0, 0.33, 0), B(0.13, 0.1, 0.13, GOLD, 0, 1.16, 0), B(0.12, 0.08, 0.12, GOLD, 0, -0.5, 0), cloud);
    P.handR.add(staff); P.cloud = cloud;
    fx(P, 1, cloud, rot(E(0.1, 0.5, 0.08, bolt, 0.1, -0.5, 0, 1), 0, 0, -0.5), rot(E(0.1, 0.5, 0.08, bolt, -0.05, -0.92, 0, 1), 0, 0, 0.5), rot(E(0.08, 0.4, 0.06, bolt, -0.35, -0.4, 0.1, 1), 0, 0, 0.6));
    const gale = fx(P, 2, P.g); gale.position.y = 1.0; P.spin.push([gale, 2.4, 'y']);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, r = 1.05; gale.add(i % 2 ? rr(0.3, 0.2, 0.26, cl, S(a) * r, S(a * 3) * 0.2, C(a) * r, 0.09, 1, 1, 0.4) : rot(E(0.04, 0.04, 0.6, 0xd8f4ff, S(a) * r, S(a * 3) * 0.2 + 0.2, C(a) * r, 0.6), 0, a + PI / 2, 0)); }
    
    P.hover = 0.14; P.restL = [-0.2, 0, -0.18]; P.restR = [-0.3, 0, 0.14];
    P.pose = (t, a, sk, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], -0.1, -1.4, u, v), 0, 0.14); aimHand(P.handR, P.armR, mix3(0, -0.2, 1.0, u, v));
      T.rotation.y = -v * 0.2; let cs = 1;
      if (sk === 1) { // Thunderhead: staff high, the little cloud swells and crackles
        setArm(P.armR, lerp(P.restR[0], -1.9, k), 0, 0.15 * k); aimHand(P.handR, P.armR, 0.45 * k); cs = 1 + 0.6 * k;
        setArm(P.armL, -0.8 * k - 0.2, 0, -0.5 * k); P.head.rotation.x = -0.25 * k;
      } else if (sk === 2) { // Gale Ward: wing-sleeves thrown open, winds circling
        setArm(P.armL, -0.2, 0, -1.4 * k); setArm(P.armR, -0.2, 0, 1.4 * k); aimHand(P.handR, P.armR, 0); P.root.position.y += 0.15 * k;
      }
      P.cloud.scale.setScalar(cs * (1 + S(t * 3) * 0.04));
      P.legL.rotation.x = 0; P.legR.rotation.x = 0;
    };
    P.r = 0.65; P.fly = true;
    return { P, h: 2.55 };
  },

  // Shelly, the Tide Guardian: turtle guardian with a big shell back, coral trims and a trident
  shelly() {
    const sk = 0x6ad0b0, sh = 0x2a7ac8, shL = 0x5aaae8, shD = 0x1e5a9a, rim = 0xf0e0b0, bub = 0xbff4ff, coral = 0xff8aa8, pearl = 0xfff4f8;
    const P = rig({ hip: 0.74, legX: 0.22, legW: 0.32, thighC: sk, shinC: sk, footC: shade(sk, 0.85), tw: 0.86, th: 0.8, armW: 0.27, armL: 0.72, upperC: sk, foreC: sh, handC: sk });
    const T = P.torso;
    T.add(rb(0.86, 0.8, 0.5, sk, 0, 0.4, 0, 0.06), rb(0.66, 0.66, 0.08, rim, 0, 0.4, 0.26, 0.03), B(0.6, 0.03, 0.02, shade(rim, 0.8), 0, 0.3, 0.305), B(0.6, 0.03, 0.02, shade(rim, 0.8), 0, 0.52, 0.305), B(0.03, 0.62, 0.02, shade(rim, 0.8), 0, 0.4, 0.306),
      rb(1.24, 1.18, 0.14, shD, 0, 0.44, -0.24, 0.04), rr(1.12, 1.08, 0.5, sh, 0, 0.44, -0.48, 0.2), rb(0.36, 0.38, 0.08, shL, 0, 0.46, -0.74, 0.03),
      B(0.28, 0.28, 0.06, shL, -0.3, 0.76, -0.7), B(0.28, 0.28, 0.06, shL, 0.3, 0.76, -0.7), B(0.28, 0.28, 0.06, shL, -0.3, 0.14, -0.7), B(0.28, 0.28, 0.06, shL, 0.3, 0.14, -0.7),
      rot(B(0.07, 0.3, 0.07, coral, 0.38, 1.08, -0.42), 0, 0, -0.4), rot(B(0.06, 0.22, 0.06, coral, 0.48, 1.02, -0.36), 0, 0, -0.9), rot(B(0.06, 0.24, 0.06, coral, -0.4, 1.04, -0.5), 0, 0, 0.5),
      B(0.9, 0.1, 0.54, shD, 0, 0.04, 0), E(0.12, 0.12, 0.05, pearl, 0, 0.04, 0.28, 0.6));
    for (const s of [-1, 1]) T.add(rr(0.4, 0.22, 0.46, sh, s * 0.54, 0.8, 0, 0.09), B(0.42, 0.05, 0.48, rim, s * 0.54, 0.7, 0), rot(B(0.05, 0.2, 0.05, coral, s * 0.6, 0.98, 0.08), 0, 0, -s * 0.4), rot(B(0.05, 0.15, 0.05, coral, s * 0.5, 0.96, -0.08), 0, 0, s * 0.3));
    const bubs = pivot(0, 0, 0); T.add(bubs); P.bubs = bubs;
    for (const [x, y, z, s] of [[0.62, 1.2, -0.5, 0.1], [0.72, 1.42, -0.42, 0.07], [-0.58, 1.3, -0.6, 0.08]]) bubs.add(E(s, s, s, bub, x, y, z, 0.45));
    const H = P.head;
    H.add(rr(0.54, 0.48, 0.52, sk, 0, 0.26, 0.06, 0.16), B(0.2, 0.03, 0.02, shade(sk, 0.5), 0, 0.12, 0.325), B(0.07, 0.04, 0.02, 0xf2a0b0, -0.17, 0.16, 0.32), B(0.07, 0.04, 0.02, 0xf2a0b0, 0.17, 0.16, 0.32),
      rb(0.6, 0.16, 0.52, sh, 0, 0.5, 0.02, 0.05, 0.85, 0.85), B(0.3, 0.05, 0.3, shL, 0, 0.59, 0.02), E(0.11, 0.11, 0.06, pearl, 0, 0.5, 0.29, 0.6),
      rot(B(0.05, 0.22, 0.05, coral, -0.14, 0.62, 0.16), 0, 0, 0.35), rot(B(0.05, 0.22, 0.05, coral, 0.14, 0.62, 0.16), 0, 0, -0.35), B(0.05, 0.2, 0.05, coral, 0, 0.68, 0.12));
    eyes(H, 0.12, 0.29, 0.325, 0.1, INK, shD, 0.2);
    // trident along +y of the right hand
    const tri = pivot(0, 0, 0, B(0.08, 2.05, 0.08, 0x2a6a8a, 0, 0.5, 0), B(0.12, 0.08, 0.12, GOLD, 0, 1.05, 0), B(0.12, 0.08, 0.12, GOLD, 0, -0.42, 0),
      B(0.56, 0.08, 0.08, GOLD, 0, 1.52, 0), B(0.07, 0.42, 0.07, GOLD, -0.24, 1.76, 0), B(0.07, 0.42, 0.07, GOLD, 0.24, 1.76, 0), B(0.08, 0.56, 0.08, GOLD, 0, 1.82, 0),
      E(0.11, 0.11, 0.11, pearl, 0, 1.52, 0.05, 0.7), E(0.07, 0.1, 0.07, bub, -0.24, 2.0, 0, 0.7), E(0.07, 0.1, 0.07, bub, 0.24, 2.0, 0, 0.7), E(0.08, 0.12, 0.08, bub, 0, 2.13, 0, 0.7));
    P.handR.add(tri);
    fx(P, 1, P.g, aura(2.1, 2.5, 2.1, bub, 0, 1.15, 0.05, 0.18), E(0.09, 0.09, 0.09, bub, 0.8, 1.9, 0.6, 0.6), E(0.07, 0.07, 0.07, bub, -0.7, 2.1, 0.5, 0.6));
    const wave = fx(P, 2, P.g); P.spin.push([wave, -1.5, 'y']);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; const wh2 = 0.45 + (i % 2) * 0.25, x = S(a) * 1.2, z = C(a) * 1.2; wave.add(rot(pivot(x, 0, z, mesh(cgeo(0.62, wh2, 0.22, 0.05, 0.75, 0.6), i % 2 ? 0x3cb8ff : 0x5aaae8, 0, wh2 / 2, 0, 0.35), rot(rb(0.5, 0.1, 0.24, 0xeaffff, 0, wh2, 0.08, 0.03, 1, 1, 0.5), 0.5)), 0, a, 0)); }
    for (let i = 0; i < 5; i++) wave.add(E(0.1, 0.1, 0.1, bub, S(i * 1.3) * 0.9, 0.7 + i * 0.35, C(i * 1.3) * 0.9, 0.6));
    P.restR = [-0.3, 0, 0.14];
    P.pose = (t, a, sk2, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], 0.25, -1.45, u, v), 0, 0.14); aimHand(P.handR, P.armR, mix3(0, -0.2, PI / 2, u, v));
      T.rotation.y = u * 0.2 - v * 0.25; P.root.position.z = v * 0.12;
      P.bubs.position.y = S(t * 2) * 0.06;
      if (sk2 === 1) { // Shell Fortress: crouch, arms crossed, bubble dome
        P.root.position.y -= 0.12 * k; P.legL.rotation.x = -0.3 * k; P.legR.rotation.x = 0.3 * k;
        setArm(P.armL, -1.3 * k, 0, 0.55 * k); setArm(P.armR, -1.15 * k, 0, -0.5 * k); aimHand(P.handR, P.armR, 0.3 * k); P.head.rotation.x = 0.12 * k;
      } else if (sk2 === 2) { // Tidal Surge: trident raised, a ring of waves rising
        setArm(P.armR, lerp(P.restR[0], -2.35, k), 0, 0.1); aimHand(P.handR, P.armR, 0.45 * k); setArm(P.armL, -0.4, 0, -0.9 * k); P.head.rotation.x = -0.2 * k;
      }
    };
    P.r = 0.8;
    return { P, h: 2.5 };
  },

  // Glint, the Prism Mage: slender moth mage, large crystal wings, gem-tipped antennae, floating prism shards
  glint() {
    const bd = 0xf4eeff, fz = 0xe0d0ff, gem = 0xe07cff, wc = [0xff9ad8, 0x8ff0ff, 0xc8a0ff, 0xfff0a0], robe = 0xb48ce8;
    const P = rig({ hip: 0.92, legX: 0.12, legW: 0.19, thighC: robe, shinC: fz, footC: bd, tw: 0.5, th: 0.76, armW: 0.16, armL: 0.72, upperC: fz, foreC: bd, handC: bd, handW: 0.17 });
    const T = P.torso;
    T.add(rb(0.5, 0.76, 0.32, fz, 0, 0.38, 0, 0.05, 1.15), mesh(cgeo(0.64, 0.56, 0.42, 0.04, 0.8, 0.8), robe, 0, -0.06, 0), B(0.66, 0.05, 0.44, wc[3], 0, -0.33, 0, 0.3),
      B(0.54, 0.07, 0.36, wc[3], 0, 0.24, 0, 0.3), rr(0.68, 0.2, 0.46, 0xffffff, 0, 0.76, 0, 0.09), E(0.12, 0.12, 0.05, gem, 0, 0.5, 0.17, 1), aura(0.22, 0.22, 0.12, 0xffc0ff, 0, 0.5, 0.17, 0.35));
    for (const a of [P.armL, P.armR]) a.add(rb(0.24, 0.1, 0.24, 0xffffff, 0, -0.38, 0, 0.03));
    // crystal wings: diamond panes on a pivot per side (ry folds them back)
    const mkW = (s) => {
      const w = pivot(s * 0.08, 0.6, -0.2,
        rot(B(0.82, 0.82, 0.03, wc[0], s * 0.6, 0.5, 0, 0.45), 0, 0, PI / 4), rot(B(0.4, 0.4, 0.04, wc[3], s * 0.66, 0.56, 0, 0.6), 0, 0, PI / 4),
        rot(B(0.56, 0.56, 0.03, wc[1], s * 0.44, -0.22, 0.01, 0.45), 0, 0, PI / 4), rot(B(0.26, 0.26, 0.04, wc[2], s * 0.48, -0.26, 0.01, 0.6), 0, 0, PI / 4),
        E(0.09, 0.09, 0.05, 0xffffff, s * 1.18, 1.08, 0, 1));
      T.add(w); return w;
    };
    P.wingL = mkW(-1); P.wingR = mkW(1);
    const H = P.head;
    H.add(rr(0.46, 0.44, 0.42, bd, 0, 0.24, 0.02, 0.14), rr(0.5, 0.12, 0.44, fz, 0, 0.45, 0, 0.05), B(0.05, 0.03, 0.02, 0xf4a0d0, -0.15, 0.13, 0.235), B(0.05, 0.03, 0.02, 0xf4a0d0, 0.15, 0.13, 0.235),
      rot(B(0.04, 0.46, 0.04, fz, -0.12, 0.72, 0.04), 0.25, 0, 0.38), rot(B(0.04, 0.46, 0.04, fz, 0.12, 0.72, 0.04), 0.25, 0, -0.38),
      rot(B(0.14, 0.2, 0.03, fz, -0.18, 0.78, 0.02), 0.25, 0, 0.38), rot(B(0.14, 0.2, 0.03, fz, 0.18, 0.78, 0.02), 0.25, 0, -0.38),
      E(0.1, 0.1, 0.05, gem, -0.22, 0.94, 0.1, 0.9), E(0.1, 0.1, 0.05, gem, 0.22, 0.94, 0.1, 0.9));
    eyes(H, 0.11, 0.26, 0.235, 0.11, 0x3a2a5a, null);
    const focus = pivot(0, -0.1, 0.12, gem45(0.14, 0xffffff, 0, 0, 0, 1), aura(0.28, 0.28, 0.28, 0xeaffff, 0, 0, 0, 0.4)); P.handR.add(focus); P.focus = focus;
    const orbit = pivot(0, 1.35, 0); P.root.add(orbit); P.orbit = orbit;
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; orbit.add(gem45(0.13, wc[i], S(a) * 0.72, (i % 2) * 0.2 - 0.1, C(a) * 0.72, 1)); }
    fx(P, 1, P.g, E(0.1, 0.1, 1.8, 0xffffff, 0, 1.45, 1.35, 1), ...wc.map((c, i) => E(0.04, 0.04, 1.7, c, (i % 2 ? 0.07 : -0.07), 1.45 + (i < 2 ? 0.07 : -0.07), 1.35, 1)), aura(0.42, 0.42, 1.9, 0xffffff, 0, 1.45, 1.35, 0.25));
    fx(P, 2, P.g, aura(0.7, 0.7, 0.7, 0xffffff, 0, 1.5, 0.15, 0.3), ...[0, 1, 2, 3, 4, 5].map((i) => rot(E(0.05, 0.05, 0.7, wc[i % 4], S(i * 1.05) * 0.95, 1.5 + C(i * 1.05) * 0.95, 0.1, 1), 0, 0, 0)));
    P.hover = 0.22; P.restL = [-0.15, 0, -0.15]; P.restR = [-0.35, 0, 0.12];
    P.pose = (t, a, sk, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], -0.7, -1.55, u, v), 0, mix3(0.12, 0.3, 0.05, u, v)); P.focus.scale.setScalar(1 + u * 0.5 + v * 0.8);
      let fl = 0.28 + S(t * 3) * 0.1, os = 1, ws = 1;
      if (sk === 1) { // Prism Beam: both hands forward, shards line up behind the beam
        setArm(P.armL, -1.5 * k, 0, 0.25 * k); setArm(P.armR, -1.5 * k, 0, -0.25 * k); P.focus.scale.setScalar(1 + 0.6 * k); fl = lerp(fl, 0.75, k); os = 1 - 0.3 * k;
      } else if (sk === 2) { // Dazzle Burst: arms up in a V, wings blazing wide
        setArm(P.armL, -0.4, 0, -2.4 * k); setArm(P.armR, -0.4, 0, 2.4 * k); fl = lerp(fl, 0.05, k); ws = 1 + 0.3 * k; os = 1 + 0.6 * k; P.root.position.y += 0.15 * k; P.head.rotation.x = -0.15 * k;
      }
      P.wingL.rotation.set(0, -fl, 0); P.wingR.rotation.set(0, fl, 0); P.wingL.scale.setScalar(ws); P.wingR.scale.setScalar(ws);
      P.orbit.rotation.y = t * 1.4; P.orbit.scale.set(os, 1, os); P.orbit.position.y = 1.35 + S(t * 2) * 0.05;
      for (const s of P.orbit.children) s.rotation.y = t * 2;
      P.legL.rotation.x = 0.1; P.legR.rotation.x = -0.05;
    };
    P.r = 0.6; P.fly = true;
    return { P, h: 2.6 };
  },

  // Sleet, the Frost Wolf Warrior: upright wolf in ice armour, frosty fur ruff, twin ice blades
  sleet() {
    const c = 0xeaf4ff, mk = 0x7096c8, wh = 0xffffff, ice = 0x9fe0ff, hilt = 0x2a4a7a;
    const P = rig({ hip: 0.92, legX: 0.16, legW: 0.26, thighC: c, shinC: mk, footC: wh, tw: 0.74, th: 0.82, armW: 0.22, armL: 0.76, upperC: c, foreC: mk, handC: wh });
    const T = P.torso;
    T.add(rb(0.74, 0.82, 0.42, c, 0, 0.41, 0, 0.06, 1.12), rb(0.64, 0.46, 0.1, ice, 0, 0.46, 0.21, 0.03, 1, 1, 0.25), B(0.66, 0.05, 0.12, mk, 0, 0.24, 0.22), E(0.1, 0.14, 0.04, ICE, 0, 0.46, 0.28, 0.7),
      B(0.8, 0.1, 0.48, mk, 0, 0.05, 0), B(0.24, 0.32, 0.06, ice, -0.2, -0.12, 0.22, 0.2), B(0.24, 0.32, 0.06, ice, 0.2, -0.12, 0.22, 0.2),
      rr(1.0, 0.3, 0.62, wh, 0, 0.82, 0, 0.13), rot(B(0.16, 0.22, 0.16, wh, -0.46, 0.82, 0.12), 0, 0, 0.6), rot(B(0.16, 0.22, 0.16, wh, 0.46, 0.82, 0.12), 0, 0, -0.6), rot(rb(0.26, 0.26, 0.12, wh, 0, 0.66, 0.26, 0.04), 0.35));
    for (const s of [-1, 1]) T.add(rb(0.34, 0.16, 0.4, ice, s * 0.5, 0.92, -0.02, 0.03, 1, 1, 0.2), rot(E(0.07, 0.3, 0.07, ice, s * 0.58, 1.08, -0.04, 0.5), 0, 0, -s * 0.5), rot(E(0.06, 0.22, 0.06, ice, s * 0.46, 1.06, -0.14, 0.5), -0.3, 0, -s * 0.3));
    const tail = pivot(0, 0.1, -0.2, rot(rb(0.24, 0.24, 0.52, c, 0, 0, -0.24, 0.07), 0.25), rot(rb(0.22, 0.22, 0.2, ice, 0, 0.1, -0.56, 0.06, 1, 1, 0.6), 0.25));
    T.add(tail); P.tail = tail;
    const H = P.head;
    H.add(rr(0.5, 0.46, 0.46, c, 0, 0.26, 0.02, 0.13), rb(0.24, 0.18, 0.3, wh, 0, 0.13, 0.32, 0.04, 0.85), B(0.1, 0.07, 0.04, INK, 0, 0.21, 0.47),
      rot(B(0.14, 0.05, 0.03, mk, -0.08, 0.43, 0.25), 0, 0, -0.35), rot(B(0.14, 0.05, 0.03, mk, 0.08, 0.43, 0.25), 0, 0, 0.35),
      rot(mesh(cgeo(0.17, 0.3, 0.08, 0.02, 0.25, 1), mk, -0.15, 0.6, -0.02), 0, 0, 0.18), rot(mesh(cgeo(0.17, 0.3, 0.08, 0.02, 0.25, 1), mk, 0.15, 0.6, -0.02), 0, 0, -0.18),
      rot(B(0.07, 0.15, 0.02, 0xf0c8d8, -0.15, 0.56, 0.025), 0, 0, 0.18), rot(B(0.07, 0.15, 0.02, 0xf0c8d8, 0.15, 0.56, 0.025), 0, 0, -0.18),
      rot(B(0.12, 0.16, 0.12, wh, -0.27, 0.12, 0.04), 0, 0, 0.5), rot(B(0.12, 0.16, 0.12, wh, 0.27, 0.12, 0.04), 0, 0, -0.5), E(0.06, 0.14, 0.05, ice, 0, 0.53, 0.2, 0.8));
    eyes(H, 0.11, 0.29, 0.255, 0.09, 0x1c4a8a, mk, 0.3);
    // twin ice blades along +z of each hand
    const blade = () => pivot(0, 0, 0, B(0.08, 0.08, 0.2, hilt, 0, 0, -0.02), B(0.3, 0.08, 0.08, hilt, 0, 0, 0.1), E(0.08, 0.08, 0.06, ice, 0, 0, 0.15, 0.6),
      rot(mesh(cgeo(0.16, 0.9, 0.06, 0, 0.3, 1), ice, 0, 0, 0.6, 0.5), PI / 2, 0, 0), rot(B(0.03, 0.7, 0.07, wh, 0, 0, 0.5, 0.3), PI / 2, 0, 0));
    P.bL = blade(); P.bR = blade(); P.handL.add(P.bL); P.handR.add(P.bR);
    const frost = fx(P, 1, P.g); frost.position.y = 1.3; P.spin.push([frost, 1.6, 'y']);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; frost.add(rot(E(0.18, 0.04, 0.04, wh, S(a) * 0.95, S(a * 2) * 0.25, C(a) * 0.95, 0.8), 0, 0, PI / 4), rot(E(0.18, 0.04, 0.04, wh, S(a) * 0.95, S(a * 2) * 0.25, C(a) * 0.95, 0.8), 0, 0, -PI / 4)); }
    
    const spikes = fx(P, 2, P.g);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, hh = 0.5 + (i % 3) * 0.25; spikes.add(rot(mesh(cgeo(0.2, hh, 0.2, 0, 0.1, 0.1), i % 2 ? ice : wh, S(a) * 1.2, hh / 2, C(a) * 1.2, 0.6), C(a) * 0.3, 0, -S(a) * 0.3)); }
    
    P.restL = [-0.3, 0, -0.14]; P.restR = [-0.3, 0, 0.14];
    P.pose = (t, a, sk, k) => {
      const { u, v } = swing(a);
      setArm(P.armR, mix3(P.restR[0], -2.6, -0.35, u, v), 0, mix3(0.14, 0.35, -0.35, u, v));
      setArm(P.armL, mix3(P.restL[0], -0.6, 0.2, u, v), 0, P.restL[2]);
      T.rotation.y = u * 0.3 - v * 0.35;
      P.tail.rotation.set(0, S(t * 2.6) * 0.3, 0);
      const bp = 0.55 * (1 - v) * (1 - u); P.bL.rotation.set(bp, -0.25, 0); P.bR.rotation.set(bp, 0.25, 0);
      if (sk === 1) { // Blizzard Fangs: blades crossed in an X guard, snow swirling
        setArm(P.armL, -1.25 * k, 0, 0.55 * k); setArm(P.armR, -1.25 * k, 0, -0.55 * k); P.legL.rotation.x = -0.3 * k; P.legR.rotation.x = 0.3 * k; P.root.position.y -= 0.05 * k; P.bL.rotation.set(0, 0.6 * k, 0); P.bR.rotation.set(0, -0.6 * k, 0);
      } else if (sk === 2) { // Howl of Winter: head thrown back, blades low and wide, ice spikes erupting
        setArm(P.armL, 0.25 * k, 0, -0.75 * k); setArm(P.armR, 0.25 * k, 0, 0.75 * k); P.head.rotation.x = -0.6 * k; T.rotation.x = -0.12 * k;
        P.bL.rotation.set(0.5 * k, -0.4 * k, 0); P.bR.rotation.set(0.5 * k, 0.4 * k, 0); P.tail.rotation.x = 0.4 * k;
      }
    };
    P.r = 0.7;
    return { P, h: 2.65 };
  },
};

// ---------------------------------------------------------------------------------------
// shared animation: breathing idle, walk, hover; the form's pose() adds attack and skill poses
// ---------------------------------------------------------------------------------------
function animForm(P, t, moving, act, st) {
  const sk = st && st.skill ? st.skill | 0 : 0, k = st && st.k != null ? clamp(st.k, 0, 1) : 1, a = clamp(act || 0, 0, 1);
  const br = S(t * 2.2 + P.ph);
  P.root.position.set(0, P.hover ? P.hover + S(t * 1.8 + P.ph) * 0.05 : moving ? Math.abs(S(t * 8)) * 0.05 : 0, 0);
  P.root.rotation.set(0, 0, 0);
  P.torso.rotation.set(P.torso.userData.rx || 0, 0, 0);
  P.torso.scale.set(1 + br * 0.008, 1 + br * 0.018, 1 + br * 0.008);
  const lw = moving ? S(t * 8) * 0.6 : 0;
  P.legL.rotation.set(lw, 0, 0); P.legR.rotation.set(-lw, 0, 0);
  setArm(P.armL, P.restL[0] - lw * 0.35 + br * 0.03, P.restL[1], P.restL[2] - br * 0.02);
  setArm(P.armR, P.restR[0] + lw * 0.35 + br * 0.03, P.restR[1], P.restR[2] + br * 0.02);
  P.handL.rotation.set(0, 0, 0); P.handR.rotation.set(0, 0, 0);
  P.head.rotation.set(br * 0.03, sk || a ? 0 : S(t * 0.6 + P.ph) * 0.14, 0);
  for (const n of [1, 2]) for (const o of P.fx[n]) o.visible = sk === n;
  for (const [o, sp, ax] of P.spin) o.rotation[ax] = t * sp;
  P.pose(t, a, sk, k, moving);
}

export function formModel(kind) {
  const k = FORM[kind] ? kind : 'pebble', { P, h } = FORM[k]();
  P.ph = (k.length * 1.3) % 6.28;
  P.torso.userData.rx = P.torso.rotation.x;
  const g = P.g;
  g.userData.anim = (t, moving, act, st) => animForm(P, t, moving, act, st);
  g.userData.anim(0, false, 0, null);
  // scale so the top of the head (ears / crest included) sits at the form's height
  g.updateMatrixWorld(true);
  const top = new THREE.Box3().setFromObject(P.head).max.y, sc = h / top;
  g.scale.setScalar(sc);
  Object.assign(g.userData, { kind: k, form: FORM_INFO[k].name, skills: FORM_INFO[k].skills, elem: FORM_INFO[k].elem, h, r: P.r * sc, fly: !!P.fly, parts: P, synergy: true });
  let n = 0; g.traverse((o) => { if (o.isMesh) n++; }); g.userData.boxes = n;
  return g;
}
