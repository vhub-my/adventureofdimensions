#!/usr/bin/env node
// Headless test of the combat HUD (version 2.16): when a fight starts, body gets the class "fighting", the quest
// tracker and the other calm parts of the HUD step back, calm notes wait in a queue, and the fight parts (health,
// skills, ATTACK, the boss bar) stay fully visible. About 2.5 s after the fight the HUD is back and the waiting notes show.
// Phone viewport (844 x 390, touch). Needs a local server with a throw-away data folder (it overwrites the game
// master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8174 -t .   then   AOD_URL=http://127.0.0.1:8174/ AOD_DATA=/tmp/aod-test node tools/hudcheck.mjs
// SHOTS=dir saves hud-calm.png, hud-fight.png, hud-after.png and hud-boss.png there (default: no pictures).
// DESKTOP=1 runs it in a 1280 x 720 desktop window (mouse and keyboard) instead; its pictures are hud-desk-*.png.
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = (process.env.AOD_URL || 'http://127.0.0.1:8174/') + '?q=0';
const SHOTS = process.env.SHOTS || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.env.AOD_DATA) {
  const { execFileSync } = await import('node:child_process');
  execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
}
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const DESK = !!process.env.DESKTOP;
const ctx = await browser.newContext(DESK ? { viewport: { width: 1280, height: 720 } } : { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
const ev = (fn, a) => page.evaluate(fn, a);
const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/hud-${DESK ? 'desk-' : ''}${n}.png` }); };
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async () => {
  localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState('leo');
  const step = AOD.quest.findIndex((q) => q.type === 'kill' && q.zone === 1); // "Defeat monsters in the Woods": a tracker with a route
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: 'leo', name: 'gamemaster', level: 14, sp: 0, skills: [3, 3, 3, 0], x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
});
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
const calmDown = () => ev(async () => { // no monsters, no modal, a healthy hero that cannot fall
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 20 && AOD.modal; i++) { AOD.closeModal(); await wait(100); }
  for (const m of AOD.mobs.slice()) window.AODB.removeMob(m);
  AOD.P.maxHp = AOD.P.maxHp || 100; AOD.P.hp = AOD.P.maxHp; AOD.P.safeT = 999;
});
const look = () => ev(() => {
  const op = (id) => { const e = document.getElementById(id); if (!e) return -1; let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= +getComputedStyle(n).opacity; return +o.toFixed(2); };
  const vis = (id) => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; };
  const ids = ['quest', 'hpBar', 'stats', 'sk0', 'sk1', 'tAct', 'tDodge', 'tPot', 'mini', 'topBtns', 'bossbar', 'party', 'toasts'];
  const o = {}; for (const id of ids) o[id] = { op: op(id), vis: vis(id) };
  return { fighting: document.body.classList.contains('fighting'), o, toasts: [...document.querySelectorAll('#toasts .toast')].map((t) => t.dataset.m), held: AOD.hud ? AOD.hud.held() : -1 };
});
const settle = async (ms) => { await sleep(ms); };

// 1. before the fight
await calmDown(); await settle(3500); await calmDown(); await settle(1200);
let a = await look();
ok(!a.fighting, 'no "fighting" class before the fight');
ok(a.o.quest.vis && a.o.quest.op > 0.95, `quest tracker fully visible before the fight (opacity ${a.o.quest.op})`);
await shot('calm');

// 2. a fight: three monsters right in front of the hero, hunting it, and a swing at them
await ev(() => {
  const P = AOD.P, W = AOD.world, gy = (x, z) => W.groundBelow(x, P.pos.y + 6, z);
  P.yaw = 0;
  for (let i = 0; i < 3; i++) {
    const x = P.pos.x + (i - 1) * 1.6, z = P.pos.z - 3 - (i % 2), m = AOD.makeMob(1, 0, x, gy(x, z) + 0.05, z, true, 'hud' + i + Math.random(), null);
    m.hp = m.maxHp = 1e6; m.aggro = true;
  }
  AOD.P.atkCd = 0; AOD.doAttack();
});
await sleep(150);
ok((await look()).fighting, 'body gets "fighting" as soon as monsters hunt the hero');
// a calm note waits, a fight note shows at once
await ev(() => { AOD.hud.toast('Lucky star 2 of 5! 3 more hidden in the city.', '#ffe066'); AOD.hud.toast('Revived! Thank your teammate.', '#7dff8a', 'now'); AOD.hud.toast('Level up! You are now level 15 — +2 SP', '#ffd75e', 'now'); });
await sleep(600);
a = await look();
ok(a.fighting, 'still fighting');
ok(a.o.quest.op < 0.45, `quest tracker steps back in the fight (opacity ${a.o.quest.op})`);
for (const id of DESK ? ['hpBar', 'sk0', 'sk1'] : ['hpBar', 'sk0', 'sk1', 'tAct', 'tDodge', 'tPot']) ok(a.o[id].vis && a.o[id].op > 0.95, `${id} stays fully visible in the fight (opacity ${a.o[id].op})`);
ok(a.o.mini.op < 0.9 && a.o.topBtns.op < 0.9, `minimap and top buttons step back (${a.o.mini.op}, ${a.o.topBtns.op})`);
ok(!a.toasts.some((t) => /Lucky star/.test(t)) && a.held >= 1, `a calm note waits in the queue (held ${a.held})`);
ok(a.toasts.some((t) => /Revived/.test(t)) && a.toasts.some((t) => /Level up/.test(t)), 'fight notes (revive, level up) show at once');
// what Quill points at (js/coachui.js marks it "c-tgt") stays fully visible, even inside a dimmed part
const tgt = await ev(async () => {
  const e = document.getElementById('xpBar'); e.classList.add('c-tgt'); await new Promise((r) => setTimeout(r, 450));
  let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= +getComputedStyle(n).opacity; e.classList.remove('c-tgt'); return +o.toFixed(2);
});
ok(tgt > 0.95, `a part the coach points at is not dimmed (xpBar ${tgt})`);
await ev(() => { AOD.P.atkCd = 0; AOD.doAttack(); });
await sleep(250); await shot('fight');

// 3. the fight ends: the HUD comes back about 2.5 s later and the waiting note shows
await ev(() => { for (const m of AOD.mobs.slice()) window.AODB.removeMob(m); });
await sleep(1200);
ok((await look()).fighting, 'the fight look lingers for a moment after the last monster');
await sleep(2300);
a = await look();
ok(!a.fighting, 'the "fighting" class is gone ~3.5 s after the fight');
await sleep(500); a = await look();
ok(a.o.quest.vis && a.o.quest.op > 0.95, `quest tracker is back (opacity ${a.o.quest.op})`);
ok(a.toasts.some((t) => /Lucky star/.test(t)) && a.held === 0, 'the waiting note shows after the fight');
await shot('after');

// 4. a guardian: King Gloop in Slime Hollow, the boss bar on top and fully visible
await ev(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ar = AOD.arenaOf(0); AOD.teleport(ar.x + 7, ar.y + 2, ar.z + 7); await wait(1500);
  AOD.P.pos.y = AOD.world.groundBelow(AOD.P.pos.x, AOD.P.pos.y + 6, AOD.P.pos.z) + 0.05; AOD.P.safeT = 999;
  AOD.summonBoss(0); await wait(900);
  const b = AOD.mobs.find((m) => m.boss); if (b) { b.hp = b.maxHp = 1e7; }
});
await sleep(3000);
a = await look();
ok(a.fighting && a.o.bossbar.vis && a.o.bossbar.op > 0.95, `boss fight: "fighting" on and the boss bar fully visible (${a.o.bossbar.op})`);
ok(a.o.quest.op < 0.45, `boss fight: the tracker steps back (${a.o.quest.op})`);
await shot('boss');

ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
