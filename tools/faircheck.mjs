#!/usr/bin/env node
// Headless test of the Castle Fair (js/fair.js, js/fairdata.js, js/minigames/*.js, js/world/fairground.js):
// the Starwheel and carousel boarding (and that another hero sees you in the seat), each booth game awarding tickets by
// its score tier, the first-game bonus and the daily cap, buying prizes at the Prize Booth, the emote wheel, emotes and a
// high five between two heroes, and a firework seen by the other hero. Screenshots go to FAIR_SHOTS (+ sheet.png).
// Needs a local server with a throw-away data folder and the test accounts arenaA / arenaB (password secret123):
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_URL=http://127.0.0.1:8173 node tools/faircheck.mjs
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const os = await import('os'), fs = await import('fs'), path = await import('path');
const BASE = (process.env.AOD_URL || 'http://127.0.0.1:8173').replace(/\/?(\?.*)?$/, '');
const URL = BASE + '/?q=0';
const SHOTS = process.env.FAIR_SHOTS || path.join(os.tmpdir(), 'fair'); fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [], shots = [];

async function hero(name, vp, touch) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: !!touch, hasTouch: !!touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(name + ' console: ' + m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 120000 });
  const r = await page.evaluate(async (n) => { let r = await AOD.G.auth.login(n, 'secret123'); if (!r || !r.ok) r = await AOD.G.auth.register(n, 'secret123'); return r; }, name);
  if (!r || !r.ok) throw new Error('auth ' + name + ' ' + JSON.stringify(r));
  await page.evaluate((n) => {
    localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
    const st = AOD.R.newState(n === 'arenaA' ? 'leo' : 'luna'), step = AOD.quest.findIndex((q) => q.id === 'firstHunt') + 3;
    const o = { ...st, v: 2, hero: st.hero, name: n, sp: 0, x: 1000, y: 40, z: 1060, yaw: 0, blocks: {}, slot: 0, home: 'home', ways: ['village'], qv: 6, fx: {}, chests: {}, step, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
    o.level = 12; o.coins = 100; o.tickets = 0; o.fair = { day: -1, today: 0, plays: 0, games: 0, best: {}, own: {}, held: '', frame: '' };
    o.tips = { tr_skills: 1, tr_roll: 1, tr_bag: 1, tr_map: 1, tr_journal: 1, tr_hunt: 1, tr_shop: 1, tr_smith: 1 };
    localStorage.setItem('aod_save_v2:' + n, JSON.stringify(o));
  }, name);
  await page.evaluate(() => AOD.G.auth.enter());
  await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 90000 });
  await sleep(1500);
  // a clean fair state for the test (the server's copy of the hero may be from an earlier run)
  await page.evaluate(() => { const P = AOD.P; P.tickets = 0; P.fair = { day: -1, today: 0, plays: 0, games: 0, best: {}, own: {}, held: '', frame: '' }; P.bag = P.bag.map((e) => (e && AOD.D.ITEMS[e.id] && AOD.D.ITEMS[e.id].fair ? null : e)); if (P.equip.helmet && AOD.D.ITEMS[P.equip.helmet.id].fair) P.equip.helmet = null; AOD.G.changed('bag'); });
  for (let i = 0; i < 8 && (await page.evaluate(() => AOD.modal)) === 'dialog'; i++) { await page.evaluate(() => AOD.closeModal()); await sleep(200); }
  return page;
}
const shot = async (page, name) => { const f = path.join(SHOTS, name + '.png'); await page.screenshot({ path: f }); shots.push([name, f]); };
const ev = (page, fn, a) => page.evaluate(fn, a);
// run frames until a condition holds in the page
const until = (page, fn, a, t = 20000) => page.waitForFunction(fn, a, { timeout: t, polling: 100 });

const A = await hero('arenaA', { width: 844, height: 390 }, true);   // phone
const B = await hero('arenaB', { width: 1280, height: 720 }, false); // desktop
const F0 = await ev(A, () => { const F = AOD.world.fair; return F && { x: F.x, y: F.y, z: F.z, booths: Object.keys(F.booths), benches: F.benches.length, signs: F.signs.length, keeper: !!AOD.world.npcSpots.fairkeeper }; });
ok(!!F0 && F0.booths.length === 6 && F0.benches === 4 && F0.keeper, 'the fairground is in the world, north of the keep: ' + JSON.stringify(F0));
const stats = await ev(A, () => AOD.FAIR.stats());
ok(stats.tris.wheel < 2000 && stats.drawCalls <= 5, 'Starwheel under 2000 triangles, the whole fair in <= 5 draw calls: ' + JSON.stringify(stats));

// ---------------------------------------------------------------- rides
// both heroes walk up to the wheel's gate
await ev(A, () => { const g = AOD.world.fair.wheel.gate; AOD.teleport(g.x + 0.5, AOD.world.fair.y + 0.2, g.z + 2.2); AOD.P.yaw = 0; });
await ev(B, () => { const g = AOD.world.fair.wheel.gate; AOD.teleport(g.x + 1.5, AOD.world.fair.y + 0.2, g.z + 4); AOD.P.yaw = 0; AOD.P.pitch = 0.55; });
await sleep(2500);
const ia = await ev(A, () => { const P = AOD.P, out = []; AOD.FAIR.interact((x, y, z, r, label) => { if (Math.hypot(P.pos.x - x, P.pos.z - z) < r) out.push(label); }); return out; });
ok(ia.some((l) => /Starwheel/.test(l)), 'at the gate: ' + JSON.stringify(ia));
await ev(A, () => AOD.FAIR.board('w'));
let rA = await ev(A, () => ({ ride: AOD.FAIR.ride, pos: [AOD.P.pos.x, AOD.P.pos.y, AOD.P.pos.z], net: AOD.FAIR.netState() }));
ok(rA.ride && rA.ride.k === 'w' && Array.isArray(rA.net.ride), 'A boards the Starwheel: ' + JSON.stringify(rA));
await sleep(2500);
const seen = await ev(B, () => { for (const o of AOD.others.values()) if (o.name === 'arenaA') return { ride: o.fRide, y: o.model && o.model.position.y }; return null; });
ok(seen && seen.ride && seen.ride.k === 'w' && seen.ride.i === rA.ride.i, 'B sees A sitting in the same gondola: ' + JSON.stringify(seen));
await shot(B, 'wheel_ground');
// the view from the top: sit in the gondola that is at the top right now
await ev(A, () => { const F = AOD.FAIR, th = F.wheelAngle(); let best = 0, bd = 9; for (let i = 0; i < 10; i++) { let a = ((th + i / 10 * Math.PI * 2 - Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); if (a > Math.PI) a = Math.PI * 2 - a; if (a < bd) { bd = a; best = i; } } F.ride = { k: 'w', i: best, s: 0 }; AOD.P.yaw = Math.PI * 0.85; AOD.P.pitch = -0.25; });
await sleep(1500);
const top = await ev(A, () => AOD.P.pos.y - AOD.world.fair.y);
ok(top > 20, 'at the top of the wheel the hero is ' + top.toFixed(1) + ' blocks up');
await shot(A, 'wheel_top');
await ev(A, () => AOD.FAIR.stepOff());
rA = await ev(A, () => ({ ride: AOD.FAIR.ride, dy: AOD.P.pos.y - AOD.world.fair.y }));
ok(!rA.ride && Math.abs(rA.dy) < 1, 'step off: back on the ground at the gate ' + JSON.stringify(rA));
// carousel (and the waltz)
await ev(A, () => { const C = AOD.FAIR.F.carC; AOD.teleport(C.x + 6, AOD.world.fair.y + 0.2, C.z + 1); });
await sleep(800);
await ev(A, () => AOD.FAIR.board('c'));
await sleep(600);
rA = await ev(A, () => ({ ride: AOD.FAIR.ride, music: AOD.FAIR.music() }));
ok(rA.ride && rA.ride.k === 'c' && rA.music === 'fair', 'A rides the carousel and hears the waltz: ' + JSON.stringify(rA));
await ev(B, () => { const C = AOD.FAIR.F.carC; AOD.teleport(C.x + 9, AOD.world.fair.y + 0.2, C.z + 7); AOD.P.yaw = Math.atan2(9, 7) - 0.1; AOD.P.pitch = 0.2; });
await sleep(2500);
await shot(B, 'carousel');
await ev(A, () => AOD.FAIR.stepOff());

// ---------------------------------------------------------------- booth games (on the phone)
const play = async (id, drive, label, quiet) => {
  await ev(A, (id) => { AOD.closeModal(); AOD.FAIR.startGame(id); }, id);
  await sleep(700);
  if (!quiet) await shot(A, 'game_' + id);
  const r = await A.evaluate(drive);
  await until(A, () => AOD.FAIR.cur && AOD.FAIR.cur.over, null, 60000);
  const res = await ev(A, () => ({ ...AOD.FAIR.cur.res, tickets: AOD.P.tickets, today: AOD.P.fair.today }));
  if (label) await shot(A, 'result_' + id);
  await ev(A, () => AOD.FAIR.endGame(true));
  return res;
};
// Hoop Toss: five ringers -> 10 points -> tier 3 (+2 first game of the day)
let res = await play('hoop', async () => { const g = AOD.FAIR.cur.g; for (let k = 0; k < 5; k++) { while (!g.ready) await new Promise((r) => setTimeout(r, 50)); g.aim(0); AOD.FAIR.gameDown(); } return 1; }, true);
ok(res.score === 10 && res.tier === 3 && res.first === 2 && res.got === 5, 'Hoop Toss: 10 points = 3 tickets + 2 first game of the day: ' + JSON.stringify(res));
// Star Gallery: pop 3 balloons, then time runs out -> tier 1
res = await play('gallery', async () => { const g = AOD.FAIR.cur.g; for (let k = 0; k < 3; k++) { g.popAny(); await new Promise((r) => setTimeout(r, 60)); } g.finish(); return 1; });
ok(res.tier === 1 && res.first === 0 && res.got === 1, 'Star Gallery: a few balloons = 1 ticket: ' + JSON.stringify(res));
// Fair Fishing Pond: 4 ducks -> tier 2
res = await play('pond', async () => {
  const g = AOD.FAIR.cur.g, w = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let n = 0; n < 40 && g.score < 4; n++) { g.aim(); AOD.FAIR.gameDown(); await w(80); }
  g.finish(); return g.score;
});
ok(res.score === 4 && res.tier === 2 && res.got === 2, 'Fishing Pond: 4 ducks = 2 tickets: ' + JSON.stringify(res));
// Slime Derby: cheer on every beat -> 1st place (score 4) -> tier 3
res = await play('derby', async () => { const g = AOD.FAIR.cur.g; for (let k = 0; k < 30; k++) { g.beat(); await new Promise((r) => setTimeout(r, 30)); } return 1; }, true);
ok(res.score === 4 && res.tier === 3 && res.got === 3, 'Slime Derby: 1st place = 3 tickets: ' + JSON.stringify(res));
// Bell Striker: three swings of 70 -> 210 -> tier 2
res = await play('bell', async () => {
  const g = AOD.FAIR.cur.g, w = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let k = 0; k < 3; k++) { while (!g.ready) await w(50); AOD.FAIR.gameDown(); await w(60); g.setPower(70); AOD.FAIR.gameUp(); }
  return g.score;
});
ok(res.score === 210 && res.tier === 2 && res.got === 2, 'Bell Striker: 210 power = 2 tickets: ' + JSON.stringify(res));
let t = await ev(A, () => [AOD.P.tickets, AOD.P.fair.today, AOD.P.fair.plays]);
ok(t[0] === 13 && t[1] === 13 && t[2] === 5, 'after five games: 13 tickets, 13 won today, 5 plays: ' + JSON.stringify(t));
// the daily cap: keep playing Hoop Toss for 3 tickets a game
let last = null;
for (let k = 0; k < 7; k++) last = await play('hoop', async () => { const g = AOD.FAIR.cur.g; for (let j = 0; j < 5; j++) { while (!g.ready) await new Promise((r) => setTimeout(r, 50)); g.aim(0); AOD.FAIR.gameDown(); } return 1; }, false, true);
t = await ev(A, () => [AOD.P.tickets, AOD.P.fair.today]);
ok(t[0] === 30 && t[1] === 30 && last.got === 0 && last.capped, `daily cap: ${t[0]} tickets, ${t[1]} won today, the last game gave ${last.got} (capped ${last.capped})`);
const rules = await ev(A, async () => {
  const FD = await import('./js/fairdata.js'), P = { tickets: 0, fair: null };
  const a = FD.award(P, 'bell', 300, { party: true, now: Date.UTC(2026, 11, 12, 12) }), b = FD.award(P, 'bell', 0, { party: true, now: Date.UTC(2026, 11, 12, 13) });
  const c = FD.award(P, 'bell', 0, { now: Date.UTC(2026, 11, 14, 12) }); // a new day starts a new count and a new first game
  return { a: a.got, b: b.got, c: c.got, today: P.fair.today };
});
ok(rules.a === 6 && rules.b === 2 && rules.c === 3, 'rules: tier 3 + first game + party = 6, then 1 + party = 2; a new day gives the first-game bonus again: ' + JSON.stringify(rules));

// ---------------------------------------------------------------- the Prize Booth
await ev(A, () => { const k = AOD.world.npcSpots.fairkeeper; AOD.teleport(k[0], k[1] + 0.2, k[2] - 2.5); AOD.P.yaw = Math.PI; });
await sleep(600);
await ev(A, () => AOD.talkTo ? AOD.talkTo('fairkeeper') : null);
await sleep(400);
for (let i = 0; i < 6 && (await ev(A, () => AOD.modal)) === 'dialog'; i++) { await A.locator('#dialog').tap(); await sleep(250); }
let panel = await ev(A, () => ({ modal: AOD.modal, cards: document.querySelectorAll('.pn-fair .fp-card').length }));
ok(panel.modal === 'ui' && panel.cards === 17, 'the Fair Keeper opens the Prize Booth with every prize on show: ' + JSON.stringify(panel));
await ev(A, () => { const c = document.querySelector('.pn-fair .fp-card'), l = document.querySelector('.pn-fair .fp-list'); if (c && l) l.scrollTop = c.offsetTop - l.offsetTop - 30; });
await sleep(200);
await shot(A, 'prize_booth');
const buys = await ev(A, () => ['balloon_red', 'hat_party', 'fair_firework', 'frame_star', 'plush_slime'].map((id) => { const r = AOD.FAIR.buy(id); return [id, r.ok, AOD.P.tickets]; }));
const own = await ev(A, () => ({ own: AOD.P.fair.own, held: AOD.P.fair.held, hat: AOD.P.bag.some((e) => e && e.id === 'hat_party'), fw: AOD.P.bag.filter((e) => e && e.id === 'fair_firework').reduce((n, e) => n + e.n, 0) }));
ok(buys.map((b) => b[1]).join() === 'true,true,true,true,false' && buys[3][2] === 0 && own.own.balloon_red && own.own.frame_star && own.held === 'balloon_red' && own.hat && own.fw === 2,
  'prizes: balloon 5, hat 16, fireworks 3, frame 6 = 30 tickets; the plushie needs more: ' + JSON.stringify({ buys, own }));
const again = await ev(A, () => AOD.FAIR.buy('balloon_red'));
ok(!again.ok, 'a balloon you have cannot be bought twice: ' + again.msg);
await ev(A, () => AOD.closeModal());
// wear the hat (gear look on the hero)
const worn = await ev(A, () => { const i = AOD.P.bag.findIndex((e) => e && e.id === 'hat_party'); const r = AOD.R.equip(AOD.P, i); AOD.G.changed('equip'); return !!(AOD.P.equip.helmet && AOD.P.equip.helmet.id === 'hat_party') || r; });
ok(!!worn, 'the Party Cone Hat can be worn as a helmet');

// ---------------------------------------------------------------- emotes between two heroes
await ev(A, () => { const F = AOD.world.fair; AOD.teleport(F.x - 1, F.y + 0.2, F.z + 4); AOD.P.yaw = -Math.PI / 2; });
await ev(B, () => { const F = AOD.world.fair; AOD.teleport(F.x + 0.4, F.y + 0.2, F.z + 4); AOD.P.yaw = Math.PI / 2; });
await sleep(3000);
await ev(A, () => AOD.FAIR.doEmote('wave'));
await sleep(2200);
let emB = await ev(B, () => { for (const o of AOD.others.values()) if (o.name === 'arenaA') return { em: o.fEm && o.fEm.id, held: o.fHeld }; return null; });
ok(emB && emB.em === 'wave' && emB.held === 'balloon_red', 'B sees A wave (and carry the red balloon): ' + JSON.stringify(emB));
await ev(B, () => { AOD.P.pitch = 0.1; AOD.P.yaw = Math.PI / 2 + 0.5; });
await sleep(300);
await shot(B, 'emote_wave');
// the emote wheel on the phone
await ev(A, () => AOD.FAIR.openWheel());
await sleep(400);
const wheel = await ev(A, () => ({ n: document.querySelectorAll('#emoteWheel .ew-b').length, modal: AOD.modal, btn: !document.getElementById('emoteBtn').hidden }));
ok(wheel.n === 6 && wheel.modal === 'emote', 'the emote wheel shows the six everyday emotes: ' + JSON.stringify(wheel));
await shot(A, 'emote_wheel');
await A.locator('#emoteWheel .ew-b[data-em="cheer"]').tap();
await sleep(1800);
emB = await ev(B, () => { for (const o of AOD.others.values()) if (o.name === 'arenaA') return o.fEm && o.fEm.id; return null; });
ok(emB === 'cheer', 'tapping Cheer on the wheel: B sees A cheer (' + emB + ')');
// high five: face each other within 2 blocks and both pick it
await ev(A, () => { const F = AOD.world.fair; AOD.teleport(F.x - 1, F.y + 0.2, F.z + 4); AOD.P.yaw = -Math.PI / 2; AOD.FAIR.emote = null; });
await ev(B, () => { const F = AOD.world.fair; AOD.teleport(F.x + 0.4, F.y + 0.2, F.z + 4); AOD.P.yaw = Math.PI / 2; });
await sleep(2500);
await ev(A, () => AOD.FAIR.doEmote('hi5')); await ev(B, () => AOD.FAIR.doEmote('hi5'));
await sleep(3000);
const h5 = [await ev(A, () => AOD.FAIR.hi5Count || 0), await ev(B, () => AOD.FAIR.hi5Count || 0)];
ok(h5[0] === 1 && h5[1] === 1, 'high five lands for both heroes: ' + JSON.stringify(h5));
await shot(B, 'hi5');
// sit snaps to a bench
await ev(A, () => { const b = AOD.world.fair.benches[0]; AOD.teleport(b.x + 0.5 - Math.sin(b.yaw) * 1.5, b.y + 0.2, b.z + 0.5 - Math.cos(b.yaw) * 1.5); AOD.FAIR.emote = null; });
await sleep(500);
await ev(A, () => AOD.FAIR.doEmote('sit'));
const sat = await ev(A, () => AOD.FAIR.ride);
ok(sat && sat.k === 'b' && sat.i === 0, 'Sit near a bench sits on the bench: ' + JSON.stringify(sat));
await ev(A, () => AOD.FAIR.stepOff());
// a firework: B sees it
const fw0 = await ev(B, () => AOD.FAIR.fwSeen || 0);
await ev(A, () => { const i = AOD.P.bag.findIndex((e) => e && e.id === 'fair_firework'); return AOD.useItemId ? AOD.useItemId('fair_firework') : null; });
await sleep(2500);
const fw = [await ev(A, () => AOD.P.bag.filter((e) => e && e.id === 'fair_firework').reduce((n, e) => n + e.n, 0)), await ev(B, () => AOD.FAIR.fwSeen || 0)];
ok(fw[0] === 1 && fw[1] === fw0 + 1, 'a firework from the Bag: one used, the other hero sees it: ' + JSON.stringify(fw));

// the sheet
const html = `<html><body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:6px;font:12px sans-serif;color:#fff">${shots.map(([n, f]) => `<div><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}" style="width:100%"><div>${n}</div></div>`).join('')}</body></html>`;
const sp = await browser.newPage({ viewport: { width: 1500, height: 900 } }); await sp.setContent(html); await sleep(800);
await sp.screenshot({ path: path.join(SHOTS, 'sheet.png'), fullPage: true });
console.log(`screenshots in ${SHOTS}`);
console.log('errs', JSON.stringify(errs.slice(0, 10)));
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all good');
process.exit(fails || errs.length ? 1 : 0);
