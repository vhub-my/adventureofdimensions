#!/usr/bin/env node
// Living blocks (js/life.js): grass tufts + flowers, drifting motes, butterflies. Screenshots at quality 0/1/2 of the Valley
// fields (day), Woods, Sand, Frost, Lava, a Valley night and a cave; draw calls / triangles / frame time with and without life;
// checks that every tuft stands on a surface block, that nothing grows in caves or the city, and that dispose leaves nothing behind.
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8179 -t .   then   AOD_URL=http://127.0.0.1:8179/ AOD_DATA=/tmp/aod-test node tools/lifecheck.mjs
// SHOTS=dir (default: ./life-shots) for the pictures; ONLY=valley,sand limits the scenes.
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8179/', SHOTS = process.env.SHOTS || 'life-shots', ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const { mkdirSync } = await import('node:fs'); mkdirSync(SHOTS, { recursive: true });
const { execFileSync } = await import('node:child_process');
if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const ev = (fn, a) => page.evaluate(fn, a);
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'classic', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 12, x: 1000.5, y: 60, z: 1040.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
await ev(() => { localStorage.setItem('aod_news_seen', '9.9'); while (AOD.modal) AOD.closeModal(); AOD.P.hp = AOD.P.maxHp = 99999; });
const WM = await ev(async () => { const m = await import('./js/world.js'); return { camps: m.ZONES.map((z) => z.camp), altars: m.ZONES.map((z) => z.altar), v: m.VILLAGE }; });
// where to stand: [name, x, z, phase, zone-ish note]; the Valley fields start well outside the city wall
const fields = await ev(() => { const W = AOD.world; let x = 1000; while (x < 1260 && W.inCity(x, 1040)) x += 2; return { x: x + 50, z: 1040 }; });
const scenes = [
  ['valley', fields.x, fields.z, 0.3], ['valley2', fields.x + 25, fields.z + 40, 0.3], ['woods', WM.camps[1][0] + 45, WM.camps[1][1] + 20, 0.3], ['sand', WM.camps[2][0] + 45, WM.camps[2][1] + 20, 0.3], ['frost', WM.camps[5][0] + 40, WM.camps[5][1] + 20, 0.3],
  ['lava', WM.camps[7][0] + 35, WM.camps[7][1] + 20, 0.3], ['crystal', WM.camps[6][0] + 35, WM.camps[6][1] + 20, 0.3], ['shadow', WM.altars[8][0] + 10, WM.altars[8][1] + 10, 0.3], ['water', ...(await ev(({ c }) => { const W = AOD.world; for (let r = 10; r < 140; r += 3) for (let a = 0; a < 16; a++) { const x = Math.floor(c[0] + Math.cos(a / 16 * 6.283) * r), z = Math.floor(c[1] + Math.sin(a / 16 * 6.283) * r), h = W.surfaceY(x, z); if (h > 22 && W.get(x, h, z) === 1) return [x, z]; } return [c[0] + 40, c[1] + 20]; }, { c: WM.camps[3] })), 0.3],
  ['night', fields.x, fields.z, 0.85],
].filter((s) => !ONLY.length || ONLY.includes(s[0]));
const go = async (x, z, ph, q) => {
  await ev(({ x, z, ph, q }) => { while (AOD.modal) AOD.closeModal(); AOD.G.setQuality(q); AOD.teleport(x, 60, z); AOD.P.hp = AOD.P.maxHp = 99999; AOD.setPhase(ph); for (const m of AOD.mobs.slice()) window.AODB.removeMob(m); for (const k in AOD.SPN) AOD.SPN[k] = 0; AOD.P.yaw = 0.6; }, { x, z, ph, q });
  await sleep(2600);
};
const measure = async () => ev(() => new Promise((res) => { const r = AOD.renderer, L = AOD.life; let n = 0, t0 = performance.now(), calls = 0, tris = 0;
  const loop = () => { n++; if (n === 3) { calls = r.info.render.calls; tris = r.info.render.triangles; } if (n < 40) requestAnimationFrame(loop); else res({ ms: (performance.now() - t0) / n, calls, tris, tufts: L.count, drawn: L.stats.draws, ltris: L.stats.tris }); }; requestAnimationFrame(loop); }));
const sample = () => ev(() => {
  const W = AOD.world, L = AOD.life, A = L.aA.array, B = L.aB.array, n = L.count, bad = [], ids = { 1: 'grass', 79: 'moss', 80: 'dry', 4: 'sand', 41: 'snowgrass', 77: 'voidgrass' }; const seen = {};
  for (let i = 0; i < n; i++) {
    const x = Math.floor(A[i * 4]), y = Math.floor(A[i * 4 + 1]) - 1, z = Math.floor(A[i * 4 + 2]), id = W.get(x, y, z), up = W.get(x, y + 1, z);
    seen[ids[id] || id] = (seen[ids[id] || id] || 0) + 1;
    if (!ids[id] || !(up === 0 || [8, 37, 62, 63, 82].includes(up)) || W.inCity(x, z)) { if (bad.length < 5) bad.push([x, y, z, id, up]); }
    if (!(B[i * 4 + 1] > 0 && B[i * 4 + 1] < 0.9)) { if (bad.length < 5) bad.push(['size', B[i * 4 + 1]]); }
  }
  return { n, bad, seen };
});
await ev(() => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(script){visibility:hidden !important}'; document.head.appendChild(st); }); // clean pictures: the world only
const rows = [];
for (const [name, x, z, ph] of scenes) {
  for (const q of [0, 1, 2]) {
    await go(x, z, ph, q);
    await ev(() => { AOD.life.off = false; });
    await page.screenshot({ path: `${SHOTS}/life-${name}-q${q}.png` });
    const m = await measure(), s = await sample();
    await ev(() => { AOD.life.off = true; }); await sleep(400); const m0 = await measure(); await ev(() => { AOD.life.off = false; });
    rows.push({ name, q, draws: m.drawn, ltris: m.ltris, tufts: s.n, calls: m.calls, calls0: m0.calls, tris: m.tris, tris0: m0.tris, ms: +m.ms.toFixed(1), ms0: +m0.ms.toFixed(1) });
    ok(s.bad.length === 0, `${name} q${q}: ${s.n} tufts all on surface blocks ${JSON.stringify(s.seen)}${s.bad.length ? ' BAD ' + JSON.stringify(s.bad) : ''}`);
  }
}
console.log('\nscene     q  tufts  calls(with/without)  triangles(with/without)  ms/frame(with/without, software GL)');
for (const r of rows) console.log(`${r.name.padEnd(9)} ${r.q}  ${String(r.tufts).padStart(5)}  life draws ${r.draws}, life tris ${r.ltris};  ${r.calls}/${r.calls0}  ${r.tris}/${r.tris0}  ${r.ms}/${r.ms0}`);
// quality order: more at higher quality; q0 is sparse
{ const v = rows.filter((r) => r.name === 'valley'); if (v.length === 3) ok(v[0].tufts < v[1].tufts && v[1].tufts < v[2].tufts && v[0].tufts <= 700, `valley tuft counts grow with quality (${v.map((r) => r.tufts).join(' < ')})`); if (v.length === 3) ok(v[2].draws <= 3, `life adds at most 3 draw calls (${v[2].draws})`); }
// a cave: no grass; the city: none either
await ev(() => { AOD.G.setQuality(2); });
const cave = await ev(() => { const W = AOD.world; const c = W.caveFloor ? null : null; return null; });
const cv = await ev(async () => { const m = await import('./js/world.js'); const W = AOD.world, cp = m.ZONES[9].camp; for (let r = 0; r < 12; r++) for (let a = 0; a < 8; a++) { const x = Math.floor(cp[0] + Math.cos(a) * r * 2), z = Math.floor(cp[1] + Math.sin(a) * r * 2), f = W.caveFloor(x, z); if (f > 0) return [x, f + 1, z]; } return null; });
if (cv) {
  await ev(({ cv }) => { AOD.teleport(cv[0] + 0.5, cv[1], cv[2] + 0.5); AOD.setPhase(0.3); }, { cv }); await sleep(6000);
  await page.screenshot({ path: `${SHOTS}/life-cave-q2.png` });
  const s = await ev(() => ({ vis: AOD.life.grass.visible, pts: AOD.life.points.visible, b: AOD.life.bFade > 0.1, zone: AOD.G.zone() }));
  ok(!s.vis && !s.b, `cave (zone ${s.zone}): no grass, no butterflies, motes ${s.pts ? 'on (dust)' : 'off'}`);
} else console.log('note: no cave floor found, cave check skipped');
await go(1000, 1040, 0.3, 2); await sleep(5000);
{ const s = await ev(() => ({ vis: AOD.life.grass.visible, b: AOD.life.bFade > 0.1, pts: AOD.life.points.visible, city: AOD.world.inCity(AOD.P.pos.x, AOD.P.pos.z) }));
  ok(s.city && !s.vis && !s.b && !s.pts, `city centre: nothing drawn (${JSON.stringify(s)})`); }
// a menu / map covers the screen: hidden; closing brings it back
await go(fields.x, fields.z, 0.3, 2);
await ev(() => { AOD.UI.open('bag'); }); await sleep(600);
ok(await ev(() => !AOD.life.root.visible), 'hidden while a menu covers the screen');
await ev(() => { while (AOD.modal) AOD.closeModal(); }); await sleep(800);
ok(await ev(() => AOD.life.root.visible && AOD.life.count > 0), 'back after the menu closes');
// butterflies by day in the Valley, none at night; fireflies exist only at night
await sleep(1500);
{ const d = await ev(() => ({ b: AOD.life.bFade > 0.1, n: AOD.life.bGeo.instanceCount })); ok(d.b && d.n === 8, `butterflies by day at quality 2 (${d.n})`); }
await go(fields.x, fields.z, 0.85, 2); await sleep(6000);
ok(await ev(() => AOD.life.bFade < 0.1), 'no butterflies at night');
await go(fields.x, fields.z, 0.3, 0); await sleep(6000); ok(await ev(() => AOD.life.bFade < 0.1), 'no butterflies at quality 0');
// resize keeps working
await page.setViewportSize({ width: 1280, height: 720 }); await sleep(1500);
await go(fields.x, fields.z, 0.3, 2); await page.screenshot({ path: `${SHOTS}/life-valley-desktop.png` });
ok(await ev(() => AOD.life.count > 500), 'grass survives a resize to desktop size');
await page.setViewportSize({ width: 844, height: 390 }); await sleep(800);
// raycasts ignore it
ok(await ev(() => { const L = AOD.life, THREE_Ray = null; let hit = 0; L.root.traverse((o) => { if (o.raycast && o.raycast.toString().replace(/\s/g, '').length < 12) hit++; }); return hit >= 3; }), 'grass, motes and butterflies have a no-op raycast');
// dispose leaves nothing behind
const g0 = await ev(() => AOD.renderer.info.memory.geometries);
await ev(() => AOD.life.dispose()); await sleep(800);
const left = await ev(() => ({ inScene: !!AOD.world.scene.getObjectByName('life'), geos: AOD.renderer.info.memory.geometries }));
ok(!left.inScene, 'life group removed from the scene on dispose'); ok(left.geos <= g0 - 2, `its geometries freed (${g0} -> ${left.geos}; a part that was never drawn, such as butterflies at night, was never counted)`);
await sleep(1500);
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
