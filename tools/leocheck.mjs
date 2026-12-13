#!/usr/bin/env node
// Headless test of Leo's kit (js/data.js HEROES.leo, js/main.js faultBlow / popFaults / runEffect, js/fx.js SK.fault ...):
// three landed swings crack the ground (Ground Cracks), Quake Smash sets the crack off and hurts monsters on its line,
// Boulder Roll / Tunnel Breaker / Heart of the Mountain deal damage, and nothing throws. Also checks the skill unlock order.
// Needs a local server with a throw-away data folder (it overwrites the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_DATA=/tmp/aod-test node tools/leocheck.mjs   (AOD_URL overrides; SHOTS=dir saves pictures)
// (AOD_DATA here lets the test forget the game master's last hero first, e.g. one herocheck.mjs left behind.)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0';
const SHOTS = process.env.SHOTS || '';
if (process.env.AOD_DATA) (await import('node:child_process')).execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const ev = (fn, a) => page.evaluate(fn, a);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });

// unlock order: skill 1 from Trainer Hale, skill 2 after the first hunt, skill 3 King Gloop, Ultimate the Woods guardian
const unlocks = await ev(() => AOD.quest.filter((s) => s.unlock !== undefined).map((s) => `${s.id || s.type}${s.zone !== undefined ? ':' + s.zone : ''}=${s.unlock}`).join(' '));
ok(unlocks === 'trainer=0 ready=1 gloop:0=2 boss:1=3', `skill unlocks: ${unlocks}`);

await ev(async () => {
  localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 30, sp: 0, skills: [5, 5, 5, 5], x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 }).catch(async (e) => { console.log('mode', await ev(() => AOD.mode), errs.slice(0, 5)); throw e; });
await ev(() => { while (AOD.modal) AOD.closeModal(); });

// a fresh line of tough monsters in front of Leo (he faces -z at yaw 0)
const setup = (n = 4) => ev(async (n) => {
  const P = AOD.P, W = AOD.world, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  while (AOD.modal) AOD.closeModal();
  for (const m of AOD.mobs.slice()) window.AODB.removeMob(m);
  P.hp = P.maxHp = 99999; P.yaw = 0; P.pitch = 0; P.cds = [0, 0, 0, 0]; P.atkCd = 0; P.safeT = 0;
  const gy = (x, z) => W.groundBelow(x, P.pos.y + 6, z);
  P.pos.y = gy(P.pos.x, P.pos.z) + 0.05;
  for (let i = 0; i < n; i++) {
    const x = P.pos.x + (i % 2 ? 0.6 : -0.6), z = P.pos.z - 2.2 - i * 2.2, m = AOD.makeMob(1, 0, x, gy(x, z) + 0.05, z, true, 'leo' + i + Math.random(), null);
    m.hp = m.maxHp = 1e6; m.still = true; m.aggro = false;
  }
  await wait(300);
}, n);
const hpLost = () => ev(() => AOD.mobs.reduce((s, m) => s + (m.maxHp - m.hp), 0));
const swing = (k) => ev(async (k) => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < k; i++) { AOD.P.atkCd = 0; AOD.doAttack(); await wait(650); } }, k);
const cast = (i, ms) => ev(async ([i, ms]) => { AOD.P.cds[i] = 0; AOD.useSkill(i); await new Promise((r) => setTimeout(r, ms)); }, [i, ms]);

await setup();
await swing(2);
ok((await ev(() => AOD.faults().length)) === 0, 'two swings: no crack yet');
await swing(1);
ok((await ev(() => AOD.faults().length)) === 1, 'third landed swing cracks the ground');
ok(await ev(() => !!(AOD.P.coach.did || {})['trait:crack']), 'the first crack tells Quill (hero lesson H-leo)');
{ await ev(() => AOD.coachEng.skipAll('b', 'gm')); // chapter-1 lessons first in real play; here they are skipped
  let seen = ''; for (let i = 0; i < 16 && !seen; i++) { seen = await ev(() => (AOD.coachEng.cur && AOD.coachEng.cur.id === 'H-leo' && AOD.coachEng.view ? AOD.coachEng.view.line || 'shown' : '')); if (!seen) await ev(() => new Promise((r) => setTimeout(r, 500))); }
  ok(!!seen, `Quill names Ground Cracks (${typeof seen === 'string' ? seen : JSON.stringify(seen)})`); await shot('leo-lesson'); }
await shot('leo-crack');
let before = await hpLost();
await cast(0, 160); await shot('leo-quake'); await ev(() => new Promise((r) => setTimeout(r, 700)));
ok((await ev(() => AOD.faults().length)) === 0, 'Quake Smash sets the crack off');
ok((await hpLost()) > before, `Quake Smash hurts monsters on its line (${Math.round((await hpLost()) - before)})`);

await setup(); before = await hpLost();
await cast(1, 1500);
ok((await hpLost()) > before, 'Boulder Roll hits');

await setup(); before = await hpLost();
const z0 = await ev(() => AOD.P.pos.z);
await cast(2, 120); await shot('leo-tunnel'); await ev(() => new Promise((r) => setTimeout(r, 600)));
const z1 = await ev(() => AOD.P.pos.z);
ok(z0 - z1 > 3, `Tunnel Breaker carries Leo forward (${(z0 - z1).toFixed(1)} blocks)`);
ok((await hpLost()) > before, 'Tunnel Breaker hits');

await setup(); await swing(3);
before = await hpLost();
await cast(3, 700); await shot('leo-ult-rise'); await ev(() => new Promise((r) => setTimeout(r, 700))); await shot('leo-ult-mountain');
await ev(() => new Promise((r) => setTimeout(r, 700))); await shot('leo-ult-slam'); await ev(() => new Promise((r) => setTimeout(r, 900)));
ok((await ev(() => AOD.faults().length)) === 0, 'Heart of the Mountain sets every crack off');
ok((await hpLost()) > before, `Heart of the Mountain hits (${Math.round((await hpLost()) - before)})`);

const lines = await ev(() => [0, 1, 2, 3].map((i) => AOD.R.skillLines('leo', i, 5).join(' / ')));
ok(lines.every((l) => l.length > 10), 'skill screen lines: ' + lines.join(' | '));
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
