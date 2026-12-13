#!/usr/bin/env node
// Wild monster spawns in the Valley fields: how many a hero gets per minute while clearing them, standing and walking,
// and why spawn tries fail (main.js SPN).
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_DATA=/tmp/aod-test node tools/spawncheck.mjs [seconds]
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/';
const SEC = +(process.argv[2] || 90), MIN_RATE = +(process.env.MIN_RATE || 4); // the live code before the fix: 0 standing, 0.7 walking
const { execFileSync } = await import('node:child_process');
if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'classic', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 12, x: 1000.5, y: 60, z: 1040.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
// out of the city into the fields: walk east from the city centre until no longer in the city, then 50 more
const start = await ev(() => { const W = AOD.world; let x = 1000; while (x < 1260 && W.inCity(x, 1040)) x += 2; return { x: x + 50, z: 1040, wx: x + 170 }; });
console.log('fields start', JSON.stringify(start));
const run = async (label, walk) => {
  await ev(({ s, walk }) => { while (AOD.modal) AOD.closeModal(); AOD.teleport(walk ? s.wx : s.x, 60, s.z); AOD.P.hp = AOD.P.maxHp = 99999; AOD.setPhase(0.3); for (const m of AOD.mobs.slice()) if (!m.big) window.AODB.removeMob(m); for (const k in AOD.SPN) AOD.SPN[k] = 0; }, { s: start, walk });
  await sleep(1500);
  if (walk) await page.keyboard.down('w');
  let got = 0, met = 0; const seen = new Set(), reached = new Set(); let maxNear = 0;
  // every half second: count the monsters around, and "defeat" the ones that reached the hero (within 8 blocks), as
  // the kids would. `met` (monsters that charged the hero or reached it) is what a player feels as "how many monsters there are".
  for (let t = 0; t < SEC * 2; t += 1) {
    if (walk && t % 2 === 0) await ev(() => { AOD.P.yaw += 0.06; }); // a slow circle, about 100 blocks across
    const r = await ev(() => { const P = AOD.P, all = [], close = [], near = AOD.mobs.filter((m) => !m.big && m.mine && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 48);
      for (const m of near) { all.push(m.id); const d = Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z); if (d < 8 || (m.aggro && d < 20)) close.push(m.id); if (d < 8) window.AODB.removeMob(m); } return { all, close, n: near.length }; });
    for (const id of r.all) if (!seen.has(id)) { seen.add(id); got++; }
    for (const id of r.close) if (!reached.has(id)) { reached.add(id); met++; }
    maxNear = Math.max(maxNear, r.n);
    await sleep(500);
  }
  if (walk) await page.keyboard.up('w');
  const spn = await ev(() => ({ ...AOD.SPN })), pos = await ev(() => [Math.round(AOD.P.pos.x), Math.round(AOD.P.pos.z), AOD.world.zoneAt(AOD.P.pos.x, AOD.P.pos.z)]);
  const rate = met * 60 / SEC;
  console.log(`${label}: ${got} spawned, ${met} came for the hero in ${SEC}s = ${rate.toFixed(1)}/min, most around at once ${maxNear}, ended at ${pos.join(',')}; ${JSON.stringify(spn)}`);
  return rate;
};
const r1 = await run('standing', false), r2 = await run('walking', true);
if (MIN_RATE) { ok(r1 >= MIN_RATE, `standing: at least ${MIN_RATE} monsters reach the hero a minute (${r1.toFixed(1)})`); ok(r2 >= MIN_RATE, `walking: at least ${MIN_RATE} monsters reach the hero a minute (${r2.toFixed(1)})`); }
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
