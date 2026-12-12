// Castle Fair booth game: Star Gallery. Balloons float up inside the gallery booth; tap one (or click it) and your hero
// pops it with a bolt of their element. Gold star balloons count 2. 45 seconds; score = balloons popped.
// It plays in the world: the balloons are one instanced mesh (one draw call) that lives only while the game runs.
// Host API: h.three { THREE, scene, camera, fx }, h.spot (the gallery box: x, y, z, w), h.hero() (hand position),
// h.elemColor, h.view(pos, look), h.hud, h.sub, h.btn, h.done, h.sfx
const N = 7, TIME = 45;

export default {
  id: 'gallery',
  world: true, // taps go to the 3D view, the panel stays small
  start(h) {
    const { THREE, scene, camera, fx } = h.three, G = h.spot;
    const geo = new THREE.SphereGeometry(0.34, 12, 8), mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.frustumCulled = false; scene.add(mesh);
    const COLS = [0xe2504a, 0x4cc0ff, 0x7fe37f, 0xff8ad8, 0xb48cff, 0xff9a3c], GOLD = 0xffd75e;
    const S = { t: TIME, score: 0, b: [], seq: 0, over: false };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
    const spawn = (b, first) => {
      S.seq++; b.x = G.x + (Math.random() - 0.5) * G.w; b.y = G.y + (first ? Math.random() * 2.2 : -0.2); b.z = G.z + (Math.random() - 0.5) * 1.2;
      b.vy = 0.35 + Math.random() * 0.35 + (TIME - S.t) * 0.008; b.ph = Math.random() * 6; b.gold = S.seq % 6 === 0; b.k = 0; b.pop = 0;
      c.setHex(b.gold ? GOLD : COLS[S.seq % COLS.length]); mesh.setColorAt(b.i, c);
    };
    for (let i = 0; i < N; i++) { const b = { i }; S.b.push(b); spawn(b, true); }
    // the camera looks over the hero's shoulder into the booth
    const st = h.stand, fx0 = st.face[0], fz0 = st.face[1];
    h.view(new THREE.Vector3(st.x - fx0 * 2.2 + fz0 * 0.9, st.y + 2.5, st.z - fz0 * 2.2 - fx0 * 0.9), new THREE.Vector3(G.x, G.y + 1.2, G.z)); // under the signboard's edge
    h.btn(''); h.sub(h.touch ? 'Tap the balloons to pop them!' : 'Click the balloons to pop them!');
    const hud = () => h.hud(`⏱ ${Math.ceil(S.t)}s · 🎈 ${S.score}`); hud();
    const draw = () => {
      for (const b of S.b) {
        const s = b.pop > 0 ? 0.001 : 1;
        v.set(b.x + Math.sin(b.ph + b.k * 1.7) * 0.15, b.y, b.z); sc.set(s, s * 1.15, s); q.identity();
        m4.compose(v, q, sc); mesh.setMatrixAt(b.i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    draw();
    const pop = (b) => {
      const hand = h.hero(), col = h.elemColor;
      fx.burst(v.set(b.x, b.y, b.z), b.gold ? GOLD : col, b.gold ? 16 : 10, 3);
      if (fx.ring) fx.ring(b.x, b.y, b.z, 0.6, col);
      if (fx.beam) fx.beam(hand, v.clone(), col);
      S.score += b.gold ? 2 : 1; b.pop = 0.25; h.sfx('pew'); if (b.gold) h.sfx('coin'); hud();
    };
    return {
      update(dt) {
        if (S.over) return;
        S.t -= dt; if (S.t <= 0) { S.over = true; h.done(S.score, `${S.score} balloons popped`); return; }
        for (const b of S.b) {
          b.k += dt; if (b.pop > 0) { b.pop -= dt; if (b.pop <= 0) spawn(b, false); continue; }
          b.y += b.vy * dt; if (b.y > G.y + 2.6) spawn(b, false);
        }
        draw(); hud();
      },
      // a tap on the 3D view: the nearest balloon on screen within a finger's width pops
      worldTap(px, py, w, hgt) {
        if (S.over) return;
        let best = null, bd = (h.touch ? 0.075 : 0.05) * Math.max(w, hgt);
        for (const b of S.b) {
          if (b.pop > 0) continue;
          v.set(b.x, b.y, b.z).project(camera); if (v.z > 1) continue;
          const sx = (v.x + 1) / 2 * w, sy = (1 - v.y) / 2 * hgt, d = Math.hypot(sx - px, sy - py);
          if (d < bd) { bd = d; best = b; }
        }
        if (best) pop(best); else h.sfx('whiff');
      },
      down() {}, up() {},
      stop() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
      get score() { return S.score; },
      finish() { S.t = 0.001; }, // tests
      popAny() { const b = S.b.find((x) => !x.pop); if (b) pop(b); }, // tests
    };
  },
};
