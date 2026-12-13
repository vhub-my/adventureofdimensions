#!/usr/bin/env node
// Headless test of the monster leash (js/mobai.js, docs/WORLD_V6.md section 9): a Thorn Wolf in the Woods chases a
// hero who runs away at 6.2 blocks/s and must give up within 9 s, walk home and heal, and no new monster may start a
// chase in the next 8 s. Repeated at night and on a mount (a mounted hero is noticed only within 6 blocks), plus a
// mini boss that gives up past 30 blocks, walks back to its den and heals fully once nobody is near.
// Needs a local server with a throw-away data folder (it overwrites the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   node tools/leashcheck.mjs   (AOD_URL overrides)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0';
const SHOTS = process.env.SHOTS || '';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 20, sp: 2, x: WM.ZONES[1].camp[0] + 0.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
await ev(() => { while (AOD.modal) AOD.closeModal(); });

// A run: the hero stands at (x, z), a wolf appears `gap` blocks away (aggro when `aggro`), at half health, then the hero
// runs straight away at `spd` b/s for `runS` seconds. Samples every frame; returns the timeline.
async function run(o) {
  return ev(async (o) => {
    const P = AOD.P, W = AOD.world, MA = AOD.MA, now = AOD.gameTime;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    AOD.setPhase(o.night ? 0.8 : 0.25);
    AOD.teleport(o.x, 60, o.z); await wait(1200);
    while (AOD.modal) AOD.closeModal();
    P.hp = P.maxHp = 99999; P.safeT = 0; P.riding = !!o.mounted; if (o.mounted) P.mount = P.mount || 'horse';
    for (const m of AOD.mobs.slice()) window.AODB.removeMob(m);
    MA.resetSpawnGrace();
    const gy = (x, z) => W.groundBelow(x, P.pos.y + 4, z);
    P.pos.set(o.x, gy(o.x, o.z) + 0.05, o.z);
    // the wolf's home (where it appeared) lies 12 blocks behind it, so walking home is easy to see
    const hx = o.x + o.gap + 12, wx = o.x + o.gap, wz = o.z, m = AOD.makeMob(1, 0, hx, gy(hx, wz) + 0.05, wz, true, 'leash' + Math.random(), null);
    m.pos.set(wx, gy(wx, wz) + 0.05, wz);
    m.hp = Math.round(m.maxHp * 0.5); if (o.aggro) m.aggro = true;
    const T0 = now(), out = { night: o.night, mounted: !!o.mounted, gaveUpAt: null, maxHomeD: 0, samples: [], newAggro: [], fade: false };
    if (o.watchS) { // the hero stands still: is it noticed?
      let v = m.aggro; Object.defineProperty(m, 'aggro', { configurable: true, get: () => v, set: (x) => { if (x && !v && !out.why) out.why = { d: +Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z).toFixed(1), riding: P.riding, hp: m.hp, at: (new Error().stack || '').split('\n').slice(2, 4).join(' | ') }; v = x; } });
      // only this wolf, and nothing may hurt the hero (a blow, even a stray shot from an earlier run, knocks it off its mount)
      const clear = setInterval(() => { P.safeT = 1; for (const q of AOD.mobs.slice()) if (q !== m) window.AODB.removeMob(q); }, 100);
      await wait(o.watchS * 1000); clearInterval(clear); P.safeT = 0; out.noticed = m.aggro; window.AODB.removeMob(m); return out;
    }
    const x0 = P.pos.x, z0 = P.pos.z, dir = -1; // run west, away from the wolf
    const others0 = new Set();
    await new Promise((res) => {
      let t = 0;
      const tick = () => {
        const gt = now() - T0; // game time: the hero runs at o.spd blocks per game second (slow test machines run fewer frames)
        // run until 3 s after the give-up (or runS), then stand and watch the monster walk home
        if (gt < o.runS && (out.gaveUpAt == null || gt < out.gaveUpAt + 3)) { t = gt; const x = x0 + dir * t * o.spd; P.pos.set(x, gy(x, z0) + 0.05, z0); P.vel.set(0, 0, 0); }
        const alive = AOD.mobs.includes(m), homeD = Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z);
        if (alive && !m.aggro && out.gaveUpAt == null) { out.gaveUpAt = +gt.toFixed(2); out.hpAtGiveUp = m.hp; out.homeDAtGiveUp = +homeD.toFixed(1); out.distAtGiveUp = +Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z).toFixed(1); out.already = []; for (const q of AOD.mobs) if (q !== m && q.aggro) { others0.add(q); out.already.push(q.name); } }
        if (alive) out.maxHomeD = Math.max(out.maxHomeD, homeD);
        if (!alive && out.gaveUpAt != null) out.fade = true;
        if (out.gaveUpAt != null && gt < out.gaveUpAt + 8) for (const q of AOD.mobs) if (q !== m && q.aggro && !others0.has(q)) { others0.add(q); out.newAggro.push([q.name, +(gt - out.gaveUpAt).toFixed(1)]); }
        if (alive && ((out.samples.length && gt - out.samples[out.samples.length - 1][0] >= 0.5) || !out.samples.length)) out.samples.push([+gt.toFixed(1), m.aggro ? 1 : 0, Math.round(m.hp), +homeD.toFixed(1), +Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z).toFixed(1)]);
        if (gt < o.totalS) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    out.hpEnd = AOD.mobs.includes(m) ? Math.round(m.hp) : null; out.maxHp = m.maxHp;
    out.homeDEnd = AOD.mobs.includes(m) ? +Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z).toFixed(1) : null;
    out.calm = m.calmUntil != null;
    P.riding = false;
    window.AODB.removeMob(m);
    return out;
  }, o);
}
// a Woods spot with open ground to the west (the camp's road leaves that way)
const spot = await ev(async () => { const WM = await import('./js/world.js'); const c = WM.ZONES[1].camp; return [c[0] - 60.5, c[1] + 0.5]; });
const check = (r, label) => {
  const s = r.samples;
  ok(r.gaveUpAt != null && r.gaveUpAt <= 9, `${label}: the wolf gives up within 9 s (at ${r.gaveUpAt} s, ${r.distAtGiveUp} blocks from the hero, ${r.homeDAtGiveUp} from home)`);
  const after = s.filter((q) => r.gaveUpAt != null && q[0] > r.gaveUpAt + 0.4);
  const hd0 = r.homeDAtGiveUp, hd1 = r.fade ? 0 : (r.homeDEnd ?? 0);
  ok(r.fade || hd1 < hd0 - 2, `${label}: it walks home (distance to home ${hd0} -> ${r.fade ? 'faded away' : hd1})`);
  ok(r.fade || (r.hpEnd > r.hpAtGiveUp), `${label}: it heals on the way (hp ${r.hpAtGiveUp} -> ${r.hpEnd} of ${r.maxHp})`);
  ok(!after.some((q) => q[1]), `${label}: it does not chase again`);
  ok(r.newAggro.length === 0, `${label}: no other monster starts a chase within 8 s of the give-up ${JSON.stringify(r.newAggro)}` + (r.already && r.already.length ? ` (already chasing before it: ${r.already.join(', ')})` : ''));
};
const day = await run({ x: spot[0], z: spot[1], gap: 3, aggro: true, spd: 6.2, runS: 14, totalS: 20 });
console.log('day', JSON.stringify(day.samples));
check(day, 'day');
if (SHOTS) await page.screenshot({ path: SHOTS + '/leash_day.png' });
const night = await run({ x: spot[0], z: spot[1], gap: 3, aggro: true, spd: 6.2, runS: 14, totalS: 20, night: true });
console.log('night', JSON.stringify(night.samples));
check(night, 'night');
// mounted: a wolf 10 blocks away does not notice a hero on a mount; one that does chase gives up as well
const mw = await run({ x: spot[0], z: spot[1], gap: 10, aggro: false, watchS: 3, mounted: true });
ok(mw.noticed === false, 'mounted: a wolf 10 blocks away does not notice the hero' + (mw.why ? ' ' + JSON.stringify(mw.why) : ''));
const mu = await run({ x: spot[0], z: spot[1], gap: 3, aggro: true, spd: 10, runS: 12, totalS: 18, mounted: true });
console.log('mounted', JSON.stringify(mu.samples));
check(mu, 'mounted');
// a wolf 10 blocks away notices a hero on foot (the leash did not make monsters blind)
const fw = await run({ x: spot[0], z: spot[1], gap: 10, aggro: false, watchS: 3 });
ok(fw.noticed === true, 'on foot: a wolf 10 blocks away still notices the hero');

// mini boss: chases, gives up once the hero is 30+ away, walks back to its den, heals fully when nobody is near
const mini = await ev(async () => {
  const P = AOD.P, W = AOD.world, now = AOD.gameTime, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  AOD.setPhase(0.25);
  const l = AOD.lairList(1)[0];
  for (const m of AOD.mobs.slice()) window.AODB.removeMob(m);
  AOD.teleport(l.x + 6.5, 60, l.z + 0.5); await wait(1500); while (AOD.modal) AOD.closeModal();
  P.hp = P.maxHp = 99999;
  let m = null; for (let i = 0; i < 40 && !m; i++) { await wait(250); m = AOD.mobs.find((q) => q.kind === 'mini'); }
  if (!m) return { err: 'no mini boss' };
  m.aggro = true; m.hp = Math.round(m.maxHp * 0.6);
  const out = { samples: [] }; const T0 = now();
  // walk out along the den's open side to 40 blocks from home (it is gone past 46), then wait
  let dx = 1, dz = 0, best = -1;
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let s = 0; for (let d = 4; d <= 40; d += 4) { const y = W.groundBelow(l.x + ax * d, 80, l.z + az * d); if (y > 0) s++; } if (s > best) { best = s; dx = ax; dz = az; } }
  await new Promise((res) => {
    const tick = () => {
      const t = now() - T0, d = Math.min(40, 6 + t * 6.2), x = l.x + 0.5 + dx * d, z = l.z + 0.5 + dz * d; P.pos.set(x, W.groundBelow(x, P.pos.y + 4, z) + 0.05, z); P.vel.set(0, 0, 0);
      const gt = now() - T0, alive = AOD.mobs.includes(m);
      if (alive && out.gaveUpAt == null && !m.aggro) out.gaveUpAt = +gt.toFixed(1);
      if (alive && (!out.samples.length || gt - out.samples[out.samples.length - 1][0] >= 1)) out.samples.push([+gt.toFixed(1), m.aggro ? 1 : 0, Math.round(m.hp), +Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z).toFixed(1), +Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z).toFixed(1)]);
      if (gt < 36 && alive) requestAnimationFrame(tick); else res();
    };
    requestAnimationFrame(tick);
  });
  out.alive = AOD.mobs.includes(m); out.hp = Math.round(m.hp); out.maxHp = m.maxHp; out.aggro = m.aggro;
  return out;
});
console.log('mini', JSON.stringify(mini));
ok(!mini.err && mini.gaveUpAt != null, `mini boss gives up when the hero is far (at ${mini.gaveUpAt} s)`);
ok(!mini.err && mini.alive && !mini.aggro && mini.hp === mini.maxHp, `mini boss walks home and heals fully with nobody near (hp ${mini.hp} / ${mini.maxHp})`);

console.log('errs', JSON.stringify(errs));
ok(errs.length === 0, 'no page errors');
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all ok');
process.exit(fails ? 1 : 0);
