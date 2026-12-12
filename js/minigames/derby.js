// Castle Fair booth game: Slime Derby. Four slimes hop down the lanes; yours is the one in your element's colour.
// Tap CHEER in time with the drum (the ring pulses on every beat): each cheer on the beat gives your slime a big hop.
// Every slime reaches the finish; the better your rhythm, the better your place. No bets, nothing random.
// Score = 5 - place (1st = 4). Host API: h.canvas, h.hud, h.sub, h.btn, h.done, h.sfx, h.elemCss
const BEAT = 0.6, LEN = 100, TAU = Math.PI * 2;
const RIVALS = [{ name: 'Bubbles', col: '#ff8ad8', time: 9.0 }, { name: 'Sir Wobble', col: '#ffd75e', time: 10.6 }, { name: 'Gloopy', col: '#b48cff', time: 12.2 }];

export default {
  id: 'derby',
  start(h) {
    const { g, W, H } = h.canvas(360, 140);
    const me = { name: 'Your slime', col: h.elemCss || '#7fe37f', x: 0, v: LEN / 15, fin: 0, boost: 0, me: true };
    const sl = [me, ...RIVALS.map((r) => ({ ...r, x: 0, v: LEN / r.time, fin: 0 }))];
    const S = { t: -1.5, beatT: 0, good: 0, taps: 0, place: [], over: false, endT: 0, flash: 0, msg: '' };
    h.btn('CHEER!'); h.sub('Tap CHEER when the drum ring is big: every beat!');
    const hud = () => h.hud(S.t < 0 ? 'Ready…' : `On the beat: ${S.good} · ${me.fin ? 'Finished!' : Math.round(me.x) + '%'}`); hud();
    const L0 = 74, L1 = W - 22, lane = (i) => 22 + i * ((H - 30) / 4);
    function blob(x, y, col, k, hop) {
      g.save(); g.translate(x, y - hop); g.scale(1 + hop * 0.01, 1 - hop * 0.012);
      g.fillStyle = col; g.strokeStyle = '#10131f'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-11, 7); g.quadraticCurveTo(-12, -9, 0, -10); g.quadraticCurveTo(12, -9, 11, 7); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-4, -2, 3, 0, TAU); g.arc(4, -2, 3, 0, TAU); g.fill(); g.fillStyle = '#10131f'; g.beginPath(); g.arc(-3.5, -1.5, 1.4, 0, TAU); g.arc(4.5, -1.5, 1.4, 0, TAU); g.fill();
      g.restore();
    }
    function draw() {
      g.clearRect(0, 0, W, H); g.fillStyle = '#3a2a5a'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) { const y = lane(i); g.fillStyle = i % 2 ? '#5a8a3a' : '#4f7a32'; g.fillRect(L0 - 14, y - 12, L1 - L0 + 28, 24); g.fillStyle = '#fff'; g.font = 'bold 10px system-ui'; g.fillText(sl[i].me ? 'YOU' : sl[i].name, 4, y + 4); }
      for (let j = 0; j < 8; j++) { g.fillStyle = j % 2 ? '#fff' : '#10131f'; g.fillRect(L1 + 8, 10 + j * ((H - 20) / 8), 6, (H - 20) / 8); }
      sl.forEach((s, i) => blob(L0 + (L1 - L0) * Math.min(1, s.x / LEN), lane(i) + 4, s.col, 1, Math.abs(Math.sin((s.x / LEN) * 18 * Math.PI)) * (s.fin ? 0 : 6) + (s.me ? s.boost * 14 : 0)));
      // the drum ring
      const ph = S.t < 0 ? 0 : (S.t % BEAT) / BEAT, r = 10 + 12 * Math.max(0, 1 - ph * 3);
      g.strokeStyle = S.flash > 0 ? '#7fe37f' : '#ffd75e'; g.lineWidth = 4; g.beginPath(); g.arc(W - 40, 18, r, 0, TAU); g.stroke();
      g.fillStyle = '#c8502a'; g.beginPath(); g.arc(W - 40, 18, 9, 0, TAU); g.fill();
      if (S.msg) { g.font = '900 16px system-ui'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#10131f'; g.strokeText(S.msg, W / 2, H - 6); g.fillStyle = '#ffd75e'; g.fillText(S.msg, W / 2, H - 6); g.textAlign = 'left'; }
    }
    draw();
    return {
      update(dt) {
        if (S.over) return;
        S.t += dt; if (S.flash > 0) S.flash -= dt; me.boost = Math.max(0, me.boost - dt * 3);
        if (S.t >= 0) {
          const nb = Math.floor(S.t / BEAT); if (nb !== S.beatT) { S.beatT = nb; h.sfx('ui'); }
          for (const s of sl) if (!s.fin) { s.x += s.v * dt; if (s.x >= LEN) { s.x = LEN; s.fin = S.t; S.place.push(s); if (s.me) { const p = S.place.length; S.msg = ['', '1st place! Hooray!', '2nd place! Great cheering!', '3rd place! Well done!', '4th place: it made it!'][p]; h.sfx(p === 1 ? 'level' : 'coin'); } } }
        }
        if (S.place.length === sl.length && (S.endT += dt) > 1.2) { S.over = true; const p = S.place.indexOf(me) + 1; h.done(5 - p, `Your slime came ${['', '1st', '2nd', '3rd', '4th'][p]}`); return; }
        draw(); hud();
      },
      down() {
        if (S.over || S.t < 0 || me.fin) return;
        const ph = S.t % BEAT, off = Math.min(ph, BEAT - ph);
        S.taps++;
        if (off < 0.16 && S.lastBeat !== Math.round(S.t / BEAT)) { S.lastBeat = Math.round(S.t / BEAT); S.good++; me.x += 4.2; me.boost = 1; S.flash = 0.15; h.sfx('jump'); }
        else h.sfx('whiff');
        hud();
      },
      up() {},
      get score() { return S.place.indexOf(me) >= 0 ? 5 - (S.place.indexOf(me) + 1) : 0; },
      beat() { if (S.t < 0) S.t = 0; S.t = (Math.floor(S.t / BEAT) + 1) * BEAT + 0.01; this.down(); }, // tests: jump to the next drum beat and cheer
      beatIn() { return S.t < 0 ? -S.t : BEAT - (S.t % BEAT); }, // tests: seconds to the next beat
    };
  },
};
