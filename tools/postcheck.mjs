#!/usr/bin/env node
// Atmosphere and post-processing (js/sky.js grade + js/post.js bloom/shafts): screenshots of every dimension and time of
// day at quality 0, 1 and 2, frame time and draw calls per quality, and the guarantees (quality 0 allocates no render targets,
// no page errors, targets are freed again).
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8178 -t .   then   AOD_URL=http://127.0.0.1:8178/ AOD_DATA=/tmp/aod-test node tools/postcheck.mjs [outdir] [scene,scene]
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8178/';
const OUT = process.argv[2] || '/tmp/claude-0/s/843726532231/scratchpad';
const ONLY = (process.argv[3] || '').split(',').filter(Boolean), PREFIX = process.env.PREFIX || 'post';
const VIEW = process.env.DESKTOP ? { width: 1280, height: 720 } : { width: 844, height: 390 };
const { execFileSync } = await import('node:child_process');
if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM saves');`, process.env.AOD_DATA], { stdio: 'ignore' });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL + (process.env.QS || ''));
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'classic', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 12, x: 1000.5, y: 60, z: 1040.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
await ev(() => { AOD.P.hp = AOD.P.maxHp = 99999; const st = document.createElement('style'); st.textContent = 'body > *:not(#game):not(script) { visibility: hidden !important }'; document.head.append(st); }); // the world only, no HUD
// scene: dimension index (js/world/layout.js ZONES), where (camp | altar | c), phase of the day (0 sunrise, 0.325 noon, 0.6 dusk, 0.8 night), look at the sun
const SCENES = [
  { n: 'valley-morning', z: 0, at: 'camp', ph: 0.04, sun: true }, { n: 'valley-noon', z: 0, at: 'camp', ph: 0.3 },
  { n: 'valley-dusk', z: 0, at: 'camp', ph: 0.615, sun: true }, { n: 'valley-night', z: 0, at: 'camp', ph: 0.82 },
  { n: 'woods', z: 1, at: 'camp', ph: 0.2, sun: true }, { n: 'sand', z: 2, at: 'camp', ph: 0.25 }, { n: 'water', z: 3, at: 'camp', ph: 0.25 },
  { n: 'mountains', z: 4, at: 'camp', ph: 0.25 }, { n: 'frost', z: 5, at: 'camp', ph: 0.25 }, { n: 'crystal', z: 6, at: 'camp', ph: 0.25 },
  { n: 'lava', z: 7, at: 'camp', ph: 0.25 }, { n: 'shadow', z: 8, at: 'camp', ph: 0.25 }, { n: 'cave', z: 9, at: 'camp', ph: 0.25 },
].filter((s) => !ONLY.length || ONLY.includes(s.n));
const rows = [];
for (const s of SCENES) {
  const spot = await ev(async (s) => {
    const L = await import('./js/world/layout.js'); const zn = L.ZONES[s.z];
    let at = zn.campSite ? [zn.campSite.x, zn.campSite.z] : zn[s.at] || zn.c; if (!at) at = zn.c;
    if (s.z === 0) { let x = 1000; while (x < 1260 && AOD.world.inCity(x, 1040)) x += 2; at = [x + 50, 1040]; } // the fields outside the city wall
    while (AOD.modal) AOD.closeModal();
    AOD.teleport(at[0] + 0.5, s.z === 9 ? 24 : 70, at[1] + 0.5); AOD.setPhase(s.ph);
    return at;
  }, s);
  await sleep(s.z === 0 ? 4000 : 6000);
  // aim the camera at the sun: try yaws until the camera direction best matches the sun's horizontal direction
  if (s.sun) {
    let best = 0, bd = -9;
    for (let i = 0; i < 24; i++) {
      const d = await ev(async (y) => { AOD.P.yaw = y; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = AOD.sky.camera, v = c.getWorldDirection(c.position.clone()); return v.x * AOD.sky.sunDir.x + v.z * AOD.sky.sunDir.z; }, i / 24 * Math.PI * 2);
      if (d > bd) { bd = d; best = i / 24 * Math.PI * 2; }
    }
    await ev((y) => { AOD.P.yaw = y; }, best);
  }
  for (const q of (process.env.Q || '0,1,2').split(',').map(Number)) {
    await ev(({ q, ph }) => { AOD.G.setQuality(q); AOD.setPhase(ph); }, { q, ph: s.ph });
    await sleep(1500);
    const info = await ev(async () => {
      const t = []; let last = performance.now();
      for (let i = 0; i < 12; i++) { await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; }
      t.sort((a, b) => a - b);
      const P = AOD.sky.post; return { ms: t[6], calls: P.stats.calls, tris: P.stats.tris, targets: P.targetCount, q: AOD.sky.quality, f: { ...P.features }, zone: AOD.world.zoneAt(AOD.P.pos.x, AOD.P.pos.z), pos: [AOD.P.pos.x | 0, AOD.P.pos.y | 0, AOD.P.pos.z | 0] };
    });
    if (q === 0) ok(info.targets === 0, `${s.n} q0: no post render targets (${info.targets})`);
    if (q === 2) ok(info.targets > 0, `${s.n} q2: post targets exist (${info.targets})`);
    await page.screenshot({ path: `${OUT}/${PREFIX}-${s.n}-q${q}.png` });
    // the same quality with post switched off: what the game cost before this feature
    const base = await ev(async () => { AOD.sky.post.setFeatures({}); await new Promise((r) => setTimeout(r, 400)); const t = []; let last = performance.now(); for (let i = 0; i < 12; i++) { await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); AOD.sky._applyPost(); return t[6]; });
    info.base = base;
    rows.push({ scene: s.n, q, ...info }); console.log(`${s.n} q${q}: ${info.ms.toFixed(1)} ms/frame (post off: ${info.base.toFixed(1)}; swiftshader), ${info.calls} scene calls, ${info.targets} targets, zone ${info.zone}, at ${info.pos}`);
  }
}
// leaving post: targets must be freed, and a window resize must rebuild them at the new size
await ev(() => AOD.G.setQuality(2)); await sleep(800);
await page.setViewportSize({ width: 600, height: 300 }); await sleep(1200);
const sz = await ev(() => { const P = AOD.sky.post; return { w: P._w, h: P._h, cw: AOD.renderer.domElement.width, ch: AOD.renderer.domElement.height }; });
ok(sz.w === sz.cw && sz.h === sz.ch, `resize: post targets follow the drawing buffer (${sz.w}x${sz.h} vs ${sz.cw}x${sz.ch})`);
await ev(() => AOD.G.setQuality(0)); await sleep(800);
ok((await ev(() => AOD.sky.post.targetCount)) === 0, 'back to quality 0 frees every render target');
// auto ladder: under load it sheds bloom, then shafts, then the grade, and only then the shadow quality
await page.setViewportSize(VIEW); await ev(() => { AOD.G.setQuality('auto'); AOD.sky.setQuality(2); AOD.sky.auto = true; AOD.sky._hold = 0; });
const steps = []; let lastKey = '';
for (let i = 0; i < 60; i++) { const st = await ev(() => `q${AOD.sky.quality} post${Math.min(AOD.sky.postLevel, AOD.sky._postCap)}`); if (st !== lastKey) { steps.push(st); lastKey = st; } if (/q0 post0/.test(st)) break; await sleep(1000); }
console.log('auto ladder (slow software GL): ' + steps.join(' -> '));
ok(steps[0] === 'q2 post3' && (steps.length === 1 || steps[1] === 'q2 post2') && steps.every((x, i) => i === 0 || !/post3/.test(x) || false), 'auto starts with everything and sheds bloom first');
const bad = steps.findIndex((x, i) => i && /^q[01] /.test(x) && /post[123]/.test(steps[i - 1]) && !/post0/.test(steps[i - 1])); ok(bad < 0, 'auto never drops the shadow quality before the post features are gone');
await ev(() => AOD.G.setQuality('auto'));
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
