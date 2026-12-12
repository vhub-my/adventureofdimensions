#!/usr/bin/env node
// Headless test of the game master tools: two browsers, the game master and a test player ("kidtest", registered and
// approved here). Checks the big bag (game master only), the item catalogue, teleporting myself (map tap, to a player),
// "Bring here", that a teleport forged by a normal player is ignored (relay + server), heal and gifts, "Reset to level 1"
// with its backup and the old game window locked out, Restore, and resetting my own hero.
// Needs a local server with a throw-away data folder that has the game master account (gamemaster / secret123):
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   node tools/gmcheck.mjs   (AOD_URL overrides; SHOTS = screenshot folder)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0';
const BASE = new globalThis.URL('.', URL).href;
const SHOTS = (process.env.SHOTS || (await import('os')).tmpdir()).replace(/\/?$/, '/');
const KID = 'kidtest', KIDPASS = 'kidpass1';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (file, body) => (await fetch(BASE + file, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })).json();

// ---- the test player's account (registered once, approved by the game master through the API)
{
  const r = await post('auth.php', { a: 'register', user: KID, pass: KIDPASS });
  const gm = await post('auth.php', { a: 'login', user: 'gamemaster', pass: 'secret123' });
  if (!gm.ok) throw new Error('game master login failed: ' + JSON.stringify(gm));
  const o = await post('auth.php', { a: 'gm_overview', token: gm.token });
  const k = o.list.find((p) => p.user.toLowerCase() === KID);
  if (k && k.status === 'pending') ok((await post('auth.php', { a: 'gm_act', token: gm.token, id: k.id, op: 'approve' })).ok, 'approve the test player');
  if (k && k.status === 'suspended') await post('auth.php', { a: 'gm_act', token: gm.token, id: k.id, op: 'unsuspend' });
  ok(r.err === 'pending' || r.err === 'taken' || r.ok, 'test player registered (' + (r.err || 'ok') + ')');
}

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
async function open(user, pass, seed) {
  const ctx = await browser.newContext({ viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(user + ' pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(user + ' console: ' + m.text()); });
  await enter(page, user, pass, seed);
  return page;
}
async function enter(page, user, pass, seed) {
  if (!/\?|#/.test(page.url()) || page.url() === 'about:blank') await page.goto(URL);
  await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 120000, polling: 200 });
  const r = await page.evaluate(async ([user, pass, seed]) => {
    localStorage.setItem('aod_news_seen', (await import('./js/news.js')).VERSION); localStorage.setItem('aod_ctl_hint', '1');
    localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'classic', aim: false, cam: 1, chosen: true }));
    const r = await AOD.G.auth.login(user, pass); if (!r.ok) return r;
    if (seed) localStorage.setItem('aod_save_v2:' + user.toLowerCase(), JSON.stringify({ ...AOD.R.newState(seed.hero), v: 2, name: user, x: seed.x, y: 40, z: seed.z, yaw: 0, hp: 999, blocks: {}, slot: 0,
      home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: seed.step, kc: 0, ended: false, playTime: 900, edits: {}, t: Date.now() + 100000,
      level: seed.level, coins: seed.coins, skills: [1, 1, 1, 1], styles: seed.styles || {} }));
    return AOD.G.auth.enter();
  }, [user, pass, seed || null]);
  if (!r || !r.ok) throw new Error(user + ' could not enter: ' + JSON.stringify(r));
  await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 60000, polling: 200 });
  await sleep(1500);
  await page.evaluate(() => { document.querySelectorAll('#newsPop').forEach((e) => e.remove()); if (AOD.modal === 'dialog') document.getElementById('dialog').click(); });
}
const pos = (page) => page.evaluate(() => [AOD.P.pos.x, AOD.P.pos.z]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
async function until(fn, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250); } return false; }

const kid = await open(KID, KIDPASS, { hero: 'luna', level: 12, step: 20, coins: 500, x: 600, z: 560, styles: { luna: { skin: 2, hair: 3, hairStyle: 1, outfit: 2, trim: 1, eyes: 1 } } });
await kid.evaluate(() => AOD.saveGame(true)); await sleep(1500);
const gm = await open('gamemaster', 'secret123', { hero: 'leo', level: 20, step: 20, coins: 50, x: 640, z: 600 });
const kidPid = await kid.evaluate(() => AOD.net.id), gmPid = await gm.evaluate(() => AOD.net.id);
const kidId = parseInt(kidPid.slice(1), 36);

// ---- the bag: big for the game master only
ok(await gm.evaluate(() => AOD.P.bag.length) === 160, 'game master bag has 160 slots');
ok(await kid.evaluate(() => AOD.P.bag.length === AOD.R.bagFor(AOD.P) && AOD.P.bag.length < 160), 'normal player bag follows their level (30 + 10 every 10 levels)');

// ---- forged game master commands from a normal player are ignored
await gm.evaluate(() => AOD.teleport(700, 70, 600)); await sleep(500);
const g0 = await pos(gm);
await kid.evaluate((to) => {
  const d = { t: 'gmtp', x: 100, y: 70, z: 100 };
  AOD.net.sendTo(to, d); AOD.net.send(d); AOD.net.sendTo('all', { ...d, g: 1 }); AOD.net.out.push({ to, d, g: 1 }); AOD.net.out.push({ to, d: { t: 'gmreset' } }); AOD.net.out.push({ to, d: { t: 'GMgift', coins: 999 } });
}, gmPid);
await sleep(3000);
ok(dist(await pos(gm), g0) < 3 && await gm.evaluate(() => AOD.mode === 'play' && AOD.modal !== 'dialog'), 'forged teleport / reset from a player is ignored');
const forged = await kid.evaluate(async () => [await AOD.gm.account.gm('gm_act', { id: 1, op: 'tp', x: 100, z: 100 }), await AOD.gm.account.gm('gm_where')]);
ok(forged.every((r) => !r.ok && r.err === 'denied'), 'gm_act / gm_where refused for a normal player');

// ---- "Bring here" from the player's page in the Players panel
await gm.evaluate(() => AOD.gm.players('players')); await gm.locator('#panel tr.row', { hasText: KID }).first().click();
await gm.locator('#panel button', { hasText: 'Bring here' }).waitFor({ timeout: 15000 });
await gm.screenshot({ path: SHOTS + 'gm_player_page.png' });
await gm.evaluate(() => { const s = document.querySelector('#panel .gm-sc'); if (s) s.scrollTop = 99999; }); await sleep(200);
await gm.screenshot({ path: SHOTS + 'gm_player_powers.png' });
await gm.locator('#panel button', { hasText: 'Bring here' }).click();
ok(await until(async () => dist(await pos(kid), g0) < 6), 'Bring here moved the player next to the game master');
ok(/game master moved you/i.test(await toasts(kid)), 'the player is told: ' + (await toasts(kid)).slice(0, 80));
await kid.screenshot({ path: SHOTS + 'kid_moved.png' });

// ---- send to a waystone, heal, gift
await gm.locator('#panel button', { hasText: 'Send to…' }).click(); await sleep(400);
await gm.screenshot({ path: SHOTS + 'gm_send_box.png' });
const k0 = await pos(kid);
await gm.locator('#panel button', { hasText: 'Send to waystone' }).click();
ok(await until(async () => dist(await pos(kid), k0) > 10), 'Send to waystone moved the player');
await kid.evaluate(() => { AOD.P.hp = 3; });
await gm.locator('#panel button', { hasText: 'Heal / revive' }).click();
ok(await until(() => kid.evaluate(() => AOD.P.hp === AOD.P.maxHp)), 'Heal / revive healed the player');
const c0 = await kid.evaluate(() => AOD.P.coins);
await gm.evaluate((id) => AOD.gm.account.gm('gm_act', { id, op: 'gift', coins: 123, sp: 2 }), kidId);
ok(await until(() => kid.evaluate((c0) => AOD.P.coins === c0 + 123, c0)), 'gift of coins arrived');

// ---- the game master goes to the player
await gm.evaluate(() => AOD.teleport(300, 70, 300)); await sleep(300);
await gm.evaluate(async (pid) => { const l = await AOD.gm.account.gm('gm_where'); const p = l.list.find((x) => x.pid === pid); await AOD.gm.goTo(p); }, kidPid);
await sleep(800);
ok(dist(await pos(gm), await pos(kid)) < 6, 'game master jumped to the player');

// ---- reset the player to level 1: backup first, their open game stops and reloads into the new hero
await kid.evaluate(() => AOD.saveGame(true)); await sleep(1200);
await gm.evaluate((id) => AOD.gm.players('players'), kidId);
await gm.locator('#panel tr.row', { hasText: KID }).first().click();
await gm.locator('#panel button', { hasText: 'Reset to level 1…' }).click();
const go = gm.locator('#panel button', { hasText: `Reset ${KID} to level 1` });
await go.click(); await sleep(200);
await gm.screenshot({ path: SHOTS + 'gm_reset_confirm.png' });
await gm.locator('#panel button', { hasText: 'Tap again to confirm' }).click();
ok(await until(() => kid.evaluate(() => AOD.modal === 'dialog' && /reset your hero/i.test(document.getElementById('dText').textContent))), 'the player sees "The game master reset your hero"');
await kid.screenshot({ path: SHOTS + 'kid_reset_notice.png' });
// the old game window cannot write its old hero over the reset one
const stale = await kid.evaluate(async () => { const a = AOD.gm.account; const r = await fetch('auth.php', { method: 'POST', body: JSON.stringify({ a: 'save', token: a.token, own: a.own, save: JSON.stringify({ v: 2, hero: 'luna', level: 99 }) }) }); return r.json(); });
ok(stale.err === 'stale' && stale.by === 'gmreset', 'an old window saving after the reset gets stale/gmreset');
const det = await gm.evaluate((id) => AOD.gm.account.gm('gm_player', { id }), kidId);
const bak = det.p.backups.find((b) => b.kind === 'gmreset');
ok(det.p.lv === 1 && bak && bak.lv === 12, `server: level ${det.p.lv} now, backup "before a game master reset" at level ${bak && bak.lv}`);
ok(det.log.some((l) => l.act === 'reset1') && det.log.some((l) => l.act === 'tp') && det.log.some((l) => l.act === 'gift'), 'reset, teleports and gifts are in the game master log');
await Promise.all([kid.waitForNavigation({ timeout: 20000 }), kid.evaluate(() => { for (let i = 0; i < 4 && AOD.modal === 'dialog'; i++) for (let i = 0; i < 4 && AOD.modal === 'dialog'; i++) document.getElementById('dialog').click(); })]);
await enter(kid, KID, KIDPASS);
const fresh = await kid.evaluate(() => ({ lv: AOD.P.level, step: AOD.P.step, hero: AOD.P.hero, coins: AOD.P.coins, skin: AOD.P.styles.luna && AOD.P.styles.luna.skin, bag: AOD.P.bag.length }));
ok(fresh.lv === 1 && fresh.step === 0 && fresh.hero === 'luna' && fresh.skin === 2 && fresh.bag === 30, 'the player is a fresh level 1 Luna with the same look: ' + JSON.stringify(fresh));
await sleep(2500); await kid.evaluate(() => { if (AOD.modal === 'dialog') document.getElementById('dialog').click(); AOD.saveGame(true); }); await sleep(1500);

// ---- Restore undoes it
await gm.locator('#panel button', { hasText: '↻ Refresh' }).click(); await sleep(1500);
await gm.locator('#panel button', { hasText: 'Restore a backup' }).click(); await sleep(300);
await gm.screenshot({ path: SHOTS + 'gm_restore.png' });
await gm.locator('#panel .gm-box .row', { hasText: 'before a game master reset' }).locator('button').first().click();
await sleep(1500);
await kid.evaluate(() => AOD.saveGame(true));
ok(await until(() => kid.evaluate(() => AOD.modal === 'dialog' && /changed your hero/i.test(document.getElementById('dText').textContent))), 'the player is told the game master changed the hero');
await Promise.all([kid.waitForNavigation({ timeout: 20000 }), kid.evaluate(() => { for (let i = 0; i < 4 && AOD.modal === 'dialog'; i++) for (let i = 0; i < 4 && AOD.modal === 'dialog'; i++) document.getElementById('dialog').click(); })]);
await enter(kid, KID, KIDPASS);
ok(await kid.evaluate(() => AOD.P.level) === 12, 'Restore brought back the level 12 hero');

// ---- an offline player: a teleport waits in the save
const kz = await kid.evaluate(() => { AOD.gm.account.hold(); AOD.net.stop(); return 1; });
await sleep(13500); // the relay forgets a silent player after 12 s
const off = await gm.evaluate((id) => AOD.gm.account.gm('gm_act', { id, op: 'tp', x: 640.5, y: 40, z: 640.5 }), kidId);
const sv = JSON.parse((await post('auth.php', { a: 'login', user: KID, pass: KIDPASS })).save);
ok(kz && off.ok && off.now === 0 && Math.abs(sv.x - 640.5) < 0.01, 'teleporting a player who is not in the game changes their save');
await kid.close();

// ---- the item catalogue
await gm.evaluate(() => { AOD.UI.close(); AOD.gm.catalogue(); }); await sleep(500);
await gm.locator('#panel .gmc-top input').fill('phoenix'); await sleep(300);
await gm.locator('#panel .gmc-it', { hasText: 'Phoenix Feather' }).click(); await sleep(200);
await gm.locator('#panel .gmc-chips button', { hasText: '5' }).first().click(); await sleep(200);
const ph0 = await gm.evaluate(() => AOD.R.countItem(AOD.P, 'phoenix'));
await gm.locator('#panel .gmc-go').click(); await sleep(300);
ok(await gm.evaluate(() => AOD.R.countItem(AOD.P, 'phoenix')) === ph0 + 5, 'catalogue: 5 Phoenix Feathers into the bag');
await gm.locator('#panel .gmc-top input').fill(''); await gm.locator('#panel .gmc-cats button', { hasText: 'Armour' }).click(); await sleep(200);
await gm.locator('#panel .gmc-it').nth(2).click(); await gm.locator('#panel .gmc-chips button', { hasText: '+10' }).click();
await gm.locator('#panel .gmc-go').click(); await sleep(200);
ok(await gm.evaluate(() => AOD.P.bag.some((e) => e && e.id.startsWith('a_') && e.enh === 10)), 'catalogue: +10 armour into the bag');
await gm.locator('#panel .gmc-cats button', { hasText: 'Blocks' }).click(); await sleep(200);
await gm.screenshot({ path: SHOTS + 'gm_catalogue_blocks.png' });
await gm.locator('#panel .gmc-it', { hasText: 'Marble' }).click(); await gm.locator('#panel .gmc-go').click();
ok(await gm.evaluate(() => (AOD.P.blocks[59] || 0) >= 64), 'catalogue: 64 marble blocks');
await gm.locator('#panel .gmc-cats button', { hasText: 'All' }).click(); await sleep(200);
const total = await gm.evaluate(() => document.querySelectorAll('#panel .gmc-it').length);
ok(total > 350, `catalogue lists ${total} items and blocks`);
await gm.evaluate(() => { AOD.UI.close(); AOD.UI.open('bag'); }); await sleep(500);
await gm.screenshot({ path: SHOTS + 'gm_bag_160.png' });

// ---- map tap teleport
await gm.evaluate(() => { AOD.UI.close(); AOD.gm.mapTeleport(); }); await sleep(500);
const before = await pos(gm), box = await gm.locator('#bigmap').boundingBox();
await gm.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.4); await sleep(800);
ok(dist(await pos(gm), before) > 20 && await gm.evaluate(() => AOD.modal === null), 'tap on the map teleports the game master');

// ---- reset my own hero (asks twice in the menu; here the last step is called directly)
await gm.evaluate(() => { AOD.P.level = 7; AOD.saveGame(true); }); await sleep(1200);
await Promise.all([gm.waitForNavigation({ timeout: 30000 }).catch(() => null), gm.evaluate(async () => { AOD.gm.resetMine(2); await new Promise((r) => setTimeout(r, 2500)); for (let i = 0; i < 4 && AOD.modal === 'dialog'; i++) document.getElementById('dialog').click(); })]);
await enter(gm, 'gamemaster', 'secret123');
ok(await gm.evaluate(() => AOD.P.level === 1 && AOD.P.step === 0 && AOD.P.bag.length === 160), 'my own hero reset to level 1 (bag still 160)');

console.log(errs.length ? 'page errors:\n  ' + errs.join('\n  ') : 'no page errors');
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails || errs.length ? 1 : 0);
