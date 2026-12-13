#!/usr/bin/env node
// Headless test of the companion's look: no name tag over its head, the Companion page shows it in 3D, it flies beside a
// flying hero with small aura wings (hidden on the ground and in water; the hero's own wings only show in the air), and under water it wears the breathing bubble.
// Needs a local server with a throw-away data folder (it overwrites the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_DATA=/tmp/aod-test node tools/petcheck.mjs [kind]
// AOD_URL overrides the address; SHOTS=dir saves pictures.
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0', SHOTS = process.env.SHOTS || '';
const HERO = process.argv[2] || 'leo';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.env.AOD_DATA) (await import('node:child_process')).execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const ev = (fn, a) => page.evaluate(fn, a), shot = (n) => SHOTS ? page.screenshot({ path: `${SHOTS}/pet-${n}.png` }) : null;
await page.goto(URL);
await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
await ev(async (hero) => {
  localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
  let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
  const WM = await import('./js/world.js'); const st = AOD.R.newState(hero);
  const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero, name: 'gamemaster', level: 30, skills: [5, 5, 5, 5], x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
  localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
}, HERO);
await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
await ev(() => { while (AOD.modal) AOD.closeModal(); AOD.adoptPet(); if (AOD.P.pet) { AOD.P.pet.lvl = 40; AOD.P.pet.out = true; AOD.G.changed('pet'); } AOD.P.hp = AOD.P.maxHp = 99999; });
await sleep(1500); await ev(() => { while (AOD.modal) AOD.closeModal(); });
const pst = () => ev(() => { const p = AOD.pet; if (!p) return null; const m = p.model, g = AOD.world.groundBelow(m.position.x, m.position.y + 1, m.position.z);
  return { kind: p.kind, y: m.position.y, up: m.position.y - g, hy: AOD.P.pos.y, wings: !!(p.wings && p.wings.L.visible), wet: !!p.wasWet, tag: m.children.some((c) => c.isSprite), hw: (() => { const w = AOD.P.model.userData.parts.gw; return w ? w.L.visible : null; })() }; });
let s = await pst();
ok(!!s, `a companion is out (${s && s.kind})`);
ok(s && !s.tag, 'no name tag over its head');
ok(s && !s.wings, 'no wings on the ground');
ok(s && s.hw === false, `the hero's own wings are folded away on the ground (${s && s.hw})`);
// the Companion page: the companion in 3D
await ev(() => AOD.UI.open('pet')); await sleep(1500);
ok(await ev(() => !!document.querySelector('.petpor canvas.pet-cv')), 'the Companion page shows the companion in 3D');
await shot('page'); await ev(() => AOD.UI.close()); await sleep(300);
// fly: up into the sky, the companion follows with wings and does not hop up and down
await ev(() => { AOD.effects.fly = 120; AOD.P.pos.y += 9; AOD.P.vel.set(0, 0, 0); }); await sleep(2500);
const ys = []; for (let i = 0; i < 8; i++) { const q = await pst(); ys.push(q.up); await sleep(250); }
s = await pst();
ok(Math.min(...ys) > 3, `it flies beside the hero (${ys.map((v) => v.toFixed(1)).join(' ')} blocks up)`);
ok(Math.max(...ys) - Math.min(...ys) < 1.5, 'it stays level, no hopping up and down');
ok(s.wings === !(await ev(() => !!AOD.pet.model.userData.fly)), `aura wings in the air${s.wings ? '' : ' (it has wings of its own)'}`);
ok(s.hw === true, `the hero's wings open in the air (${s.hw})`);
await shot('fly');

// land: wings go away
await ev(() => { AOD.effects.fly = 0; }); await sleep(4500);
s = await pst(); ok(s.up < 0.6 && !s.wings, `back on the ground, wings gone (${s.up.toFixed(1)} up)`);
ok(s.hw === false, `the hero's wings fold away again on landing (${s.hw})`);
// a jump opens them; a jump while riding does not (flying or swimming takes you off the mount anyway)
const jumpWings = (ride) => ev(async (ride) => { for (const m of AOD.mobs.slice()) window.AODB.removeMob(m); AOD.P.safeT = 3; /* wild monsters would hit the hero and knock it off the mount */ AOD.P.riding = ride; AOD.P.vel.y = 9; AOD.P.onGround = false; let seen = false;
  for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 50)); const w = AOD.P.model.userData.parts.gw; seen = seen || !!(w && w.L.visible); } AOD.P.riding = false; AOD.P.safeT = 0; return seen; }, ride);
ok(await jumpWings(false), 'a jump opens the hero\'s wings'); await sleep(1500);
ok(!(await jumpWings(true)), 'a jump while riding keeps them folded'); await sleep(1500);
// under water: the breathing bubble, no wings
const spot = await ev(() => { const S = AOD.world.sea; if (!S) return null; for (const T of S.trails) for (let t = 20; t < T.L - 20; t += 4) { const x = T.x0 + T.ux * t, z = T.z0 + T.uz * t; if (AOD.world.seaOpen(x, z)) return { x, z }; } return null; });
if (spot) {
  await ev((p) => { AOD.effects.breath = 300; AOD.teleport(p.x, 13, p.z); }, spot); await sleep(5000);
  s = await pst(); ok(s.wet && !s.wings, `under water with its hero: bubble on, no wings (companion ${s.y.toFixed(1)}, hero ${s.hy.toFixed(1)})`);
  ok(s.hw === false, `the hero's wings are hidden under water too (${s.hw})`);
  await shot('water');
} else ok(false, 'found the sea');
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
