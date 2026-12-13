#!/usr/bin/env node
// Frame-rate cap (Menu > Settings > Frame rate) and the FPS readout. The screen is faked as a steady 120 Hz one and the
// drawing is stubbed out (so the machine is never the limit); frames drawn in 3 s are counted at 30, 60 and Max.
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_DATA=/tmp/aod-test node tools/fpscheck.mjs
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/';
const { execFileSync } = await import('node:child_process');
if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
// a steady 120 Hz "screen": every callback asked for runs at the next 8.33 ms tick, all together
await page.addInitScript(() => {
  let q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  setInterval(() => { const run = q; q = []; const t = performance.now(); for (const cb of run) cb(t); }, 1000 / 120);
});
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.removeItem('aod_fpscap'); localStorage.removeItem('aod_fps');
  localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 12, x: 1000.5, y: 60, z: 1040.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
await ev(() => { while (AOD.modal) AOD.closeModal(); });
// count the frames the game draws: the drawing is replaced by a counter
await ev(() => { window.__draws = 0; const r = AOD.renderer, orig = r.render.bind(r); r.render = () => { window.__draws++; }; window.__origRender = orig; });
const frames = async (ms) => { const a = await ev(() => window.__draws); await sleep(ms); return (await ev(() => window.__draws)) - a; };
// the setting is in the menu and cycles 60 -> Max -> 30 -> 60
await page.click('#bPause'); await sleep(600);
const item = page.locator('button.gt[data-id=fpscap]');
ok(await item.count() > 0, 'Menu > Settings has "Frame rate"');
const txt = async () => (await item.locator('em.gv').innerText()).trim();
ok(/60/.test(await txt()), `default is 60 (${await txt()})`);
await item.click(); await sleep(300); ok(/Max/.test(await txt()), `tap: Max (${await txt()})`); 
const cap = () => ev(() => localStorage.getItem('aod_fpscap'));
ok(await cap() === '0', 'Max is saved (0 = no cap)');
await item.click(); await sleep(300); ok(/30/.test(await txt()) && await cap() === '30', `tap: 30 (${await txt()})`);
await item.click(); await sleep(300); ok(/60/.test(await txt()) && await cap() === '60', `tap: back to 60`);
await ev(() => { while (AOD.modal) AOD.closeModal(); });

// frames per second at each cap, on a 120 Hz screen
for (const [c, lo, hi] of [[30, 25, 35], [60, 52, 66]]) {
  await ev((c) => AOD.setFpsCap(c), c); await sleep(500);
  const n = await frames(3000); const fps = n / 3;
  ok(fps >= lo && fps <= hi, `cap ${c}: ${fps.toFixed(1)} frames a second on a 120 Hz screen (expected ${lo}-${hi})`);
}
await ev(() => AOD.setFpsCap(0)); await sleep(500);
const mx = (await frames(3000)) / 3; ok(mx > 75, `Max: ${mx.toFixed(1)} frames a second (the screen's 120)`);
await ev(() => AOD.setFpsCap(60));

// the FPS readout
await ev(() => AOD.setFpsShow(true)); await sleep(1500);
const tag = await ev(() => { const e = document.getElementById('fpsTag'); if (!e) return null; const r = e.getBoundingClientRect(); return { text: e.textContent, shown: getComputedStyle(e).display !== 'none', right: innerWidth - r.right, top: r.top, q: e.dataset.q }; });
ok(tag && tag.shown && /^\d+ FPS$/.test(tag.text), `the readout shows "${tag && tag.text}"`);
const box = await ev(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; const f = r('fpsTag'); return { f, mini: r('mini'), btns: r('topBtns') }; });
ok(tag && box.f.t < 60 && box.f.r <= box.btns.l, `it sits at the top, just left of the Bag button (${tag && Math.round(box.f.r)} px, buttons start at ${Math.round(box.btns.l)})`);
ok(box.f.r <= box.mini.l || box.f.b <= box.mini.t || box.f.l >= box.mini.r, 'it does not cover the minimap');
const n60 = parseInt(tag.text); ok(n60 >= 50 && n60 <= 66, `and it reads about 60 at the 60 cap (${n60})`);
await page.screenshot({ path: (process.env.SHOTS || '/tmp') + '/fps-on.png' });
await ev(() => AOD.setFpsShow(false));
ok(await ev(() => getComputedStyle(document.getElementById('fpsTag')).display === 'none'), 'turning it off hides it');
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
