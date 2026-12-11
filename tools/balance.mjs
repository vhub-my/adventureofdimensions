#!/usr/bin/env node
// Adventure of Dimensions — balance engine.
//
// Imports the real game rules (js/data.js, js/rpg.js: pure ES modules, no browser needed) and simulates a typical
// player going through the ten dimensions and the main quest. Prints readable tables:
//   xp      xp curve pacing (kills per level, share of xp that comes from quests)
//   prog    level / gear / coins of a typical player, chapter by chapter
//   combat  time-to-kill and time-to-die for every hero vs each dimension's monsters, mini bosses, guardian
//   titans  the potion-area titans (solo with potions, and a party of three)
//   arena   Battle Arena stages (js/arena.js): boss health, time to beat solo / party of 3 / party of 5, time to fall
//   economy coin income vs shop prices: potions, brews, armour, accessories, mounts, inns
//   potions potion potency per grade and level
//   exploit buy/sell loops, enhancement flips, farming
//   perks   weapon perks of the basic attack (+3/+5/+7/+10): their extra damage and what +10 changes
//   flags   everything outside the balance targets (see TARGET)
// Usage:  node tools/balance.mjs [section ...] [--hero leo] [--json]
// With no section every section is printed. The model's assumptions (how often a kid lands hits, dodges, uses skills...)
// are the constants below; the game numbers all come from data.js / rpg.js, so rerun after any tuning.
import * as D from '../js/data.js';
import * as R from '../js/rpg.js';
import * as AR from '../js/arena.js';

const { HEROES, HERO_ORDER, ITEMS, ZONE_INFO, STORY, CHAPTER, SPECIAL, AVATARS, zoneLevel, xpNeed } = D;

// ------------------------------------------------------------------ model assumptions (a typical 8-12 year old player)
const A = {
  kills: [22, 40, 50, 55, 60, 60, 60, 60, 60, 60], // ordinary monsters a typical player defeats per chapter (quest + roaming)
  chests: 4,                // treasure chests opened per chapter
  bounties: 1,              // bounties claimed per chapter (from chapter 2)
  night: 0.25,              // share of kills made at night (+1 level, x1.25 xp)
  trials: true,             // does the four temple trials when passing their dimension
  sides: true,              // does the two side quests of each camp (supplies + second mini boss)
  basicUp: { mob: 0.85, big: 0.7 },  // share of the fight spent attacking (the rest: moving, dodging)
  skillUse: 0.6,            // skills are used at this share of their full cooldown rate
  chargeUse: 0.3,           // share of the attacking time spent on charged (hold ATTACK) power attacks, at full charge
  enhTarget: 3,             // the player enhances the weapon and armour up to this level when ore and coins allow
  potHealShare: 0.45,       // share of damage taken from ordinary monsters that is healed with potions (the rest: resting, skills, levelling)
  innPerCh: 2,              // paid inn rests per chapter (outside the valley)
  deathsPerCh: 0.5,         // defeats per chapter
  sellMaterials: 0.8,       // share of monster materials sold
  // chance that a monster attack actually lands on a kid who sees the red warning (1 = always)
  land: { bite: 0.8, charge: 0.45, leap: 0.5, slam: 0.5, spin: 0.6, swoop: 0.6, shot: 0.6, spread: 0.5, lob: 0.45, beam: 0.45, breath: 0.55, pull: 0.5, rockfall: 0.3, meteor: 0.3 },
  biteRanged: 0.4,          // ranged heroes keep their distance: touch attacks land less often
  summonPressure: 0.15,     // extra incoming damage from summoned helpers when a boss can summon
};
// what we aim for
const TARGET = {
  mobHits: [2, 6],          // basic hits to defeat an on-level monster (hero average)
  mobTtd: 12,               // seconds an on-level monster needs to defeat a hero alone (at least)
  bossTtk: [45, 120],       // seconds to defeat a guardian alone for an on-level player
  bossPots: 8,              // potions needed at most for a guardian (solo, typical gear)
  miniTtk: [15, 50],
  titanPots: 15,            // solo with potions
};
// monster attack damage multipliers and cooldowns (main.js startAct / ATK_CD)
const ATK_CD = { bite: 1.1, charge: 4, leap: 4, slam: 4.5, spin: 5, swoop: 3.2, shot: 2.4, spread: 3.2, lob: 3.4, beam: 4.2, breath: 4.5 };
const MOVE_MULT = (k, kind) => {
  const bossy = kind === 'boss' || kind === 'titan' || kind === 'rift', big = kind !== 'mob';
  switch (k) {
    case 'bite': return 1;
    case 'charge': return 1.3;
    case 'leap': return 1.3;
    case 'slam': return 1.5;
    case 'spin': return 0.45 * 3;
    case 'swoop': return 1.1;
    case 'shot': return big ? 0.9 : 1;
    case 'spread': return 0.6 * (bossy ? 2.5 : big ? 2 : 1.3);   // several bolts, some hit
    case 'lob': return 1.2 * (bossy ? 1.6 : big ? 1.3 : 1);
    case 'beam': return 1.4;
    case 'breath': return 0.6 * 2.4;
    case 'pull': return 0.5;
    case 'rockfall': case 'meteor': return 1.1 * 6 * 0.35;
    default: return 0;      // summon, howl, heal, blink, burrow, shield: no direct damage
  }
};

// ------------------------------------------------------------------ helpers
const r0 = (v) => (v === Infinity ? '∞' : Math.round(v)), rt = (v) => (v > 999 ? '999+' : Math.round(v)), r1 = (v) => Math.round(v * 10) / 10;
const pad = (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); };
const lpad = (s, n) => { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; };
function table(head, rows, align) {
  const w = head.map((h, i) => Math.max(String(h).length, ...rows.map((r) => String(r[i]).length)));
  const fmt = (r) => r.map((c, i) => ((align ? align[i] : i === 0 ? 'l' : 'r') === 'l' ? pad(c, w[i]) : lpad(c, w[i]))).join('  ');
  return [fmt(head), w.map((n) => '-'.repeat(n)).join('  '), ...rows.map(fmt)].join('\n');
}
const flags = [];
const flag = (sec, msg) => flags.push(`[${sec}] ${msg}`);
const avg = (a) => a.reduce((s, v) => s + Math.min(v, 9999), 0) / (a.length || 1);

// a player state for hero at a level with gear (tiers, enhancement), skills unlocked and SP spent sensibly
function makeP(hero, o) {
  const P = R.newState(hero);
  P.level = o.level;
  P.equip.weapon = { id: o.wId || `w_${hero}_${o.wt}`, enh: o.we || 0 };
  P.equip.armor = o.at >= 0 ? { id: `a_${o.at}_${HEROES[hero].gear}`, enh: o.ae || 0 } : null;
  P.equip.accessory = o.acc ? { id: o.acc, enh: 0 } : null;
  P.elems = o.elems || [HEROES[hero].elem];
  P.trials = o.trials || [];
  if (o.mastery) for (const e of D.ELEM_ORDER) P.mastery[e] = o.mastery;
  // skills unlocked: 0 from the start, 1 after the Valley guardian, 2 after the Woods guardian, 3 after the 5th guardian
  const unl = o.unlocked ?? 4;
  P.skills = [0, 1, 2, 3].map((i) => (i < unl ? 1 : 0));
  let sp = o.sp ?? spAt(o.level, unl);
  // raise skills evenly as far as the level allows, then talents (power and vitality first)
  for (let guard = 0; guard < 200; guard++) {
    let best = -1;
    for (let i = 0; i < 4; i++) { const r = P.skills[i]; if (!r || r >= D.MAX_RANK || o.level < D.rankLevel(r) || sp < D.rankCost(r)) continue; if (best < 0 || r < P.skills[best]) best = i; }
    if (best < 0) break; sp -= D.rankCost(P.skills[best]); P.skills[best]++;
  }
  const order = ['pow', 'vit', 'pow', 'vit', 'focus', 'haste', 'attune'];
  for (let guard = 0; guard < 200 && sp > 0; guard++) {
    const k = order.reduce((b, k) => (P.passives[k] < D.MAX_RANK && (b === null || P.passives[k] < P.passives[b]) ? k : b), null);
    if (!k || sp < D.passiveCost(P.passives[k])) break; sp -= D.passiveCost(P.passives[k]); P.passives[k]++;
  }
  P.pet = o.petLvl ? { kind: D.HERO_PET[hero], lvl: o.petLvl, xp: 0, out: true, trains: 0 } : null;
  P.buffs = [];
  return P;
}
// rough SP total by level (levels + quest SP), used when a precise SP from the progression sim is not given
function spAt(level, unl) { let s = 0; for (let l = 2; l <= level; l++) s += D.spForLevel(l); return s + 2 + Math.round(level * 0.35); }

// ------------------------------------------------------------------ combat model
// single-target damage per cast of one skill effect on a target of radius tr
function effectDamage(ef, atk, tr, big) {
  const d = atk * (ef.dmg || 0);
  switch (ef.kind) {
    case 'nova': case 'beam': case 'dash': case 'chain': return d;
    case 'volley': {
      if (ef.spread === 'ring') return d * Math.max(1, ef.n * (big ? 0.12 : 0.08));
      // a fan of n shots, ef.spread radians apart, at about 8 blocks from a guardian (6 from a monster): how many touch it
      const dist = big ? 8 : 6, w = 2 * tr + (ef.rad ? ef.rad : 0) + 0.6;
      return d * Math.min(ef.n, 1 + w / (ef.spread * dist));
    }
    case 'meteor': { const f = ef.self || ef.area <= 4 ? 0.75 : 0.55 + 0.45 * Math.min(1, ((ef.r + tr) / ef.area) ** 2); return d * ef.n * f; }
    case 'spin': return d * 3 * ef.dur * (big ? 0.85 : 0.6);
    default: return 0;
  }
}
// charged attack (hold ATTACK): normal attacks keep repeating while the ring fills, then the power attack (mult x a basic
// hit) replaces one attack. Cycling full charges gives (full + mult * cd) / (full + cd) of the tapping damage; a kid charges
// about A.chargeUse of the time.
const chargeCycle = (h) => (D.CHARGE.full + D.CHARGE.mult[2] * h.cd) / (D.CHARGE.full + h.cd * D.CHARGE.recover);
const chargeGain = (h) => 1 + A.chargeUse * (chargeCycle(h) - 1);
// player damage per second on one target + utility (guard, heal per second)
function playerOffense(P, st, mob, big) {
  const h = HEROES[P.hero], em = R.elemMult(P, st, P.elem, mob);
  const critM = 1 + Math.min(100, st.crit) / 100 * 0.7, expose = 1;
  // weapon perks (+7 element strike, +10 finisher) add a little expected damage per basic attack
  let basicHit = st.atk * (h.style === 'bomb' ? 1.2 : 1) * em.m * (1 + R.weaponPerkDmg(P.hero, P.equip.weapon ? P.equip.weapon.enh || 0 : 0));
  if (mob.armor && em.tag !== 'weak') basicHit *= 0.55;
  const up = big ? A.basicUp.big : A.basicUp.mob;
  let basicDps = basicHit * critM / h.cd * up * chargeGain(h);
  let skillDps = 0, atkBuff = 0, guard = 0, healPs = 0, regenPs = 0;
  for (let i = 0; i < 4; i++) {
    const rank = P.skills[i]; if (!rank) continue;
    const info = R.skillInfo(P.hero, i, rank), cd = R.skillCd(P, i, st), mul = info.ult && st.awakened ? 1.25 : 1;
    for (const ef of info.e) {
      skillDps += effectDamage(ef, st.atk * mul, mob.r || (big ? 2.2 : 0.8), big) * em.m * critM / cd * A.skillUse;
      if (ef.kind === 'buff') { const upt = Math.min(1, ef.dur / cd) * A.skillUse; atkBuff += (ef.atk || 0) * upt; guard += (ef.guard || 0) * upt; regenPs += (ef.regen || 0) * upt; }
      if (ef.kind === 'heal') healPs += ef.pct / cd * A.skillUse;
    }
  }
  let petDps = 0;
  if (P.pet) { const c = D.COMPANIONS[P.pet.kind], pm = R.elemMult(P, st, c.elem, mob).m; petDps = D.petAtk(P.pet.lvl) * (st.awakened ? 1.1 : 1) * pm * critM / 1.4 * 0.75; }
  const dps = (basicDps + skillDps) * (1 + atkBuff) + petDps;
  return { basicHit, dps, basicDps, skillDps, petDps, guard: Math.min(0.9, guard), healPs: healPs + regenPs, elemTag: em.tag };
}
// monster damage per second on the hero (expected, with the kid's dodge rate)
function mobOffense(P, st, mob, kind, guard = 0) {
  const per = (raw) => Math.max(1, raw * R.elemDefMult(st, P.elem, mob.elem) * (1 - Math.max(st.guard, guard)) - st.def);
  const atk = mob.atk || (kind === 'mob' ? 'bite' : mob.fly || ['shot', 'spread', 'lob', 'beam'].includes(mob.moves && mob.moves[0]) ? 'shot' : 'bite');
  const big = kind !== 'mob';
  const melee = HEROES[P.hero].style === 'melee';
  const landB = atk === 'bite' && !melee ? A.biteRanged : (A.land[atk] ?? 0.5);
  let dps = per(mob.dmg * MOVE_MULT(atk, kind)) * landB / ((ATK_CD[atk] || 2) * (big ? 0.7 : 1));
  if (mob.moves && big) {
    const moveCd = kind === 'mini' ? 4.7 : 3.96;
    const ms = mob.moves.map((k) => per(mob.dmg * MOVE_MULT(k, kind)) * (MOVE_MULT(k, kind) ? (A.land[k] ?? 0.5) : 0));
    dps += avg(ms) / moveCd;
    // a guardian spends time on its big moves, which delays its basic attacks a little
    dps *= 0.85;
  } else if (mob.alt && ['slam', 'spread', 'spin', 'pull'].includes(mob.alt)) dps += per(mob.dmg * MOVE_MULT(mob.alt, kind)) * (A.land[mob.alt] ?? 0.5) / (mob.altCd || 7);
  if (mob.summon || (mob.moves || []).includes('summon')) dps *= 1 + A.summonPressure;
  if (mob.hit === 'burn' || mob.hit === 'poison') dps *= 1.08;
  return dps;
}
// one fight: hero P vs a monster def at level lvl of kind
function fight(P, def, lvl, kind, party = 1) {
  const st = R.calcStats(P);
  const ms = R.mobStats(lvl, def, kind);
  const hpMul = kind === 'boss' ? 1 + 0.8 * (party - 1) : kind === 'mob' ? 1 + 0.25 * (party - 1) : 1 + 0.7 * (party - 1); // main.js summonBoss / spawn: mates near add 25% to ordinary monsters
  const mob = { ...def, elem: def.elem === 'random' ? 'none' : def.elem, dmg: ms.dmg, r: kind === 'mob' ? 0.8 : 2.2 };
  const big = kind !== 'mob';
  // a kid fights with the hero's own element and only switches when the monster resists it or is immune
  const home = HEROES[P.hero].elem, tag = R.elemMult(P, st, home, mob).tag;
  P.elem = home;
  if ((tag === 'immune' || tag === 'resist') && P.elems.length > 1) P.elem = P.elems.reduce((b, e) => (R.elemMult(P, st, e, mob).m > R.elemMult(P, st, b, mob).m ? e : b), home);
  const off = playerOffense(P, st, mob, big);
  const hp = ms.hp * hpMul;
  const ttk = hp / (off.dps * party);
  const inc = mobOffense(P, st, mob, kind, off.guard) / party;   // in a party the monster spreads its attacks
  const net = inc - off.healPs * st.maxHp;
  const ttd = net > 0 ? st.maxHp / net : Infinity;
  return { st, ms, hp, off, ttk, inc, ttd, hits: hp / off.basicHit, lvl };
}
// potions needed to survive a fight of length ttk taking inc dps (grade matched to the level)
function potionsFor(f, P) {
  const it = ITEMS[D.healId(P.level)], heal = it.use.heal * R.potency(P, it) * f.st.maxHp;
  const taken = Math.max(0, f.inc - f.off.healPs * f.st.maxHp) * f.ttk;
  return Math.max(0, Math.ceil((taken - f.st.maxHp * 0.85) / heal));
}

// ------------------------------------------------------------------ the typical player's journey
function simulate(hero) {
  const P = R.newState(hero); P.coins = 0;
  const steps = D.buildQuest();
  const gear = { wt: 0, wg: false, we: 0, at: -1, ae: 0, acc: null, ore: 0 };
  let unlocked = 1, elems = [HEROES[hero].elem], trials = [], spSpent = 0, petLvl = 0, petXp = 0;
  const log = [];
  const income = () => ({ kills: 0, quests: 0, chests: 0, bounty: 0, sales: 0 });
  const st = () => R.calcStats(snapshot());
  const snapshot = () => makeP(hero, { level: P.level, wt: gear.wt, wId: `w_${hero}_${gear.wt}${gear.wg ? 'g' : ''}`, we: gear.we, at: gear.at, ae: gear.ae, acc: gear.acc,
    elems, trials, unlocked, sp: P.sp + spSpent, petLvl, mastery: Math.min(400, P.counts.kills * 1.2) });
  const xpMul = () => 1 + (R.calcStats(snapshot()).xp || 0) / 100;
  let xsrc = null, cz = 0;
  const addXp = (n, pet = true, src = 'kills') => { if (pet && R.catchUpXp) n *= R.catchUpXp(P, cz); if (xsrc) xsrc[src] = (xsrc[src] || 0) + n * xpMul(); R.gainXp(P, n * xpMul()); if (pet && petLvl) { petXp += n * 0.6; while (petLvl < D.PET_MAX && petXp >= D.petNeed(petLvl)) { petXp -= D.petNeed(petLvl); petLvl++; } } };
  for (let c = 0; c < 10; c++) {
    const z = STORY[c], L = zoneLevel(z), t = c, inc = income(), spend = { potions: 0, gear: 0, enhance: 0, inn: 0, death: 0 };
    const row = { c, z, L, lvlIn: P.level, coinsIn: P.coins, xsrc: {} }; xsrc = row.xsrc; cz = z;
    const chSteps = steps.filter((s) => s.ch === c);
    let killsLeft = A.kills[c], dmgTaken = 0, potsUsed = 0;
    const killMobs = (n) => {
      for (let i = 0; i < n; i++) {
        const mi = i % 3, def = ZONE_INFO[z].mobs[mi], night = (i % 4) === 3 && A.night > 0;
        const lvl = L + 2 + (night ? 1 : 0), ms = R.mobStats(lvl, def, 'mob');
        addXp(ms.xp * (night ? 1.25 : 1));
        const coin = ms.coins * (1 + (st().coin || 0) / 100); P.coins += coin; inc.kills += coin;
        P.counts.kills++;
        // expected drops
        if (def.drop) { const v = R.sellPrice({ id: def.drop }) * 0.45 * A.sellMaterials; P.coins += v; inc.sales += v; }
        gear.ore += 0.03;
        if (Math.random) { /* expected values only */ }
        const potDrop = 0.05; P._pots = (P._pots || 0) + potDrop;
        // damage taken and potions drunk
        const f = fight(snapshot(), def, lvl, 'mob');
        const taken = Math.max(0, f.inc - f.off.healPs * f.st.maxHp) * Math.min(f.ttk, 30);
        dmgTaken += taken;
        const it = ITEMS[D.healId(P.level)], heal = it.use.heal * f.st.maxHp;
        potsUsed += taken * A.potHealShare / heal;
      }
      killsLeft -= n;
    };
    const doMini = (i) => {
      const def = ZONE_INFO[z].minis[i], ms = R.mobStats(R.mobLevel(z, 'mini'), def, 'mini'); addXp(ms.xp, true, 'minis'); P.coins += ms.coins; inc.kills += ms.coins; gear.ore += 3; P._pots = (P._pots || 0) + 2;
      const f = fight(snapshot(), def, R.mobLevel(z, 'mini'), 'mini'); potsUsed += potionsFor(f, snapshot()); return f;
    };
    const doBoss = () => {
      const def = ZONE_INFO[z].boss, BL = R.mobLevel(z, 'boss'), ms = R.mobStats(BL, def, 'boss');
      row.snapBoss = snapshot(); const f = fight(snapshot(), def, BL, 'boss'); row.boss = f; row.bossPots = potionsFor(f, snapshot()); potsUsed += row.bossPots;
      row.lvlBoss = P.level; row.gearBoss = `${gear.wg ? 'G' : 'W'}${gear.wt}+${gear.we} A${gear.at}+${gear.ae}`;
      addXp(ms.xp, true, 'boss'); P.coins += ms.coins; inc.kills += ms.coins; gear.ore += 5; P._pots = (P._pots || 0) + 3;
    };
    const grantStep = (s) => {
      if (s.xp) addXp(R.storyXp ? R.storyXp(P, s) : s.xp, false, 'story');
      if (s.coins) { P.coins += s.coins; inc.quests += s.coins; }
      if (s.sp) P.sp += s.sp;
      for (const tok of s.items || []) {
        const { id, n } = R.resolveReward(P, tok), it = ITEMS[id]; if (!it) continue;
        if (it.type === 'weapon' && it.tier >= gear.wt && P.level >= it.lvl) {
          const better = R.entryStats({ id }).atk > R.entryStats({ id: `w_${hero}_${gear.wt}${gear.wg ? 'g' : ''}`, enh: gear.we }).atk;
          if (better) { gear.wt = it.tier; gear.wg = !!it.guardian; gear.we = 0; }
        } else if (it.type === 'weapon') row.note = (row.note || '') + ` ${id} needs lvl ${it.lvl}`;
        if (it.type === 'armor' && it.tier > gear.at) { if (P.level >= it.lvl) { gear.at = it.tier; gear.ae = 0; } else row.note = (row.note || '') + ` ${id} needs lvl ${it.lvl}`; }
        if (it.potion) P._pots = (P._pots || 0) + n;
      }
      if (s.unlock !== undefined) unlocked = Math.max(unlocked, s.unlock + 1);
      if (s.pet) petLvl = 1;
    };
    // walk the chapter's story steps, fitting the roaming kills in between
    for (const s of chSteps) {
      if (s.type === 'kill') killMobs(Math.max(s.n, Math.round(A.kills[c] * 0.35)));
      if (s.type === 'mini') { killMobs(Math.round(killsLeft * 0.45)); row.mini = doMini(s.i); }
      if (s.type === 'trial' || (s.type === 'mini' && A.trials && c >= 2 && c <= 4)) {
        const e = s.elem || ['earth', 'fire', 'water', 'wind'][CHAPTER[z] - 1];
        if (!trials.includes(e)) {
          const av = AVATARS[e], lvl = Math.max(av.lvl, Math.min(P.level, av.lvl + 6)), ms = R.mobStats(lvl, av, 'avatar');
          row.avatar = fight(snapshot(), av, lvl, 'avatar');
          addXp(ms.xp, true, 'trials'); trials.push(e);
          const tmp = { ...P, elems: [...elems], trials: [...trials.slice(0, -1)] }; const res = R.passTrial(tmp, e); elems = tmp.elems;
          if (trials.length === 4) { P.sp += 3 + 5; addXp(3000, false, 'trials'); gear.acc = 'acc_four'; } // awakening + The Four Temples quest
        }
      }
      if (s.type === 'boss') { killMobs(killsLeft); doBoss(); }
      // keeper reward: also the moment the player visits the merchant
      grantStep(s);
      if (s.type === 'talk' && s.items && s.items.some((x) => x.startsWith('W:'))) shop();
    }
    if (c === 0) shop();
    // side quests: supplies + the second mini boss; chests; bounties
    if (A.sides) {
      for (const q of D.SIDE.filter((q) => q.zone === z && (q.id === 'mat' + z || q.id === 'mini' + z))) {
        if (q.type === 'mini') { row.mini2 = doMini(1); }
        addXp(q.reward.xp || 0, false, 'side'); P.coins += q.reward.coins || 0; inc.quests += q.reward.coins || 0; P.sp += q.reward.sp || 0;
        if (q.type === 'collect') { P.coins -= R.sellPrice({ id: q.item }) * 6 * A.sellMaterials; inc.sales -= R.sellPrice({ id: q.item }) * 6 * A.sellMaterials; }
      }
    }
    for (let i = 0; i < A.chests; i++) { const v = 20 + 30 * t + 6; P.coins += v; inc.chests += v; addXp(Math.round(xpNeed(L) * 0.12), false, 'chests'); gear.ore += 0.3 * 3; P._pots = (P._pots || 0) + 1.4; }
    if (c >= 2) for (let i = 0; i < A.bounties; i++) { const b = R.bounties(z, 1)[1]; P.coins += b.coins; inc.bounty += b.coins; addXp(b.xp, false, 'bounty'); P.sp += b.sp; }
    // spending: potions beyond the free ones, inns, defeats
    const potPrice = ITEMS[D.healId(P.level)].price;
    const free = P._pots || 0; P._pots = Math.max(0, free - potsUsed);
    const buyPots = Math.max(0, Math.ceil(potsUsed - free)); spend.potions = buyPots * potPrice; P.coins -= spend.potions;
    if (c > 0) { const ic = Math.round(6 + 2.2 * L) * A.innPerCh; spend.inn = ic; P.coins -= ic; }
    spend.death = R.deathCost(P) * A.deathsPerCh; P.coins -= spend.death;
    shop();
    function shop() {
      // armour of this chapter's tier if the hero has none yet
      const aid = `a_${t}_${HEROES[hero].gear}`;
      if (gear.at < t && P.level >= ITEMS[aid].lvl && P.coins >= ITEMS[aid].price + 40) { P.coins -= ITEMS[aid].price; spend.gear += ITEMS[aid].price; gear.at = t; gear.ae = 0; row.bought = (row.bought || '') + ' armour'; }
      // enhancements, weapon first
      for (const slot of ['w', 'a']) {
        for (let k = 0; k < 10; k++) {
          const e = slot === 'w' ? { id: `w_${hero}_${gear.wt}${gear.wg ? 'g' : ''}`, enh: gear.we } : gear.at >= 0 ? { id: `a_${gear.at}_${HEROES[hero].gear}`, enh: gear.ae } : null;
          if (!e || e.enh >= A.enhTarget) break;
          const cost = R.enhCost(e); if (!cost || P.coins < cost.coins + 60 || gear.ore < cost.n) break;
          P.coins -= cost.coins; spend.enhance += cost.coins; gear.ore -= cost.n; if (slot === 'w') gear.we++; else gear.ae++;
        }
      }
    }
    // spend SP (makeP spends it from the total)
    row.lvlOut = P.level; row.coinsOut = P.coins; row.inc = inc; row.spend = spend; row.potsUsed = potsUsed; row.dmgTaken = dmgTaken;
    row.gearOut = `${gear.wg ? 'G' : 'W'}${gear.wt}+${gear.we} A${gear.at}+${gear.ae}`; row.petLvl = petLvl; row.unlocked = unlocked; row.elems = elems.length;
    row.snapshot = snapshot();
    log.push(row);
  }
  return log;
}

// ------------------------------------------------------------------ report sections
const out = [];
const say = (...a) => out.push(a.join(' '));
const H = (t) => { say(''); say('== ' + t + ' ' + '='.repeat(Math.max(0, 100 - t.length))); };

function secXp() {
  H('XP curve pacing');
  const rows = [];
  for (let c = 0; c < 10; c++) {
    const z = STORY[c], L = zoneLevel(z), need = xpNeed(L + 4), mx = R.mobStats(L + 2, {}, 'mob').xp;
    const qxp = D.buildQuest().filter((s) => s.ch === c).reduce((s, q) => s + (q.xp || 0), 0);
    let span = 0; const next = c < 9 ? zoneLevel(STORY[c + 1]) : 100; for (let l = L; l < next; l++) span += xpNeed(l);
    rows.push([`${c + 1} ${ZONE_INFO[z].name.replace('Dimension of ', '')}`, L, next, need, mx, r1(need / mx), r0(span / 1000) + 'k', r0(qxp / span * 100) + '%', r0(span / mx)]);
  }
  say(table(['chapter', 'mob L', 'next L', 'xpNeed(L+4)', 'mob xp', 'kills/level', 'xp to next zone', 'story quest share', 'kills if no quests'], rows));
}

function secProg(logs) {
  H('Typical player progression (expected values; hero: ' + logs.hero + ')');
  const rows = logs.log.map((r) => [`${r.c + 1} ${ZONE_INFO[r.z].name.replace('Dimension of ', '')}`, r.L, R.mobLevel(r.z, 'boss'), r.lvlIn, r.lvlBoss, r.lvlOut, r.gearBoss, r.gearOut, r.petLvl, r0(r.coinsIn), r0(Object.values(r.inc).reduce((a, b) => a + b, 0)),
    r0(r.spend.potions), r0(r.spend.gear + r.spend.enhance), r0(r.spend.inn + r.spend.death), r0(r.coinsOut), r1(r.potsUsed), (r.bought || '') + (r.note || '')]);
  say(table(['chapter', 'mob L', 'boss L', 'lvl in', 'lvl@boss', 'lvl out', 'gear@boss', 'gear out', 'pet', 'coins in', 'earned', 'potions', 'gear+enh', 'inn+death', 'coins out', 'pots used', 'notes'], rows));
  say('');
  say('Where the xp comes from (share of the chapter\'s xp):');
  const src = ['kills', 'minis', 'boss', 'story', 'side', 'trials', 'chests', 'bounty'];
  say(table(['chapter', 'total xp', ...src], logs.log.map((r) => { const t = Object.values(r.xsrc).reduce((a, b) => a + b, 0); return [`ch${r.c + 1}`, r0(t), ...src.map((k) => r0((r.xsrc[k] || 0) / t * 100) + '%')]; })));
  for (const r of logs.log) {
    if (r.lvlBoss < r.L + 2) flag('prog', `${logs.hero} ch${r.c + 1}: reaches the guardian at level ${r.lvlBoss}, guardian is ${R.mobLevel(r.z, 'boss')} (zone base ${r.L}) — under-levelled, will need to grind`);
    if (r.c < 9 && r.lvlOut > zoneLevel(STORY[r.c + 1]) + 6) flag('prog', `${logs.hero} ch${r.c + 1}: leaves at level ${r.lvlOut}, next zone base ${zoneLevel(STORY[r.c + 1])} — over-levelled`);
    if (r.coinsOut < 0) flag('econ', `${logs.hero} ch${r.c + 1}: coins go negative (${r0(r.coinsOut)}) — cannot afford potions/inns from normal play`);
  }
}

function secCombat(all) {
  H('Combat: an on-level hero (from the progression sim) vs each dimension — seconds');
  say('mobH = basic hits per monster, mobK = monster time-to-kill, mobD = time for one monster to down the hero,');
  say('mini/boss K = time-to-kill solo, D = time-to-die without potions, pots = potions to win solo. Neutral element.');
  for (let c = 0; c < 10; c++) {
    const z = STORY[c], L = zoneLevel(z), zi = ZONE_INFO[z];
    const rows = [];
    for (const hero of HERO_ORDER) {
      const r = all[hero][c], P = r.snapBoss;
      const mobF = zi.mobs.slice(0, 3).map((d) => fight(P, d, L + 2, 'mob'));
      const ML = R.mobLevel(z, 'mini'), mini = fight(P, zi.minis[0], ML, 'mini'), mini2 = fight(P, zi.minis[1], ML, 'mini');
      const BL = R.mobLevel(z, 'boss'), boss = fight(P, zi.boss, BL, 'boss'), boss3 = fight(P, zi.boss, BL, 'boss', 3);
      const bp = potionsFor(boss, P);
      rows.push([hero, P.level, r1(avg(mobF.map((f) => f.hits))), r1(avg(mobF.map((f) => f.ttk))), rt(avg(mobF.map((f) => f.ttd))), r0(avg([mini.ttk, mini2.ttk])), rt(avg([mini.ttd, mini2.ttd])),
        r0(boss.ttk), rt(boss.ttd), bp, r0(boss3.ttk), r0(boss.st.maxHp), r0(boss.st.atk), r0(boss.off.dps)]);
      r._c = { mobF, mini, boss, bp };
    }
    say('');
    say(`Chapter ${c + 1}: ${zi.name} — monsters L${L}-${L + 4}, minis L${L + 5}, ${zi.boss.name.split(',')[0]} L${R.mobLevel(z, 'boss')}`);
    say(table(['hero', 'lvl', 'mobH', 'mobK', 'mobD', 'miniK', 'miniD', 'bossK', 'bossD', 'pots', 'boss K (3p)', 'hp', 'atk', 'dps'], rows));
    const bk = rows.map((r) => r[7]), mh = rows.map((r) => r[2]), md = rows.map((r) => r[4]), bp = rows.map((r) => r[9]), mk = rows.map((r) => r[5]);
    const am = r1(avg(mh)); if (am < TARGET.mobHits[0] || am > TARGET.mobHits[1]) flag('combat', `ch${c + 1} ${zi.name}: monsters take ${r1(am)} basic hits on average (target ${TARGET.mobHits.join('-')})`);
    const ab = avg(bk); if (ab < TARGET.bossTtk[0] || ab > TARGET.bossTtk[1]) flag('combat', `ch${c + 1} ${zi.boss.name.split(',')[0]}: solo kill takes ${r0(ab)} s on average (target ${TARGET.bossTtk.join('-')} s; range ${Math.min(...bk)}-${Math.max(...bk)})`);
    if (Math.max(...bp) > TARGET.bossPots) flag('combat', `ch${c + 1} ${zi.boss.name.split(',')[0]}: up to ${Math.max(...bp)} potions needed solo (${rows.find((r) => r[9] === Math.max(...bp))[0]})`);
    if (Math.min(...md) < TARGET.mobTtd) flag('combat', `ch${c + 1}: one monster downs ${rows.find((r) => r[4] === Math.min(...md))[0]} in ${Math.min(...md)} s`);
    const amk = avg(mk); if (amk < TARGET.miniTtk[0] || amk > TARGET.miniTtk[1]) flag('combat', `ch${c + 1} mini bosses: ${r0(amk)} s on average (target ${TARGET.miniTtk.join('-')} s)`);
  }
  // spike check: boss time and potions from chapter to chapter
  const bossAvg = [], potAvg = [];
  for (let c = 0; c < 10; c++) { bossAvg.push(avg(HERO_ORDER.map((h) => all[h][c]._c.boss.ttk))); potAvg.push(avg(HERO_ORDER.map((h) => all[h][c]._c.bp))); }
  say('');
  say(table(['', ...STORY.map((z, c) => `ch${c + 1}`)], [['boss K avg', ...bossAvg.map(r0)], ['boss pots avg', ...potAvg.map(r1)],
    ['mob hits avg', ...STORY.map((z, c) => r1(avg(HERO_ORDER.map((h) => avg(all[h][c]._c.mobF.map((f) => f.hits))))))],
    ['mob D avg', ...STORY.map((z, c) => rt(avg(HERO_ORDER.map((h) => avg(all[h][c]._c.mobF.map((f) => f.ttd))))))]]));
  for (let c = 1; c < 10; c++) if (bossAvg[c] > bossAvg[c - 1] * 1.6 || potAvg[c] > potAvg[c - 1] + 3) flag('combat', `difficulty spike ch${c} -> ch${c + 1}: boss ${r0(bossAvg[c - 1])}s/${r1(potAvg[c - 1])} pots -> ${r0(bossAvg[c])}s/${r1(potAvg[c])} pots`);
  // temple trials (avatars), fought when the hero first passes their dimension
  say('');
  say('Temple trials (Avatar fights, solo): K / D seconds');
  const arows = [];
  for (let c = 1; c <= 4; c++) {
    const e = ['earth', 'fire', 'water', 'wind'][c - 1], av = AVATARS[e];
    arows.push([av.name, ...HERO_ORDER.map((h) => { const f = all[h][c].avatar; return f ? `L${f.lvl} ${r0(f.ttk)}/${rt(f.ttd)}` : '-'; })]);
    const ks = HERO_ORDER.map((h) => all[h][c].avatar).filter(Boolean);
    if (ks.length && avg(ks.map((f) => f.ttk)) > 90) flag('combat', `${av.name}: ${r0(avg(ks.map((f) => f.ttk)))} s on average`);
    if (ks.some((f) => f.ttd < f.ttk * 0.4)) flag('combat', `${av.name}: some heroes fall long before winning (needs many potions)`);
  }
  say(table(['trial', ...HERO_ORDER], arows));
  // hero spread
  for (let c = 0; c < 10; c++) {
    const ks = HERO_ORDER.map((h) => all[h][c]._c.boss.ttk), lo = Math.min(...ks), hi = Math.max(...ks);
    if (hi > lo * 3) flag('combat', `ch${c + 1}: guardian time differs a lot between heroes: ${HERO_ORDER[ks.indexOf(lo)]} ${r0(lo)} s vs ${HERO_ORDER[ks.indexOf(hi)]} ${r0(hi)} s`);
  }
}

function secHeroes(all) {
  H('Hero power vs a neutral guardian (same chapter, level and gear tier; relative to the average hero)');
  say('dps = single-target damage per second (basic, skills, companion), surv = seconds a neutral guardian needs to down the hero.');
  const rows = [], dummy = (z) => ({ ...ZONE_INFO[z].boss, elem: 'none', armor: false, immune: null });
  for (const c of [1, 3, 5, 7, 9]) {
    const z = STORY[c], BL = R.mobLevel(z, 'boss'), fs = HERO_ORDER.map((h) => fight(all[h][c].snapBoss, dummy(z), BL, 'boss'));
    const md = avg(fs.map((f) => f.off.dps)), mt = avg(fs.map((f) => Math.min(f.ttd, 600)));
    rows.push([`ch${c + 1}`, ...fs.map((f) => `${r1(f.off.dps / md)}/${rt(f.ttd)}`)]);
    fs.forEach((f, i) => { if (f.off.dps / md < 0.65 || f.off.dps / md > 1.5) flag('heroes', `ch${c + 1}: ${HERO_ORDER[i]} deals ${r1(f.off.dps / md)}x the average hero's single-target damage`); });
  }
  say(table(['chapter', ...HERO_ORDER.map((h) => h + ' dps/surv')], rows));
}

function secPerks(all) {
  H('Weapon perks: the basic attack at +3 / +5 / +7 / +10 (the typical player above enhances to +' + A.enhTarget + ')');
  say('Single-target extra per basic attack from the perks (reach, area and looks add nothing here), and the change in the');
  say('hero\'s whole damage per second and in guardian time when the weapon is at +10 instead of +' + A.enhTarget + ' (same hero otherwise).');
  const rows = [];
  for (const h of HERO_ORDER) {
    const extra = [3, 5, 7, 10].map((e) => `+${r0(R.weaponPerkDmg(h, e) * 100)}%`);
    const c = 5, z = STORY[c], BL = R.mobLevel(z, 'boss'), def = { ...ZONE_INFO[z].boss, elem: 'none', armor: false, immune: null }, P0 = all[h][c].snapBoss;
    const P10 = JSON.parse(JSON.stringify(P0)); P10.equip.weapon.enh = 10;
    const f0 = fight(P0, def, BL, 'boss'), f10 = fight(P10, def, BL, 'boss');
    // the same +10 weapon without its perks: perks' own share
    const save = R.weaponPerkDmg(h, 10), fNo = { dps: f10.off.dps - f10.off.basicDps * save / (1 + save) };
    rows.push([h, ...extra, `${r0((f10.off.dps / f0.off.dps - 1) * 100)}%`, `${r0((f10.off.dps / fNo.dps - 1) * 100)}%`, `${r0(f0.ttk)} -> ${r0(f10.ttk)} s`, `+${r0((chargeCycle(HEROES[h]) - 1) * 100)}% / +${r0((chargeGain(HEROES[h]) - 1) * 100)}%`]);
    if (f10.off.dps / fNo.dps > 1.12) flag('perks', `${h}: weapon perks add ${r0((f10.off.dps / fNo.dps - 1) * 100)}% to total damage at +10 (aim: modest, under 12%)`);
  }
  say(table(['hero', 'perk dmg +3', '+5', '+7', '+10', 'dps +' + A.enhTarget + ' -> +10 (ch6)', 'of which perks', 'ch6 guardian', 'charge: always / typical'], rows));
  say('charge = basic damage when every attack cycle is a full charge (always) and at the model\'s ' + r0(A.chargeUse * 100) + '% use (typical, included everywhere above).');
}

function secSensitivity() {
  H('Other kinds of players (leo): level at the guardian, guardian time and potions');
  const variants = [
    ['typical (the model above)', {}],
    ['skips side quests and bounties', { sides: false, bounties: 0 }],
    ['story only: no side quests, optional trials or bounties, 60% of the monsters', { sides: false, trials: false, bounties: 0, kills: A.kills.map((k) => Math.round(k * 0.6)), chests: 2 }],
    ['explorer: 50% more monsters, all extras', { kills: A.kills.map((k) => Math.round(k * 1.5)), chests: 6, bounties: 2 }],
  ];
  const rows = [];
  for (const [name, o] of variants) {
    const keep = { ...A }; Object.assign(A, o);
    const log = simulate('leo');
    Object.assign(A, keep);
    rows.push([name, ...log.map((r) => { const BL = R.mobLevel(r.z, 'boss'), f = r.boss; return `${r.lvlBoss}/${BL} ${r0(f.ttk)}s ${r.bossPots}p`; })]);
    if (name.startsWith('skips')) for (const r of log) if (r.boss.ttk > 150 || r.bossPots > TARGET.bossPots) flag('prog', `player who skips side quests, ch${r.c + 1}: guardian takes ${r0(r.boss.ttk)} s and ${r.bossPots} potions at level ${r.lvlBoss}`);
  }
  say('cell = hero level / guardian level, solo time, potions');
  say(table(['player', ...STORY.map((z, c) => `ch${c + 1}`)], rows, ['l', ...STORY.map(() => 'l')]));
}

function secTitans(all) {
  H('Titans (potion-only areas) — level, time to kill, potions solo; party of 3');
  const rows = [];
  for (const z of Object.keys(SPECIAL).map(Number)) {
    const sp = SPECIAL[z], c = CHAPTER[z], L = zoneLevel(z), lvl = R.mobLevel(z, 'titan');
    for (const at of ['boss', 'end']) {
      const ks = [], ds = [], ps = [], k3 = [], p3 = [], spk = [], spd = [];
      for (const hero of HERO_ORDER) {
        const r = all[hero][c], P = at === 'boss' ? r.snapBoss : r.snapshot;
        const f = fight(P, sp.boss, lvl, 'titan'), f3 = fight(P, sp.boss, lvl, 'titan', 3);
        ks.push(f.ttk); ds.push(f.ttd); ps.push(potionsFor(f, P)); k3.push(f3.ttk); p3.push(potionsFor(f3, P));
        const m = fight(P, sp.mobs[0], L + 4, 'mob'); spk.push(m.hits); spd.push(m.ttd);
      }
      const P0 = all.leo[c]; const lv = at === 'boss' ? P0.lvlBoss : P0.lvlOut;
      rows.push([`${sp.boss.name.split(',')[0]} (${ZONE_INFO[z].name.replace('Dimension of ', '')})`, at === 'boss' ? 'at guardian' : 'chapter end', lv, lvl, r1(avg(spk)), rt(avg(spd)), r0(avg(ks)), rt(avg(ds)), r1(avg(ps)), Math.max(...ps), r0(avg(k3)), r1(avg(p3))]);
      if (at === 'end' && Math.max(...ps) > TARGET.titanPots) flag('titan', `${sp.boss.name.split(',')[0]}: up to ${Math.max(...ps)} potions solo at chapter end`);
      if (at === 'end' && avg(ks) > 240) flag('titan', `${sp.boss.name.split(',')[0]}: ${r0(avg(ks))} s solo at chapter end`);
    }
  }
  // Storm Rift Horror (party only: 2+ heroes)
  for (const c of [1, 4, 7, 9]) {
    const z = STORY[c], lvl = R.mobLevel(z, 'rift'), k2 = [], k3 = [], p2 = [];
    for (const hero of HERO_ORDER) { const P = all[hero][c].snapBoss, f2 = fight(P, D.RIFT_HORROR, lvl, 'rift', 2), f3 = fight(P, D.RIFT_HORROR, lvl, 'rift', 3); k2.push(f2.ttk); k3.push(f3.ttk); p2.push(potionsFor(f2, P)); }
    rows.push([`Rift Horror (${ZONE_INFO[z].name.replace('Dimension of ', '')})`, 'party only', all.leo[c].lvlBoss, lvl, '-', '-', '-', '-', `2p: ${r1(avg(p2))}`, Math.max(...p2), `${r0(avg(k2))} (2p) ${r0(avg(k3))}`, '-']);
  }
  say(table(['titan', 'when', 'hero lvl', 'titan L', 'area mob hits', 'area mob D', 'solo K', 'solo D', 'pots avg', 'pots max', '3p K', '3p pots each'], rows));
}

// Battle Arena: a hero at the stage's recommended level (the end-of-chapter snapshot closest to it, levelled to it)
function secArena(all) {
  H('Battle Arena — boss health and time to beat at the recommended level, with the Fervor a run from the last checkpoint has built (solo, party of 3, party of 5)');
  const rows = [], snapAt = (hero, lv) => {
    const L = all[hero]; let r = L[0]; for (const x of L) if (Math.abs(x.lvlOut - lv) <= Math.abs(r.lvlOut - lv)) r = x;
    const P = JSON.parse(JSON.stringify(r.snapshot)); P.level = Math.max(P.level, lv); return P;
  };
  for (const s of [1, 5, 10, 20, 25, 30, 40, 50, 60, 75, 90, 100, 110, 125, 140, 150]) {
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
    const st = AR.stage(s), def = AR.arenaDef(st.code), ks = [], k3 = [], k5 = [], ds = [], hp = [];
    for (const hero of HERO_ORDER) {
      const P = snapAt(hero, st.rec), stt = R.calcStats(P), ms = R.mobStats(st.lvl, def, 'boss');
      const mob = { ...def, elem: def.cycle ? 'none' : def.elem, dmg: Math.min(ms.dmg * st.M, stt.maxHp * AR.HIT_CAP), r: 2.2 };
      P.elem = HEROES[hero].elem;
      const fv = 1 + AR.fervor((s - 1) % 10), off = playerOffense(P, stt, mob, true), H1 = ms.hp * st.hpMul; // a run starts at a checkpoint (1, 11, 21 ...), so Fervor has built up by the stage's place after it
      off.dps *= fv;
      ks.push(H1 / off.dps); k3.push(H1 * AR.partyHp(3) / (3 * off.dps)); k5.push(H1 * AR.partyHp(5) / (5 * off.dps)); hp.push(H1);
      const inc = mobOffense(P, stt, mob, 'boss', off.guard) - off.healPs * stt.maxHp; ds.push(inc > 0 ? stt.maxHp / inc : Infinity);
    }
    // median across heroes: a hero whose element the boss is immune to swaps weapons rather than fighting on at zero
    rows.push([s, st.kind, st.name.split(',')[0], AR.powerTxt(s), st.lvl, st.rec, Math.round(hp[0] / 1000) + 'k', r0(med(ks)), r0(med(k3)), r0(med(k5)), rt(med(ds))]);
    const target = s <= 30 ? 150 : s <= 100 ? 240 : 420;
    if (med(k3) > target * 1.5) flag('arena', `stage ${s}: a party of 3 needs ${r0(med(k3))} s (target about ${target} s)`);
  }
  say(table(['stage', 'kind', 'boss', 'power', 'boss L', 'rec lvl', 'HP solo', 'solo s', '3p s', '5p s', 'solo falls in s'], rows));
}

function secEconomy(all) {
  H('Economy: income per chapter vs what the right gear and potions cost (hero: leo; coins)');
  const rows = [];
  for (const r of all.leo) {
    const z = r.z, L = r.L, lvl = r.lvlBoss, inc = r.inc, total = Object.values(inc).reduce((a, b) => a + b, 0);
    const ms = R.mobStats(L + 2, {}, 'mob'), pot = ITEMS[D.healId(lvl)], might = ITEMS[D.brewId('might', lvl)], arm = ITEMS[`a_${r.c}_m`], acc = (D.SHOP_EXTRA[z] || []).filter((id) => ITEMS[id].type === 'accessory');
    rows.push([`${r.c + 1} ${ZONE_INFO[z].name.replace('Dimension of ', '')}`, ms.coins, r0(inc.kills), r0(inc.quests), r0(inc.chests), r0(inc.bounty), r0(inc.sales), r0(total),
      `${pot.id} ${pot.price} (${r1(pot.price / ms.coins)}k)`, `${might.price} (${r1(might.price / ms.coins)}k)`, `${arm.price} (${r1(arm.price / ms.coins)}k)`, acc.map((id) => `${ITEMS[id].price}`).join('/') || '-']);
    if (pot.price / ms.coins > 6) flag('econ', `ch${r.c + 1}: a ${pot.name} costs ${r1(pot.price / ms.coins)} monsters' coins`);
    if (might.price / ms.coins > 10) flag('econ', `ch${r.c + 1}: a ${might.name} costs ${r1(might.price / ms.coins)} monsters' coins`);
    if (arm.price > total * 0.6) flag('econ', `ch${r.c + 1}: ${arm.name} costs ${arm.price}, ${r0(arm.price / total * 100)}% of the chapter's income`);
  }
  say(table(['chapter', 'coins/mob', 'kills', 'quests', 'chests', 'bounty', 'sales', 'total', 'heal potion (k = kills)', 'Might brew', 'armour', 'shop accessories'], rows));
  say('');
  // brews: price in monster-coins at the start of each grade's range
  const brows = [];
  for (let g = 0; g < 5; g++) {
    const L = D.GRADES[g].lvl, ms = R.mobStats(Math.max(L, 1) + 2, {}, 'mob');
    brows.push([`${D.GRADES[g].name || 'Normal'} (L${L})`, ms.coins, ...Object.keys(D.BREWS).map((k) => r1(ITEMS[`${k}_${g + 1}`].price / ms.coins)), r1(ITEMS[D.healId(L)].price / ms.coins)]);
  }
  say('Brew and potion prices in monsters\' worth of coins at the start of each grade:');
  say(table(['grade', 'coins/mob', ...Object.keys(D.BREWS), 'heal'], brows));
  say('');
  // mounts, inns, deaths
  const mrows = [['mount_strider', 'Woods'], ['mount_wolf', 'Frost'], ['mount_drake', 'Lava']].map(([id, where]) => {
    const z = STORY.findIndex((zz) => (D.SHOP_EXTRA[zz] || []).includes(id)) ; const zz = STORY[z] ?? 0;
    const c = CHAPTER[(D.SHOP_EXTRA.findIndex((l) => l.includes(id)))];
    const r = c !== undefined ? all.leo[c] : null; const total = r ? Object.values(r.inc).reduce((a, b) => a + b, 0) : 0;
    return [ITEMS[id].name, ITEMS[id].price, c !== undefined ? `ch${c + 1}` : 'quest only', r ? r0(total) : '-', r ? r1(ITEMS[id].price / total) + ' chapters' : '-'];
  });
  say(table(['mount', 'price', 'sold in', 'chapter income', 'cost'], mrows));
  say('');
  const drows = all.leo.map((r) => [`ch${r.c + 1}`, r0(r.coinsOut), R.deathCost({ coins: r.coinsOut, level: r.lvlOut }), Math.round(6 + 2.2 * r.L), R.mobStats(r.L + 2, {}, 'mob').coins]);
  say(table(['chapter', 'coins held', 'defeat costs', 'inn', 'coins/mob'], drows));
  for (const r of all.leo) { const dc = R.deathCost({ coins: r.coinsOut, level: r.lvlOut }), m = R.mobStats(r.L + 2, {}, 'mob').coins; if (dc > 12 * m) flag('econ', `ch${r.c + 1}: a defeat costs ${dc} coins = ${r1(dc / m)} monsters (feels punishing)`); }
}

function secPotions() {
  H('Potion potency (share of full strength) by grade and hero level');
  const lv = [1, 10, 19, 20, 30, 39, 40, 50, 59, 60, 70, 79, 80, 90, 100];
  const rows = D.GRADES.map((g, i) => [`${g.name || 'Normal'} (L${g.lvl}) ${ITEMS[D.healId(g.lvl)].name}`, ...lv.map((L) => (L < g.lvl ? '-' : r0(R.potency({ level: L }, { lvl: g.lvl }) * 100)))]);
  say(table(['grade', ...lv.map((l) => 'L' + l)], rows));
  say('');
  // healing actually restored, as a share of max hp, by the potion merchants sell for the level
  const hr = [];
  for (const L of [1, 19, 20, 39, 40, 59, 60, 79, 80, 100]) {
    const P = makeP('leo', { level: L, wt: 0, at: 0 }), best = ITEMS[D.healId(L)], prev = ITEMS[D.healId(Math.max(1, D.GRADES[Math.max(0, D.gradeFor(L) - 1)].lvl))];
    hr.push(['L' + L, best.name, r0(best.use.heal * R.potency(P, best) * 100) + '%', prev.name, r0(prev.use.heal * R.potency(P, prev) * 100) + '%']);
  }
  say(table(['level', 'right grade', 'heals', 'one grade older', 'heals'], hr));
}

function secExploit() {
  H('Exploit checks');
  const lines = [];
  // 1. buy-then-sell in any shop, any level
  let bad = 0;
  for (const hero of HERO_ORDER) for (let z = 0; z < 10; z++) for (const L of [1, 20, 40, 60, 80, 100]) {
    const P = R.newState(hero); P.level = L;
    for (const id of R.shopStock(P, z, 9)) { const b = R.buyPrice(id), s = R.sellPrice({ id }); if (s >= b) { bad++; if (bad < 10) lines.push(`SELL>BUY ${id}: buy ${b}, sell ${s}`); } }
  }
  lines.push(`buy/sell: ${bad ? bad + ' items sell for at least their price' : 'every shop item sells for less than it costs (sell rate ' + D.SELL_RATE + ')'}`);
  if (bad) flag('exploit', `${bad} shop items can be sold for their price or more`);
  // 2. enhance-then-sell: enhancement raises the sell price by 25% of the base sell price per level
  let flips = 0;
  for (const id of Object.keys(ITEMS)) {
    const it = ITEMS[id]; if (!R.slotOf(it) || it.type === 'accessory' || !R.enhCost({ id, enh: 0 })) continue; // visible gear (wings, helmets...) is not enhanced
    for (let e = 0; e < D.MAX_ENH; e++) {
      const c = R.enhCost({ id, enh: e }), gain = R.sellPrice({ id, enh: e + 1 }) - R.sellPrice({ id, enh: e }), oreV = R.sellPrice({ id: c.ore }) * c.n;
      if (gain > c.coins + oreV) { flips++; if (flips < 6) lines.push(`ENH FLIP ${id} +${e}->+${e + 1}: costs ${c.coins} + ${c.n} ore (${oreV}), sells for ${gain} more`); }
    }
  }
  lines.push(`enhance-and-sell: ${flips ? flips + ' profitable steps' : 'never profitable'}`);
  if (flips) flag('exploit', `${flips} enhancement steps raise the sell price by more than they cost`);
  // 3. farming: seed price vs crop value
  for (const id of ['seed_wheat', 'seed_carrot', 'seed_pumpkin', 'seed_starfruit']) {
    const s = ITEMS[id], crop = ITEMS[s.gives], n = (s.yield[0] + s.yield[1]) / 2, v = n * R.sellPrice({ id: s.gives });
    const perHour = (v - s.price) * 8 * 3600 / s.grow;
    lines.push(`farm ${pad(id, 15)} seed ${lpad(s.price, 3)}  crop sells ${lpad(r1(v), 5)} (+${r1(v - s.price)} per plot, ${r0(perHour)} coins/hour with 8 plots if tended non-stop)`);
  }
  // 4. bounty / chest / rift coins vs a level-appropriate kill
  // 5. mount reward duplicates turn into coins
  lines.push(`a second copy of a mount reward pays ${Math.round(ITEMS.mount_strider.price * D.SELL_RATE)} coins (strider)`);
  // 6. potions bought in the city at a low level and sold later: same price, no gain
  // 7. shop items that are strictly worse than a cheaper one in the same shop
  for (let z = 0; z < 10; z++) {
    const st = R.shopStock({ ...R.newState('leo'), level: zoneLevel(z) + 5 }, z, CHAPTER[z]).filter((id) => ITEMS[id].type === 'accessory');
    for (const a of st) for (const b of st) {
      if (a === b) continue; const A_ = ITEMS[a], B_ = ITEMS[b];
      const sa = A_.stats, sb = B_.stats, keys = new Set([...Object.keys(sa), ...Object.keys(sb)]);
      if ([...keys].every((k) => typeof sa[k] !== 'object' && (sa[k] || 0) >= (sb[k] || 0)) && A_.price < B_.price) lines.push(`DOMINATED in zone ${z}: ${A_.name} (${A_.price}) beats ${B_.name} (${B_.price})`);
    }
  }
  say(lines.join('\n'));
}

function secAccessories(all) {
  H('Accessories and gear value (shop items)');
  const rows = [];
  for (const id of Object.keys(ITEMS)) {
    const it = ITEMS[id]; if (it.type !== 'accessory') continue;
    const sold = D.SHOP_EXTRA.map((l, z) => (l.includes(id) ? `ch${CHAPTER[z] + 1}` : '')).filter(Boolean).join(',') || '-';
    rows.push([id, it.name, it.lvl || 1, it.price, sold, R.statLines(it.stats).join(', ')]);
  }
  say(table(['id', 'name', 'lvl', 'price', 'shop', 'stats'], rows, ['l', 'l', 'r', 'r', 'l', 'l']));
  // weapon tier jumps
  say('');
  const w = [];
  for (let t = 0; t < 10; t++) { const a = ITEMS[`w_leo_${t}`], g = ITEMS[`w_leo_${t}g`], ar = ITEMS[`a_${t}_m`], ag = ITEMS[`a_${t}_g`]; w.push([t, D.TIERS[t], a.lvl, a.stats.atk, a.price, g.stats.atk, ar.stats.hp, ar.stats.def, ar.price, ag.stats.hp, ag.stats.def]); }
  say(table(['tier', 'name', 'lvl', 'weapon atk', 'price', 'guardian atk', 'mail hp', 'mail def', 'price', 'garb hp', 'garb def'], w));
  // visible gear: helmets, masks, boots (shops) and wings (level 30 gift, then the Wingwright), against a chapter's income (leo)
  say('');
  const income = (c) => { const r = all.leo[Math.max(0, Math.min(all.leo.length - 1, c))]; return r ? Object.values(r.inc).reduce((a, b) => a + b, 0) : 1; };
  const chapterAt = (lvl) => { let c = 0; all.leo.forEach((r, i) => { if (r.L <= lvl) c = i; }); return c; };
  const g = [];
  for (const id of D.GEAR_NET) {
    const it = ITEMS[id], z = D.SHOP_EXTRA.findIndex((l) => l.includes(id)), c = z >= 0 ? CHAPTER[z] : chapterAt(it.lvl || 1), share = it.price / income(c);
    g.push([id, it.type, it.lvl, it.price, z >= 0 ? `z${z} ch${c + 1}` : it.type === 'wings' ? 'gift / wingwright' : '-', r0(share * 100) + '%', R.statLines(it.stats).join(', '), (it.fn || []).join(' ')]);
    if (z >= 0 && share > 0.6) flag('gear', `${it.name} costs ${r0(share * 100)}% of chapter ${c + 1}'s income`);
  }
  say(table(['id', 'slot', 'lvl', 'price', 'sold', 'of ch. income', 'stats', 'powers'], g, ['l', 'l', 'r', 'r', 'l', 'r', 'l', 'l']));
  say('');
  const wt = [];
  for (let t = 2; t <= 4; t++) {
    const T = D.WING_TIERS[t], mats = T.cost.mats.reduce((n, [id, k]) => n + R.sellPrice({ id }) * k, 0), c = chapterAt(T.lvl), share = (T.cost.coins + mats) / income(c);
    wt.push([t, ITEMS[T.id].name, T.lvl, T.cost.coins, T.cost.mats.map(([id, k]) => `${k} ${id}`).join(' + '), r0(mats), `${r0(share * 100)}% of ch${c + 1}`, T.flight === 0 ? 'endless' : T.flight ? T.flight + ' s' : '-']);
    if (share > 1.5) flag('gear', `${ITEMS[T.id].name} cost ${r1(share)} chapters of income`);
  }
  say(table(['tier', 'wings', 'lvl', 'coins', 'materials', 'mat value', 'total', 'flight'], wt, ['r', 'l', 'r', 'r', 'l', 'r', 'r', 'l']));
}

// ------------------------------------------------------------------ main
const args = process.argv.slice(2);
const optVal = new Set(); args.forEach((a, i) => { if (a === '--hero') optVal.add(i + 1); if (a === '--why') { optVal.add(i + 1); optVal.add(i + 2); } });
const want = args.filter((a, i) => !a.startsWith('--') && !optVal.has(i));
const heroArg = (() => { const i = args.indexOf('--hero'); return i >= 0 ? args[i + 1] : 'leo'; })();
const onlyFlags = want.length === 1 && want[0] === 'flags';
const on = (s) => !want.length || onlyFlags || want.includes(s);
const all = {}; for (const h of HERO_ORDER) all[h] = simulate(h);
say('Adventure of Dimensions — balance report (node tools/balance.mjs)');
say('Model: expected values, solo play unless noted, neutral element, a kid who lands hits ~' + r0(A.basicUp.mob * 100) + '% of the time and dodges about half of the telegraphed attacks.');
if (on('xp')) secXp();
if (on('prog')) secProg({ hero: heroArg, log: all[heroArg] });
if (on('combat')) secCombat(all);
if (on('heroes')) secHeroes(all);
if (on('perks')) secPerks(all);
if (on('titans')) secTitans(all);
if (on('arena')) secArena(all);
if (on('players')) secSensitivity();
if (on('economy')) secEconomy(all);
if (on('potions')) secPotions();
if (on('gear')) secAccessories(all);
if (on('exploit')) secExploit();
if (onlyFlags) out.length = 2; // 'flags' alone: every section ran for its flags, print only the list
if (want.includes('flags') || !want.length) {
  // flags from sections that did not run are still computed
  if (want.length && !onlyFlags && !want.includes('prog')) secProgSilent();
  H(`Flags (${flags.length})`); say(flags.length ? flags.join('\n') : 'Everything is inside the targets.');
}
function secProgSilent() { const keep = out.length; secProg({ hero: heroArg, log: all[heroArg] }); out.length = keep; }
if (args.includes('--json')) console.log(JSON.stringify(Object.fromEntries(HERO_ORDER.map((h) => [h, all[h].map((r) => ({ c: r.c, lvlIn: r.lvlIn, lvlBoss: r.lvlBoss, lvlOut: r.lvlOut, coinsOut: r0(r.coinsOut), bossTtk: r._c ? r0(r._c.boss.ttk) : null, bossPots: r._c ? r._c.bp : null }))]))));
else console.log(out.join('\n'));
if (args.includes('--why')) {
  const h = args[args.indexOf('--why') + 1], c = +args[args.indexOf('--why') + 2] - 1, r = all[h][c], P = r.snapBoss;
  const f = fight(P, ZONE_INFO[STORY[c]].boss, R.mobLevel(STORY[c], 'boss'), 'boss');
  console.log(h, 'ch' + (c + 1), 'lvl', P.level, 'skills', P.skills, 'passives', JSON.stringify(P.passives), 'elem', P.elem, f.off.elemTag);
  console.log('atk', r1(f.st.atk), 'crit', f.st.crit, 'cdr', f.st.cdr, 'basicHit', r1(f.off.basicHit), 'basicDps', r0(f.off.basicDps), 'skillDps', r0(f.off.skillDps), 'petDps', r0(f.off.petDps), 'dps', r0(f.off.dps), 'boss hp', f.hp, 'inc', r0(f.inc), 'maxHp', f.st.maxHp);
}
