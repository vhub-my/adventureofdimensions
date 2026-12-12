// Castle Fair booth game: Hoop Toss. A hat spins round the peg board; tap THROW when it lines up with the gold arrow.
// 5 throws: spot on = 2 points, close = 1. Score = points (0..10). Tiers in js/fairdata.js GAMES.
// Host API (js/fair.js): h.canvas(w, h), h.sub(t), h.hud(t), h.btn(label), h.done(score, line), h.sfx(name), h.touch
const TAU = Math.PI * 2, TOP = -Math.PI / 2;
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export default {
  id: 'hoop',
  start(h) {
    const { g, W, H } = h.canvas(360, 150);
    const S = { ang: Math.random() * TAU, spd: 2.3, throws: 0, pts: 0, fly: null, marks: [], t: 0, over: 0 };
    const cx = W * 0.5, cy = H * 0.56, R = 50;
    h.btn('THROW!'); h.sub('Tap THROW when the hat is under the gold arrow.');
    const hud = () => h.hud(`Throws ${S.throws}/5 · Points ${S.pts}`); hud();
    function hat(x, y, col, k = 1) {
      g.save(); g.translate(x, y); g.scale(k, k);
      g.fillStyle = '#10131f'; g.beginPath(); g.ellipse(0, 8, 17, 6, 0, 0, TAU); g.fill();
      g.fillStyle = col; g.beginPath(); g.ellipse(0, 7, 15, 4.5, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(-9, 6); g.lineTo(0, -16); g.lineTo(9, 6); g.closePath(); g.fill(); g.strokeStyle = '#10131f'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffd75e'; g.beginPath(); g.arc(0, -16, 3.5, 0, TAU); g.fill(); g.restore();
    }
    function ring(x, y, k = 1, col = '#ffd75e') { g.strokeStyle = '#10131f'; g.lineWidth = 7 * k; g.beginPath(); g.ellipse(x, y, 14 * k, 5 * k, 0, 0, TAU); g.stroke(); g.strokeStyle = col; g.lineWidth = 4 * k; g.stroke(); }
    function draw() {
      g.clearRect(0, 0, W, H);
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#5a2a4a'); bg.addColorStop(1, '#2a1630'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#e2504a' : '#fff1e0'; g.fillRect(i * W / 12, 0, W / 12 + 1, 12); }
      g.setLineDash([4, 6]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke(); g.setLineDash([]);
      // the gold arrow at the top
      g.fillStyle = '#ffd75e'; g.strokeStyle = '#10131f'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 9, cy - R - 32); g.lineTo(cx + 9, cy - R - 32); g.lineTo(cx, cy - R - 18); g.closePath(); g.fill(); g.stroke();
      hat(cx + Math.cos(S.ang) * R, cy + Math.sin(S.ang) * R, '#7a5cff');
      // throws left
      for (let i = 0; i < 5; i++) ring(W - 22 - i * 22, H - 14, 0.6, i < 5 - S.throws ? '#ffd75e' : '#4a4f66');
      S.marks.forEach((m, i) => { g.font = 'bold 13px system-ui'; g.fillStyle = m === 2 ? '#7fe37f' : m === 1 ? '#ffd75e' : '#ff8a80'; g.fillText(m === 2 ? '★' : m === 1 ? '●' : '✕', 10 + i * 16, H - 9); });
      const f = S.fly;
      if (f) { const k = Math.min(1, f.t / 0.35), x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * 40; ring(x, y, 1.1 - 0.3 * k); }
      if (S.msg && S.msgT > 0) { g.font = '900 22px system-ui'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#10131f'; g.strokeText(S.msg, cx, 34); g.fillStyle = S.msgC; g.fillText(S.msg, cx, 34); g.textAlign = 'left'; }
    }
    draw();
    return {
      update(dt) {
        S.t += dt; S.ang = wrapA(S.ang + S.spd * dt); if (S.msgT > 0) S.msgT -= dt;
        const f = S.fly;
        if (f) { f.t += dt; if (f.t >= 0.35 && !f.done) { f.done = 1; } if (f.t > 0.8) S.fly = null; }
        if (S.throws >= 5 && !S.fly && (S.over += dt) > 0.6) { h.done(S.pts, `${S.pts} points from 5 throws`); return false; }
        draw();
      },
      down() {
        if (S.throws >= 5 || S.fly) return;
        const d = Math.abs(wrapA(S.ang - TOP)), m = d < 0.16 ? 2 : d < 0.38 ? 1 : 0;
        S.throws++; S.pts += m; S.marks.push(m); S.spd *= 1.14;
        S.fly = { t: 0, x0: cx, y0: H + 10, x1: m ? cx + Math.cos(S.ang) * R : cx + Math.cos(TOP) * R + (Math.random() < 0.5 ? -46 : 46), y1: m ? cy + Math.sin(S.ang) * R : cy - R + 10 };
        S.msg = m === 2 ? 'Ringer!' : m === 1 ? 'Close one!' : 'Missed!'; S.msgC = m === 2 ? '#7fe37f' : m === 1 ? '#ffd75e' : '#ff8a80'; S.msgT = 0.9;
        h.sfx(m === 2 ? 'coin' : m === 1 ? 'pickup' : 'whiff'); hud();
        if (S.throws >= 5) h.btn('…');
      },
      up() {},
      get score() { return S.pts; },
      aim(off = 0) { S.ang = wrapA(TOP + off); }, // tests: put the hat under the arrow (off = radians away)
      get ready() { return !S.fly && S.throws < 5; }, // tests
    };
  },
};
