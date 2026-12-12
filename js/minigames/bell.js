// Castle Fair booth game: Bell Striker. Hold the button: the power meter climbs and falls; let go near the top and the
// puck flies up the pole. Reach the bell (power 92 or more) and it rings for 100. 3 swings; score = the total (0..300).
// Host API: h.canvas, h.hud, h.sub, h.btn, h.done, h.sfx, h.ring() (rings the real bell on the fairground)
const SWEEP = 1.05, TAU = Math.PI * 2;

export default {
  id: 'bell',
  start(h) {
    const { g, W, H } = h.canvas(360, 150);
    const S = { swing: 0, hold: false, p: 0, t: 0, total: 0, marks: [], fly: null, over: false, endT: 0, msg: '' };
    h.btn('HOLD!'); h.sub('Hold the button, let go when the meter is at the top!');
    const hud = () => h.hud(`Swing ${Math.min(3, S.swing + 1)}/3 · Total ${S.total}`); hud();
    const px = W * 0.62, top = 18, bot = H - 22;
    function draw() {
      g.clearRect(0, 0, W, H); const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a3a6a'); bg.addColorStop(1, '#1a2240'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // pole with the scale
      g.fillStyle = '#fff1e0'; g.fillRect(px - 6, top, 12, bot - top);
      for (let i = 0; i <= 10; i++) { const y = bot - (bot - top) * i / 10; g.fillStyle = i % 2 ? '#e2504a' : '#fff1e0'; g.fillRect(px - 6, y - 4, 12, 8); g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; if (i % 2 === 0) g.fillText(String(i * 10), px + 12, y + 3); }
      // the bell
      const ring = S.fly && S.fly.ring && S.fly.t > 0.4, sw = ring ? Math.sin(S.fly.t * 30) * 0.3 : 0;
      g.save(); g.translate(px, top - 2); g.rotate(sw); g.fillStyle = '#ffd75e'; g.strokeStyle = '#10131f'; g.lineWidth = 2; g.beginPath(); g.moveTo(-12, 10); g.quadraticCurveTo(-12, -10, 0, -12); g.quadraticCurveTo(12, -10, 12, 10); g.closePath(); g.fill(); g.stroke(); g.restore();
      // the puck
      const f = S.fly; let py = bot;
      if (f) { const k = Math.min(1, f.t / 0.4), up = k < 1 ? 1 - (1 - k) * (1 - k) : Math.max(0, 1 - (f.t - 0.6) * 1.6); py = bot - (bot - top - 10) * f.p / 100 * Math.max(0, up); }
      g.fillStyle = '#7a5cff'; g.strokeStyle = '#10131f'; g.beginPath(); g.ellipse(px, py, 10, 6, 0, 0, TAU); g.fill(); g.stroke();
      // the lever pad and the power meter
      g.fillStyle = '#6a4420'; g.fillRect(px - 40, bot + 4, 80, 8);
      const mx = 40, my0 = bot, my1 = top + 6, mh = my0 - my1;
      g.fillStyle = '#10131f'; g.fillRect(mx - 10, my1 - 3, 20, mh + 6);
      const pg = g.createLinearGradient(0, my0, 0, my1); pg.addColorStop(0, '#7fe37f'); pg.addColorStop(0.7, '#ffd75e'); pg.addColorStop(1, '#ff5a3c');
      g.fillStyle = pg; g.fillRect(mx - 7, my0 - mh * S.p / 100, 14, mh * S.p / 100);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(mx - 13, my0 - mh * 0.92); g.lineTo(mx + 13, my0 - mh * 0.92); g.stroke();
      S.marks.forEach((m, i) => { g.font = 'bold 13px system-ui'; g.fillStyle = m >= 100 ? '#7fe37f' : '#ffd75e'; g.fillText(m >= 100 ? '🔔' : String(m), 70, 30 + i * 18); });
      if (S.msg) { g.font = '900 18px system-ui'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#10131f'; g.strokeText(S.msg, W * 0.33, H - 8); g.fillStyle = '#ffd75e'; g.fillText(S.msg, W * 0.33, H - 8); g.textAlign = 'left'; }
    }
    draw();
    const launch = () => {
      const p = Math.round(S.p), ring = p >= 92, sc = ring ? 100 : p;
      S.hold = false; S.fly = { t: 0, p: ring ? 100 : p, ring }; S.marks.push(sc); S.total += sc; S.swing++;
      S.msg = ring ? 'DING! You rang the bell!' : p >= 70 ? 'So close!' : p >= 40 ? 'Good swing!' : 'A little tap…';
      h.sfx('slam'); if (ring) { setTimeout(() => { h.sfx('level'); if (h.ring) h.ring(); }, 380); }
      hud();
    };
    return {
      update(dt) {
        if (S.over) return;
        if (S.hold) { S.t += dt; const k = (S.t / SWEEP) % 2; S.p = (k < 1 ? k : 2 - k) * 100; }
        if (S.fly) { S.fly.t += dt; if (S.fly.t > 1.5) { S.fly = null; S.p = 0; if (S.swing < 3) h.btn('HOLD!'); } }
        if (S.swing >= 3 && !S.fly && (S.endT += dt) > 0.4) { S.over = true; h.done(S.total, `${S.total} power from 3 swings`); return; }
        draw();
      },
      down() { if (S.over || S.fly || S.swing >= 3 || S.hold) return; S.hold = true; S.t = 0; S.p = 0; S.msg = ''; h.btn('LET GO!'); },
      up() { if (S.hold) launch(); },
      get score() { return S.total; },
      get ready() { return !S.over && !S.fly && !S.hold && S.swing < 3; }, // tests
      setPower(p) { S.t = p / 100 * SWEEP; S.p = p; }, // tests
    };
  },
};
