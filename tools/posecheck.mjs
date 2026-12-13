#!/usr/bin/env node
// Headless test of the hero personality animations (2.16, models.js persona / heroVictory):
//   - in the game, for each hero: standing still and calm starts the hero's long idle (the wait shortened with the
//     AOD.PERSONA.wait test hook), moving stops it at once, a guardian falling nearby (creditKill) starts the victory
//     pose through the emote path (FAIR.emote 'victory', sent to the others like any emote), it ends after 2 s and
//     moving cancels it; low health gives the hunched stance; no page errors.
//   - a showcase render of each hero (own renderer, front three-quarter view, fixed clock): three frames of the long
//     idle and two of the victory pose, saved as pose-<hero>.png in SHOTS (default: the scratch folder below).
// Needs a local server with a throw-away data folder (it overwrites the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8175 -t .   then   AOD_URL=http://127.0.0.1:8175/ AOD_DATA=/tmp/aod-test node tools/posecheck.mjs [leo kael ...]
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8175/';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/843726532231/scratchpad';
const ALL = ['leo', 'kael', 'rokh', 'ignis', 'luna', 'nerissa', 'zia', 'yuki'];
const ONLY_SHOW = !!process.env.SHOW_ONLY; // SHOW_ONLY=1: just the showcase pictures
const WHO = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { execFileSync } = await import('node:child_process');
const forget = () => { if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]); };

for (const hero of WHO) {
  console.log(`--- ${hero}`); forget();
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(URL);
  await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
  if (!ONLY_SHOW) await ev(async (hero) => {
    localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
    let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
    const WM = await import('./js/world.js'); const st = AOD.R.newState(hero);
    const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero, name: 'gamemaster', level: 30, sp: 0, skills: [5, 5, 5, 5], x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
    localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
  }, hero);
  if (!ONLY_SHOW) await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
  const calm = () => ev(() => {
    while (AOD.modal) AOD.closeModal();
    for (const m of AOD.mobs.slice()) window.AODB.removeMob(m);
    if (!window.__pcKeep) window.__pcKeep = setInterval(() => { for (const m of AOD.mobs.slice()) window.AODB.removeMob(m); AOD.P.calmT = 30; }, 100); // the 2.15 wild spawns would interrupt
    const P = AOD.P; P.hp = P.maxHp; P.calmT = 30; P.atkT = 0; P.castT = 0; AOD.PERSONA.wait = 0.12; // first idle after about a second
  });
  const st = () => ev(() => { const z = AOD.P.model.userData.pz || {}; const e = AOD.FAIR.emote; return { t: z.t ?? -1, n: z.n || 0, dirty: z.dirty || 0, still: z.still || 0, em: e ? e.id : '', moving: AOD.P.moving, ry: AOD.P.model.userData.parts.rig.rotation.y, tx: AOD.P.model.userData.parts.torso.rotation.x }; });
  if (!ONLY_SHOW) await inGame();
  async function inGame() {
  await calm(); await sleep(2500); await calm();
  await page.keyboard.down('KeyW'); await sleep(150); await page.keyboard.up('KeyW'); // start the stillness count afresh

  // the long idle starts after standing still
  let s0 = await st(), tries = 0;
  while (s0.t < 0 && tries++ < 40) { await sleep(150); s0 = await st(); }
  ok(s0.t >= 0, `${hero}: the long idle starts after standing still (n=${s0.n}, at ${s0.t.toFixed(2)} s)`);
  await sleep(250);
  const mid = await st(); ok(mid.t > s0.t && mid.dirty === 1, `${hero}: still playing a moment later (t=${s0.t.toFixed(2)} -> ${mid.t.toFixed(2)})`);
  await page.screenshot({ path: `${SHOTS}/pose-game-${hero}.png` });
  // moving stops it at once
  await page.keyboard.down('KeyW'); await sleep(250);
  const mv = await st(); await page.keyboard.up('KeyW');
  ok(mv.moving && mv.t < 0, `${hero}: moving stops it (moving=${mv.moving}, t=${mv.t})`);
  // and it comes back now and then: wait for the end of a full idle and the next one
  await calm(); await sleep(300);
  let n0 = (await st()).n, s1; tries = 0;
  do { await sleep(200); s1 = await st(); } while (s1.n < n0 + 2 && tries++ < 250);
  ok(s1.n >= n0 + 2, `${hero}: it ends and plays again later (played ${s1.n - n0} more)`);

  // victory: a guardian beaten next to me (the same call the killer and the 'kill' network event make)
  await page.keyboard.down('KeyW'); await sleep(100); await page.keyboard.up('KeyW'); await sleep(300); await calm();
  await ev(() => { const P = AOD.P; AOD.creditKill({ t: 'kill', id: 'pc', z: 1, k: 10, x: P.pos.x + 3, y: P.pos.y, zz: P.pos.z + 3, xp: 0, c: 0 }, false); });
  const vT0 = await ev(() => AOD.time); await sleep(50);
  const v = await st(); ok(v.em === 'victory', `${hero}: a guardian falling nearby starts the victory pose (emote=${v.em})`);
  const ns = await ev(() => { const o = AOD.FAIR.netState(); return o.em ? o.em[0] : ''; }); ok(ns === 'victory', `${hero}: the victory pose is in my network state like an emote (em=${ns})`);
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}/pose-game-${hero}-win.png` });
  const v2 = await st(); ok(v2.em === 'victory' && v2.t < 0, `${hero}: no long idle during the victory pose (t=${v2.t})`);
  let v3 = await st(); tries = 0; while (v3.em && tries++ < 80) { await sleep(100); v3 = await st(); }
  const vLen = (await ev(() => AOD.time)) - vT0;
  ok(v3.em === '' && vLen > 1.8 && vLen < 2.6, `${hero}: the victory pose ends after 2 s of game time (${vLen.toFixed(2)} s)`);
  // far away: no pose; moving cancels it
  await ev(() => { const P = AOD.P; AOD.creditKill({ t: 'kill', id: 'pc2', z: 1, k: 11, x: P.pos.x + 48, y: P.pos.y, zz: P.pos.z, xp: 0, c: 0 }, false); });
  ok((await st()).em === '', `${hero}: no victory pose for a guardian 48 blocks away`);
  await ev(() => AOD.FAIR.victory()); await page.keyboard.down('KeyW'); await sleep(200);
  const v4 = await st(); await page.keyboard.up('KeyW');
  ok(v4.em === '', `${hero}: moving cancels the victory pose`);
  // low health: hunched (torso leans further forward than at full health)
  await sleep(300); await calm(); await ev(() => { AOD.PERSONA.wait = 100; });
  await page.keyboard.down('KeyW'); await sleep(150); await page.keyboard.up('KeyW'); await sleep(600);
  const full = (await st()).tx; await ev(() => { AOD.P.hp = AOD.P.maxHp * 0.2; AOD.P.calmT = 30; }); await sleep(300);
  const lowS = await st(); ok(lowS.tx > full + 0.12 && lowS.t < 0, `${hero}: low health hunches the hero (torso ${full.toFixed(2)} -> ${lowS.tx.toFixed(2)}), no idle`);
  await ev(() => { AOD.P.hp = AOD.P.maxHp; });
  }

  // the showcase render (own renderer and scene, fixed clock): idle at 0.9 / 1.6 / 2.4 s, victory at 0.5 / 1.2 s
  const shot = await ev(async (hero) => {
    const THREE = await import('three'), MD = await import('./js/models.js');
    const W = 220, H = 280, N = 5, cv = document.createElement('canvas'); cv.width = W * N; cv.height = H; cv.id = 'poseShow';
    cv.style.cssText = `position:fixed;left:0;top:0;width:${W * N}px;height:${H}px;z-index:99999;background:#27305a`; document.body.append(cv);
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W * N, H, false); r.autoClear = false;
    const sc = new THREE.Scene(); sc.add(new THREE.AmbientLight(0xffffff, 1.5)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 4, 5); sc.add(d);
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 24), new THREE.MeshLambertMaterial({ color: 0x3a4a7a })); ground.position.y = -0.03; sc.add(ground);
    const cam = new THREE.PerspectiveCamera(36, W / H, 0.1, 40); cam.position.set(1.9, 2.0, 5.9); cam.lookAt(0, 1.3, 0);
    const g = MD.heroModel(hero, { wTier: 4 }); g.rotation.y = 0.3; sc.add(g);
    r.setClearColor(0x27305a, 1); r.setScissorTest(false); r.clear();
    MD.PERSONA.wait = 0.1; let T = 1000; const dt = 1 / 30, step = (busy) => { T += dt; MD.animateHumanoid(g, 0, false, 0, false, { time: T, busy }); };
    const panel = (i) => { r.setViewport(i * W, 0, W, H); r.setScissor(i * W, 0, W, H); r.setScissorTest(true); r.clear(); r.render(sc, cam); r.setScissorTest(false); };
    let guard = 0; step(false); while (g.userData.pz.t < 0 && guard++ < 2000) step(false);
    const idleAt = (s) => { while (g.userData.pz.t >= 0 && g.userData.pz.t < s) step(false); };
    idleAt(0.9); panel(0); idleAt(1.6); panel(1); idleAt(2.4); panel(2);
    let vt = 0; const vic = (s) => { while (vt < s) { step(true); vt += dt; MD.heroVictory(g, vt); } };
    vic(0.5); panel(3); vic(1.2); panel(4);
    return cv.toDataURL('image/png');
  }, hero);
  (await import('node:fs')).writeFileSync(`${SHOTS}/pose-${hero}.png`, Buffer.from(shot.split(',')[1], 'base64'));
  ok(!errs.length, `${hero}: no page errors` + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all ok');
process.exit(fails ? 1 : 0);
