#!/usr/bin/env node
// Skill points through the real Skills screen: every hero has enough SP to max out, and the Rank up button works for
// skills (within the level gate) and talents.
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   AOD_DATA=/tmp/aod-test node tools/spcheck.mjs [leo rokh ...]
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/';
const WHO = process.argv.slice(2).length ? process.argv.slice(2) : ['leo', 'nerissa'];
const { execFileSync } = await import('node:child_process');
const forget = () => { if (process.env.AOD_DATA) execFileSync('php', ['-r', `$d = new SQLite3($argv[1] . '/aod.sqlite'); $d->exec("UPDATE users SET save = NULL, save_t = NULL, save_prev = NULL WHERE lname = 'gamemaster'"); $d->exec('DELETE FROM chars');`, process.env.AOD_DATA]); };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const hero of WHO) {
  console.log(`--- ${hero}`); forget();
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(URL);
  await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
  await ev(async (hero) => {
    localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
    let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) await AOD.G.auth.register('gamemaster', 'secret123');
    const WM = await import('./js/world.js'); const st = AOD.R.newState(hero);
    // an old save: level 30, a few ranks bought, almost no SP left. The top-up must make up the rest.
    const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero, name: 'gamemaster', level: 30, sp: 1, skills: [3, 2, 1, 1], passives: { pow: 2 }, x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
    localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o)); await AOD.G.auth.enter();
  }, hero);
  await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 });
  await ev(() => { while (AOD.modal) AOD.closeModal(); });
  const sp0 = await ev(() => AOD.P.sp), full = await ev(() => AOD.D.SP_FULL);
  ok(sp0 + await ev(() => AOD.R.spSpent(AOD.P)) >= full, `an old save is topped up to max out (${sp0} SP in hand, ${full} in all)`);
  await ev(() => AOD.UI.open('skills')); await sleep(600);
  const rankUp = async (sel) => {
    await page.click(sel); await sleep(300);
    const b = page.locator('.acts button', { hasText: 'Rank up' });
    if (!(await b.count())) return 'no Rank up button';
    if (await b.isDisabled()) return 'button disabled: ' + (await page.locator('.acts .note').allInnerTexts()).join(' ');
    await b.click(); await sleep(400); return '';
  };
  if (process.env.SHOTS) { await page.click('.lrow[data-sk="0"]'); await sleep(400); await page.screenshot({ path: `${process.env.SHOTS}/sp-${hero}.png` }); }
  const s0 = await ev(() => AOD.P.skills[0]);
  let why = await rankUp('.lrow[data-sk="0"]');
  ok(!why && (await ev(() => AOD.P.skills[0])) === s0 + 1 && (await ev(() => AOD.P.sp)) < sp0, `Rank up raises skill 1 to rank ${s0 + 1} and spends SP${why ? ' (' + why + ')' : ''}`);
  // up to the level gate (level 30 allows rank 5), then the button says why it is waiting
  for (let k = 0; k < 4 && !why; k++) why = await rankUp('.lrow[data-sk="0"]');
  ok((await ev(() => AOD.P.skills[0])) === 5 && /level/.test(why), `skill 1 stops at rank 5 at level 30 and says why (${why})`);
  const p0 = await ev(() => AOD.P.passives.pow || 0);
  why = await rankUp('.lrow[data-pk="pow"]');
  ok(!why && (await ev(() => AOD.P.passives.pow)) === p0 + 1, `Rank up raises a talent${why ? ' (' + why + ')' : ''}`);
  // a level-80 hero can max every skill and talent with the SP it has
  await ev(() => { AOD.P.level = 80; });
  const left = await ev(() => { const P = AOD.P, R = AOD.R, D = AOD.D;
    for (let i = 0; i < 4; i++) while (R.skillUp(P, i).ok);
    for (const k of D.PASSIVE_ORDER) while (R.passiveUp(P, k).ok);
    return { skills: P.skills.join(','), pas: D.PASSIVE_ORDER.map((k) => P.passives[k] || 0).join(','), sp: P.sp }; });
  ok(left.skills === '10,10,10,10' && /^(10,)*10$/.test(left.pas) && left.sp >= 0, `level 80: everything maxed (skills ${left.skills}, talents ${left.pas}, ${left.sp} SP left)`);
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' || ') : ''));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
