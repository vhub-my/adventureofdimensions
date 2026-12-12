// Adventure of Dimensions — quest hints and travel tips.
// applyHints(quest, world) gives every story step a kid-friendly `hint` (what to do, where, how), a `where`
// line for the quest book and two `stuck` hints, the second more explicit. They are built from the world's
// real positions, so a direction like "south-west of Fernhollow Camp" is always right.
// TravelTips shows a short, rate-limited tip while the hero travels: the way to the objective, a dimension
// above the hero's level, a potion-only place ahead, a waystone nearby.
// Pure logic: no DOM and no three.js (tools/questcheck.mjs loads it in Node).
import { VILLAGE } from './world/layout.js';
import { ZONE_INFO, AVATARS, TEMPLE_NAME, ITEMS, NPC_NAMES, SPECIAL, zoneLevel } from './data.js';

const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// compass word for a step of (dx, dz) on the map (north is -z)
export function compass(dx, dz) { const a = Math.atan2(dx, -dz); return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]; }
export function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
const CITY_NAME = 'Valley City';
const pt = (o) => (Array.isArray(o) ? [o[0], o[2] !== undefined ? o[2] : o[1]] : [o.x, o.z]);
const short = (n) => n.split(',')[0];
const KEYS = { talk: 'press E (or tap TALK)', use: 'press E (or tap the action button)', useShort: 'E, or the action button' };

export function applyHints(quest, world) {
  const city = world.city ? [world.city.cx, world.city.cz] : [VILLAGE[0] + 0.5, VILLAGE[1] + 0.5];
  const town = (z) => { const t = world.towns && world.towns[z]; return t ? [t.x, t.z] : null; };
  const zoneDir = (z) => { const t = town(z); return t ? compass(t[0] - city[0], t[1] - city[1]) : ''; };
  const inCityDir = (p) => { const d = dist(p, city); return d < 14 ? 'in the middle of the city' : `in the ${compass(p[0] - city[0], p[1] - city[1])} part of the city`; };
  const near = (p, z) => { const t = town(z), place = ZONE_INFO[z].place; if (!t) return `in the ${ZONE_INFO[z].name}`; const d = dist(p, t); return d < 30 ? `in ${place}` : `${compass(p[0] - t[0], p[1] - t[1])} of ${place}`; };
  const mouths = (world.caveMouths || []).map((m) => { const t = town(m.zone); return t ? `${compass(m.x - t[0], m.z - t[1])} of ${ZONE_INFO[m.zone].place} in the ${ZONE_INFO[m.zone].name.replace('Dimension of ', '')}` : 'in the hills'; });
  const caveWay = `The Caves are under the ground. Look for a cave mouth with lantern posts (${mouths.join('; or ') || 'in the Mountains'}) and walk down the tunnel.`;
  const travel = (z) => (z === 9 ? caveWay
    : z === 8 ? 'The Dimension of Shadow is reached through the Rift Gate in Valley City.'
      : DIRS.indexOf(zoneDir(z)) % 2 === 0 ? `The ${ZONE_INFO[z].name} is ${zoneDir(z)} of ${CITY_NAME}: leave by the ${zoneDir(z)} gate and follow the road.`
        : `The ${ZONE_INFO[z].name} is ${zoneDir(z)} of ${CITY_NAME}: leave the city and follow the road ${zoneDir(z)}.`);
  const wayTip = 'Touch every blue waystone you pass. Once a dimension\'s guardian is beaten, its waystones let you jump there in a blink.';
  const ritualHow = (z) => {
    const a = world.arenas[z], ar = ZONE_INFO[z].boss.arena || {}, node = ar.node || 'altar', n = a && a.nodes ? a.nodes.length : 1;
    if (!a || a.kind === 'touch') return `Walk up to the ${node} and ${KEYS.use} to call the guardian.`;
    if (a.kind === 'light') return `Light all ${n} ${node}s: stand next to each one and ${KEYS.use}.`;
    if (a.kind === 'break') return `When you step into the arena, ${n} ${node}s rise up. Hit them until every one breaks.`;
    return `Strike the ${node} (${KEYS.useShort}), then beat two waves of monsters.`;
  };
  const immuneTip = (z) => { const im = ZONE_INFO[z].boss.immune; return im ? ` It cannot be hurt by ${im.map((e) => e[0].toUpperCase() + e.slice(1)).join(' or ')}: switch your element first (Tab, or the round element button).` : ''; };
  const elemTip = (z) => { const e = ZONE_INFO[z].boss.elem; if (e === 'random' || ZONE_INFO[z].boss.cycle) return ' It keeps changing its element: look at the element shown beside its name and switch to the one that beats it.'; const beat = { fire: 'Water', water: 'Earth', earth: 'Wind', wind: 'Fire' }[e]; return beat ? ` ${short(ZONE_INFO[z].boss.name)} is ${e[0].toUpperCase() + e.slice(1)}: ${beat} hits it hardest.` : ''; };
  const levelTip = (L) => `If it is too hard, fight monsters to reach about level ${L}, buy better gear, or bring a friend.`;
  // the Sunken Sea (zone 3): everything but Port Coral is underwater (js/world/sea.js, js/survival.js)
  const SEA_TIP = ' It is underwater: drink a Bubble Brew in Port Coral, then dive and follow the bubble trail (red buoys on the surface, blue lanterns on the sea floor) from air bell to air bell.';
  const seaTip = (z) => (z === 3 && world.sea ? SEA_TIP : '');
  const SEA_STUCK = 'Out of air? Each Bubble Brew lasts 2 minutes. The air bells and glass domes along the bubble trail let you breathe; the Bubble Tap on Port Coral\'s dock gives one free brew a day.';

  quest.forEach((s) => {
    let hint = '', where = '', stuck = [];
    const z = s.zone;
    switch (s.type) {
      case 'talk': {
        const sp = world.npcSpots[s.npc], p = sp ? pt(sp) : city, name = NPC_NAMES[s.npc] || (ZONE_INFO[+s.npc.slice(6)] || {}).keeper || 'them';
        const inTown = s.npc.startsWith('keeper') && z !== undefined;
        if (s.npc === 'king') { where = 'Throne Room, top of the castle'; hint = `The castle stands in the middle of the city. Go in through the big doors and climb the stairs all the way to the top. King Aldric sits on his throne: walk up and ${KEYS.talk}.`; }
        else if (inTown) { where = `${ZONE_INFO[z].place}, ${ZONE_INFO[z].name}`; hint = `${name} waits in the town of ${ZONE_INFO[z].place}. ${travel(z)} Look for the gold ! above their head and ${KEYS.talk}.`; }
        else { where = `${CITY_NAME}, ${inCityDir(p).replace(/^in the /, '').replace(/^in /, '')}`; hint = `${name} is ${inCityDir(p)}. Look for the gold ! above their head, walk up close and ${KEYS.talk}.`; }
        stuck = [
          `Follow the arrow in the quest box and the gold dot on your minimap: it leads straight to ${name}.${inTown && z !== 0 ? ' ' + wayTip : ''}`,
          `Open the Map (M, or tap the minimap). The gold circle with "!" is ${name}. ${inTown && z === 9 ? caveWay : 'Walk there and talk: the ! over their head turns this step green.'}`];
        break;
      }
      case 'practice': where = `Training yard, ${CITY_NAME}`; hint = 'Practice monsters wait in the training yard next to Trainer Hale. Hit them with your new skill: press 1, or tap the skill button at the bottom of the screen.';
        stuck = ['Your skill has a short cool-down: hit with normal attacks while it refills, then use it again.', 'No monsters in the yard? Talk to Trainer Hale again and choose Practice fight.']; break;
      case 'do':
        where = 'Anywhere';
        if (s.what === 'skill') { hint = 'Open Skills (K, or Menu then Skills) and press + next to your skill to make it stronger with a skill point.'; stuck = ['The skill points (SP) from Trainer Hale are shown at the top of the Skills page.', 'In Skills, tap your first skill, then the + button. One point is enough.']; }
        else if (s.what === 'roll') { hint = 'Press C (or tap the ROLL button) three times. Rolling dodges big attacks.'; stuck = ['You cannot roll while swimming. Stand on dry ground and roll three times.', 'Desktop: press C. Phone: the ROLL button is next to the attack button.']; }
        else if (s.what === 'equip') { hint = 'Open your Bag (B, or the Bag button). Tap the armour slot on your hero, tap the new armour, then Equip. Do the same for the sharpened weapon.'; stuck = ['Open your Bag and tap the slot on your hero: the new gear is in the list.', 'Or open the Bag and tap Equip best.']; }
        else if (s.what === 'shop') { where = `The market, ${CITY_NAME}`; hint = `Tilly the Trader has a stall at the market. ${KEYS.talk[0].toUpperCase() + KEYS.talk.slice(1)}, buy a potion, then sell a monster drop you don't need.`; stuck = ['Follow the gold arrow to Tilly. In her shop tap a potion, then Buy.', 'Nothing to sell? Buying a potion is enough.']; }
        else if (s.what === 'smith') { where = `The smithy, ${CITY_NAME}`; hint = `Brenna the Smith works at the smithy. ${KEYS.talk[0].toUpperCase() + KEYS.talk.slice(1)}, then tap Enhance on your weapon.`; stuck = ['Follow the gold arrow to Brenna. Tap Enhance under your weapon.', 'Not enough ore or coins? Brenna does the first one for free.']; }
        else { hint = 'Open the map: press M, or tap the round minimap in the top right corner.'; stuck = ['The minimap is the round picture in the top right corner. Tap it!', 'Desktop: press M. Phone: tap the minimap at the top right.']; }
        break;
      case 'kill':
        if (!z) { where = `Meadows outside ${CITY_NAME}`; hint = 'Walk out of any city gate into the green meadows. Monsters appear around you out there: defeat 4 of them. No monsters come inside the city walls.'; stuck = ['Monsters only appear outside the walls. Go through a gate and walk a little further away.', 'Still none? Wait for night (more monsters come out) or walk along the road towards the woods.']; }
        else {
          where = `Around ${ZONE_INFO[z].place}, ${ZONE_INFO[z].name}`;
          hint = `Monsters of the ${ZONE_INFO[z].name} roam all around ${ZONE_INFO[z].place}. Walk out of the town and defeat ${s.n} of them.${z === 9 ? ' They hide in the dark tunnels.' : ''}${z === 3 && world.sea ? ' They swim in the lagoon underwater around the town and walk the sea floor: drink a Bubble Brew first, and follow the bubble trail back to air.' : ''}`;
          stuck = [`Only monsters of the ${ZONE_INFO[z].name} count, and no monsters come inside a town. Walk away from the town walls.`, `${levelTip(zoneLevel(z) + 2)} Night brings more monsters.`];
        }
        break;
      case 'trial': {
        const t = world.temples[s.elem], p = t ? pt(t) : city, tn = TEMPLE_NAME[s.elem];
        where = `${tn}, ${near(p, t ? t.zone : 1)}`;
        hint = `The ${tn} is ${near(p, t ? t.zone : 1)} (a diamond on your map). Touch its altar, then beat the ${AVATARS[s.elem].name} to learn a new element.${seaTip(t ? t.zone : 1)}`;
        stuck = ['Follow the arrow in the quest box. Stand next to the stone altar and press E (or tap TRIAL).', levelTip(AVATARS[s.elem].lvl)];
        if (seaTip(t ? t.zone : 1)) stuck[0] += ' ' + SEA_STUCK;
        break;
      }
      case 'mini': {
        const l = world.lairs[z] && world.lairs[z][s.i || 0], p = l ? pt(l) : city, m = ZONE_INFO[z].minis[s.i || 0];
        where = z === 0 ? `${m.lair}, ${compass(p[0] - city[0], p[1] - city[1])} of ${CITY_NAME}` : `${m.lair}, ${near(p, z)}`;
        hint = `${short(m.name)} lives in ${m.lair}, ${z === 0 ? compass(p[0] - city[0], p[1] - city[1]) + ' of the city' : near(p, z)}. It is the red ✖ on your map.${z === 9 ? ' Follow the tunnels from Lantern Rest.' : ''}${seaTip(z)} Drink a potion (Q) when you are hurt and roll away from red marks.`;
        stuck = [`Mini bosses wait at their den and only come out when you get close. Follow the arrow to the red ✖.${seaTip(z) ? ' ' + SEA_STUCK : ''}`, levelTip(zoneLevel(z) + 3)];
        break;
      }
      case 'boss': {
        const a = world.arenas[z], p = a ? pt(a) : city, ar = ZONE_INFO[z].boss.arena || {};
        where = `${ar.name || 'the arena'}, ${z === 0 ? compass(p[0] - city[0], p[1] - city[1]) + ' of ' + CITY_NAME : near(p, z)}`;
        hint = `${ar.name || 'The arena'} is ${z === 0 ? compass(p[0] - city[0], p[1] - city[1]) + ' of the city' : near(p, z)} (the purple ▲ on your map).${z === 3 && world.sea ? ' It stands under a great glass air dome on the sea floor: drink a Bubble Brew and follow the bubble trail there. Inside the dome you can breathe.' : ''} ${ritualHow(z)} Then defeat ${short(ZONE_INFO[z].boss.name)}.${immuneTip(z)}${elemTip(z)}`;
        stuck = [`Guardians are very strong. Rest at an inn first, carry potions, and roll away from the red marks.${immuneTip(z)}${z === 3 && world.sea ? ' ' + SEA_STUCK : ''}`, `${levelTip(zoneLevel(z) + 5)} If you lose, the guardian goes back to sleep: just call it again.`];
        break;
      }
      case 'portal': {
        const p = world.portal ? pt(world.portal) : city;
        where = `Rift Gate, ${CITY_NAME}`; hint = `The Rift Gate is ${inCityDir(p)}, near Elder Rowan's hall. Walk into the glowing gate and press E (or tap RIFT).`;
        stuck = ['Follow the arrow in the quest box to the glowing gate in the city.', 'Open the Map: the gold circle with "!" is the Rift Gate.']; break;
      }
      case 'jewel': {
        where = 'Void Throne, Dimension of Shadow';
        hint = 'The Jewel of Dimension floats above the Void Throne where Malgrath fell. Walk up to it and press E (or tap JEWEL).';
        stuck = ['Follow the arrow back to the Void Throne arena.', 'Stand right under the shining pink jewel and press E.']; break;
      }
    }
    s.hint = hint; s.where = where; s.stuck = stuck;
  });
  return quest;
}

// ---------------------------------------------------------------- travel tips
// ctx is read every update: { x, y, z, level, zone, moving, busy, target: { x, z, label } | null,
//   hasFx(k), count(itemId), ways: [ids], wayOpen(w), wayWakeText(w), stepAge }
// toast(text, colour, key) shows a tip (main.js hands it to Quill the coach). At most one tip every `gap` seconds; each kind has its own longer wait.
export class TravelTips {
  constructor(world, toast) { this.world = world; this.toast = toast; this.last = -1e9; this.keys = {}; this.zone = -1; this.zoneT = 0; this.moveT = 0; this.gap = 28; this.saidWay = new Set(); }
  ready(t, key, every) { return t - this.last >= this.gap && t - (this.keys[key] ?? -1e9) >= every; }
  say(t, key, msg, col) { this.last = t; this.keys[key] = t; this.toast(msg, col, key); }
  update(t, dt, c) {
    if (c.moving) this.moveT += dt; else this.moveT = Math.max(0, this.moveT - dt * 2);
    if (c.zone !== this.zone) { this.zone = c.zone; this.zoneT = t; }
    if (c.busy) return;
    const W = this.world;
    // 1. a dimension well above the hero's level (a moment after the zone banner)
    if (t - this.zoneT > 3 && t - this.zoneT < 30 && c.zone > 0) {
      const L = zoneLevel(c.zone);
      if (L >= c.level + 5 && this.ready(t, 'lvl' + c.zone, 240)) {
        this.say(t, 'lvl' + c.zone, `Careful! Monsters here are level ${L}+. Stay near the road!`, '#ffb070'); return;
      }
    }
    // 2. a potion-only place just ahead
    const S = W.special;
    if (S) for (const z in SPECIAL) {
      const sp = SPECIAL[z], a = S[sp.area]; if (!a) continue;
      const e = sp.area === 'sky' ? a.launch : a.entrance; if (!e) continue;
      if (Math.hypot(e[0] - c.x, e[2] - c.z) > 22 || c.hasFx(ITEMS[sp.potion].use.effect)) continue;
      const key = 'sp' + sp.area; if (!this.ready(t, key, 150)) continue;
      const n = c.count(sp.potion), pn = ITEMS[sp.potion].name, shop = ZONE_INFO[z].place;
      const why = sp.area === 'abyss' ? 'to breathe down there' : sp.area === 'sky' ? 'to fly up to the islands' : 'to survive the heat';
      this.say(t, key, n ? `A secret place! Drink a ${pn} ${why}.` : `A secret place! You need a ${pn} (${shop} sells it).`, '#9fe0ff'); return;
    }
    // 3. a waystone close by that the hero has not touched
    for (const w of W.waystones) {
      if (c.ways.includes(w.id) || this.saidWay.has(w.id) || Math.hypot(w.x - c.x, w.z - c.z) > 16) continue;
      if (!this.ready(t, 'way', 45)) break;
      this.saidWay.add(w.id);
      this.say(t, 'way', c.wayOpen(w) ? `A waystone is close by — touch it (E) to add ${w.name} to your travels.` : `That waystone is still asleep. ${c.wayWakeText ? c.wayWakeText(w) : `It wakes when the guardian of the ${ZONE_INFO[w.zone].name} falls.`}`, '#9fe0ff'); return;
    }
    // 4. the way to the objective, now and then while walking
    const tg = c.target;
    if (tg && this.moveT > 12 && c.stepAge > 20) {
      const d = Math.hypot(tg.x - c.x, tg.z - c.z);
      if (d > 70 && this.ready(t, 'dir', 80)) {
        let msg = `Quest: ${tg.label} is about ${Math.round(d / 10) * 10} m to the ${compass(tg.x - c.x, tg.z - c.z)}.`;
        if (d > 260) {
          const ws = W.waystones.filter((w) => c.ways.includes(w.id) && c.wayOpen(w)).map((w) => [w, Math.hypot(w.x - tg.x, w.z - tg.z)]).sort((a, b) => a[1] - b[1])[0];
          if (ws && ws[1] < d - 150) msg += ` The ${ws[0].name} waystone is much closer: travel by waystone!`;
        }
        this.moveT = 0; this.say(t, 'dir', msg, '#ffe9a0');
      }
    }
  }
}
