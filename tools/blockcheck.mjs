#!/usr/bin/env node
// "Living blocks" look check: screenshots of the Valley fields, Woods, a Water-dimension shore, a cave and the city at graphics
// quality 0 / 1 / 2 into $OUT (default /tmp/blocks-*.png), plus triangles / draw calls / frame time per shot, and a page-error check.
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8177 -t .   then   AOD_URL=http://127.0.0.1:8177/ AOD_DATA=/tmp/aod-test node tools/blockcheck.mjs [scene,scene..] [--desktop]
// scenes: fields woods shore cave city + zone ids (sand mountains frost crystal lava shadow)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8177/';
const OUT = process.env.OUT || '/tmp/blocks';
const argv = process.argv.slice(2), desktop = argv.includes('--desktop');
const want = (argv.find((a) => !a.startsWith('--')) || 'fields,woods,shore,cave,city').split(',');
const QS = (process.env.QUALITY || '0,1,2').split(',').map(Number);
const { execFileSync } = await import('node:child_process');
if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: desktop ? { width: 1280, height: 720 } : { width: 844, height: 390 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || /shader|GLSL|compile/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 300)); });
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
await page.addStyleTag({ content: 'body > *:not(#game) { visibility: hidden !important }' }); // screenshots without the HUD
const spots = await ev(async () => {
  const L = await import('./js/world/layout.js'), Z = L.ZONES, W = AOD.world;
  let x = 1000; while (x < 1260 && W.inCity(x, 1040)) x += 2;
  const o = { fields: [x + 50, 1040, 0.3], city: [1000, 1040, 0.3] };
  Z.forEach((z, i) => { o[z.id] = [z.camp[0], z.camp[1], 0.3, 0]; });
  o.pond = [x + 50, 1040, 0.3]; o.woods = [...Z[1].camp, 0.3]; o.shore = [...Z[3].camp, 0.3]; o.cave = [...Z[9].camp, 0.3];
  return o;
});
const results = [];
for (const name of want) {
  const sp = spots[name]; if (!sp) { console.log('no scene', name); continue; }
  await ev(({ sp, name }) => { while (AOD.modal) AOD.closeModal(); AOD.teleport(sp[0], 60, sp[1]); AOD.P.hp = AOD.P.maxHp = 99999; AOD.setPhase(sp[2]); for (const m of AOD.mobs.slice()) if (!m.big) window.AODB.removeMob(m); }, { sp, name });
  if (name === 'shore' || name === 'pond') { // walk the hero to the nearest water edge
    const t = await ev((R) => { const W = AOD.world, P = AOD.P; let best = null, bs = -1; const cx = Math.floor(P.pos.x), cz = Math.floor(P.pos.z);
      const top = (x, z) => { let y = 120; while (y > 0 && !W.get(x, y, z)) y--; return y; };
      // a gentle beach with water in front of it: land to the north (-z) no more than 1 above the water, the hero floats 4 cells south of the shore
      for (let dx = -R; dx <= R; dx += 2) for (let dz = -R; dz <= R; dz += 2) { const x = cx + dx, z = cz + dz, y = top(x, z); if (W.get(x, y, z) !== 6) continue;
        if (W.get(x, top(x, z + 4), z + 4) !== 6 || top(x, z + 4) !== y) continue;
        let sc = 0; for (let a = -6; a <= 6; a++) for (let b = -8; b <= 0; b++) { const xx = x + a, zz = z + b, yy = top(xx, zz); if (yy === y && W.get(xx, yy, zz) === 6 && [[1, 0], [-1, 0], [0, -1]].some(([p, q]) => { const t2 = top(xx + p, zz + q); return W.get(xx + p, t2, zz + q) !== 6 && t2 <= y + 1; })) sc++; }
        if (sc > bs) { bs = sc; best = [x, y, z]; } }
      return best; }, name === 'pond' ? 90 : 70);
    console.log('shore spot', JSON.stringify(t));
    if (t) { await ev((t) => { AOD.teleport(t[0] + 0.5, t[1] + 2, t[2] + 4.5); AOD.P.yaw = 0; }, t); }
  }
  await sleep(4000);
  for (const q of QS) {
    await ev((q) => { AOD.sky.setQuality(q); }, q);
    await sleep(2500);
    const r = await ev(async () => {
      const R = AOD.renderer; R.info.autoReset = false; R.info.reset();
      let n = 0, t0 = performance.now(); await new Promise((res) => { const f = () => { if (++n >= 30) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const ms = (performance.now() - t0) / n, info = R.info.render;
      const out = { ms, tris: Math.round(info.triangles / n), calls: Math.round(info.calls / n), q: AOD.sky.quality }; R.info.autoReset = true; return out;
    });
    await page.screenshot({ path: `${OUT}-${name}-q${q}.png` });
    results.push({ name, ...r });
    console.log(`${name} q${q}: ${r.ms.toFixed(0)} ms/frame, ${r.tris} tris, ${r.calls} calls  -> ${OUT}-${name}-q${q}.png`);
  }
}
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
