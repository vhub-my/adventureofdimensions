#!/usr/bin/env node
// 2.19 Sharpness (adaptive resolution) and the Settings > Speed test.
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/';
const { execFileSync } = await import('node:child_process');
if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'");`, process.env.AOD_DATA], { stdio: 'ignore' });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 12, x: 1000.5, y: 60, z: 1040.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, sideq: {} };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
await ev(() => { while (AOD.modal) AOD.closeModal(); });

await ev(() => { AOD.setResMode('auto'); });
// leave the castle first (Travel/tests there are unusual): not needed for the speed test
// slow software drawing is always over budget, so Auto steps the picture down within a few seconds
await sleep(15000);
const r1 = await ev(() => AOD.res());
ok(r1 < 0.99 && r1 >= 0.66, `Auto lowered the picture on a slow screen (${r1.toFixed(2)}, never below 0.67)`);
await ev(() => AOD.setResMode('full'));
ok(Math.abs(await ev(() => AOD.res()) - 1) < 0.01, 'Full puts it back to 1');
ok(await ev(() => localStorage.getItem('aod_res')) === 'full', 'the choice is saved');
await ev(() => AOD.setResMode('auto'));
// the speed test: five steps, everything put back afterwards
const res = await ev(async () => { const o = await AOD.speedTest(); return o.map((x) => ({ n: x.name, f: x.f })); });
ok(res && res.length === 5 && res.every((x) => x.f > 0), 'the speed test measured 5 steps: ' + JSON.stringify((res || []).map((x) => Math.round(x.f))));
const after = await ev(() => ({ off: AOD.life.off, shadow: AOD.renderer.shadowMap.enabled, modal: AOD.modal, res: AOD.res() }));
ok(after.off === false && after.modal === 'menu', 'the results are shown and the grass is back on');
ok(after.res >= 0.66, 'the picture size was restored (' + after.res.toFixed(2) + ')');
ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
console.log(fails ? fails + ' failure(s)' : 'all passed');
await browser.close(); process.exit(fails ? 1 : 0);
