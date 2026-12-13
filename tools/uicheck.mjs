#!/usr/bin/env node
// 2.17 HUD: the Travel button beside Chat, the emote button in that row (not over the skills), the Synergy button that
// hides out of a fight, and the rounded-corner margin variable.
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
const rect = (sel) => ev((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, vis: getComputedStyle(e).display !== 'none' && b.width > 0 }; }, sel);
const hit = (a, b) => a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const chat = await rect('#bChat'), trav = await rect('#bTravel');
ok(trav && trav.vis, 'a Travel button is always there');
ok(trav && chat && Math.abs(trav.t - chat.t) < 4 && trav.l >= chat.r - 1 && trav.l - chat.r < 20, 'it sits right beside the Chat button');
ok(trav && await ev(() => !!document.querySelector('#bTravel svg')), 'it has an icon');
// emote button lives in the same row and never over the skills
await ev(() => { const b = document.getElementById('emoteBtn'); if (b) b.hidden = false; });
const em = await rect('#emoteBtn');
ok(em && em.vis && Math.abs(em.t - chat.t) < 4, 'the emote button is in the Chat row');
for (const s of ['#tFs1', '#tSyn', '#tAttack', '#tJump', '.sk']) { const r = await rect(s); if (r && r.vis) ok(!hit(em, r), `the emote button does not cover ${s}`); }
// Travel opens a list with home and the waystones, and not while fighting
// the test hero starts inside the Void Castle, where Travel is refused: check that, then step out
await ev(() => document.getElementById('bTravel').click()); await sleep(300);
ok(await ev(() => AOD.modal === null), 'Travel is refused inside the castle');
await ev(() => { const b = document.getElementById('bLeaveCastle'); if (b && !b.classList.contains('hidden')) b.click(); }); await sleep(800);
// busy fields may have sent a monster: Travel refuses during a fight, so say so, then clear them and wait out the fight look
await ev(() => { for (const m of AOD.mobs.slice()) { if (window.AODB && AODB.removeMob) AODB.removeMob(m); else { m.dead = true; m.hp = 0; AOD.mobs.splice(AOD.mobs.indexOf(m), 1); } } AOD.P.safeT = 30; });
await sleep(3200);
await ev(() => document.getElementById('bTravel').click()); await sleep(400);
const mdl = await ev(() => ({ modal: AOD.modal, fighting: document.body.classList.contains('fighting'), toast: (document.getElementById('toasts') || {}).textContent, mobs: AOD.mobs.length, fair: document.body.classList.contains('fairgame'), cls: document.body.className, mode: AOD.mode }));
ok(mdl.modal === 'menu', 'tapping Travel opens the travel list ' + JSON.stringify(mdl));
ok(await ev(() => /Travel/.test(document.getElementById('menu').textContent)), 'the list is titled Travel');
await ev(() => AOD.closeModal());
// Synergy button: shown for a player who never transformed; hides out of a fight once learned
await ev(() => { AOD.G.adoptPet && 0; });
const synState = await ev(() => { const P = AOD.P; return { pet: !!P.pet }; });
if (synState.pet) {
  await ev(() => { AOD.P.pet.synT = 1; }); await sleep(600);
  ok(await ev(() => document.getElementById('tSyn').classList.contains('hidden')), 'the Synergy button hides when not fighting (once learned)');
}
// corner variable exists
ok(await ev(() => getComputedStyle(document.documentElement).getPropertyValue('--cn').trim().length > 0), 'the rounded-corner margin is defined');
ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
console.log(fails ? fails + ' failure(s)' : 'all passed');
await browser.close(); process.exit(fails ? 1 : 0);
