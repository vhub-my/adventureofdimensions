// Blocky character and monster models built from boxes.
import * as THREE from 'three';

const matCache = new Map();
function mat(color, emissive = 0) {
  const k = color + '_' + emissive;
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, emissive: emissive ? color : 0, emissiveIntensity: emissive }); matCache.set(k, m); }
  return m;
}
const geoCache = new Map();
function box(w, h, d, color, x = 0, y = 0, z = 0, emissive = 0) {
  const k = w + '_' + h + '_' + d;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  const m = new THREE.Mesh(g, mat(color, emissive));
  m.position.set(x, y, z);
  return m;
}
function pivot(x, y, z, ...kids) { const g = new THREE.Group(); g.position.set(x, y, z); kids.forEach((k) => g.add(k)); return g; }

// Models face +Z. Feet at y = 0.
export function humanoid(o = {}) {
  const g = new THREE.Group();
  const skin = o.skin ?? 0xf0c8a0, shirt = o.shirt ?? 0x4477cc, pants = o.pants ?? 0x444a66, hair = o.hair ?? 0x5a3a1c;
  const W = o.wide ? 1.35 : 1;
  const legL = pivot(-0.13 * W, 0.7, 0, box(0.24 * W, 0.7, 0.26, pants, 0, -0.35, 0));
  const legR = pivot(0.13 * W, 0.7, 0, box(0.24 * W, 0.7, 0.26, pants, 0, -0.35, 0));
  const torso = box(0.52 * W, 0.66, 0.3, shirt, 0, 1.03, 0);
  const armL = pivot(-0.37 * W, 1.3, 0, box(0.2, 0.64, 0.22, o.sleeve ?? shirt, 0, -0.28, 0), box(0.2, 0.14, 0.22, skin, 0, -0.62, 0));
  const armR = pivot(0.37 * W, 1.3, 0, box(0.2, 0.64, 0.22, o.sleeve ?? shirt, 0, -0.28, 0), box(0.2, 0.14, 0.22, skin, 0, -0.62, 0));
  const head = pivot(0, 1.36, 0, box(0.44, 0.44, 0.44, skin, 0, 0.22, 0));
  if (o.hair !== null) {
    head.add(box(0.48, 0.14, 0.48, hair, 0, 0.42, 0), box(0.48, 0.3, 0.12, hair, 0, 0.28, -0.2));
  }
  if (o.face !== false) {
    const eye = o.eye ?? 0x222233;
    head.add(box(0.08, 0.08, 0.02, eye, -0.1, 0.24, 0.225, o.eyeGlow || 0), box(0.08, 0.08, 0.02, eye, 0.1, 0.24, 0.225, o.eyeGlow || 0));
  }
  g.add(legL, legR, torso, armL, armR, head);
  const parts = { legL, legR, armL, armR, head, torso, wingL: null, wingR: null, hand: armR };
  g.userData.parts = parts;
  return g;
}

export function heroModel(which) {
  let g, p;
  const held = (...kids) => { const w = pivot(0, -0.6, 0.06, ...kids); p.armR.add(w); p.weapon = w; return w; };
  const boots = (c) => { p.legL.add(box(0.26, 0.16, 0.3, c, 0, -0.63, 0.01)); p.legR.add(box(0.26, 0.16, 0.3, c, 0, -0.63, 0.01)); };
  switch (which) {
    case 'austin': {
      g = humanoid({ shirt: 0xd9642c, pants: 0x4a4038, hair: 0x6b4226 }); p = g.userData.parts;
      p.head.add(box(0.5, 0.16, 0.5, 0xf2c230, 0, 0.47, 0), box(0.54, 0.05, 0.6, 0xf2c230, 0, 0.4, 0.03), box(0.12, 0.1, 0.06, 0xfff6c0, 0, 0.47, 0.27, 1));
      g.add(box(0.54, 0.08, 0.32, 0x3a2a1c, 0, 0.74, 0), box(0.36, 0.42, 0.16, 0x7a5a36, 0, 1.06, -0.22));
      boots(0x2a2420);
      held(box(0.06, 0.06, 0.9, 0x8a6a3e, 0, 0, 0.36), box(0.56, 0.09, 0.09, 0x9aa4b0, 0, 0, 0.78),
        box(0.1, 0.09, 0.09, 0x9aa4b0, -0.3, -0.05, 0.78), box(0.1, 0.09, 0.09, 0x9aa4b0, 0.3, -0.05, 0.78)).rotation.x = -0.5;
      break;
    }
    case 'kael': {
      g = humanoid({ shirt: 0x8a94a4, pants: 0x5a6270, hair: 0x2a2a30, wide: true }); p = g.userData.parts;
      p.head.add(box(0.5, 0.3, 0.5, 0xa8b2c0, 0, 0.36, -0.01), box(0.08, 0.22, 0.08, 0xc83030, 0, 0.6, 0));
      g.add(box(0.5, 0.3, 0.06, 0x3a5aa8, 0, 1.08, 0.17), box(0.9, 0.14, 0.36, 0xa8b2c0, 0, 1.34, 0));
      boots(0x4a5260);
      held(box(0.08, 0.08, 0.2, 0x6a4a2a, 0, 0, 0.06), box(0.3, 0.08, 0.06, 0xf2c230, 0, 0, 0.18), box(0.1, 0.05, 0.9, 0xe0e6f0, 0, 0, 0.66)).rotation.x = -0.4;
      p.armL.add(box(0.08, 0.6, 0.5, 0x3a5aa8, -0.14, -0.4, 0.06), box(0.04, 0.3, 0.26, 0xf2c230, -0.19, -0.4, 0.06));
      break;
    }
    case 'rokh': {
      g = humanoid({ shirt: 0xc8a86a, pants: 0x7a5a36, hair: 0x1c1410, skin: 0xc8946a }); p = g.userData.parts;
      p.head.add(box(0.5, 0.2, 0.5, 0x3c8a8a, 0, 0.42, 0), box(0.46, 0.12, 0.04, 0x3c8a8a, 0, 0.08, 0.23), box(0.12, 0.4, 0.1, 0x3c8a8a, 0.2, 0.1, -0.26));
      g.add(box(0.14, 0.6, 0.14, 0x6a4a2a, 0.14, 1.1, -0.22), box(0.54, 0.08, 0.32, 0x3c8a8a, 0, 0.76, 0));
      boots(0x5a4226);
      held(box(0.06, 0.9, 0.06, 0x7a5a36, 0, 0.1, 0.2), box(0.06, 0.2, 0.06, 0x7a5a36, 0, 0.6, 0.12), box(0.06, 0.2, 0.06, 0x7a5a36, 0, -0.4, 0.12), box(0.02, 1.1, 0.02, 0xf0f0e0, 0, 0.1, 0.06));
      break;
    }
    case 'ignis': {
      g = humanoid({ shirt: 0x5a2a22, pants: 0x2a2424, hair: 0xe8562a, skin: 0xb8845c }); p = g.userData.parts;
      p.head.add(box(0.2, 0.2, 0.2, 0xff8a2c, 0, 0.56, 0, 0.6), box(0.46, 0.1, 0.06, 0x3a3a40, 0, 0.26, 0.23), box(0.14, 0.1, 0.04, 0xffb040, -0.1, 0.26, 0.26, 0.8), box(0.14, 0.1, 0.04, 0xffb040, 0.1, 0.26, 0.26, 0.8));
      g.add(box(0.5, 0.5, 0.06, 0x8a5a36, 0, 0.9, 0.17), box(0.56, 0.1, 0.34, 0x2a2424, 0, 0.76, 0), box(0.14, 0.14, 0.14, 0x2a2424, -0.2, 0.72, 0.2), box(0.14, 0.14, 0.14, 0x2a2424, 0.2, 0.72, 0.2));
      boots(0x1c1818);
      held(box(0.24, 0.24, 0.24, 0x2a2424, 0, -0.06, 0.1), box(0.06, 0.1, 0.06, 0xc8a86a, 0, 0.1, 0.1), box(0.08, 0.08, 0.08, 0xffb040, 0, 0.18, 0.1, 1));
      break;
    }
    case 'abigail': {
      g = humanoid({ shirt: 0xf6f2ea, pants: 0xf6f2ea, hair: 0xf2d060, skin: 0xf6d2b4, eye: 0x3a7ac8 }); p = g.userData.parts;
      g.add(box(0.6, 0.36, 0.4, 0xf6f2ea, 0, 0.6, 0), box(0.66, 0.16, 0.46, 0xe8e2d4, 0, 0.42, 0), box(0.54, 0.07, 0.32, 0xf2c230, 0, 0.8, 0));
      p.halo = box(0.4, 0.04, 0.4, 0xffe680, 0, 0.62, 0, 1);
      p.head.add(box(0.48, 0.5, 0.1, 0xf2d060, 0, 0.04, -0.22), p.halo);
      const mkWing = (s) => pivot(s * 0.08, 1.2, -0.17, box(0.5, 0.56, 0.05, 0xffffff, s * 0.28, 0.12, 0), box(0.4, 0.4, 0.05, 0xf0f4ff, s * 0.66, 0.02, 0), box(0.24, 0.26, 0.05, 0xe2eaff, s * 0.94, -0.1, 0));
      p.wingL = mkWing(-1); p.wingR = mkWing(1);
      g.add(p.wingL, p.wingR);
      held(box(0.06, 1.5, 0.06, 0xc8a86a, 0, 0.3, 0), box(0.2, 0.06, 0.2, 0xf2c230, 0, 1.02, 0), box(0.16, 0.16, 0.16, 0x7ae0ff, 0, 1.16, 0, 1));
      break;
    }
    case 'nerissa': {
      g = humanoid({ shirt: 0x2c9aa8, pants: 0x1c6a8a, hair: 0x2a4ac8, skin: 0xe8c8a8, eye: 0x1c8a8a }); p = g.userData.parts;
      g.add(box(0.6, 0.4, 0.38, 0x1c6a8a, 0, 0.58, 0), box(0.54, 0.07, 0.32, 0x9be8d8, 0, 0.8, 0), box(0.2, 0.14, 0.06, 0xf6e8c8, 0, 1.2, 0.17));
      p.head.add(box(0.48, 0.6, 0.1, 0x2a4ac8, 0, -0.02, -0.22), box(0.5, 0.06, 0.5, 0xf6e8c8, 0, 0.44, 0), box(0.1, 0.1, 0.06, 0x9be8d8, 0, 0.48, 0.24, 0.8));
      held(box(0.06, 1.8, 0.06, 0x9be8d8, 0, 0.3, 0), box(0.4, 0.06, 0.06, 0xd8f4f0, 0, 1.1, 0), box(0.06, 0.3, 0.06, 0xd8f4f0, -0.18, 1.26, 0), box(0.06, 0.4, 0.06, 0xd8f4f0, 0, 1.3, 0), box(0.06, 0.3, 0.06, 0xd8f4f0, 0.18, 1.26, 0));
      break;
    }
    case 'zia': {
      g = humanoid({ shirt: 0x8a4ac8, pants: 0x5a2a8a, hair: 0xf4f4ff, skin: 0xd8a888, eye: 0xe07cff }); p = g.userData.parts;
      g.add(box(0.62, 0.5, 0.4, 0x5a2a8a, 0, 0.52, 0), box(0.54, 0.07, 0.32, 0x7ae0ff, 0, 0.8, 0));
      p.head.add(box(0.62, 0.06, 0.62, 0x5a2a8a, 0, 0.46, 0), box(0.36, 0.2, 0.36, 0x5a2a8a, 0, 0.58, 0), box(0.2, 0.2, 0.2, 0x8a4ac8, 0, 0.76, -0.04), box(0.1, 0.1, 0.1, 0x7ae0ff, 0, 0.9, -0.08, 1));
      held(box(0.26, 0.26, 0.26, 0xe07cff, 0, -0.1, 0.12, 0.9), box(0.14, 0.14, 0.14, 0xffffff, 0, -0.1, 0.12, 1));
      break;
    }
    default: { // yuki
      g = humanoid({ shirt: 0x2a3a5a, pants: 0x1c2438, hair: 0x14141c, skin: 0xf0d8c0, eye: 0x66c8ff }); p = g.userData.parts;
      p.head.add(box(0.46, 0.16, 0.06, 0x2a3a5a, 0, 0.1, 0.23), box(0.14, 0.14, 0.4, 0x14141c, 0, 0.36, -0.36), box(0.5, 0.06, 0.5, 0x66c8ff, 0, 0.36, 0));
      g.add(box(0.54, 0.08, 0.32, 0x66c8ff, 0, 0.76, 0), box(0.1, 0.5, 0.06, 0xd8f0ff, 0.34, 1.2, -0.18));
      boots(0x14141c);
      held(box(0.07, 0.07, 0.14, 0x14141c, 0, 0, 0.04), box(0.08, 0.04, 0.5, 0xd8f0ff, 0, 0, 0.36));
      p.armL.add(pivot(0, -0.6, 0.06, box(0.07, 0.07, 0.14, 0x14141c, 0, 0, 0.04), box(0.08, 0.04, 0.5, 0xd8f0ff, 0, 0, 0.36)));
    }
  }
  return g;
}

export function npcModel(kind) {
  const looks = {
    elder: { shirt: 0x6a4aa0, pants: 0x4a3470, hair: 0xe8e8e8, skin: 0xe6c09a },
    smith: { shirt: 0x5a3a2a, pants: 0x33333a, hair: 0xb84a24, skin: 0xd8a47c, wide: true },
    inn: { shirt: 0x3c9a70, pants: 0xe8dcc0, hair: 0x3a2618, skin: 0xf0c8a0 },
    v1: { shirt: 0xa8843c, pants: 0x5a6a3a, hair: 0x8a6a3a }, v2: { shirt: 0xe0607a, pants: 0x4a66a0, hair: 0x2a1a10 },
    v3: { shirt: 0x8a8a96, pants: 0x4a4a56, hair: 0xd0d0d0 },
    keeper1: { shirt: 0x3f7a3a, pants: 0x5a4226, hair: 0xb8622a }, keeper2: { shirt: 0xe8d8a8, pants: 0xb89858, hair: 0x1c1410, skin: 0xc8946a },
    keeper3: { shirt: 0x2a5a8a, pants: 0xe8e8e8, hair: 0x6a6a6a }, keeper4: { shirt: 0x8a3a2a, pants: 0x4a4a4a, hair: 0xd8a848, wide: true },
    keeper5: { shirt: 0xd8e8f4, pants: 0x7a8a9a, hair: 0x1a1a22 }, keeper6: { shirt: 0xc87ae0, pants: 0x7a4a9a, hair: 0xf4f4ff },
    keeper7: { shirt: 0x4a2a22, pants: 0x2a2222, hair: 0xe8562a, skin: 0xb8845c, wide: true },
  };
  const g = humanoid(looks[kind] || {});
  if (kind === 'elder') { const p = g.userData.parts; p.head.add(box(0.3, 0.3, 0.08, 0xe8e8e8, 0, 0.02, 0.2)); p.armR.add(box(0.06, 1.4, 0.06, 0x7a5a36, 0, -0.2, 0.14)); }
  return g;
}

// Monster models. Returns group with userData.parts and userData.anim(t, moving, atk)
export function mobModel(def) {
  const c = def.color, acc = def.accent ?? 0xffffff;
  const dark = new THREE.Color(c).multiplyScalar(0.7).getHex();
  let g;
  if (def.model === 'blob') {
    g = new THREE.Group();
    const body = box(0.9, 0.7, 0.9, c, 0, 0.35, 0);
    const core = box(0.5, 0.36, 0.5, dark, 0, 0.3, 0);
    g.add(body, core, box(0.12, 0.14, 0.04, 0x111111, -0.18, 0.46, 0.46), box(0.12, 0.14, 0.04, 0x111111, 0.18, 0.46, 0.46));
    g.userData.anim = (t, moving) => { const s = 1 + Math.sin(t * (moving ? 9 : 3)) * 0.1; g.scale.y = g.userData.s * s; };
    g.userData.h = 0.8; g.userData.r = 0.45;
  } else if (def.model === 'quad') {
    g = new THREE.Group();
    const legs = [];
    for (const [x, z] of [[-0.24, 0.36], [0.24, 0.36], [-0.24, -0.36], [0.24, -0.36]]) { const l = pivot(x, 0.4, z, box(0.18, 0.4, 0.18, dark, 0, -0.2, 0)); legs.push(l); g.add(l); }
    g.add(box(0.62, 0.46, 1.1, c, 0, 0.6, 0));
    const head = pivot(0, 0.7, 0.6, box(0.46, 0.42, 0.42, c, 0, 0, 0.14), box(0.08, 0.08, 0.03, 0xff3030, -0.12, 0.06, 0.36, 0.6), box(0.08, 0.08, 0.03, 0xff3030, 0.12, 0.06, 0.36, 0.6));
    const tail = pivot(0, 0.72, -0.55, box(0.14, 0.14, 0.5, dark, 0, 0.12, -0.2));
    tail.rotation.x = 0.6;
    g.add(head, tail);
    if (def.accent) { head.add(box(0.1, 0.24, 0.1, acc, -0.16, 0.3, 0.1), box(0.1, 0.24, 0.1, acc, 0.16, 0.3, 0.1)); tail.add(box(0.2, 0.2, 0.2, acc, 0, 0.2, -0.5, 0.5)); }
    if (def.wings) {
      const wl = pivot(-0.3, 0.84, 0, box(1.1, 0.06, 0.7, dark, -0.55, 0, 0)), wr = pivot(0.3, 0.84, 0, box(1.1, 0.06, 0.7, dark, 0.55, 0, 0));
      g.add(wl, wr); g.userData.wings = [wl, wr];
    }
    g.userData.anim = (t, moving, atk) => {
      const a = moving ? Math.sin(t * 10) * 0.6 : 0;
      legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
      head.rotation.x = atk > 0 ? -0.5 * Math.sin(atk * Math.PI) : 0;
      tail.rotation.y = Math.sin(t * 4) * 0.3;
      if (g.userData.wings) { g.userData.wings[0].rotation.z = Math.sin(t * 5) * 0.4 + 0.3; g.userData.wings[1].rotation.z = -Math.sin(t * 5) * 0.4 - 0.3; }
    };
    g.userData.h = 1.0; g.userData.r = 0.5;
  } else if (def.model === 'flyer') {
    g = new THREE.Group();
    const body = box(0.5, 0.5, 0.5, c, 0, 0.5, 0, 0.35);
    const wl = pivot(-0.25, 0.55, 0, box(0.6, 0.06, 0.4, dark, -0.3, 0, 0)), wr = pivot(0.25, 0.55, 0, box(0.6, 0.06, 0.4, dark, 0.3, 0, 0));
    g.add(body, wl, wr, box(0.1, 0.1, 0.03, 0xffffff, -0.12, 0.56, 0.26, 1), box(0.1, 0.1, 0.03, 0xffffff, 0.12, 0.56, 0.26, 1), box(0.3, 0.3, 0.3, dark, 0, 0.16, -0.05));
    if (def.accent) g.add(box(0.7, 0.06, 0.7, acc, 0, 0.92, 0, 0.8));
    g.userData.anim = (t) => { wl.rotation.z = Math.sin(t * 12) * 0.7; wr.rotation.z = -Math.sin(t * 12) * 0.7; body.rotation.y = Math.sin(t * 2) * 0.2; };
    g.userData.h = 0.9; g.userData.r = 0.4;
  } else {
    g = humanoid({ skin: c, shirt: dark, pants: dark, hair: null, wide: def.wide, eye: def.accent ?? 0xff4040, eyeGlow: 0.8 });
    const p = g.userData.parts;
    if (def.accent) { g.add(box(0.3, 0.3, 0.06, acc, 0, 1.08, 0.16, 0.5)); p.armL.add(box(0.26, 0.2, 0.28, acc, 0, -0.02, 0)); p.armR.add(box(0.26, 0.2, 0.28, acc, 0, -0.02, 0)); }
    if (def.crown) { p.head.add(box(0.5, 0.1, 0.5, 0xf2c230, 0, 0.5, 0), box(0.1, 0.2, 0.1, acc, 0, 0.64, 0.2, 1), box(0.1, 0.16, 0.1, 0xf2c230, -0.2, 0.6, 0.2), box(0.1, 0.16, 0.1, 0xf2c230, 0.2, 0.6, 0.2)); g.add(box(0.7, 1.1, 0.06, 0x5a1c8a, 0, 0.86, -0.2)); }
    g.userData.anim = (t, moving, atk) => {
      const a = moving ? Math.sin(t * 9) * 0.7 : 0;
      p.legL.rotation.x = a; p.legR.rotation.x = -a;
      p.armL.rotation.x = -a - (atk > 0 ? 1.6 * Math.sin(atk * Math.PI) : 0); p.armR.rotation.x = a - (atk > 0 ? 1.6 * Math.sin(atk * Math.PI) : 0);
    };
    g.userData.h = 1.8; g.userData.r = def.wide ? 0.45 : 0.32;
  }
  const s = (def.scale || 1) * (def.small ? 0.7 : 1);
  g.scale.setScalar(s);
  g.userData.s = s;
  g.userData.h *= s; g.userData.r = Math.min(1.4, g.userData.r * s);
  return g;
}

// Walk / attack animation for humanoid heroes and NPCs
export function animateHumanoid(g, t, moving, atk, flying) {
  const p = g.userData.parts;
  const a = moving ? Math.sin(t * 10) * 0.75 : 0;
  p.legL.rotation.x = a; p.legR.rotation.x = -a;
  p.armL.rotation.x = -a * 0.8;
  p.armR.rotation.x = atk > 0 ? -2.2 * Math.sin(atk * Math.PI) - 0.2 : a * 0.8 - (p.weapon ? 0.25 : 0);
  if (p.wingL) {
    const f = flying ? Math.sin(t * 16) * 0.6 : Math.sin(t * 2.5) * 0.12;
    p.wingL.rotation.y = 0.35 + f; p.wingR.rotation.y = -0.35 - f;
  }
}

export function nameSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const g = c.getContext('2d');
  g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(text).width + 20);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(128 - w / 2, 4, w, 40);
  g.fillStyle = color; g.fillText(text, 128, 25, 240);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(2.6, 0.5, 1);
  s.renderOrder = 5;
  return s;
}

export { box, pivot };
