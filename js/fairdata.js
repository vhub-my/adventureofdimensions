// Adventure of Dimensions — the Castle Fair's rules and prize table (pure data and rules: no DOM, no three.js).
// js/fair.js runs the fairground (rides, booths, emotes, the Prize Booth); js/catalog.js lists the prizes;
// tools/faircheck.mjs tests the rules in node. docs/WORLD_V6.md section 7 / 18.
//
// Fair Tickets (P.tickets, rpg PERSIST) are their own currency, earned only by playing the booth games:
//   tickets for a game = its score tier (1, 2 or 3; finishing a game is tier 1) + 2 for the first game of the day
//   + 1 when 2 or more heroes of a party play at the fair together; at most DAILY_CAP a (real calendar) day.
// No gambling, nothing random: every prize has a fixed ticket price and is always on show. Coins never buy tickets.
// P.fair = { day, today (tickets won today), plays (games today), games (all time), best: {game: score},
//            own: {prize id: 1} (balloons, plushies, emotes, frames), held: '' (balloon / plushie carried), frame: '' }
import * as D from './data.js';

export const DAILY_CAP = 30;
export const FIRST_BONUS = 2, PARTY_BONUS = 1;
export const realDay = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);

// ------------------------------------------------------------------ the five booth games (js/minigames/<id>.js)
// tiers: score needed for 2 and for 3 tickets (any finished game gives 1). unit: what the score counts, for the result card
export const GAMES = [
  { id: 'hoop', name: 'Hoop Toss', unit: 'points', tiers: [4, 8], max: 10, desc: 'Tap when the spinning hat lines up with the arrow. 5 throws.' },
  { id: 'gallery', name: 'Star Gallery', unit: 'balloons', tiers: [12, 22], max: 40, desc: 'Pop the balloons with your element bolts: tap them. 45 seconds.' },
  { id: 'pond', name: 'Fair Fishing Pond', unit: 'ducks', tiers: [4, 7], max: 12, desc: 'Hook the toy ducks and reel them in. 60 seconds.' },
  { id: 'derby', name: 'Slime Derby', unit: 'place', tiers: [3, 4], max: 4, desc: 'Cheer your slime on: tap in time with the drum. Every slime finishes!' },
  { id: 'bell', name: 'Bell Striker', unit: 'power', tiers: [180, 260], max: 300, desc: 'Hold to power up, let go at the top. Ring the bell! 3 swings.' },
];
export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
export function tierOf(game, score) {
  const g = GAME_BY_ID[game]; if (!g) return 0;
  const s = +score || 0;
  return s >= g.tiers[1] ? 3 : s >= g.tiers[0] ? 2 : 1;
}

// ------------------------------------------------------------------ state
export function newFair() { return { day: -1, today: 0, plays: 0, games: 0, best: {}, own: {}, held: '', frame: '' }; }
export function fixFair(P) {
  if (!P) return P;
  if (!(Number.isFinite(P.tickets) && P.tickets >= 0)) P.tickets = 0; P.tickets = Math.floor(P.tickets);
  const d = newFair(), f = P.fair && typeof P.fair === 'object' && !Array.isArray(P.fair) ? P.fair : {};
  P.fair = { ...d, ...f };
  for (const k of ['day', 'today', 'plays', 'games']) if (!Number.isFinite(P.fair[k])) P.fair[k] = d[k];
  for (const k of ['best', 'own']) if (!P.fair[k] || typeof P.fair[k] !== 'object' || Array.isArray(P.fair[k])) P.fair[k] = {};
  for (const id in P.fair.own) if (!PRIZE_BY_ID[id]) delete P.fair.own[id];
  if (P.fair.held && !P.fair.own[P.fair.held]) P.fair.held = '';
  if (P.fair.frame && !P.fair.own[P.fair.frame]) P.fair.frame = '';
  return P;
}
// a new calendar day starts a fresh daily count
export function rollDay(P, now = Date.now()) { fixFair(P); const day = realDay(now); if (P.fair.day !== day) { P.fair.day = day; P.fair.today = 0; P.fair.plays = 0; } return P.fair; }
export function ticketsLeft(P, now = Date.now()) { const f = rollDay(P, now); return Math.max(0, DAILY_CAP - f.today); }
// the tickets a finished game gives, applied to P. o: { party: bool, now }
export function award(P, game, score, o = {}) {
  const f = rollDay(P, o.now), g = GAME_BY_ID[game];
  if (!g) return { ok: false, got: 0 };
  const tier = tierOf(game, score), first = f.plays === 0 ? FIRST_BONUS : 0, party = o.party ? PARTY_BONUS : 0;
  const want = tier + first + party, room = Math.max(0, DAILY_CAP - f.today), got = Math.min(want, room);
  P.tickets += got; f.today += got; f.plays++; f.games++;
  const best = !(f.best[game] >= score) && (game !== 'derby' || score > 0);
  if (best) f.best[game] = score;
  return { ok: true, game, score, tier, base: tier, first, party, want, got, capped: got < want, left: DAILY_CAP - f.today, best };
}

// ------------------------------------------------------------------ the Prize Booth: fixed prices, all on show
// kind: hat (a helmet you wear: the Bag's gear), balloon / plush (carried, one at a time), emote (on the emote wheel),
// frame (photo frames for the fair camera), treat / firework (bag items, can be bought again). n = how many per buy.
export const PRIZES = [
  { id: 'balloon_red', kind: 'balloon', price: 5, name: 'Red Balloon', color: '#e2504a', desc: 'A shiny red balloon on a string. It floats over your hero wherever you go.' },
  { id: 'balloon_star', kind: 'balloon', price: 9, name: 'Star Balloon', color: '#ffd75e', desc: 'A golden star balloon that twinkles as it bobs along.' },
  { id: 'balloon_slime', kind: 'balloon', price: 12, name: 'Slime Balloon', color: '#6cd96c', desc: 'A round green slime balloon with a big smile.' },
  { id: 'plush_slime', kind: 'plush', price: 12, name: 'Slime Plushie', color: '#6cd96c', desc: 'A squishy slime plushie to carry and hug.' },
  { id: 'plush_pup', kind: 'plush', price: 15, name: 'Puppy Plushie', color: '#c8925a', desc: 'A floppy-eared puppy plushie. Very huggable.' },
  { id: 'plush_drake', kind: 'plush', price: 20, name: 'Drake Plushie', color: '#e2504a', desc: 'A little red drake plushie with felt wings.' },
  { id: 'emote_twirl', kind: 'emote', price: 8, name: 'Twirl Emote', color: '#ff8ad8', emote: 'twirl', desc: 'A new move for your emote wheel: spin on the spot!' },
  { id: 'emote_hop', kind: 'emote', price: 8, name: 'Bunny Hop Emote', color: '#9fe0ff', emote: 'hop', desc: 'A new move for your emote wheel: hop hop hop!' },
  { id: 'emote_flex', kind: 'emote', price: 10, name: 'Strongman Emote', color: '#ffb347', emote: 'flex', desc: 'A new move for your emote wheel: show your muscles!' },
  { id: 'frame_star', kind: 'frame', price: 6, name: 'Starry Photo Frame', color: '#7a6ae0', desc: 'A night-blue frame with stars, for photos with the fair camera.' },
  { id: 'frame_fair', kind: 'frame', price: 8, name: 'Fairground Photo Frame', color: '#e2504a', desc: 'Red and white fair stripes with little lights, for the fair camera.' },
  { id: 'frame_royal', kind: 'frame', price: 10, name: 'Royal Photo Frame', color: '#f2c230', desc: 'A golden frame fit for the castle, for the fair camera.' },
  { id: 'hat_party', kind: 'hat', price: 16, name: 'Party Cone Hat', color: '#ff8ad8', look: 'partyhat', desc: 'A striped party cone with a pom-pom. Wear it as your helmet.' },
  { id: 'hat_jester', kind: 'hat', price: 22, name: 'Jester Cap', color: '#b48cff', look: 'jester', desc: 'A floppy two-pointed cap with jingly bells. Wear it as your helmet.' },
  { id: 'hat_propeller', kind: 'hat', price: 28, name: 'Propeller Cap', color: '#4cc0ff', look: 'propeller', desc: 'A beanie with a little propeller on top. Wear it as your helmet.' },
  { id: 'pet_treat', kind: 'treat', price: 4, n: 3, name: 'Companion Treats', desc: 'Three crunchy treats for your Companion.' },
  { id: 'fair_firework', kind: 'firework', price: 3, n: 2, name: 'Fair Fireworks', color: '#ff8ad8', desc: 'Two fireworks. Use one from your Bag and everyone nearby sees it.' },
];
export const PRIZE_BY_ID = Object.fromEntries(PRIZES.map((p) => [p.id, p]));
export const PRIZE_KINDS = [['hat', 'Hats'], ['balloon', 'Balloons'], ['plush', 'Plushies'], ['emote', 'Emotes'], ['frame', 'Photo frames'], ['treat', 'Treats'], ['firework', 'Fireworks']];
export const ONCE = (p) => ['balloon', 'plush', 'emote', 'frame', 'hat'].includes(p.kind); // keep for good: buy once
// the emote wheel: six for everyone, more from the Prize Booth
export const EMOTES = [
  { id: 'wave', name: 'Wave', icon: '👋' }, { id: 'cheer', name: 'Cheer', icon: '🙌' }, { id: 'dance', name: 'Dance', icon: '💃', loop: true },
  { id: 'sit', name: 'Sit', icon: '🪑', loop: true }, { id: 'hi5', name: 'High five', icon: '✋' }, { id: 'bow', name: 'Bow', icon: '🙇' },
  { id: 'twirl', name: 'Twirl', icon: '🌀', prize: 'emote_twirl' }, { id: 'hop', name: 'Bunny Hop', icon: '🐰', prize: 'emote_hop', loop: true }, { id: 'flex', name: 'Strongman', icon: '💪', prize: 'emote_flex' },
];
export const EMOTE_BY_ID = Object.fromEntries(EMOTES.map((e) => [e.id, e]));
// not on the wheel: the hero's own victory pose after a guardian falls (models.js heroVictory); it rides the emote's network path
EMOTE_BY_ID.victory = { id: 'victory', name: 'Victory', icon: '🏆', hidden: true };
export const emotesOf = (P) => EMOTES.filter((e) => !e.prize || (P.fair && P.fair.own && P.fair.own[e.prize]));

// how many a hero already has (bag + storage for bag items, worn for hats)
export function prizeOwned(P, p) {
  if (p.kind === 'hat') { const worn = P.equip && P.equip.helmet && P.equip.helmet.id === p.id; return worn || [P.bag, P.stash].some((a) => (a || []).some((e) => e && e.id === p.id)) ? 1 : 0; }
  if (ONCE(p)) return P.fair && P.fair.own[p.id] ? 1 : 0;
  let n = 0; for (const a of [P.bag, P.stash]) for (const e of a || []) if (e && e.id === p.id) n += e.n || 1; return n;
}
// buy one prize with tickets. addItem(P, id, n) -> number that did not fit (rpg.addItem)
export function buyPrize(P, id, addItem) {
  fixFair(P); const p = PRIZE_BY_ID[id];
  if (!p) return { ok: false, msg: 'That prize is not here.' };
  if (ONCE(p) && prizeOwned(P, p)) return { ok: false, msg: `You already have the ${p.name}.` };
  if (P.tickets < p.price) return { ok: false, msg: `You need ${p.price - P.tickets} more Fair Tickets. Play the booth games to win some!` };
  if (p.kind === 'hat' || p.kind === 'treat' || p.kind === 'firework') {
    const n = p.n || 1, left = addItem(P, p.id, n);
    if (left === n) return { ok: false, msg: 'Your bag is full. Make some room first.' };
    if (left > 0) { /* partly fitted: take the rest back out so a buy is all or nothing */ for (let i = P.bag.length - 1, k = n - left; i >= 0 && k > 0; i--) { const e = P.bag[i]; if (e && e.id === p.id) { const t = Math.min(k, e.n); e.n -= t; k -= t; if (e.n <= 0) P.bag[i] = null; } } return { ok: false, msg: 'Your bag is too full for all of them. Make some room first.' }; }
  } else P.fair.own[p.id] = 1;
  P.tickets -= p.price;
  if (p.kind === 'balloon' || p.kind === 'plush') P.fair.held = p.id;
  if (p.kind === 'frame') P.fair.frame = p.id;
  return { ok: true, prize: p, msg: `${p.name}${p.n > 1 ? ' x' + p.n : ''}! ${p.kind === 'hat' ? 'It is in your Bag: wear it as your helmet.' : p.kind === 'emote' ? 'It is on your emote wheel now.' : p.kind === 'frame' ? 'Use it with the fair camera.' : p.kind === 'balloon' || p.kind === 'plush' ? 'Your hero is carrying it now.' : 'It is in your Bag.'}` };
}

// ------------------------------------------------------------------ items (so the Bag, the gear look and the Item Catalogue know them)
const ITEM = (id, o) => { if (!D.ITEMS[id]) D.ITEMS[id] = { id, rarity: 0, price: 0, stack: 99, ...o }; };
for (const p of PRIZES) {
  if (p.kind === 'treat') continue; // the Grove's own Companion Treat
  if (p.kind === 'hat') { ITEM(p.id, { type: 'helmet', name: p.name, rarity: 1, price: 10, lvl: 1, stats: { hp: 5 }, fn: [], look: p.look, fair: true, nosell: true, stack: 1, desc: p.desc, icon: ['helm', p.color, '#ffffff'] }); if (!D.GEAR_NET.includes(p.id)) D.GEAR_NET.push(p.id); continue; }
  if (p.kind === 'firework') { ITEM(p.id, { type: 'consumable', name: 'Fair Firework', rarity: 1, price: 5, use: { fair: 'firework' }, fair: true, nosell: true, desc: 'A little firework from the Castle Fair. Use it outdoors: everyone nearby sees it pop!', icon: ['firework', p.color, '#ffd75e'] }); continue; }
  ITEM(p.id, { type: 'prize', name: p.name, rarity: p.price >= 15 ? 2 : 1, price: 0, nosell: true, stack: 1, fair: true, prize: p.kind, desc: p.desc, icon: [p.kind === 'balloon' ? 'balloon' : p.kind === 'plush' ? 'plush' : p.kind === 'emote' ? 'emote' : 'frame', p.color, '#ffffff'] });
}
