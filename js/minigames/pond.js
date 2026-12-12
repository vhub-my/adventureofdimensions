// Castle Fair booth game: Fair Fishing Pond. Toy ducks paddle round the pond; tap HOOK when one swims over your hook,
// then the reel game from Angler Gilly's fishing (js/activities.js): tap REEL while the needle is in the green zone,
// 2 good taps lands a duck (3 for the golden duck, worth 2). 3 misses and the duck paddles off. 60 seconds; score = ducks.
// Host API: h.canvas, h.reel() (the fishing reel bar: { root, zone, needle }), h.hud, h.sub, h.btn, h.done, h.sfx, h.touch
const TIME = 60, TAU = Math.PI * 2;

export default {
  id: 'pond',
  start(h) {
    const { g, W, H } = h.canvas(360, 120), reel = h.reel();
    const cx = W / 2, cy = H / 2 + 4, RX = W * 0.42, RY = H * 0.36, hook = { x: cx, y: cy };
    const S = { t: TIME, score: 0, state: 'wait', ducks: [], f: null, k: 0, over: false, seq: 0 };
    for (let i = 0; i < 5; i++) S.ducks.push({ a: i / 5 * TAU, r: 0.35 + (i % 3) * 0.28, sp: (0.45 + (i % 2) * 0.25) * (i % 2 ? 1 : -1), gold: i === 4 });
    h.btn('HOOK!'); h.sub('Tap HOOK when a duck swims over your hook.');
    const hud = () => h.hud(`⏱ ${Math.ceil(S.t)}s · 🦆 ${S.score}`); hud();
    const pos = (d) => [cx + Math.cos(d.a) * RX * d.r, cy + Math.sin(d.a) * RY * d.r];
    function duck(x, y, gold, flip, k = 1) {
      g.save(); g.translate(x, y); g.scale(flip ? -k : k, k);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(0, 7, 14, 3, 0, 0, TAU); g.fill();
      g.fillStyle = gold ? '#ffd75e' : '#ffe14a'; g.strokeStyle = '#10131f'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(0, 0, 12, 8, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(8, -8, 6, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#ff8a2c'; g.beginPath(); g.moveTo(13, -9); g.lineTo(19, -7); g.lineTo(13, -5); g.fill();
      g.fillStyle = '#10131f'; g.beginPath(); g.arc(9, -10, 1.4, 0, TAU); g.fill();
      if (gold) { g.fillStyle = '#fff'; g.font = 'bold 10px system-ui'; g.fillText('★', -5, 4); }
      g.restore();
    }
    const near = () => { let best = null, bd = 22; for (const d of S.ducks) { const [x, y] = pos(d), dd = Math.hypot(x - hook.x, y - hook.y); if (dd < bd) { bd = dd; best = d; } } return best; };
    function draw() {
      g.clearRect(0, 0, W, H);
      g.fillStyle = '#3f7428'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#e8eef4'; g.beginPath(); g.ellipse(cx, cy, RX + 10, RY + 10, 0, 0, TAU); g.fill();
      const w = g.createRadialGradient(cx, cy, 6, cx, cy, RX); w.addColorStop(0, '#4cc0ff'); w.addColorStop(1, '#2a78d0');
      g.fillStyle = w; g.beginPath(); g.ellipse(cx, cy, RX, RY, 0, 0, TAU); g.fill();
      for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, cy, RX * (0.3 + i * 0.15) + Math.sin(S.k * 2 + i) * 3, RY * (0.3 + i * 0.15), 0, 0.3 + i, 1.4 + i); g.stroke(); }
      // the hook and its line
      const lit = S.state === 'wait' && near();
      g.strokeStyle = '#f4f4f4'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(hook.x, 0); g.lineTo(hook.x, hook.y); g.stroke();
      g.strokeStyle = lit ? '#7fe37f' : '#ffffff'; g.lineWidth = 3; g.beginPath(); g.arc(hook.x, hook.y, 16, 0, TAU); g.stroke();
      for (const d of S.ducks) { if (S.f && S.f.d === d) continue; const [x, y] = pos(d); duck(x, y, d.gold, Math.cos(d.a + Math.PI / 2) * Math.sign(d.sp) < 0); }
      if (S.f) { const wob = Math.sin(S.k * 14) * 3; duck(hook.x + wob, hook.y - 4, S.f.d.gold, false, 1.2); }
      if (S.msg && S.msgT > 0) { g.font = '900 18px system-ui'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#10131f'; g.strokeText(S.msg, cx, 20); g.fillStyle = S.msgC; g.fillText(S.msg, cx, 20); g.textAlign = 'left'; }
    }
    const say = (m, c) => { S.msg = m; S.msgC = c; S.msgT = 1; };
    const setReel = (on) => { reel.root.classList.toggle('hidden', !on); h.btn(on ? 'REEL!' : 'HOOK!'); };
    setReel(false);
    function hookTry() {
      const d = near();
      if (!d) { say('Nothing there yet…', '#bfe8ff'); h.sfx('whiff'); return; }
      S.f = { d, hits: 0, need: d.gold ? 3 : 2, hearts: 3, zc: 0.3 + Math.random() * 0.4, w: (d.gold ? 0.2 : 0.28) + (h.touch ? 0.03 : 0), period: d.gold ? 1.25 : 1.6, t: 0, n: 0.5 };
      S.state = 'reel'; setReel(true); h.sfx('fish', { step: 'reel' }); h.sub(`Tap REEL in the green! ${S.f.need} good taps.`);
    }
    function reelTap() {
      const f = S.f, hit = Math.abs(f.n - f.zc) <= f.w / 2 + 0.012;
      reel.root.classList.remove('hit', 'miss'); void reel.root.offsetWidth; reel.root.classList.add(hit ? 'hit' : 'miss');
      if (hit) {
        f.hits++; h.sfx('fish', { step: 'reel' });
        if (f.hits >= f.need) { S.score += f.d.gold ? 2 : 1; say(f.d.gold ? 'Golden duck! +2' : 'Got one!', '#7fe37f'); h.sfx('fish', { step: 'catch' }); f.d.a += Math.PI; S.f = null; S.state = 'wait'; setReel(false); h.sub('Tap HOOK when a duck swims over your hook.'); hud(); return; }
        let c = 0.5; for (let i = 0; i < 20; i++) { c = f.w / 2 + Math.random() * (1 - f.w); if (Math.abs(c - f.n) >= 0.25) break; } f.zc = c; f.period *= 0.93;
      } else {
        f.hearts--; h.sfx('error');
        if (f.hearts <= 0) { say('It paddled away!', '#ff8a80'); f.d.a += Math.PI; S.f = null; S.state = 'wait'; setReel(false); h.sub('Tap HOOK when a duck swims over your hook.'); }
      }
    }
    draw();
    return {
      update(dt) {
        if (S.over) return;
        S.k += dt; S.t -= dt; if (S.msgT > 0) S.msgT -= dt;
        if (S.t <= 0) { S.over = true; reel.root.classList.add('hidden'); h.done(S.score, `${S.score} ducks hooked`); return; }
        for (const d of S.ducks) if (!(S.f && S.f.d === d)) d.a += d.sp * dt;
        const f = S.f;
        if (f) { f.t += dt; f.n = 0.5 - 0.5 * Math.cos(f.t / f.period * TAU); reel.needle.style.left = (f.n * 100).toFixed(1) + '%'; reel.zone.style.left = ((f.zc - f.w / 2) * 100).toFixed(1) + '%'; reel.zone.style.width = (f.w * 100).toFixed(1) + '%'; }
        draw(); hud();
      },
      down() { if (S.over) return; if (S.state === 'wait') hookTry(); else reelTap(); },
      up() {},
      stop() { reel.root.classList.add('hidden'); },
      get score() { return S.score; },
      aim() { if (S.state === 'wait') { const d = S.ducks.find((x) => !x.gold); d.r = 0.001; } else if (S.f) S.f.n = S.f.zc; }, // tests: a duck on the hook / the needle in the green
      finish() { S.t = 0.001; }, // tests
    };
  },
};
