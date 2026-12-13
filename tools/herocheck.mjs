#!/usr/bin/env node
// Headless test of the hero traits, skills and new ultimates of Kael, Rokh, Ignis, Luna, Nerissa, Zia and Yuki (Leo: leocheck.mjs).
// For each hero: the trait does its job, all four skills hurt a line of monsters without errors, and the new ultimate's
// damage is compared with the ultimate it replaced (printed as "new / old"; not a pass/fail).
// Needs a local server with a throw-away data folder (it overwrites the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_DATA=/tmp/aod-test node tools/herocheck.mjs [kael rokh ...]
// (AOD_DATA here lets the test forget the game master's last hero between heroes, so each hero starts fresh.)
// AOD_URL overrides the address; SHOTS=dir saves a picture of each ultimate.
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0';
const SHOTS = process.env.SHOTS || '';
const WHO = process.argv.slice(2).length ? process.argv.slice(2) : ['kael', 'rokh', 'ignis', 'luna', 'nerissa', 'zia', 'yuki'];
const R5 = (a, b, dp = 2) => [0, 1, 2, 3, 4].map((i) => +(a + (b - a) * i / 4).toFixed(dp));
const OLD_ULT = { // the ultimates these heroes had before their traits (rank 5 is used)
  kael: [{ kind: 'nova', r: R5(7, 10), dmg: R5(3, 5), knock: 2 }, { kind: 'buff', dur: R5(8, 12), guard: R5(0.7, 0.9), atk: R5(0.2, 0.4), party: 14 }],
  rokh: [{ kind: 'meteor', n: R5(16, 30, 0), r: R5(2, 2.6), dmg: R5(1.4, 1.9), area: 8 }],
  ignis: [{ kind: 'meteor', n: [1, 2, 3, 4, 5], r: R5(5, 6.5), dmg: R5(6, 9), area: 4 }],
  luna: [{ kind: 'meteor', n: R5(8, 16, 0), r: R5(3, 4), dmg: R5(2.6, 4.4), area: 8 }],
  nerissa: [{ kind: 'meteor', n: R5(7, 13, 0), r: R5(3.5, 4.5), dmg: R5(2.8, 4.6), area: 9, self: true }, { kind: 'heal', pct: R5(0.4, 0.7), r: 14 }],
  zia: [{ kind: 'volley', n: [16, 20, 24, 28, 36], spread: 'ring', speed: 26, dmg: R5(1.8, 3), style: 'shard', pierce: true }, { kind: 'beam', len: 36, w: R5(1.6, 2.6), dmg: R5(6, 10) }],
  yuki: [{ kind: 'spin', dur: R5(3, 4.5), r: R5(4.5, 6), dmg: R5(1.3, 2.2) }, { kind: 'buff', dur: 4, guard: 0.6 }],
};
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
  await ev(async (hero) => {
    localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
    let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
    const WM = await import('./js/world.js'); const st = AOD.R.newState(hero);
    const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero, name: 'gamemaster', level: 30, sp: 0, skills: [5, 5, 5, 5], x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
    localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
  }, hero);
  await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
  await ev(() => { while (AOD.modal) AOD.closeModal(); });

  const setup = (n = 4) => ev(async (n) => {
    const P = AOD.P, W = AOD.world, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    while (AOD.modal) AOD.closeModal();
    for (const m of AOD.mobs.slice()) window.AODB.removeMob(m);
    P.hp = P.maxHp = 99999; P.yaw = 0; P.pitch = 0; P.cds = [0, 0, 0, 0]; P.atkCd = 0; P.safeT = 0; P.buffs.length = 0;
    P.barrier = 0; Object.assign(AOD.trait(), { stone: 0, heat: 0, hotEnd: 0, odEnd: 0, tide: '', guardEnd: 0, veilEnd: 0 }); AOD.trait().crystals.length = 0;
    const home = window.HC_HOME || (window.HC_HOME = { x: P.pos.x, z: P.pos.z }); // every round starts on the same spot
    P.pos.x = home.x; P.pos.z = home.z; P.vel.set(0, 0, 0);
    const gy = (x, z) => W.groundBelow(x, P.pos.y + 6, z);
    P.pos.y = gy(P.pos.x, P.pos.z) + 0.05;
    for (let i = 0; i < n; i++) {
      const x = P.pos.x + (i % 2 ? 0.6 : -0.6), z = P.pos.z - 2.2 - i * 2.2, m = AOD.makeMob(1, 0, x, gy(x, z) + 0.05, z, true, 'hc' + i + Math.random(), null);
      m.hp = m.maxHp = 1e6; m.still = true; m.aggro = false; m.elem = 'none';
    }
    await wait(300);
  }, n);
  const lost = () => ev(() => AOD.mobs.reduce((s, m) => s + (m.maxHp - m.hp), 0));
  const swing = (k, gap = 700) => ev(async ([k, gap]) => { for (let i = 0; i < k; i++) { AOD.P.atkCd = 0; AOD.doAttack(); await new Promise((r) => setTimeout(r, gap)); } }, [k, gap]);
  const cast = (i, ms) => ev(async ([i, ms]) => { AOD.P.cds[i] = 0; AOD.useSkill(i); await new Promise((r) => setTimeout(r, ms)); }, [i, ms]);
  const tr = () => ev(() => { const t = AOD.trait(), now = AOD.gameTime(); return { stone: t.stone, heat: t.heat, hot: t.hotEnd > now, tide: t.tide, crystals: t.crystals.length, guard: t.guardEnd > now, veil: t.veilEnd > now, hero: t.hero }; });
  const pos = () => ev(() => [AOD.P.pos.x, AOD.P.pos.z]);

  // the trait
  await setup();
  if (hero === 'kael') {
    await ev(() => AOD.hurtPlayer(50)); await swing(2);
    const a = await tr(); ok(a.stone >= 20, `Stone Charge fills from blows taken and landed (${a.stone}%)`);
    const b0 = await lost(); await cast(0, 800); const b = await tr();
    ok(b.stone === 0 && (await lost()) > b0, 'Shield Bash spends the Stone Charge');
    await setup(); await cast(1, 300); ok((await tr()).guard, 'Mountain Guard is up');
    const g0 = await lost(); await ev(() => AOD.hurtPlayer(40)); await sleep(300);
    ok((await lost()) > g0, 'a blow taken under Mountain Guard answers with a quake');
    ok((await tr()).stone >= 20, `Mountain Guard doubles the Stone gained (${(await tr()).stone}%)`);
    await setup(); await cast(2, 1400); ok((await tr()).stone >= 16, `each Shield Throw hit adds Stone (${(await tr()).stone}%)`);
  } else if (hero === 'rokh') {
    await swing(4, 600);
    let hasMark = false; // arrows can still be in the air: wait for them, up to 2 s
    for (let i = 0; i < 10 && !(hasMark = await ev(() => AOD.mobs.some((m) => m.rkMark > AOD.gameTime()))); i++) await sleep(200);
    ok(hasMark, "three arrows mark a monster (Hunter's Mark)");
    if (!hasMark) console.log('DBG', await ev(() => JSON.stringify({ rk: AOD.mobs.map((m) => [m.rkN, m.hp < m.maxHp, +(m.pos.z - AOD.P.pos.z).toFixed(1), +(m.pos.y - AOD.P.pos.y).toFixed(1)]), yaw: AOD.P.yaw, hero: AOD.P.hero, les: AOD.coachEng && AOD.coachEng.cur && AOD.coachEng.cur.id, step: AOD.P.step })));
    const marked = () => ev(() => AOD.mobs.filter((m) => m.rkMark > AOD.gameTime()).length);
    await setup(); await ev(() => { for (const m of AOD.mobs) m.rkMark = AOD.gameTime() + 30; }); const m0 = await marked(); await cast(0, 900); const m1 = await marked();
    ok(m1 < m0, `Sunpiercer cashes in the marks it pierces (${m0} -> ${m1} marked)`);
    await setup(); await cast(1, 1200);
    ok(await ev(() => AOD.mobs.some((m) => m.rkMark > AOD.gameTime())), 'Fire Trap bursts and marks what it hits');
    await setup(); const p0 = await pos(); await cast(2, 900); const p1 = await pos();
    ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 3, 'Vaulting Shot leaps back');
  } else if (hero === 'ignis') {
    await swing(2, 1100); ok((await tr()).heat > 0, `bombs build Heat (${Math.round((await tr()).heat)}%)`);
    await ev(() => { AOD.trait().heat = 99; }); await swing(1, 1200);
    let hot = false; // the bomb can still be in the air: wait for it, up to 2 s
    for (let i = 0; i < 10 && !(hot = (await tr()).hot); i++) await sleep(200);
    ok(hot, 'full Heat Overheats');
    if (!hot) console.log('DBG', JSON.stringify(await tr()), await lost());
    await setup(); await ev(() => { AOD.trait().heat = 80; }); await cast(0, 500);
    ok((await tr()).heat < 50, `Flame Vent pours out the stored Heat (80% -> ${Math.round((await tr()).heat)}%)`);
    await setup(); const p0 = await pos(); await cast(2, 1200); const p1 = await pos();
    ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 3, 'Rocket Jump flies forward');
  } else if (hero === 'luna') {
    await ev(() => { AOD.P.hp = 50000; }); await swing(6, 500);
    const hp = await ev(() => AOD.P.hp); ok(hp > 50000, `every 4th bolt heals (hp 50000 -> ${Math.round(hp)})`);
    await setup(); await cast(1, 400); ok(await ev(() => AOD.P.barrier > 0), 'Halo Shield gives a damage shield');
  } else if (hero === 'nerissa') {
    await cast(0, 500); ok((await tr()).tide === 'flow', 'a heal sets the tide to Flow');
    await cast(1, 800); ok((await tr()).tide === 'ebb', 'an attack skill sets it to Ebb');
    await setup(); await cast(2, 300); ok(await ev(() => AOD.mobs.some((m) => m.bubT > AOD.gameTime())), 'Bubble Prison traps a monster');
  } else if (hero === 'zia') {
    await swing(4, 600); const n = (await tr()).crystals; ok(n >= 1, `shards leave crystals (${n})`);
    await cast(0, 900); ok((await tr()).crystals === 0, 'Prism Ray bounces off (and uses up) the crystals');
    await setup(); await cast(1, 900); ok((await tr()).crystals === 3, `Crystal Seeds plants 3 crystals (${(await tr()).crystals})`);
    const p0 = await pos(); await cast(2, 500); const p1 = await pos();
    ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 3 && (await tr()).crystals === 4, 'Prism Step jumps to a crystal and leaves one behind');
  } else if (hero === 'yuki') {
    await swing(3, 450); const f = await ev(() => Math.max(...AOD.mobs.map((m) => m.frost || 0)));
    ok(f >= 3, `daggers stack Frost Marks (${f})`);
    const fr = () => ev(() => AOD.mobs.map((m) => (m.frostT > AOD.gameTime() ? m.frost : 0) || 0).join(','));
    const f0 = await fr(); await cast(0, 700); const f1 = await fr();
    ok(!f1.includes('3'), `a skill Shatters the marked monster (marks ${f0} -> ${f1})`);
    await setup(); await cast(2, 300); ok((await tr()).veil, 'Snow Veil is up');
    await swing(1, 600); ok(!(await tr()).veil, 'the next hit uses up the Veil (Shatter)');
  }

  // every skill hurts (or for support skills: at least runs)
  for (const i of [0, 1, 2]) {
    await setup(); const b = await lost(); await cast(i, 1600);
    if (hero === 'nerissa' && i === 2) await page.waitForFunction(() => !AOD.mobs.some((m) => m.bubT > 0), null, { timeout: 20000 }).then(() => sleep(300), () => {}); // the bubble bursts after 4 s of game time
    const info = await ev((i) => AOD.R.skillInfo(AOD.P.hero, i, 5), i), hurts = info.e.some((e) => e.dmg);
    ok(!hurts || (await lost()) > b, `${info.name} ${hurts ? 'hits' : 'runs'}`);
  }
  // ultimate: new vs old
  const ultMs = 6500, res = {};
  for (const which of ['new', 'old']) {
    let tot = 0;
    for (let k = 0; k < 2; k++) {
      await ev(([which, old]) => { const s = AOD.D.HEROES[AOD.P.hero].skills[3]; s._new = s._new || s.e; s.e = which === 'old' ? old : s._new; }, [which, OLD_ULT[hero]]);
      await setup(); const b = await lost(); await cast(3, 900);
      if (SHOTS && which === 'new' && k === 0) await page.screenshot({ path: `${SHOTS}/${hero}-ult.png` });
      await sleep(ultMs - 900); tot += (await lost()) - b;
    }
    res[which] = Math.round(tot / 2);
  }
  ok(res.new > 0, `ultimate damage on 4 monsters: new ${res.new} / old ${res.old} (${Math.round(res.new / Math.max(1, res.old) * 100)}%)`);
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
