#!/usr/bin/env node
// Headless test of the Sunken Sea (docs/WORLD_V6.md 3 and 19; js/world/sea.js, js/survival.js):
//   1. a dive from Port Coral to Shipwreck Cove on ONE Bubble Brew, swimming with the real controls along the bubble trail
//   2. the open sea's swell: without a brew a hero cannot keep their head above the surface; the lagoon is calm
//   3. the rescue bubble: drowning below 30% health carries the hero to the nearest air, and not again within 3 minutes
//   4. the air bar: visible under the hero panel and not covered by any other HUD element at 844x390 (also 667x375, desktop)
//   5. an old save standing in what is now deep water wakes in Port Coral
// Needs a local server with a throw-away data folder (it overwrites the game master's hero), for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   node tools/divecheck.mjs   (AOD_URL overrides; SHOTS=dir for pictures)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = (process.env.AOD_URL || 'http://127.0.0.1:8173').replace(/\/?(\?.*)?$/, '') + '/?q=0';
const SHOTS = process.env.SHOTS || '';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];

// a page with the game master's hero standing at (x, y, z) in the Water dimension's story chapter
async function open(vp, o = {}) {
  const touch = vp.width < 1000;
  const ctx = await browser.newContext({ viewport: vp, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 120000 });
  await page.evaluate(async (o) => {
    localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
    let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) r = await AOD.G.auth.register('gamemaster', 'secret123');
    const st = AOD.R.newState('leo'), step = AOD.quest.findIndex((q) => q.zone === 3) + 1;
    const pc = AOD.world.waystones.find((w) => w.id === 'camp3');
    const s = { ...st, v: 2, hero: 'leo', name: 'gamemaster', x: o.x ?? pc.x + 1.5, y: o.y ?? pc.y, z: o.z ?? pc.z, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village', 'camp3', 'post3'], qv: 7,
      wv: 6, fx: {}, chests: {}, step, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000, hp: 99999, level: 30, coins: 400, sw: o.sw };
    s.tips = { tr_skills: 1, tr_roll: 1, tr_bag: 1, tr_map: 1, tr_journal: 1, tr_hunt: 1, tr_shop: 1, tr_smith: 1 };
    s.bag = [...(s.bag || []), ...(o.bag || [])];
    localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(s)); await AOD.G.auth.enter();
  }, o);
  await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 60000 });
  await page.evaluate(() => { AOD.P.hp = AOD.P.maxHp; });
  await sleep(1500);
  return { ctx, page, ev: (fn, a) => page.evaluate(fn, a) };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

// ---------------------------------------------------------------- 1. the dive
{
  const { ctx, page, ev } = await open({ width: 844, height: 390 }, { bag: [{ id: 'potion_breath', n: 1 }] });
  const info = await ev(() => {
    const S = AOD.world.sea, T = S.trails.find((t) => t.a === 'camp3' && t.b === 'altar3'), cove = S.airs.find((a) => a.name === 'Shipwreck Cove');
    return { T, cove: { x: cove.x, z: cove.z, R: cove.R, y0: cove.y0 }, brews: AOD.P.bag.filter((e) => e && e.id === 'potion_breath').reduce((n, e) => n + e.n, 0) };
  });
  ok(!!info.T && info.brews === 1, `trail Port Coral > Shipwreck Cove (${info.T ? Math.round(info.T.L) : '?'} m) and one Bubble Brew in the bag`);
  ok(await ev(() => document.getElementById('airBar').classList.contains('hidden')), 'no air bar on dry land in Port Coral');
  // the nearest door of the cove (doors face the four compass directions)
  const c = info.cove, dx = info.T.x1 - info.T.x0, dz = info.T.z1 - info.T.z0, door = Math.abs(dx) > Math.abs(dz) ? [-Math.sign(dx), 0] : [0, -Math.sign(dz)];
  const way = [[info.T.x0 + info.T.ux * 4, info.T.z0 + info.T.uz * 4, 'surface'], [c.x + door[0] * (c.R + 7), c.z + door[1] * (c.R + 7), 'mid'], [c.x + door[0] * (c.R + 2), c.z + door[1] * (c.R + 2), 'floor'], [c.x + door[0] * (c.R - 6), c.z + door[1] * (c.R - 6), 'floor']];
  // walk to the dock end, drink the brew, swim the trail with the real controls (W forward, Space up, Shift down)
  const t0 = await ev(() => AOD.gameTime());
  let drank = false, inDome = false, stuckN = 0, last = null, brewLeft = 0;
  for (let wi = 0, n = 0; wi < way.length && n < 2400; n++) {
    const s = await ev((a) => {
      const P = AOD.P, [wx, wz, mode] = a.w, ddx = wx - P.pos.x, ddz = wz - P.pos.z, d = Math.hypot(ddx, ddz);
      P.yaw = Math.atan2(-ddx, -ddz); AOD.keys.add('KeyW');
      const under = !!AOD.SW.state.sea;
      const wantY = a.w[2] === 'floor' ? a.cy + 1 : a.w[2] === 'mid' ? 16 : 99;
      AOD.input.jump = false; AOD.keys.delete('ShiftLeft');
      if (a.w[2] === 'floor' && P.inFluid && P.pos.y > wantY + 1.5 && P.vel.y < -0.5) AOD.keys.delete('KeyW'); // down the ramp first, then in through the door
      if (P.inFluid && P.pos.y > wantY + 0.5) AOD.keys.add('ShiftLeft'); else if (P.inFluid && P.pos.y < wantY - 0.8) AOD.input.jump = true;
      if (a.unstick) AOD.input.jump = true;
      if (P.hp < P.maxHp * 0.6) { P.hp = P.maxHp; a.healed = 1; } // monsters bite on the way: this test is about breath (drowning shows as the brew running out)
      return { d, x: P.pos.x, y: P.pos.y, z: P.pos.z, fl: P.inFluid, hp: P.hp, air: AOD.world.seaAirAt(P.pos.x, P.pos.y + 1, P.pos.z), brew: AOD.effects.breath || 0, under, down: P.down };
    }, { w: way[wi], cy: c.y0, unstick: stuckN > 6 && stuckN % 8 < 3 });
    if (s.down) break;
    if (!drank && wi === 1) { await ev(() => AOD.useItemId('potion_breath')); drank = true; }
    if (wi === 1 && s.brew > 0) brewLeft = s.brew;
    if (last && Math.hypot(s.x - last.x, s.z - last.z) < 0.05) stuckN++; else stuckN = 0;
    last = s;
    if (s.d < 2.2) wi++;
    if (n % 50 === 0 && process.env.DIVE_LOG) console.log('  dive', wi, s.x.toFixed(1), s.y.toFixed(1), s.z.toFixed(1), 'd', s.d.toFixed(1), 'brew', Math.round(s.brew), 'stuck', stuckN);
    if (wi >= way.length - 1 && s.air && s.air.name === 'Shipwreck Cove') { inDome = true; brewLeft = s.brew; break; }
    await sleep(100);
  }
  await ev(() => { AOD.keys.clear(); AOD.input.jump = false; });
  const t1 = await ev(() => AOD.gameTime()), st = await ev(() => ({ hp: AOD.P.hp, max: AOD.P.maxHp, left: AOD.P.bag.filter((e) => e && e.id === 'potion_breath').length, brew: AOD.effects.breath || 0, pos: AOD.P.pos.toArray().map(Math.round) }));
  ok(drank && inDome, `swam from Port Coral into Shipwreck Cove's air dome (${Math.round(t1 - t0)} s of game time, now at ${st.pos})`);
  ok(st.hp > 0 && st.left === 0, `on one Bubble Brew, hp ${Math.round(st.hp)}/${st.max}`);
  ok(st.brew > 0, `the brew had ${Math.round(st.brew)} s left on arrival (no drowning on the way)`);
  await shot(page, 'dive_cove');
  // inside the dome: air refills, the air bar goes away once full (brew still shown while it lasts)
  await ctx.close();
}

if (process.env.DIVE_ONLY) { await browser.close(); console.log(fails ? `${fails} FAILED` : 'all ok'); process.exit(fails ? 1 : 0); }
// ---------------------------------------------------------------- 2. the swell, 3. the rescue bubble, 4. the HUD
{
  const { ctx, page, ev } = await open({ width: 844, height: 390 });
  // a spot on a trail half way between two airs, out in the open sea
  const spot = await ev(() => {
    const S = AOD.world.sea;
    for (const T of S.trails) for (let t = 20; t < T.L - 20; t += 4) {
      const x = T.x0 + T.ux * t, z = T.z0 + T.uz * t, n = AOD.world.nearestAir(x, 15, z);
      if (n.d > 30 && AOD.world.seaOpen(x, z) && !AOD.world.seaSafe(x, z, 10)) return { x, z, near: n.name };
    }
    return null;
  });
  ok(!!spot, 'found open sea between two airs' + (spot ? ` (${Math.round(spot.x)}, ${Math.round(spot.z)})` : ''));
  // the swell: hold JUMP at the surface for 4 s; the head stays under
  await ev((p) => { AOD.teleport(p.x, 19.5, p.z); AOD.input.jump = true; }, spot);
  let maxY = 0; for (let i = 0; i < 40; i++) { maxY = Math.max(maxY, await ev(() => AOD.P.pos.y)); await sleep(100); }
  await ev(() => { AOD.input.jump = false; });
  ok(maxY < 20 - 0.4, `the open sea's swell keeps the head under (highest feet y ${maxY.toFixed(2)}, surface 21)`);
  // the lagoon of Port Coral is calm: a hero can bob at the surface and breathe
  const lag = await ev(() => { const pc = AOD.world.sea.airs[0]; for (let r = 42; r < 58; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = pc.x + Math.cos(a) * r, z = pc.z + Math.sin(a) * r, o = AOD.world.colCache(Math.floor(x) >> 4, Math.floor(z) >> 4), i = (Math.floor(x) & 15) + (Math.floor(z) & 15) * 16; if (o.lvl[i] && o.lvl[i] - o.h[i] >= 3) return { x, z }; } return null; });
  if (lag) {
    await ev((p) => { AOD.teleport(p.x, 19.5, p.z); AOD.input.jump = true; }, lag);
    let ly = 0; for (let i = 0; i < 30; i++) { ly = Math.max(ly, await ev(() => AOD.P.pos.y)); await sleep(100); }
    await ev(() => { AOD.input.jump = false; });
    ok(ly > 19.3, `the lagoon is calm: the hero reaches the surface (feet y ${ly.toFixed(2)})`);
  }
  // the rescue bubble: drown below 30% health
  await ev((p) => { AOD.teleport(p.x, 13, p.z); AOD.SW.load({ b: 0 }); AOD.P.hp = AOD.P.maxHp; }, spot);
  let res = null;
  for (let i = 0; i < 400 && !res; i++) {
    const s = await ev(() => ({ hp: AOD.P.hp, max: AOD.P.maxHp, cd: AOD.SW.rescueLeft(), a: AOD.world.seaAirAt(AOD.P.pos.x, AOD.P.pos.y + 1, AOD.P.pos.z), down: AOD.P.down }));
    if (s.cd > 0 || s.down) res = s;
    else { if (s.hp > s.max * 0.4) await ev(() => { AOD.P.hp = Math.min(AOD.P.hp, AOD.P.maxHp * 0.42); }); await sleep(100); }
  }
  ok(!!res && !res.down && res.cd > 170, `rescue bubble below 30% health (cool-down now ${res ? Math.round(res.cd) : '?'} s)`);
  ok(!!res && !!res.a, `the bubble carried the hero into air (${res && res.a ? res.a.name : 'none'})`);
  await sleep(600); await shot(page, 'rescue');
  // and not again within 3 minutes
  await ev((p) => { AOD.teleport(p.x, 13, p.z); AOD.P.safeT = 0; AOD.P.hp = AOD.P.maxHp * 0.42; }, spot);
  let again = null;
  for (let i = 0; i < 400 && !again; i++) {
    const s = await ev(() => ({ hp: AOD.P.hp, down: AOD.P.down, a: AOD.world.seaAirAt(AOD.P.pos.x, AOD.P.pos.y + 1, AOD.P.pos.z), cd: AOD.SW.rescueLeft() }));
    if (s.down || s.a) again = s; else await sleep(100);
  }
  ok(!!again && again.down && !again.a, `no second rescue within 3 minutes: the hero went down instead (cool-down ${again ? Math.round(again.cd) : '?'} s)`);
  // the cool-down is kept in the save
  const sv = await ev(() => AOD.SW.save());
  ok(sv.b > Date.now() - 600000, 'the rescue time is saved (s.sw.b)');
  await ctx.close();
  // (one page at a time: the account allows one device)
  // the HUD while under water: the air bar is shown and nothing covers it (phone sizes; a fresh page for each)
  for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    const V = await open(vp, { sw: { b: 0 } });
    await V.ev((p) => { AOD.teleport(p.x, 13, p.z); AOD.toast('A test toast to check the air bar is not covered'); }, spot);
    await sleep(3500);
    await V.ev(() => AOD.banner('Dimension of Water', 'The Sunken Sea: deep water, air domes and bubble trails')); await sleep(700); // the zone banner at its widest
    const h = await V.ev(() => {
      const ab = document.getElementById('airBar'), r = ab.getBoundingClientRect();
      const vis = (e) => { if (!e || e === ab || ab.contains(e) || e.contains(ab)) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; for (let q = e; q; q = q.parentElement) if (+getComputedStyle(q).opacity === 0) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.width * b.height < innerWidth * innerHeight * 0.4; }; // (full-screen layers such as the floating numbers are not covers)
      const over = [];
      for (const e of document.querySelectorAll('#hud *, #toasts > *, #coach *, .coach *, #mini, #topBtns, #potBelt, #prompt, #banner')) {
        if (!vis(e) || e.closest('#leftCol') === ab.closest('#leftCol') && (e.closest('#stats') || e.closest('#airBar'))) continue;
        const b = e.getBoundingClientRect(), ix = Math.min(r.right, b.right) - Math.max(r.left, b.left), iy = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
        if (ix > 1 && iy > 1 && getComputedStyle(e).position !== 'static' || ix > 1 && iy > 1 && !e.closest('#leftCol')) over.push((e.id || e.className || e.tagName) + (e.parentElement ? ' in #' + e.parentElement.id : '') + ` at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
      return { shown: !ab.classList.contains('hidden'), r: [r.x, r.y, r.width, r.height].map(Math.round), inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight, over: [...new Set(over)].slice(0, 8) };
    });
    ok(h.shown && h.inView, `${vp.width}x${vp.height}: air bar shown under water at ${h.r}`);
    ok(!h.over.length, `${vp.width}x${vp.height}: nothing covers the air bar${h.over.length ? ' (covered by ' + h.over.join(', ') + ')' : ''}`);
    await shot(V.page, `airbar_${vp.width}`);
    await V.ctx.close();
  }
}

// ---------------------------------------------------------------- desktop air bar
{
  const { ctx, page, ev } = await open({ width: 1280, height: 720 });
  const spot = await ev(() => { const T = AOD.world.sea.trails[0]; return { x: T.x0 + T.ux * T.L * 0.5, z: T.z0 + T.uz * T.L * 0.5 }; });
  await ev((p) => AOD.teleport(p.x, 13, p.z), spot); await sleep(3500);
  const h = await ev(() => { const ab = document.getElementById('airBar'), r = ab.getBoundingClientRect(), q = document.getElementById('quest').getBoundingClientRect(), pa = document.getElementById('party').getBoundingClientRect();
    const hit = (b) => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1;
    return { shown: !ab.classList.contains('hidden'), r: [r.x, r.y, r.width, r.height].map(Math.round), q: hit(q), p: hit(pa) }; });
  ok(h.shown && !h.q && !h.p, `1280x720: air bar at ${h.r}, clear of the quest box and party list`);
  await shot(page, 'airbar_1280');
  await ctx.close();
}

// ---------------------------------------------------------------- 5. an old save in deep water
{
  const pt = { x: 1000.5, y: 9, z: 1600.5 };
  const { ctx, ev } = await open({ width: 844, height: 390 }, pt);
  await sleep(1000);
  const w = await ev(() => ({ pos: AOD.P.pos.toArray().map(Math.round), a: AOD.world.seaAirAt(AOD.P.pos.x, AOD.P.pos.y + 1, AOD.P.pos.z) }));
  ok(!!w.a && w.a.name === 'Port Coral', `an old save in deep water woke in Port Coral (${w.pos})`);
  await ctx.close();
}

await browser.close();
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
console.log(fails ? `${fails} FAILED` : 'all ok');
console.log('errs', JSON.stringify(errs.slice(0, 5)));
process.exit(fails ? 1 : 0);
