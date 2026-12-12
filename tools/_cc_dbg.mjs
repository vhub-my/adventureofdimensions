#!/usr/bin/env node
// Headless test of the control schemes (js/controls.js): the chooser for a new hero (and not for a returning one),
// auto-aim while holding ATTACK, the Easy camera, tap to go, the Menu's Controls entry, and desktop.
// Needs a local server with a throw-away data folder (it erases the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   node tools/controlscheck.mjs   (AOD_URL overrides)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0';
const SHOTS = process.env.SHOTS || (await import('os')).tmpdir();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];
function hook(page) {
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
}

// ---------------- phone
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(); hook(page);
const cdp = await ctx.newCDPSession(page);
const ev = (fn, a) => page.evaluate(fn, a);
const wait = (fn, a, t = 60000) => page.waitForFunction(fn, a, { timeout: t, polling: 200 });
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
async function login() {
  await page.goto(URL);
  await wait(() => window.AOD && window.AOD.mode === 'title', null, 120000);
  const r = await ev(async () => { let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) r = await AOD.G.auth.register('gamemaster', 'secret123'); return r; });
  if (!r || !r.ok) throw new Error('auth ' + JSON.stringify(r));
}
await login();
// a brand new hero: erase the game master's hero ("Start over"), the page reloads
await Promise.all([page.waitForNavigation({ timeout: 20000 }), ev(() => AOD.G.auth.reset('secret123'))]); await sleep(500);
await login();
await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('aod_save') || k === 'aod_controls' || k === 'aod_ctl_hint') localStorage.removeItem(k); });
await ev(() => AOD.G.auth.enter());
await wait(() => AOD.mode === 'cut' || AOD.mode === 'play', null, 60000);
let st = await ev(() => AOD.mode);
if (st === 'cut') {
  await page.click('#bCutSkip'); await wait(() => AOD.mode === 'select');
  await sleep(500);
  await page.screenshot({ path: SHOTS + '/select.png' });
  await page.locator('#select button.gold').click();
  await wait(() => AOD.mode === 'play' && (AOD.modal === 'dialog' || AOD.modal === 'ctl'));
  ok(true, 'new hero: Play as → into the game (no wake-up dialog: Quill the coach takes over)');
  for (let i = 0; i < 10 && (await ev(() => AOD.modal)) === 'dialog'; i++) { await page.locator('#dialog').tap(); await sleep(150); }
  await sleep(300);
  st = await ev(() => ({ modal: AOD.modal, vis: !!document.getElementById('ctlPick') && !document.getElementById('ctlPick').classList.contains('hidden'), cards: document.querySelectorAll('#ctlPick .ccard').length }));
  ok(st.modal === 'ctl' && st.vis && st.cards === 3, 'chooser shows for a new hero with 3 cards: ' + JSON.stringify(st));
  await sleep(600);
  st = await ev(() => ({ coach: !!(AOD.coachUI && AOD.coachUI.visible), bub: [...document.querySelectorAll('#coachLayer .c-bub')].some((e) => e.offsetParent && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') }));
  ok(!st.coach && !st.bub, 'no coach view while the chooser is open: ' + JSON.stringify(st));
  await page.screenshot({ path: SHOTS + '/chooser_phone.png' });
  const fit = await ev(() => { const b = document.getElementById('ctlGo').getBoundingClientRect(); return b.bottom <= innerHeight && b.top > 0; });
  ok(fit, 'Let\'s go button fits on 844x390 without scrolling');
  await page.locator('#ctlPick .ccard[data-k="easy"]').tap();
  await page.locator('#ctlGo').tap(); await sleep(300);
  st = await ev(() => ({ modal: AOD.modal, ls: JSON.parse(localStorage.getItem('aod_controls')) }));
  ok(st.modal === null && st.ls.scheme === 'easy' && st.ls.chosen && st.ls.aim === true, 'chosen Easy, auto-aim on by default, saved: ' + JSON.stringify(st));
} else ok(false, 'expected the intro cut for a new hero, got ' + st);
await ev(() => AOD.saveGame(true)); await sleep(800);

// ---------------- returning player: no chooser
await login();
await ev(() => AOD.G.auth.enter()); await wait(() => AOD.mode === 'play'); await sleep(1500);
for (let i = 0; i < 10 && (await ev(() => AOD.modal)) === 'dialog'; i++) { await page.locator('#dialog').tap(); await sleep(150); }
st = await ev(() => ({ modal: AOD.modal, pick: !!document.getElementById('ctlPick') && !document.getElementById('ctlPick').classList.contains('hidden'), scheme: AOD.ctl.scheme }));
ok(!st.pick && st.modal !== 'ctl' && st.scheme === 'easy', 'returning player: no chooser, scheme kept: ' + JSON.stringify(st));

// go outside the city walls, clear monsters
async function outside() {
  await ev(() => { const g = AOD.world.city.gates[0]; AOD.teleport(g.x, g.y + 2, g.z - 42); AOD.P.yaw = 0; AOD.P.slot = 0; AOD.P.hp = AOD.P.maxHp = 9999; AOD.P.safeT = 999; });
  await sleep(1200);
  await ev(() => { for (const m of AOD.mobs.slice()) window.AODB.removeMob(m); });
}
await outside();
const actBox = await page.locator('#tAct').boundingBox(), joyBox = await page.locator('#joy').boundingBox();
const act = { x: actBox.x + actBox.width / 2, y: actBox.y + actBox.height / 2, id: 7 };

// ---------------- easy: camera follows when the joystick steers right
st = await ev(() => ({ yaw: AOD.P.yaw, cam: AOD.camYaw }));
const jc = { x: joyBox.x + joyBox.width / 2, y: joyBox.y + joyBox.height / 2, id: 3 };
await touch('touchStart', [jc]); await touch('touchMove', [{ ...jc, x: jc.x + 55, y: jc.y - 20 }]);
await sleep(600);
const mid = await ev(() => ({ yaw: AOD.P.yaw, cam: AOD.camYaw }));
await sleep(1800);
const after = await ev(() => ({ yaw: AOD.P.yaw, cam: AOD.camYaw, moving: AOD.P.moving }));
await touch('touchEnd', []);
const d = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
console.log('     easy', JSON.stringify({ st, mid, after }));
ok(d(mid.yaw, st.yaw) > 0.6, 'easy: hero turned toward the stick direction');
ok(d(after.cam, st.cam) > 0.5 && d(after.cam, after.yaw) < d(mid.cam, mid.yaw) + 0.6, 'easy: camera swung round to follow the hero');
await page.screenshot({ path: SHOTS + '/easy_phone.png' });

// ---------------- auto-aim: hold ATTACK, a monster behind the hero dies, then the next one
async function spawn(dx, dz, n = '') {
  return ev(([dx, dz, n]) => {
    const P = AOD.P, x = P.pos.x + dx, z = P.pos.z + dz;
    const m = AOD.makeMob(0, 0, x, P.pos.y + 1, z, true, AOD.net.id + ':t' + n + Math.random(), null, {});
    m.hp = m.maxHp = 30; m.aggro = false; m.still = true; return m.id;
  }, [dx, dz, n]);
}
await outside();
await ev(() => { AOD.P.yaw = 0; });
const id1 = await spawn(-3, 3, 'a'), id2 = await spawn(4, 4, 'b'); // both behind the hero (it faces -z)
await sleep(200);
await touch('touchStart', [act]);
let t0 = Date.now(), seen = null;
while (Date.now() - t0 < 15000) {
  const s = await ev(([a, b]) => ({ a: AOD.mobs.some((m) => m.id === a), b: AOD.mobs.some((m) => m.id === b), lock: AOD.aim.m && AOD.aim.m.id, mark: true }), [id1, id2]);
  if (!seen && s.lock) { seen = s.lock; await page.screenshot({ path: SHOTS + '/aim_phone.png' }); }
  if (!s.a && !s.b) break;
  await sleep(250);
}
await touch('touchEnd', []);
st = await ev(([a, b]) => ({ a: AOD.mobs.some((m) => m.id === a), b: AOD.mobs.some((m) => m.id === b) }), [id1, id2]);
ok(seen && !st.a && !st.b, `auto-aim held ATTACK: locked ${seen}, both monsters defeated in ${(Date.now() - t0) / 1000}s`);

// ---------------- auto-aim leaves digging alone
await ev(() => { AOD.P.slot = 1; }); await spawn(0, -3, 'c'); await sleep(200);
await touch('touchStart', [act]); await sleep(600);
st = await ev(() => ({ lock: AOD.aim.m && AOD.aim.on }));
await touch('touchEnd', []);
ok(!st.lock, 'dig slot: holding the button digs, no lock-on');
await ev(() => { AOD.P.slot = 0; });

// ---------------- skills aim at the best monster
await outside(); await ev(() => { AOD.P.yaw = 0; AOD.P.skills[0] = 1; AOD.P.cds[0] = 0; });
await spawn(0, 5, 'd'); await sleep(200);
const y0 = await ev(() => AOD.P.yaw);
await page.locator('#sk0').tap(); await sleep(200);
st = await ev(() => ({ yaw: AOD.P.yaw, lock: !!AOD.aim.m }));
ok(st.lock && d(st.yaw, Math.PI) < 0.3 && d(y0, Math.PI) > 1, 'skill turned the hero to the monster behind: yaw ' + st.yaw.toFixed(2));

// ---------------- tap to go
await outside(); await ev(() => { AOD.ctl.scheme = 'tap'; });
await sleep(500);
const p0 = await ev(() => ({ x: AOD.P.pos.x, z: AOD.P.pos.z }));
await ev(() => { AOD.P.pitch = -0.2; }); await sleep(200); await page.touchscreen.tap(422, 175); await sleep(300); await sleep(2500);
const p1 = await ev(() => ({ x: AOD.P.pos.x, z: AOD.P.pos.z }));
ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 2, `tap to go: walked ${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} blocks`);
// tap a monster: walks there and fights it
const id3 = await spawn(2, -8, 'e'); await sleep(300);
await ev((id) => { const m = AOD.mobs.find((x) => x.id === id); AOD.P.yaw = Math.atan2(-(m.pos.x - AOD.P.pos.x), -(m.pos.z - AOD.P.pos.z)); }, id3);
await sleep(400);
// fall back: tap where the monster is via screenTap with a projected point computed in-page
const proj = await ev((id) => {
  const m = AOD.mobs.find((x) => x.id === id); const cam = window.AOD.camera; if (!cam) return null;
  const v = m.pos.clone(); v.y += m.h / 2; v.project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
}, id3);
console.log('PROJ', proj); console.log('HIT', await ev((p) => { const e = document.elementFromPoint(p[0], p[1]); return e && (e.tagName + '#' + e.id + '.' + e.className); }, proj));
if (proj) await page.touchscreen.tap(proj[0], proj[1]);
t0 = Date.now(); while (Date.now() - t0 < 12000 && await ev((id) => AOD.mobs.some((m) => m.id === id), id3)) { console.log('DBG', JSON.stringify(await ev((id) => { const m = AOD.mobs.find((x) => x.id === id); return m && { aim: AOD.aim.m && AOD.aim.m.id === id, hp: m.hp, mp: [m.pos.x.toFixed(1), m.pos.y.toFixed(1), m.pos.z.toFixed(1)], pp: [AOD.P.pos.x.toFixed(1), AOD.P.pos.y.toFixed(1), AOD.P.pos.z.toFixed(1)], ag: m.aggro, st: m.state }; }, id3))); await sleep(500); }
ok(proj && !(await ev((id) => AOD.mobs.some((m) => m.id === id), id3)), 'tap a monster: hero walks up and defeats it' + (proj ? '' : ' (no camera handle)'));

// ---------------- menu → Controls
await ev(() => { AOD.ctl.scheme = 'easy'; });
await page.locator('#bPause').tap(); await sleep(300);
const row = page.locator('button.gt[data-id="controls"]');
ok(await row.count() === 1, 'game menu has a Controls tile');
await row.tap(); await sleep(300);
ok(await ev(() => AOD.modal === 'ctl'), 'Controls entry opens the chooser');
await page.locator('#ctlPick .ccard[data-k="classic"]').tap();
await page.locator('#ctlAim').tap();
await page.locator('#ctlPick .spd button', { hasText: 'Fast' }).tap();
await page.locator('#ctlGo').tap(); await sleep(200);
st = await ev(() => ({ m: AOD.modal, c: JSON.parse(localStorage.getItem('aod_controls')) }));
ok(st.m === null && st.c.scheme === 'classic' && st.c.aim === false && st.c.sens === 1.5, 'changed in the menu and saved: ' + JSON.stringify(st.c));
// classic look-drag still works
const yb = await ev(() => AOD.P.yaw);
await touch('touchStart', [{ x: 600, y: 150, id: 11 }]); await touch('touchMove', [{ x: 520, y: 150, id: 11 }]); await touch('touchEnd', []);
ok(d(await ev(() => AOD.P.yaw), yb) > 0.3, 'classic: drag to look turns the camera');
await ctx.close();

// ---------------- desktop
const dctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const dp = await dctx.newPage(); hook(dp);
await dp.goto(URL); await dp.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 120000 });
await dp.evaluate(async () => { await AOD.G.auth.login('gamemaster', 'secret123'); await AOD.G.auth.enter(); });
await dp.waitForFunction(() => AOD.mode === 'play', null, { timeout: 60000 }); await sleep(1000);
await dp.evaluate(() => { for (let i = 0; i < 20 && AOD.modal === 'dialog'; i++) document.getElementById('dialog').click(); });
st = await dp.evaluate(() => ({ aim: AOD.ctl.aim, scheme: AOD.ctl.scheme }));
ok(st.aim === true && st.scheme === 'easy', 'desktop defaults: easy, auto-aim on: ' + JSON.stringify(st));
await dp.evaluate(() => AOD.openControls());
await sleep(300);
ok(await dp.evaluate(() => document.querySelectorAll('#ctlPick .ccard').length === 2), 'desktop chooser: 2 cards (no tap to go)');
await dp.screenshot({ path: SHOTS + '/chooser_desktop.png' });
await dp.click('#ctlPick .ccard[data-k="easy"]'); await dp.click('#ctlGo');
// auto camera: W + D turns the hero, the camera follows
const dy0 = await dp.evaluate(() => ({ y: AOD.P.yaw, c: AOD.camYaw }));
await dp.keyboard.down('KeyW'); await dp.keyboard.down('KeyD'); await sleep(2500); await dp.keyboard.up('KeyW'); await dp.keyboard.up('KeyD');
const dy1 = await dp.evaluate(() => ({ y: AOD.P.yaw, c: AOD.camYaw }));
ok(d(dy1.c, dy0.c) > 0.4, 'desktop auto camera follows: ' + JSON.stringify({ dy0, dy1 }));
await dctx.close();

await browser.close();
const ue = [...new Set(errs)];
console.log(ue.length ? 'page errors:\n  ' + ue.slice(0, 12).join('\n  ') : 'no page errors');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
