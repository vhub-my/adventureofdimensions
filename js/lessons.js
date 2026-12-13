// Adventure of Dimensions — Quill the coach: the lessons and the coaching engine (docs/BEGINNER_COACH.md).
// Pure: no DOM, no three.js. main.js builds a ctx a few times a second and calls engine.tick(ctx, now); game events
// go to engine.ev(name, data, now). The view it returns is drawn by js/coachui.js. tools/questcheck.mjs loads this
// file in Node and checks every lesson (targets, events, copy, coverage) and simulates chapter 1.
//
// A lesson is a few beats; a beat is one bubble on one target, finished by an event, a live state, a tap on the
// target, the OK button or a few seconds of looking. Beats are checked in order every tick (like a checklist): the
// first beat that is not finished is shown, so a player who closes a page too early is simply pointed back at it.
//
// beat: { target, hand: 'tap'|'hold'|'drag', key: desktop key cap, line: { t, d, more, short } | 'text',
//   ev: 'name' | [names], match: (data, c) => bool, sum: 'field', n: count (events since the beat started),
//   done: (c) => bool (live state), keep: true (once done stays done), ok: true (OK button), look: seconds,
//   lookIf: (c) => bool (look applies only then), tap: true (a tap on the target finishes it),
//   when: (c) => bool (the beat waits for this), optional: true (skipped while `when` is false), skip: (c) => bool,
//   world: anchor (world label), mode (overrides the lesson's) }
// lesson: { id, ch: 'b' (Beginner's Road) | 'fen' | 'later' | 'fact', group, topic, speaker, step (quest step key it
//   belongs to), from/to (step keys: may run from `from` up to, not including, `to`), after: [ids], when: (c) => bool,
//   mode: 'spot'|'nudge'|'world'|'note', prio (1 boss .. 5 later), combat (may show while fighting), boss, down (may
//   show while the hero is down), required (part of a story step: ✕ collapses it but never skips it), done: (c) => bool
//   (already true: finished quietly), note: one sentence for Coach notes, place: where Show me points the arrow }

export const SPEAKERS = { quill: 'Quill', hale: 'Trainer Hale', tilly: 'Tilly the Trader', brenna: 'Brenna the Smith', fen: 'Keeper Fen' };

// Coach notes groups (docs 5.4)
export const GROUPS = [
  ['move', 'Moving'], ['fight', 'Fighting'], ['hud', 'Your hero'], ['gear', 'Bag and gear'], ['skills', 'Skills'],
  ['shop', 'Shops and smith'], ['quest', 'Quests and map'], ['travel', 'Travel'], ['boss', 'Bosses'], ['pet', 'Companion'], ['hero', 'Hero power'], ['later', 'Later'], ['facts', 'Good to know'],
];

// every game event a lesson may wait for (main.js / ui.js emit them: cev('name', ...) / G.cev('name', ...))
export const EVENTS = [
  'move', 'sprint', 'look', 'jump', 'djump', 'glide', 'fly', 'talk', 'hit', 'weakHit', 'resistHit', 'aimLock', 'powerRelease',
  'roll', 'rollDodge', 'telegraph', 'skillUse', 'skillUnlock', 'skillRank', 'passiveRank', 'kill', 'lootPick', 'gather',
  'levelUp', 'potionUse', 'quickPin', 'uiOpen', 'uiClose', 'uiSelect', 'equip', 'shopBuy', 'shopSell', 'smithEnhance',
  'mapOpen', 'menuOpen', 'stickerClaim', 'step', 'waystoneTouch', 'travel',
  'down', 'respawn', 'bossCall', 'bossSpawn', 'bossSplit', 'bossDown', 'miniDown', 'elemSwitch', 'ride', 'night',
  'leaveCastle', 'petEquip', 'petSp', 'synFull', 'synOn', 'synSkill', 'trait', 'fact', 'travelTip', 'stuck', 'hale', 'coachTap',
];

// 6.11: every topic and the lessons that teach it (questcheck: each must be taught by a chapter-1 lesson)
export const TOPICS = {
  'moving, sprint, camera, jump': ['A2', 'A3', 'A4'],
  'attack, target, auto-aim': ['B4', 'B5', 'E2'],
  'HUD: HP, XP, level, coins, SP, minimap, quest tracker, menu': ['B1', 'B2', 'B3', 'A6', 'A5', 'D4'],
  'Bag: open, item details, use a potion': ['C1', 'C2', 'C3', 'C9', 'E8'],
  'equip weapon and armour, what stats mean': ['C4', 'C5', 'C6', 'C7', 'G11'],
  'skills: spend SP, the skill bar, use it, POWER, ultimate': ['B10', 'B11', 'B7', 'B8', 'G10', 'G12'],
  'leveling and upgrades (smith)': ['E7', 'F7', 'F8'],
  'merchant: buy, sell, charm': ['F2', 'F3', 'F4', 'F5'],
  'potions and healing': ['C9', 'E6', 'G8'],
  'quests and journal': ['A5', 'D3', 'D4'],
  'element marks': ['B6', 'E3'],
  'waystones, map, travel': ['D1', 'D2', 'G1', 'G2', 'G13'],
  'dying and respawning': ['E10', 'G9'],
  'first boss, boss camera, boss bar': ['G4', 'G5', 'G6', 'G7', 'G8', 'G9'],
  'Companion hand-off': ['H2', 'petgear', 'petsp', 'petsyn'],
};

const T = (t, d, more, short) => ({ t, d: d || t, more, short });
const tap = (sel, line, o = {}) => ({ target: sel, hand: 'tap', tap: true, keep: true, line, ...o });
const look = (sel, line, s = 4, o = {}) => ({ target: sel, ok: true, look: s, keep: true, line, ...o });
const calm = (c) => !c.fighting && !c.boss && !c.down;
const between = (c, a, b) => c.reached(a) && (!b || !c.reached(b));
const ARMOUR_WORN = (c) => !!c.P.equip.armor;
const WEAPON_PLUS = (c) => { const w = c.P.equip.weapon; return !!w && ((w.enh || 0) >= 1 || c.weaponTier() >= 1); };
const sel = (c, k) => c.view().selKind === k;
const swapIs = (c, s) => c.view().swap === s;

// ---------------------------------------------------------------------------------------------------- the lessons
export const LESSONS = [
  // ---------------------------------------------------------------- Act A: wake up (step 0)
  { id: 'A1', ch: 'b', group: 'move', topic: 'hello', speaker: 'quill', step: 'wake', mode: 'spot', prio: 3,
    when: (c) => c.at('wake') && calm(c), note: 'Quill is your map-scroll friend. Everything Quill teaches is kept here.',
    beats: [look(null, T('Hi! I\'m Quill, your map friend!'), 6), look(null, T('Elder Rowan is waiting. Let\'s go!'), 6)] },
  { id: 'A2', ch: 'b', group: 'move', topic: 'move', speaker: 'quill', step: 'wake', to: 'firstHunt', after: ['A1'], mode: 'nudge', prio: 3,
    when: (c) => calm(c) && !c.map && !c.ui, note: 'The stick walks (or W A S D). Push it all the way, or hold Shift, to run.',
    beats: [
      { target: (c) => (c.touch && c.scheme !== 'tap' ? '#joy' : null), hand: 'drag', key: 'W A S D', ev: 'move', sum: 'm', n: 4, keep: true,
        line: (c) => (c.touch && c.scheme === 'tap' ? T('Tap the ground to walk there.') : T('Push the stick to walk.', 'Walk with [W][A][S][D].', 'Put your thumb on the circle and push!', 'Push the stick!')) },
      { target: (c) => (c.touch && c.scheme !== 'tap' ? '#joy' : null), hand: 'drag', key: 'Shift', ev: 'sprint', keep: true, lookIf: (c) => c.touch && c.scheme === 'tap', look: 4,
        line: T('Push it all the way to run!', 'Hold [Shift] to run!', 'Push the stick right to the edge!', 'Run!') },
    ] },
  { id: 'A3', ch: 'b', group: 'move', topic: 'camera', speaker: 'quill', step: 'wake', to: 'firstHunt', after: ['A2'], mode: 'nudge', prio: 3,
    when: (c) => calm(c) && !c.map && !c.ui, note: 'Slide on the right half of the screen (or move the mouse) to look around.',
    beats: [
      { target: (c) => (c.touch && c.scheme === 'classic' ? { zone: 'look' } : null), hand: 'drag', key: 'Mouse', ev: 'look', sum: 'deg', n: 60, keep: true,
        lookIf: (c) => c.touch && c.scheme !== 'classic', look: 4, ok: true,
        line: (c) => (c.touch && c.scheme !== 'classic' ? T('The camera follows you by itself!') : T('Slide here to look around.', 'Move the mouse to look around.', 'Drag your finger on this side!', 'Look around!')) },
    ] },
  { id: 'A4', ch: 'b', group: 'move', topic: 'jump', speaker: 'quill', step: 'wake', to: 'firstHunt', after: ['A3'], mode: 'nudge', prio: 3,
    when: (c) => calm(c) && !c.map && !c.ui, note: 'JUMP (or Space) hops up one block.',
    beats: [{ target: (c) => (c.touch ? '#tJump' : null), hand: 'tap', key: 'Space', ev: 'jump', keep: true, line: T('Tap JUMP to hop up!', 'Press [Space] to jump!', 'The blue JUMP button, bottom right!', 'JUMP!') }] },
  { id: 'A5', ch: 'b', group: 'quest', topic: 'quest', speaker: 'quill', from: 'wake', to: 'practice', after: ['A1'], mode: 'spot', prio: 3,
    when: (c) => calm(c) && !c.ui && !c.map && !c.yard, note: 'The quest box always says what to do next. The gold arrow shows the way.',
    beats: [look('#quest', T('This box says what to do next.')), look('#questDir', T('Follow the gold arrow!'))] },
  { id: 'A6', ch: 'b', group: 'hud', topic: 'minimap', speaker: 'quill', from: 'wake', to: 'practice', after: ['A5'], mode: 'spot', prio: 3,
    when: (c) => calm(c) && !c.ui && !c.map && !c.yard, note: 'The round minimap shows the way. A gold dot marks where to go.',
    beats: [look('#mini', T('The gold dot on the map shows where to go.'))] },
  { id: 'A7', ch: 'b', group: 'quest', topic: 'talk', speaker: 'quill', step: 'wake', mode: 'nudge', prio: 3,
    when: (c) => c.at('wake') && c.near.npc === 'elder' && calm(c), note: 'Walk up to people and tap TALK (or press E).',
    beats: [{ target: (c) => (c.touch ? '#tUse' : '#prompt'), hand: 'tap', key: 'E', ev: 'talk', keep: true, line: T('Tap TALK to talk to Rowan.', 'Press [E] to talk.', 'The gold TALK button, by your thumb!', 'TALK!') }] },

  // ---------------------------------------------------------------- Act B: Trainer Hale's yard (steps 1-4)
  { id: 'B1', ch: 'b', group: 'hud', topic: 'hp', speaker: 'quill', step: 'trainer', to: 'armour', mode: 'spot', prio: 3,
    when: (c) => c.yard && calm(c) && !c.ui && !c.practice, note: 'The red bar is your health. When it is empty you fall down.',
    beats: [look('#hpBar', T('This red bar is your health.')), look('#hpBar', T('If it\'s empty, you fall down!'))] },
  { id: 'B2', ch: 'b', group: 'hud', topic: 'xp', speaker: 'quill', step: 'trainer', to: 'armour', after: ['B1'], mode: 'spot', prio: 3,
    when: (c) => c.yard && calm(c) && !c.ui && !c.practice, note: 'Beating monsters fills the green XP bar. A full bar means LEVEL UP.',
    beats: [look({ two: ['#xpBar', '#lvl'] }, T('Beat monsters to fill this green bar.')), look({ two: ['#xpBar', '#lvl'] }, T('Full bar = LEVEL UP!'))] },
  { id: 'B3', ch: 'b', group: 'hud', topic: 'coins', speaker: 'quill', step: 'trainer', to: 'armour', after: ['B2'], mode: 'spot', prio: 3,
    when: (c) => c.yard && calm(c) && !c.ui && !c.practice, note: 'Coins buy things. Stars (SP) make skills and talents stronger.',
    beats: [look({ two: ['#coins', '#spText'] }, T('Coins buy things. Stars (SP) make skills strong.'), 5)] },
  { id: 'B4', ch: 'b', group: 'fight', topic: 'attack', speaker: 'hale', step: 'practice', from: 'trainer', to: 'armour', mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.practice, note: 'ATTACK (or the left mouse button) hits the monster in front of you.',
    beats: [{ target: (c) => (c.touch ? '#tAct' : null), hand: 'tap', key: 'Click', ev: 'hit', n: 3, keep: true, line: T('Tap ATTACK to hit!', 'Click to hit!', 'The big red ATTACK button!', 'ATTACK!') }] },
  { id: 'B5', ch: 'b', group: 'fight', topic: 'aim', speaker: 'hale', step: 'practice', from: 'trainer', to: 'armour', after: ['B4'], mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.practice, note: 'Hold ATTACK: auto-aim turns you to the closest monster.',
    beats: [{ target: (c) => (c.touch ? '#tAct' : null), hand: 'hold', key: 'Hold click', ev: (c) => (c.aim ? ['aimLock'] : ['hit']), n: (c) => (c.aim ? 1 : 2), keep: true,
      line: (c) => (c.aim ? T('Hold ATTACK: you turn to the closest monster.', 'Hold the mouse button to keep hitting.', 'Keep your thumb on ATTACK!', 'Hold ATTACK!') : T('Turn to face the monster, then hit.')) }] },
  { id: 'B6', ch: 'b', group: 'fight', topic: 'marks', speaker: 'hale', step: 'practice', from: 'trainer', to: 'armour', after: ['B4'], mode: 'world', prio: 2, combat: true,
    when: (c) => c.practice && c.near.mob, note: 'Over a monster: its level, and a diamond in its element colour.',
    beats: [{ world: 'mob', look: 4, keep: true, line: T('Lv = its level') }, { world: 'mob', look: 4, keep: true, line: T('◆ = its element') }] },
  { id: 'B7', ch: 'b', group: 'skills', topic: 'skill', speaker: 'hale', step: 'practice', from: 'trainer', to: 'armour', mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.practice && c.P.skills[0] > 0, note: 'Skills are big moves with a cool-down. Tap the round skill button (or press 1).',
    beats: [{ target: '#sk0', hand: 'tap', key: '1', ev: 'skillUse', match: (d) => d.i === 0, keep: true, line: T('Your new skill! Tap it.', 'Press [1] for your skill!', 'The round button with your skill!', 'Skill!') }] },
  { id: 'B8', ch: 'b', group: 'fight', topic: 'power', speaker: 'hale', step: 'practice', from: 'trainer', to: 'armour', after: ['B7'], mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.practice || c.reached('skill'), note: 'Hold POWER (or the right mouse button) until the ring is full, then let go.',
    beats: [{ target: (c) => (c.touch ? '#tPow' : null), hand: 'hold', key: 'Hold right mouse', ev: 'powerRelease', match: (d, c) => d.charge >= 0.5 || c.cnt('powerRelease') >= 3, keep: true,
      line: T('Hold POWER... let go!', 'Hold right mouse... let go!', 'Wait for the ring to fill!', 'Hold POWER!') }] },
  { id: 'B9', ch: 'b', group: 'fight', topic: 'roll', speaker: 'hale', step: 'roll', from: 'trainer', to: 'armour', mode: 'nudge', prio: 2, combat: true, required: true,
    when: (c) => c.near.telegraph || c.at('roll'), note: 'Red marks on the ground show where a big hit lands. ROLL (or C) out of them!',
    beats: [{ target: (c) => (c.touch ? '#tDodge' : null), hand: 'tap', key: 'C', ev: (c) => (c.near.telegraph ? ['rollDodge'] : ['rollDodge', 'roll']), keep: true,
      line: (c) => (c.near.telegraph ? T('Red mark! Tap ROLL to dodge!', 'Red mark! Press [C] to roll!', 'Quick! The green ROLL button!', 'ROLL!') : T('Tap ROLL to dodge!', 'Press [C] to roll!', 'The green ROLL button!', 'ROLL!')) }] },
  { id: 'B10', ch: 'b', group: 'skills', topic: 'skillsPage', speaker: 'quill', step: 'skill', from: 'skill', to: 'armour', mode: 'spot', prio: 3, required: true,
    when: (c) => calm(c) && (c.at('skill') || c.ui === 'skills'), note: 'Skills page: tap a skill, then Rank up to spend SP and make it stronger.',
    beats: [
      { target: '#bSkills', hand: 'tap', key: 'K', done: (c) => c.ui === 'skills' || c.trained, line: T('Tap Skills.', 'Press [K] for Skills.', 'The gold star button, up here!', 'Tap Skills!') },
      { target: '#panel .lrow[data-sk="0"]', hand: 'tap', tap: true, keep: true, done: (c) => c.trained, line: T('Tap your skill.', 'Click your skill.') },
      { target: { btn: /^Rank up/ }, hand: 'tap', done: (c) => c.trained, line: T('Tap Rank up: stronger!', 'Click Rank up: stronger!', 'The gold Rank up button!', 'Rank up!') },
      { target: '#panel .pn-x', hand: 'tap', key: 'Esc', done: (c) => c.trained && c.ui !== 'skills', line: T('Tap ✕ to close.', 'Press [Esc] to close.') },
    ] },
  { id: 'B11', ch: 'b', group: 'skills', topic: 'skillbar', speaker: 'quill', step: 'skill', to: 'equip', after: ['B10'], mode: 'spot', prio: 3,
    when: (c) => calm(c) && !c.ui && !c.map, note: 'Your skills live at the bottom. More wake up as the story goes on; the big one is your ULTIMATE.',
    beats: [look('#skillbar', T('Your skills live here.')), look('#sk3', T('More wake up later. The big one is your ULTIMATE!'))] },
  { id: 'B12', ch: 'b', group: 'skills', topic: 'talents', speaker: 'quill', step: 'skill', to: 'firstHunt', after: ['B11'], mode: 'note', prio: 4,
    when: (c) => c.sp >= 1, note: 'Spare stars (SP)? Talents in the Skills page make you tougher, too.',
    beats: [look('#bSkills', T('Spare stars? Talents make you tougher, too.'))] },

  // ---------------------------------------------------------------- Act C: Rowan's gift (steps 5-6)
  { id: 'C1', ch: 'b', group: 'gear', topic: 'bag', speaker: 'quill', step: 'equip', mode: 'spot', prio: 3, required: true, lingers: true,
    when: (c) => calm(c) && c.at('equip') && !c.map && !c.ui, done: (c) => ARMOUR_WORN(c) && WEAPON_PLUS(c), note: 'The Bag (B) holds everything you carry, and shows what your hero wears.',
    beats: [{ target: '#bBag', hand: 'tap', key: 'B', done: (c) => c.ui === 'bag', keep: false, line: T('Tap Bag to see your new things.', 'Press [B] for your Bag.', 'The brown Bag button, up here!', 'Tap Bag!') }] },
  { id: 'C2', ch: 'b', group: 'gear', topic: 'item', speaker: 'quill', step: 'equip', mode: 'spot', prio: 3, required: true,
    when: (c) => c.ui === 'bag' && !ARMOUR_WORN(c), done: ARMOUR_WORN, note: 'Tap a slot on your hero to see the gear you can swap in. Tap an item to read it.',
    beats: [
      { target: '#panel .gslot[data-slot="armor"]', hand: 'tap', done: (c) => swapIs(c, 'armor') || sel(c, 'armor'), line: T('Tap ARMOUR on your hero.', 'Click the armour slot on your hero.', 'The empty box by your hero!', 'Tap the slot!') },
      { target: { cell: 'armor' }, hand: 'tap', done: (c) => sel(c, 'armor'), line: T('Tap the new armour.', 'Click the new armour.', 'Tap the armour picture!', 'Tap it!') },
    ] },
  { id: 'C3', ch: 'b', group: 'gear', topic: 'compare', speaker: 'quill', step: 'equip', after: ['C2'], mode: 'spot', prio: 3,
    when: (c) => c.ui === 'bag' && sel(c, 'armor') && !ARMOUR_WORN(c), done: ARMOUR_WORN, note: 'Green ▲ numbers mean better. Armour makes monster hits hurt less.',
    beats: [look('#panel [data-sc="det"] .card', T('Green ▲ numbers = better!'), 4), look('#panel [data-sc="det"] .card', T('Armour = monsters hurt you less.'), 4)] },
  { id: 'C4', ch: 'b', group: 'gear', topic: 'equip', speaker: 'quill', step: 'equip', after: ['C2'], mode: 'spot', prio: 3, required: true,
    when: (c) => c.ui === 'bag' && sel(c, 'armor'), done: ARMOUR_WORN, note: 'Equip puts gear on your hero.',
    beats: [{ target: { btn: /^Equip$/ }, hand: 'tap', done: ARMOUR_WORN, line: T('Tap Equip to put it on!', 'Click Equip to put it on!', 'The gold Equip button, on the right!', 'Tap Equip!') }] },
  { id: 'C5', ch: 'b', group: 'gear', topic: 'weapon', speaker: 'quill', step: 'equip', after: ['C4'], mode: 'spot', prio: 3, required: true,
    when: (c) => c.ui === 'bag' && ARMOUR_WORN(c) && c.has('weaponPlusInBag'), done: WEAPON_PLUS, note: 'A better weapon makes every hit stronger.',
    beats: [
      { target: '#panel .gslot[data-slot="weapon"]', hand: 'tap', done: (c) => swapIs(c, 'weapon') || sel(c, 'weapon'), line: T('Now your new weapon. Tap WEAPON.', 'Now your new weapon: click the weapon slot.', 'The weapon box by your hero!', 'Tap the slot!') },
      { target: { cell: 'weapon' }, hand: 'tap', done: (c) => sel(c, 'weapon'), line: T('Tap the sharpened weapon.', 'Click the sharpened weapon.') },
      { target: { btn: /^Equip$/ }, hand: 'tap', done: WEAPON_PLUS, line: T('Tap Equip!', 'Click Equip!') },
    ] },
  { id: 'C6', ch: 'b', group: 'gear', topic: 'stats', speaker: 'quill', step: 'equip', from: 'equip', to: 'firstHunt', after: ['C4'], mode: 'spot', prio: 3,
    when: (c) => c.ui === 'bag' && ARMOUR_WORN(c), note: 'Attack = how hard you hit. Health = how much you can take. Armour = less damage.',
    beats: [look('#panel .gear-stats', T('Attack = how hard you hit. Health = how much you can take.'), 6)] },
  { id: 'C7', ch: 'b', group: 'gear', topic: 'best', speaker: 'quill', step: 'equip', from: 'equip', to: 'firstHunt', after: ['C6'], mode: 'spot', prio: 3,
    when: (c) => c.ui === 'bag', note: '★ Equip best puts on your strongest gear in one tap. A green ▲ on Bag means better gear.',
    beats: [look('#panel .best-btn', T('Next time: ★ Equip best does it all in one tap!', 'Next time: ★ Equip best does it all in one click!')), look('#panel .best-btn', T('A green ▲ on Bag means better gear.'))] },
  { id: 'C8', ch: 'b', group: 'gear', topic: 'close', speaker: 'quill', step: 'equip', from: 'equip', to: 'firstHunt', after: ['C7'], mode: 'spot', prio: 3,
    when: (c) => c.ui === 'bag', note: 'The ✕ (or Esc) closes any page.',
    beats: [{ target: '#panel .pn-x', hand: 'tap', key: 'Esc', done: (c) => c.ui !== 'bag', keep: true, line: T('Tap ✕ to close.', 'Press [Esc] or click ✕.') }] },
  { id: 'C9', ch: 'b', group: 'fight', topic: 'potion', speaker: 'quill', from: 'armour', mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.pots > 0 && !c.ui && !c.map && (c.hp < 0.6 || (c.done('C8') && calm(c))), note: 'HEAL (or Q) drinks a potion. The number next to the coins is how many you have.',
    beats: [
      { target: (c) => (c.touch ? '#tPot' : '#pots'), hand: 'tap', key: 'Q', ev: 'potionUse', keep: true, lookIf: (c) => c.hp >= 0.95, look: 4,
        line: (c) => (c.hp < 0.95 ? T('Hurt? Tap HEAL to drink a potion.', 'Hurt? Press [Q].', 'The pink HEAL button!', 'HEAL!') : T('When you\'re hurt, tap HEAL.', 'When you\'re hurt, press [Q].')) },
      look((c) => (c.touch ? '#tPot' : '#pots'), T('This number = potions left.'), 3),
    ] },
  { id: 'C10', ch: 'b', group: 'gear', topic: 'quick', speaker: 'quill', from: 'smith', to: 'king1', mode: 'spot', prio: 4,
    when: (c) => calm(c) && c.has('twoUsables') && !c.ui && !c.map && c.safe, note: 'Pin a favourite potion to a quick slot for one-tap use.',
    beats: [{ target: '#potBelt .qs', ok: true, look: 5, keep: true, ev: 'quickPin', line: T('Pin a favourite here for one-tap use.', 'Pin a favourite here: keys [5] and [6].') }] },

  // ---------------------------------------------------------------- Act D: map, menu, quests (step 7, then before the gate)
  { id: 'D1', ch: 'b', group: 'quest', topic: 'map', speaker: 'quill', step: 'map', from: 'map', to: 'ready', mode: 'spot', prio: 3, required: true,
    when: (c) => calm(c) && (c.at('map') || c.map), note: 'The map (M, or tap the minimap): World shows all the lands, City this city, Me finds you.',
    beats: [
      { target: '#mini', hand: 'tap', key: 'M', done: (c) => c.map, line: T('Tap the map.', 'Press [M] for the map.', 'The round map, top right!', 'Tap the map!') },
      tap('#mapTabWorld', T('World = all the lands.', 'World = all the lands. Click it!')),
      tap('#mapTabCity', T('City = this city.', 'City = this city. Click it!')),
      tap('#mapCenter', T('Me = find yourself.', 'Me = find yourself. Click it!')),
    ] },
  { id: 'D2', ch: 'b', group: 'quest', topic: 'mapMarks', speaker: 'quill', step: 'map', from: 'map', to: 'ready', after: ['D1'], mode: 'spot', prio: 3, chain: true,
    when: (c) => c.map, note: 'On the map: a gold ! is someone to talk to, a red ✖ is a big monster.',
    beats: [look('#bigmap', T('Gold ! = people to talk to. Red ✖ = big monsters.'), 5),
      { target: '#bMapClose', hand: 'tap', key: 'Esc', done: (c) => !c.map, keep: true, line: T('Tap to close.', 'Press [Esc] to close.') }] },
  { id: 'D3', ch: 'b', group: 'quest', topic: 'questBook', speaker: 'quill', step: 'firstHunt', mode: 'spot', prio: 3,
    when: (c) => c.at('firstHunt') && c.inCity && calm(c) && !c.map && (!c.ui || c.ui === 'quests'), note: 'Tap the quest box (or J) to see every quest you have.',
    beats: [
      { target: '#quest', hand: 'tap', key: 'J', done: (c) => c.ui === 'quests', line: T('Tap the quest box to see all your quests.', 'Press [J] for quests.') },
      { target: '#panel .pn-x', hand: 'tap', key: 'Esc', done: (c) => c.ui !== 'quests', keep: true, when: (c) => c.ui === 'quests', line: T('Tap ✕ to close.', 'Press [Esc] to close.') },
    ] },
  { id: 'D4', ch: 'b', group: 'quest', topic: 'menu', speaker: 'quill', step: 'firstHunt', after: ['D3'], mode: 'spot', prio: 3,
    when: (c) => c.at('firstHunt') && c.inCity && calm(c) && !c.map, done: (c) => c.stickers > 0 && !c.menu && c.ui !== 'journal', note: 'Menu has your Journal, the Guide and Settings. Stickers in the Journal give rewards.',
    beats: [
      { target: '#bPause', hand: 'tap', key: 'Esc', done: (c) => c.menu || c.ui === 'journal' || c.stickers > 0, line: T('Menu has your Journal, Guide and Settings.', 'Press [Esc] for the Menu: Journal, Guide, Settings.') },
      { target: { tile: /Journal/ }, hand: 'tap', done: (c) => c.ui === 'journal' || c.stickers > 0, line: T('Tap Journal.', 'Click Journal.') },
      { target: '#panel .stk.ready button', hand: 'tap', scroll: true, done: (c) => c.stickers > 0, line: T('Your first sticker! Tap Collect!', 'Your first sticker! Click Collect!') },
      { target: '#panel .pn-x', hand: 'tap', key: 'Esc', done: (c) => c.ui !== 'journal' && !c.menu, line: T('Tap ✕ to close.', 'Press [Esc] to close.') },
    ] },
  { id: 'D5', ch: 'b', group: 'quest', topic: 'notes', speaker: 'quill', step: 'firstHunt', after: ['D4'], mode: 'spot', prio: 3,
    when: (c) => calm(c) && !c.ui && !c.map && !c.menu, note: 'Forgot something? Tap and hold Quill in the quest box, or open Guide → Coach notes.',
    beats: [look('#quest .q-quill', T('Forgot something? It\'s all in Guide → Coach notes.'), 5)] },

  // ---------------------------------------------------------------- Act E: the first hunt outside the walls (step 8)
  { id: 'E1', ch: 'b', group: 'travel', topic: 'gate', speaker: 'quill', step: 'firstHunt', after: ['D5'], mode: 'world', prio: 4,
    when: (c) => c.at('firstHunt') && c.inCity && calm(c) && !c.ui && !c.map, done: (c) => c.at('firstHunt') && !c.inCity, note: 'The city gates open once Trainer Hale says you are ready.',
    beats: [{ world: 'gate', done: (c) => !c.inCity, line: T('Out this way!') }] },
  { id: 'E2', ch: 'b', group: 'fight', topic: 'foe', speaker: 'quill', from: 'firstHunt', mode: 'world', prio: 4, combat: true,
    when: (c) => !!c.near.mob && !c.near.mob.practice && !c.inCity, note: 'Check a monster\'s level: green = OK, orange = strong, red = too strong, run!',
    beats: [{ world: 'mob', look: 4, ev: 'hit', keep: true, line: (c) => { const m = c.near.mob || {}; return T(m.rel === 'red' ? `Lv ${m.lvl || '?'}. Too strong! Run!` : m.rel === 'orange' ? `Lv ${m.lvl || '?'}. Strong! Careful!` : `Lv ${m.lvl || '?'} ${m.name || 'monster'}. OK for you!`); } }] },
  { id: 'E3', ch: 'b', group: 'fight', topic: 'element', speaker: 'quill', from: 'firstHunt', after: ['E2'], mode: 'world', prio: 4, combat: true,
    when: (c) => !!c.near.mob && !!c.near.mob.match && !c.inCity, note: 'Elements: Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water.',
    beats: [{ world: 'mob', look: 5, ev: ['weakHit', 'resistHit'], keep: true, line: (c) => { const m = c.near.mob || {}; return T(m.match === 'win' ? `◆ ${m.elemName}! You beat ${m.elemName}: x1.5!` : `◆ ${m.elemName}! It resists you: keep hitting.`); } }] },
  { id: 'E4', ch: 'b', group: 'fight', topic: 'loot', speaker: 'quill', from: 'firstHunt', mode: 'world', prio: 4, combat: true,
    when: (c) => c.near.loot, note: 'Monsters drop coins and things. Walk over them to pick them up.',
    beats: [{ world: 'loot', ev: 'lootPick', keep: true, line: T('Walk over it to grab it!') }] },
  { id: 'E5', ch: 'b', group: 'hud', topic: 'xpGain', speaker: 'quill', from: 'firstHunt', mode: 'nudge', prio: 4, combat: true,
    when: (c) => c.did('kill') && !c.ui, note: 'Every monster you beat gives XP.',
    beats: [{ target: '#xpBar', look: 3, keep: true, line: T('XP! Your green bar grows.') }] },
  { id: 'E6', ch: 'b', group: 'fight', topic: 'heal', speaker: 'quill', from: 'armour', mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.hp < 0.5 && c.pots > 0 && !c.ui, done: (c) => c.did('potionUse'), note: 'Low on health? Drink a potion with HEAL (or Q).',
    beats: [{ target: (c) => (c.touch ? '#tPot' : '#pots'), hand: 'tap', key: 'Q', ev: 'potionUse', keep: true, line: T('Ouch! Tap HEAL!', 'Ouch! Press [Q]!', 'The pink HEAL button!', 'HEAL!') }] },
  { id: 'E7', ch: 'b', group: 'skills', topic: 'levelUp', speaker: 'quill', from: 'trainer', mode: 'spot', prio: 3,
    when: (c) => c.did('levelUp') && calm(c) && !c.map && (!c.ui || c.ui === 'skills'), note: 'Each level gives stars (SP). Spend them in Skills.',
    beats: [look('#lvl', T('LEVEL UP! You got stars (SP).')), { target: '#bSkills', hand: 'tap', key: 'K', ok: true, keep: true, done: (c) => c.ui === 'skills', line: T('Spend them in Skills!', 'Spend them in Skills: press [K]!') }] },
  { id: 'E8', ch: 'b', group: 'gear', topic: 'bagCheck', speaker: 'quill', step: 'firstHunt', from: 'firstHunt', to: 'shop', mode: 'spot', prio: 3,
    when: (c) => c.cnt('kill') >= 4 && calm(c) && !c.map && (!c.ui || c.ui === 'bag'), note: 'Look in your Bag after a hunt: monsters drop things to sell or use.',
    beats: [{ target: '#bBag', hand: 'tap', key: 'B', done: (c) => c.ui === 'bag', keep: true, line: T('See what you found: tap Bag.', 'See what you found: press [B].') }] },
  { id: 'E9', ch: 'b', group: 'later', topic: 'night', speaker: 'quill', from: 'trainer', mode: 'nudge', prio: 4,
    when: (c) => c.night && calm(c) && !c.ui && !c.map, note: 'At night more monsters come out, and they give more XP.',
    beats: [{ target: (c) => (c.touch ? null : '#clock'), look: 3, keep: true, line: T('Night: more monsters, more XP!') }] }, // the moon dial is hidden on phones
  { id: 'E10', ch: 'b', group: 'fight', topic: 'down', speaker: 'quill', from: 'wake', mode: 'spot', prio: 1, down: true,
    when: (c) => c.down && !c.boss, note: 'If you fall, you wake up by the city fountain (or at your inn) and keep your things.',
    beats: [look('#downText', T('Oops! You wake up by the fountain with all your things.'), 4), { target: '#bRespawn', hand: 'tap', ev: 'respawn', keep: true, done: (c) => !c.down, line: T('Tap here to get up.', 'Click here to get up.') }] },

  // ---------------------------------------------------------------- Act F: errands in town (steps 9-11)
  { id: 'F1', ch: 'b', group: 'shop', topic: 'goShop', speaker: 'quill', step: 'shop', mode: 'world', prio: 4, required: true,
    when: (c) => c.at('shop') && calm(c) && !c.ui && !c.map, done: (c) => c.ui === 'shop', place: 'merchant', note: 'Tilly the Trader sells potions and gear, and buys your spare things.',
    beats: [{ world: 'npc:merchant', done: (c) => c.ui === 'shop', line: T('Tilly\'s market. Follow the gold arrow!') }] },
  { id: 'F2', ch: 'b', group: 'shop', topic: 'buy', speaker: 'tilly', step: 'shop', from: 'firstHunt', mode: 'spot', prio: 3, required: true,
    when: (c) => c.ui === 'shop' && c.view().shop === 'buy', note: 'At a merchant: tap an item, then Buy. Coins go down, the item goes in your Bag.',
    beats: [
      { target: { cell: 'potion' }, hand: 'tap', done: (c) => sel(c, 'potion') || c.cnt('shopBuy') > 0, line: T('Tap a potion.', 'Click a potion.') },
      { target: { btn: /^Buy ·/ }, hand: 'tap', ev: 'shopBuy', keep: true, line: (c) => (c.freeBuy ? T('First one\'s a gift! Tap Buy!', 'First one\'s a gift! Click Buy!') : T('Tap Buy!', 'Click Buy!')) },
      look('#panel .pn-res .coin', T('See? Coins went down, potions went up!'), 3),
    ] },
  { id: 'F3', ch: 'b', group: 'shop', topic: 'sell', speaker: 'tilly', step: 'shop', from: 'firstHunt', after: ['F2'], mode: 'spot', prio: 3,
    when: (c) => c.ui === 'shop', note: 'Merchants buy things too: open Sell, tap a monster drop, tap Sell.',
    beats: [
      { target: { btn: /^Sell$/ }, hand: 'tap', done: (c) => c.view().shop === 'sell' || c.cnt('shopSell') > 0, skip: (c) => !c.has('materialInBag') && !c.cnt('shopSell'), line: T('I buy things too! Tap Sell.', 'I buy things too! Click Sell.') },
      { target: { cell: 'material' }, hand: 'tap', done: (c) => sel(c, 'material') || c.cnt('shopSell') > 0, skip: (c) => !c.has('materialInBag') && !c.cnt('shopSell'), line: T('Tap a monster drop.', 'Click a monster drop.') },
      { target: { btn: /^Sell( 1)? · / }, hand: 'tap', ev: 'shopSell', keep: true, lookIf: (c) => !c.has('materialInBag'), look: 4,
        line: (c) => (c.has('materialInBag') || c.cnt('shopSell') ? T('Tap Sell.', 'Click Sell.') : T('Bring me monster drops, I\'ll buy them!')) },
    ] },
  { id: 'F4', ch: 'b', group: 'shop', topic: 'charm', speaker: 'tilly', step: 'shop', from: 'firstHunt', to: 'guardians', after: ['F3'], mode: 'spot', prio: 3,
    when: (c) => c.ui === 'shop' && c.view().shop === 'buy' && c.canCharm && !c.P.equip.accessory, done: (c) => !!c.P.equip.accessory || c.has('charmInBag'), note: 'Charms give extra power. Buy one at a merchant, then wear it.',
    beats: [
      { target: { cell: 'charm' }, hand: 'tap', done: (c) => sel(c, 'charm'), line: T('A charm gives extra power. Want one?') },
      { target: { btn: /^Buy ·/ }, hand: 'tap', done: (c) => c.has('charmInBag'), line: T('Tap Buy!', 'Click Buy!') },
    ] },
  { id: 'F5', ch: 'b', group: 'shop', topic: 'wearCharm', speaker: 'quill', from: 'firstHunt', to: 'king1', after: ['F4'], mode: 'spot', prio: 3,
    when: (c) => c.has('charmInBag') && !c.P.equip.accessory && calm(c) && !c.map, done: (c) => !!c.P.equip.accessory, note: 'Wear a new charm: Bag, then ★ Equip best.',
    beats: [
      { target: '#panel .pn-x', hand: 'tap', done: (c) => c.ui !== 'shop', when: (c) => c.ui === 'shop', optional: true, line: T('Tap ✕ to close.', 'Press [Esc] to close.') },
      { target: '#bBag', hand: 'tap', key: 'B', done: (c) => c.ui === 'bag', line: T('Wear it: tap Bag.', 'Wear it: press [B].') },
      { target: '#panel .best-btn', hand: 'tap', done: (c) => !!c.P.equip.accessory, line: T('Tap ★ Equip best.', 'Click ★ Equip best.') },
    ] },
  { id: 'F6', ch: 'b', group: 'shop', topic: 'goSmith', speaker: 'quill', step: 'smith', mode: 'world', prio: 4, required: true,
    when: (c) => c.at('smith') && calm(c) && !c.ui && !c.map, done: (c) => c.ui === 'smith', place: 'smith', note: 'Brenna the Smith makes your weapon and armour stronger with ore and coins.',
    beats: [{ world: 'npc:smith', done: (c) => c.ui === 'smith', line: T('Brenna the Smith. Follow the gold arrow!') }] },
  { id: 'F7', ch: 'b', group: 'shop', topic: 'enhance', speaker: 'brenna', step: 'smith', from: 'firstHunt', mode: 'spot', prio: 3, required: true,
    when: (c) => c.ui === 'smith', note: 'Enhancing at the smith costs ore and coins and makes gear stronger, +1 at a time.',
    beats: [
      look('#panel .forge .cost', T('I make gear stronger with ore and coins.'), 4, { skip: (c) => c.cnt('smithEnhance') > 0 }),
      { target: { btn: /^Enhance to/ }, hand: 'tap', ev: 'smithEnhance', keep: true, line: (c) => (c.freeEnh ? T('This one\'s on me! Tap Enhance!', 'This one\'s on me! Click Enhance!') : T('Tap Enhance!', 'Click Enhance!')) },
      look('#panel .forge .pips', T('Stronger! Your weapon hits harder now.'), 3),
    ] },
  { id: 'F8', ch: 'b', group: 'shop', topic: 'dig', speaker: 'quill', from: 'firstHunt', mode: 'nudge', prio: 4,
    when: (c) => calm(c) && (c.near.ore || c.digSlot) && !c.inCity, note: 'Ore veins: pick the dig tool, then ATTACK the rock. The smith needs ore.',
    beats: [
      { target: '#hotbar [data-ic="dig"]', hand: 'tap', key: '2', done: (c) => c.digSlot, line: T('Ore! Pick your dig tool.', 'Ore! Pick the dig tool [2].') },
      { world: 'ore', ev: 'gather', keep: true, line: T('Now tap ATTACK on the rock.', 'Now click the rock.') },
    ] },

  // ---------------------------------------------------------------- Act G: Bertha, the bell, King Gloop (steps 12-14)
  { id: 'G1', ch: 'b', group: 'travel', topic: 'waystone', speaker: 'quill', from: 'firstHunt', mode: 'world', prio: 4,
    when: (c) => !!c.near.waystone && c.near.waystone.awake && calm(c), note: 'Touch every waystone: then you can jump between them in a blink.',
    beats: [{ world: 'waystone', ev: 'waystoneTouch', keep: true, line: T('A waystone! Touch it to remember it.') }] },
  { id: 'G2', ch: 'b', group: 'quest', topic: 'mapBoss', speaker: 'quill', step: 'bertha', mode: 'spot', prio: 3,
    when: (c) => c.at('bertha') && calm(c) && !c.ui, note: 'Big monsters are the red ✖ on your map.',
    beats: [{ target: '#mini', hand: 'tap', ok: true, look: 5, ev: 'mapOpen', keep: true, line: T('Bertha is the red ✖ on your map.') }] },
  { id: 'G3', ch: 'b', group: 'boss', topic: 'miniBoss', speaker: 'hale', step: 'bertha', from: 'guardians', mode: 'world', prio: 2, combat: true,
    when: (c) => c.near.mini, done: (c) => c.past('bertha'), note: 'Mini bosses wind up big moves. When one lowers its head, ROLL sideways!',
    beats: [{ world: 'mini', look: 4, keep: true, line: T('Big Bertha! When she lowers her head: ROLL!') },
      { target: (c) => (c.touch ? '#tDodge' : null), key: 'C', hand: 'tap', ev: ['rollDodge', 'miniDown'], keep: true, line: T('ROLL sideways!', 'Press [C] to roll!') }] },
  { id: 'G4', ch: 'b', group: 'boss', topic: 'bell', speaker: 'quill', step: 'gloop', mode: 'world', prio: 3,
    when: (c) => c.at('gloop') && c.near.bell && calm(c), note: 'A guardian wakes with a ritual: here, ring the Old Bell. Fill up on potions first.',
    beats: [{ world: 'bell', look: 4, keep: true, line: T('This is the Old Bell. Are your potions full?') },
      { target: (c) => (c.touch ? '#tUse' : '#prompt'), hand: 'tap', key: 'E', ev: 'bossCall', keep: true, line: T('Tap RITUAL to ring it and wake King Gloop!', 'Press [E] to ring it!') }] },
  { id: 'G5', ch: 'b', group: 'boss', topic: 'bossCam', speaker: 'quill', from: 'guardians', mode: 'nudge', prio: 1, combat: true, boss: true,
    when: (c) => c.boss && c.did('bossSpawn'), note: 'In a boss fight the camera steps back so you can see the whole boss.',
    beats: [{ target: null, look: 3, keep: true, line: T('He\'s big! The camera steps back.') }] },
  { id: 'G6', ch: 'b', group: 'boss', topic: 'bossBar', speaker: 'quill', from: 'guardians', after: ['G5'], mode: 'nudge', prio: 1, combat: true, boss: true,
    when: (c) => c.boss, note: 'A boss has a big health bar at the top. Make it empty!',
    beats: [{ target: '#bossbar', look: 3, keep: true, line: T('His health is up here. Make it empty!') }] },
  { id: 'G7', ch: 'b', group: 'boss', topic: 'split', speaker: 'quill', from: 'guardians', mode: 'world', prio: 1, combat: true, boss: true,
    when: (c) => c.boss && c.did('bossSplit'), note: 'King Gloop splits into little slimes. Keep hitting the big one.',
    beats: [{ world: 'boss', look: 3, keep: true, line: T('He split! Keep hitting the big one.') }] },
  { id: 'G8', ch: 'b', group: 'boss', topic: 'bossHeal', speaker: 'quill', from: 'guardians', mode: 'nudge', prio: 1, combat: true, boss: true,
    when: (c) => c.boss && c.hp < 0.4 && c.pots > 0, note: 'In a boss fight, drink a potion before your health runs out.',
    beats: [{ target: (c) => (c.touch ? '#tPot' : '#pots'), hand: 'tap', key: 'Q', ev: 'potionUse', keep: true, line: T('Tap HEAL!', 'Press [Q]!') }] },
  { id: 'G9', ch: 'b', group: 'boss', topic: 'bossDown', speaker: 'quill', from: 'guardians', mode: 'spot', prio: 1, down: true, boss: true,
    when: (c) => c.down && (c.boss || c.at('gloop')), note: 'Fell in a boss fight? The guardian goes back to sleep. Ring the bell again!',
    beats: [look('#downText', T('Don\'t worry! Gloop goes back to sleep.'), 4), { target: '#bRespawn', hand: 'tap', ev: 'respawn', keep: true, done: (c) => !c.down, line: T('Then ring the bell again!') }] },
  { id: 'G10', ch: 'b', group: 'skills', topic: 'newSkill', speaker: 'quill', from: 'gloop', mode: 'nudge', prio: 3, combat: true,
    when: (c) => c.P.skills[1] > 0 && !c.ui && !c.map && !c.boss, note: 'A new skill woke up: it sits next to the first one (or press 2).',
    beats: [{ target: '#sk1', hand: 'tap', key: '2', ev: 'skillUse', match: (d) => d.i === 1, keep: true, line: T('A new skill woke up! Tap it to try.', 'Press [2] to try it!') }] },
  { id: 'G11', ch: 'b', group: 'gear', topic: 'bossWeapon', speaker: 'quill', from: 'gloop', mode: 'spot', prio: 3,
    when: (c) => c.has('guardianWeaponInBag') && calm(c) && !c.map, done: (c) => c.has('guardianWeaponWorn'), note: 'Guardians drop great weapons. Bag, then ★ Equip best.',
    beats: [{ target: '#bBag', hand: 'tap', key: 'B', done: (c) => c.ui === 'bag', line: T('Gloop\'s weapon! Open your Bag.', 'Gloop\'s weapon! Press [B].') },
      { target: '#panel .best-btn', hand: 'tap', done: (c) => c.has('guardianWeaponWorn'), line: T('Tap ★ Equip best.', 'Click ★ Equip best.') }] },
  { id: 'G12', ch: 'b', group: 'skills', topic: 'bossSp', speaker: 'quill', from: 'gloopTold', to: 'adopt', mode: 'spot', prio: 3,
    when: (c) => c.sp >= 3 && calm(c) && !c.map && (!c.ui || c.ui === 'skills'), done: (c) => c.past('gloop') && c.sp < 3, note: 'Guardians give 3 stars (SP). Rank up a skill or a talent.',
    beats: [{ target: '#bSkills', hand: 'tap', key: 'K', done: (c) => c.ui === 'skills', line: T('3 new stars! Open Skills.', '3 new stars! Press [K].') },
      { target: '#panel .lrow .can', hand: 'tap', tap: true, keep: true, line: T('Tap a ▲ skill or talent.', 'Click a ▲ skill or talent.') },
      { target: { btn: /^Rank up/ }, hand: 'tap', ev: ['skillRank', 'passiveRank'], keep: true, line: T('Tap Rank up!', 'Click Rank up!') }] },
  { id: 'G13', ch: 'b', group: 'travel', topic: 'travel', speaker: 'quill', from: 'gloopTold', mode: 'world', prio: 4,
    when: (c) => calm(c) && c.cityDist > 80 && !!c.near.waystone && c.near.waystone.touched, note: 'Touch a waystone to jump to any other awake waystone you have touched.',
    beats: [{ world: 'waystone', ev: 'travel', keep: true, line: T('Tired of walking? Touch it and jump back to the city!') }] },

  // ---------------------------------------------------------------- Act H: graduation and hand-off (steps 15-17)
  { id: 'H1', ch: 'b', group: 'quest', topic: 'castle', speaker: 'quill', step: 'king1', mode: 'world', prio: 3,
    when: (c) => (c.at('king1') && c.inCastle) || (c.past('king1') && c.inCastle && c.leaveBtn), note: 'Climb the castle stairs to the Throne Room. The Leave castle button takes you out.',
    beats: [{ world: 'npc:king', ev: 'talk', match: (d) => d.npc === 'king', keep: true, done: (c) => c.past('king1'), line: T('Climb the stairs to the top!') },
      { target: '#bLeaveCastle', hand: 'tap', ev: 'leaveCastle', keep: true, done: (c) => !c.inCastle, line: T('Tap here to leave the castle.', 'Click here to leave the castle.') }] },
  { id: 'H2', ch: 'b', group: 'pet', topic: 'graduation', speaker: 'quill', from: 'adoptDone', mode: 'spot', prio: 3,
    when: (c) => calm(c) && !c.ui && !c.map, note: 'You finished the Beginner\'s Road! The Coach Medal sticker waits in your Journal.',
    beats: [look(null, T('You did it! You know all the basics!'), 6), look(null, T('Keeper Fen will teach you about your Companion.'), 6), look('#quest .q-quill', T('I\'m in your quest box if you need me!'), 6)] },

  // ---------------------------------------------------------------- Keeper Fen's Companion lessons (side quests, docs/PET_SYNERGY.md)
  { id: 'petgear', ch: 'fen', group: 'pet', topic: 'petgear', speaker: 'fen', mode: 'spot', prio: 3,
    when: (c) => c.side('petgear') === 1 && calm(c) && !c.map, done: (c) => c.side('petgear') > 1, note: 'Companion gear: open your Companion, Gear tab, Put on.',
    beats: [
      { target: '#petChip', hand: 'tap', key: 'O', done: (c) => c.ui === 'pet', line: T('Tap your Companion.', 'Press [O] for your Companion.') },
      { target: '#panel .ptabs button[data-tab="gear"]', hand: 'tap', done: (c) => c.petTab() === 'gear', line: T('Tap Gear.', 'Click Gear.') },
      { target: { btn: /^Put on/, root: '#panel .pgear', scroll: true }, hand: 'tap', done: (c) => c.side('petgear') !== 1, line: T('Tap Put on: the Sprout Collar!', 'Click Put on: the Sprout Collar!') },
    ] },
  { id: 'petsp', ch: 'fen', group: 'pet', topic: 'petsp', speaker: 'fen', mode: 'spot', prio: 3,
    when: (c) => c.side('petsp') === 1 && calm(c) && !c.map, done: (c) => c.side('petsp') > 1, note: 'Pet Skill Points: Companion page, Skills tab, tap +.',
    beats: [
      { target: '#petChip', hand: 'tap', key: 'O', done: (c) => c.ui === 'pet', line: T('Tap your Companion.', 'Press [O] for your Companion.') },
      { target: '#panel .ptabs button[data-tab="skills"]', hand: 'tap', done: (c) => c.petTab() === 'skills', line: T('Tap Skills.', 'Click Skills.') },
      { target: { btn: /^\+/, root: '#panel .prank', scroll: true }, hand: 'tap', done: (c) => c.side('petsp') !== 1, line: T('Tap + to spend a Pet Skill Point!', 'Click + to spend a Pet Skill Point!') },
    ] },
  { id: 'petsyn', ch: 'fen', group: 'pet', topic: 'petsyn', speaker: 'fen', mode: 'nudge', prio: 2, combat: true,
    when: (c) => c.side('petsyn') === 1 && !c.map && !c.ui, done: (c) => c.side('petsyn') > 1, place: 'petRing', note: 'Synergy: fight to fill the bar, tap your Companion to transform, then use its two skills.',
    beats: [
      { world: 'ring', done: (c) => c.syn.near || c.syn.train || c.syn.done, line: T('Synergy training! Come to the ring.') },
      { target: (c) => (c.touch ? '#tUse' : '#prompt'), hand: 'tap', key: 'E', done: (c) => c.syn.train || c.syn.done, line: T('Tap TRAIN to start.', 'Press [E] to start.') },
      { target: '#synBar', done: (c) => c.syn.full || c.syn.on || c.syn.done, line: T('Fight! The bar fills.') },
      { target: '#tSyn', hand: 'tap', key: 'T', done: (c) => c.syn.on || c.syn.done, line: T('Full! Tap your Companion to transform!', 'Full! Press [T] to transform!') },
      { target: '#tFs1', hand: 'tap', key: 'Y', done: (c) => (c.syn.used & 1) || c.syn.done, line: T('Tap a Synergy skill!', 'Press [Y]: a Synergy skill!') },
      { target: '#tFs2', hand: 'tap', key: 'U', done: (c) => c.syn.done, line: T('Now the other one!', 'Press [U]: the other one!') },
      { world: 'npc:petkeeper', done: (c) => c.side('petsyn') === 3, line: T('Well done! Tell Fen!') },
    ] },

  // ---------------------------------------------------------------- later lessons (after the Beginner's Road; safe places only)
  { id: 'L-equip', ch: 'later', group: 'later', speaker: 'quill', mode: 'spot', prio: 5, done: (c) => c.expert,
    when: (c) => c.betterGear > 0 && !c.ui, note: 'Better gear in your Bag: open it and tap ★ Equip best.',
    beats: [{ target: '#bBag', hand: 'tap', key: 'B', done: (c) => c.ui === 'bag' || c.betterGear === 0, line: T('Better gear! Tap Bag.', 'Better gear! Press [B].') },
      { target: '#panel .best-btn', hand: 'tap', done: (c) => c.betterGear === 0, line: T('Tap ★ Equip best.', 'Click ★ Equip best.') }] },
  { id: 'L-talent', ch: 'later', group: 'later', speaker: 'quill', mode: 'spot', prio: 5, done: (c) => Object.values(c.P.passives).some((r) => r > 0),
    when: (c) => c.sp >= 1 && c.level >= 3 && !c.ui, note: 'Talents (Vitality, Power...) in the Skills page are always on.',
    beats: [{ target: '#bSkills', hand: 'tap', key: 'K', done: (c) => c.ui === 'skills', line: T('Try a talent: Vitality or Power.', 'Try a talent: press [K].') }] },
  { id: 'L-charm', ch: 'later', group: 'later', speaker: 'quill', mode: 'world', prio: 5, done: (c) => !!c.P.equip.accessory, place: 'merchant',
    when: (c) => c.level >= 2 && c.coins >= 100 && !c.ui, note: 'You can buy a charm at a merchant: it gives extra power.',
    beats: [{ world: 'npc:merchant', look: 6, keep: true, line: T('You can buy a charm here!') }] },
  { id: 'L-smith', ch: 'later', group: 'later', speaker: 'quill', mode: 'world', prio: 5, place: 'smith',
    done: (c) => ['weapon', 'armor'].some((s) => c.P.equip[s] && c.P.equip[s].enh > 0), when: (c) => c.canEnhance && !c.ui, note: 'Brenna the Smith makes gear stronger with ore and coins.',
    beats: [{ world: 'npc:smith', look: 6, keep: true, line: T('Brenna can make your gear stronger!') }] },
  { id: 'L-ult', ch: 'later', group: 'later', speaker: 'quill', mode: 'nudge', prio: 5,
    when: (c) => c.P.skills[3] > 0 && !c.ui, note: 'Your ULTIMATE is your biggest skill. Use it when it glows.',
    beats: [{ target: '#sk3', hand: 'tap', key: '4', ev: 'skillUse', match: (d) => d.i === 3, keep: true, line: T('Your ULTIMATE is awake! Tap it when it glows.', 'Press [4] or [R] for your ULTIMATE.') }] },
  { id: 'L-elem', ch: 'later', group: 'later', speaker: 'quill', mode: 'nudge', prio: 5,
    when: (c) => c.P.elems.length >= 2 && !c.ui, note: 'You know two elements: switch with the element button (or Tab).',
    beats: [{ target: '#elemBtn', hand: 'tap', key: 'Tab', ev: 'elemSwitch', keep: true, line: T('New element! Tap here to switch.', 'New element! Press [Tab].') }] },
  { id: 'L-ride', ch: 'later', group: 'later', speaker: 'quill', mode: 'nudge', prio: 5,
    when: (c) => c.P.mounts.length > 0 && !c.ui, note: 'RIDE (or H) rides your mount: much faster.',
    beats: [{ target: (c) => (c.touch ? '#tMount' : null), hand: 'tap', key: 'H', ev: 'ride', keep: true, line: T('Tap RIDE to ride: much faster!', 'Press [H] to ride!') }] },
  { id: 'L-djump', ch: 'later', group: 'later', speaker: 'quill', mode: 'nudge', prio: 5,
    when: (c) => c.wingTier >= 1 && !c.ui, note: 'Wings: press JUMP again in the air to double jump.',
    beats: [{ target: (c) => (c.touch ? '#tJump' : null), hand: 'tap', key: 'Space', ev: 'djump', keep: true, line: T('Wings! Tap JUMP twice to double jump.', 'Wings! Press [Space] twice.') }] },
  { id: 'L-wing2', ch: 'later', group: 'later', speaker: 'quill', mode: 'world', prio: 5, place: 'wingwright', done: (c) => c.wingTier >= 2,
    when: (c) => c.level >= 50 && c.wingTier === 1 && !c.ui, note: 'Aeris the Wingwright in Valley City can make your wings glide.',
    beats: [{ world: 'npc:wingwright', look: 6, keep: true, line: T('Aeris can make your wings glide!') }] },
  { id: 'L-glide', ch: 'later', group: 'later', speaker: 'quill', mode: 'nudge', prio: 5,
    when: (c) => c.wingTier >= 2 && !c.ui, note: 'Glide: jump from up high and hold JUMP while falling.',
    beats: [{ target: (c) => (c.touch ? '#tJump' : null), hand: 'hold', key: 'Hold Space', ev: 'glide', keep: true, line: T('Hold JUMP while falling to glide.', 'Hold [Space] while falling to glide.') }] },
  { id: 'L-wing3', ch: 'later', group: 'later', speaker: 'quill', mode: 'world', prio: 5, place: 'wingwright', done: (c) => c.wingTier >= 3,
    when: (c) => c.level >= 70 && c.wingTier === 2 && !c.ui, note: 'Aeris the Wingwright can make your wings fly.',
    beats: [{ world: 'npc:wingwright', look: 6, keep: true, line: T('Aeris can make your wings fly!') }] },
  { id: 'L-fly', ch: 'later', group: 'later', speaker: 'quill', mode: 'nudge', prio: 5,
    when: (c) => c.wingTier >= 3 && !c.ui, note: 'Fly: press JUMP three times to take off, hold JUMP to rise.',
    beats: [{ target: (c) => (c.touch ? '#tJump' : null), hand: 'tap', key: 'Space', ev: 'fly', keep: true, line: T('Tap JUMP three times to fly!', 'Press [Space] three times to fly!') }] },
  { id: 'L-travel', ch: 'later', group: 'later', speaker: 'quill', mode: 'world', prio: 5, place: 'waystone',
    when: (c) => c.linkedWays >= 2 && !!c.near.waystone && c.near.waystone.touched && !c.ui, note: 'Touch a waystone to jump to any other awake one.',
    beats: [{ world: 'waystone', ev: 'travel', keep: true, line: T('Touch a waystone to jump to another!') }] },
  { id: 'L-pet', ch: 'later', group: 'later', speaker: 'quill', mode: 'world', prio: 5, place: 'petkeeper', done: (c) => !!c.P.pet,
    when: (c) => !c.P.pet && (c.P.bosses[0] || 0) > 0 && !c.ui, note: 'A Companion egg waits at the Companion Grove in Valley City.',
    beats: [{ world: 'npc:petkeeper', look: 6, keep: true, line: T('An egg wants to choose you!') }] },
  { id: 'L-pettrain', ch: 'later', group: 'later', speaker: 'fen', mode: 'world', prio: 5, place: 'petRing', done: (c) => !!c.P.pet && c.P.pet.trains > 0,
    when: (c) => !!c.P.pet && !(c.P.pet.trains > 0) && c.petTrainable && !c.ui, note: 'Train together at the ring in the Companion Grove.',
    beats: [{ world: 'ring', look: 6, keep: true, line: T('Train together at the ring!') }] },
];

// lessons that come back whenever there is something new to say (never "done"): travel tips (hints.js TravelTips) and
// the "stuck?" hints of the current quest step. The text comes with the event.
LESSONS.push(
  { id: 'tip', ch: 'tip', group: 'travel', speaker: 'quill', mode: 'nudge', prio: 4, repeat: true, note: 'Travel tips show up next to the quest box while you explore.',
    when: (c) => !!c.dyn.tip && calm(c) && !c.ui && !c.map, beats: [{ target: '#quest', look: 7, line: (c) => T(c.dyn.tip || '') }] },
  { id: 'stuck', ch: 'tip', group: 'quest', speaker: 'quill', mode: 'nudge', prio: 3, repeat: true, note: 'Stuck? Quill gives a hint about the quest after a while.',
    when: (c) => !!c.dyn.stuck && calm(c) && !c.ui && !c.map, beats: [{ target: '#quest', look: 9, line: (c) => T(c.dyn.stuck || '') }] },
  { id: 'hale', ch: 'tip', group: 'fight', speaker: 'hale', mode: 'nudge', prio: 2, repeat: true, combat: true, note: 'Trainer Hale cheers you on in the training yard.',
    when: (c) => !!c.dyn.hale && c.practice, beats: [{ target: (c) => (c.touch ? '#sk0' : null), hand: 'tap', key: '1', look: 5, ev: 'skillUse', line: (c) => T(c.dyn.hale || '') }] },
);

// facts: the old tip cards, now a short label at the moment it happens (docs 7.1). key -> [anchor, line, note]
export const FACTS = {
  weak: ['mob', 'Weak! x1.5 damage!', 'Hit a monster with the element that beats it for one and a half times the damage.'],
  resist: ['mob', 'It resists you. Keep hitting!', 'Some monsters resist your element. Switch element if you know another, or keep hitting.'],
  immune: ['mob', 'Immune! Switch element!', 'A monster cannot be hurt by its own element. Switch to another element.'],
  shield: ['mob', 'Shield! Hit it with its weakness.', 'A shielded monster takes little damage until you hit it with the element it is weak to.'],
  armor: ['mob', 'Armoured! Skills hit harder.', 'Armoured monsters shrug off normal hits. Skills and weak-element hits get through.'],
  bagfull: ['hero', 'Bag full! Sell or store things.', 'A full bag picks up nothing. Sell to a merchant or put things in a storage chest.'],
  poison: ['hero', 'Poison! Drink an antidote.', 'Poison hurts over time. Drink an antidote, or wait it out.'],
  slow: ['hero', 'Slowed! ROLL to shake it off.', 'Webs and ice slow you for a few seconds. Rolling shakes it off faster.'],
  burrow: ['hero', 'The ground shakes: move!', 'When the ground shakes under you, move: something is coming up.'],
  pull: ['hero', 'Pulled in! Roll away!', 'Some monsters pull you in. Roll away from them.'],
  quicksand: ['hero', 'Quicksand! Slow going here.', 'Quicksand slows you down. Sand boots let you walk over it.'],
  bounce: ['hero', 'Boing! Bounce caps throw you high.', 'Bounce caps throw you high up into the air.'],
  warp: ['hero', 'Whoosh! Warp prisms move you.', 'Warp prisms carry you to the matching prism.'],
  rift: ['hero', 'A Rift Stone: bring friends!', 'Rift Stones open only for two or more heroes together.'],
  vault: ['hero', 'Twin Seal: two heroes, two plates!', 'Twin Seal vaults open when two heroes stand on the two rune plates at once.'],
  combo: ['mob', 'Combo! Two elements together!', 'When two heroes hit one monster with two different elements, it explodes.'],
  hcombo: ['hero', 'Hero combo! A friend set it up for you.', 'Hero combos: a friend\'s skill sets a monster up, your skill sets it off. Nerissa soaks (Steam Burst with fire, Deep Freeze with Yuki), Yuki frosts (Shatter Quake with Leo or Kael), Ignis burns (Wildfire with Luna), Rokh marks (Spotlight with Zia), Leo and Kael launch (Sky Slam with Rokh or Luna).'],
  gear: ['hero', 'Gear gives powers. Read it in the Bag.', 'Helmets, masks, boots and wings show on your hero and give powers.'],
  syn50: ['#synBar', 'Synergy bar: it fills as you fight.', 'The Synergy bar under your health fills when monsters hit you, and when you hit them.'],
  syn100: ['#tSyn', 'Synergy full! Tap your Companion!', 'When the Synergy bar is full, tap your Companion to transform it for a short time.'],
  mini: ['hero', 'A mini boss! Watch its big moves.', 'Mini bosses are much tougher and have special attacks. They drop great loot.'],
  ritual: ['hero', 'A guardian arena: follow the quest box.', 'Each guardian is called by a ritual: ring a bell, light fires or break seals.'],
  wings: ['hero', 'Wings! JUMP again in the air.', 'Wings: press JUMP again in the air to double jump, hold it to float down.'],
  wingfly: ['hero', 'Flying! Hold JUMP to rise.', 'While flying, hold JUMP to rise and DOWN to sink.'],
  fishhint: ['hero', 'Water! Angler Gilly gives fishing rods.', 'Angler Gilly, by the moat outside the south gate, gives fishing rods.'],
  fish: ['hero', 'Wait for the splash, then tap fast!', 'Fishing: wait for the splash, tap fast, then REEL while the marker is in the green.'],
  fair: ['hero', 'The Castle Fair! Play to win tickets.', 'Play the booth games to win Fair Tickets, then swap them for prizes at the Prize Booth. The rides are free.'],
  cook: ['hero', 'Pick a recipe: meals heal and help.', 'Meals heal you and give buffs. Eat them from your Bag.'],
  journal: ['#bPause', 'Sticker ready! Menu → Journal.', 'Stickers in the Journal (Menu) give rewards: tap Collect.'],
  stars: ['hero', 'A lucky star! Find all five.', 'Little Pip hides five lucky stars around Valley City every day.'],
  eruption: ['hero', 'Red ring: a rock is falling! Step out.', 'In the Lava dimension, glowing rocks from Mount Cinder land on red rings. Step out of a ring before it fills, or roll.'],
};
// tips that a lesson now teaches in its own moment (no label of their own)
export const FACT_LESSON = { move: 'A2', mob: 'E2', level: 'E7', loot: 'E4', telegraph: 'B9', night: 'E9', way: 'G1', gather: 'F8', mount: 'L-ride', elem: 'L-elem' };
for (const k in FACTS) {
  const [anchor, text, note] = FACTS[k], world = !anchor.startsWith('#');
  LESSONS.push({ id: 'f-' + k, ch: 'fact', group: 'facts', speaker: 'quill', mode: world ? 'world' : 'nudge', prio: 4, combat: true, fact: k, note,
    when: (c) => c.did('fact:' + k) && !c.ui && !c.map, beats: [world ? { world: anchor, look: 4, keep: true, line: T(text) } : { target: anchor, look: 4, keep: true, line: T(text) }] });
}

// Hero powers (docs/DESIGN.md "Hero traits"): the first time a hero's power shows itself, Quill names it, then points at
// the skill that uses it. main.js teachTrait(n) sends cev('trait', { n }) once per play session.
const HERO_LESSONS = [
  ['leo', 'crack', 'Ground Cracks: every 3rd swing that lands cracks the ground; a skill makes the cracks erupt.',
    T('Ground Cracks! Every 3rd hit cracks the ground.'), T('Tap Quake Smash to make the crack erupt!', 'Press [1]: Quake Smash makes it erupt!')],
  ['kael', 'stone', 'Stone Charge: blows you take and land fill it; Shield Bash slams it out for up to double damage.',
    T('Stone Charge! Blows you take or land fill it.'), T('Tap Shield Bash to slam it all out!', 'Press [1]: Shield Bash slams it out!')],
  ['rokh', 'mark', 'Hunter\'s Mark: 3 hits mark a monster; it takes more from you, and Sunpiercer does double.',
    T('Hunter\'s Mark! 3 hits mark a monster.'), T('Tap Sunpiercer: double damage on a mark!', 'Press [1]: Sunpiercer hits a mark twice as hard!')],
  ['ignis', 'heat', 'Heat: every hit warms you up; full Heat Overheats. Flame Vent blasts the Heat out.',
    T('Heat rises with every hit. Full Heat burns hotter!'), T('Tap Flame Vent to blast your Heat out!', 'Press [1]: Flame Vent blasts your Heat out!')],
  ['luna', 'star', 'Guiding Stars: every 4th star bolt that hits heals you and friends near you.',
    T('Every 4th star bolt heals you and friends near you.'), T('Stay close to friends to heal them too!')],
  ['nerissa', 'tide', 'Tidal Rhythm: a heal makes the next attack skill stronger, an attack makes the next heal stronger.',
    T('Tidal Rhythm! A heal makes your next attack stronger.'), T('And an attack makes your next heal stronger!')],
  ['zia', 'crystal', 'Prism Shards: your shards leave crystals; Prism Ray bounces off them.',
    T('Your shards left a crystal! It lasts 10 seconds.'), T('Tap Prism Ray to bounce it off the crystal!', 'Press [1]: Prism Ray bounces off crystals!')],
  ['yuki', 'frost', 'Frost Marks: daggers stack 3 marks; a skill on 3 marks Shatters the monster.',
    T('Three Frost Marks! The next skill Shatters it.'), T('Tap Shadow Step to Shatter it!', 'Press [1]: Shadow Step Shatters it!')],
];
for (const [hero, n, note, l1, l2] of HERO_LESSONS) {
  const skill = /Tap /.test(l2.t);
  LESSONS.push({ id: 'H-' + hero, ch: 'later', group: 'hero', speaker: 'quill', mode: 'nudge', prio: 3, combat: true, note,
    when: (c) => c.P.hero === hero && c.did('trait:' + n) && !c.ui && !c.map,
    beats: [{ world: 'hero', mode: 'world', look: 4, keep: true, line: l1 },
      skill ? { target: '#sk0', hand: 'tap', key: '1', ev: 'skillUse', match: (d) => d.i === 0, look: 8, keep: true, line: l2 } : { world: 'hero', mode: 'world', look: 4, keep: true, line: l2 }] });
}

export const LESSON_BY_ID = Object.fromEntries(LESSONS.map((L) => [L.id, L]));

// ---------------------------------------------------------------------------------------------------- state
export function newCoach() { return { v: 1, on: 'full', say: 0, calm: 0, done: {}, skip: {}, seen: {}, did: {}, grad: 0, gm: 0, legacy: 0, dot: 0, medalTold: 0 }; }
export function fixCoach(s) {
  const d = newCoach(); if (!s || typeof s !== 'object' || Array.isArray(s)) return d;
  const o = { ...d };
  o.on = ['full', 'quick', 'off'].includes(s.on) ? s.on : 'full';
  for (const k of ['say', 'calm', 'grad', 'gm', 'legacy', 'dot', 'medalTold']) o[k] = s[k] ? 1 : 0;
  for (const k of ['done', 'skip', 'seen']) { o[k] = {}; if (s[k] && typeof s[k] === 'object') for (const id in s[k]) if (LESSON_BY_ID[id]) o[k][id] = k === 'seen' ? Math.min(99, +s[k][id] | 0) : 1; }
  o.did = {}; if (s.did && typeof s.did === 'object') { let n = 0; for (const k in s.did) if (n++ < 300 && typeof k === 'string' && k.length < 40) o.did[k] = 1; }
  return o;
}

// the text of a beat for this device: t (touch) / d (desktop), the explicit `more` once escalated, `short` when squeezed
export function lineFor(beat, c, o = {}) {
  let L = typeof beat.line === 'function' ? beat.line(c || {}) : beat.line;
  if (typeof L === 'string') L = { t: L, d: L };
  if (!L) return '';
  const base = c && c.touch === false ? L.d || L.t : L.t;
  if (o.short && L.short) return L.short;
  if (o.more && L.more) return L.more;
  return base;
}
const resolve = (v, c) => (typeof v === 'function' ? v(c) : v);

// ---------------------------------------------------------------------------------------------------- the engine
const ESCALATE = 8000, COLLAPSE = 20000, SNOOZE = 180000, CALM_AFTER = 1500, BREATHE = 20000;
export class CoachEngine {
  constructor(state) { this.setState(state); }
  setState(state) {
    this.S = state || newCoach();
    this.cur = null; this.bi = -1; this.flags = {}; this.beatT = 0; this.shownT = 0; this.visT = 0; this.lastNow = 0;
    this.escal = false; this.collapsed = false; this.ignored = 0; this.pos0 = null; this.snooze = {}; this.xs = {};
    this.base = {}; this.counts = {}; this.spotRun = 0; this.freeT = 0; this.fresh = []; this.replayId = null; this.view = null;
    this.dyn = {}; this.dynT = {};
  }
  done(id) { return !!this.S.done[id]; }
  did(k) { return !!this.S.did[k]; }
  cnt(k) { return this.counts[k] || 0; }
  // ---- events
  ev(name, data = {}, now = Date.now()) {
    const S = this.S;
    if (name === 'fact') { if (data.key && !S.did['fact:' + data.key]) S.did['fact:' + data.key] = 1; return; }
    if (name === 'trait' && data.n) S.did['trait:' + data.n] = 1; // a hero power showed itself (main.js teachTrait)
    if (name === 'travelTip' || name === 'stuck' || name === 'hale') { const k = name === 'travelTip' ? 'tip' : name; if (data.text) { this.dyn[k] = data.text; this.dynT[k] = now; if (this.cur && this.cur.id === k) { this.drop(); this.flags = Object.fromEntries(Object.entries(this.flags).filter(([f]) => !f.startsWith(k + ':'))); } } return; }
    if (!S.did[name]) S.did[name] = 1;
    this.counts[name] = (this.counts[name] || 0) + (data.m !== undefined ? +data.m || 0 : data.deg !== undefined ? +data.deg || 0 : 1);
    if (name === 'step' && data.prev) this.stepPassed(data.prev);
    const L = this.cur; if (!L) return;
    const b = L.beats[this.bi]; if (!b || !this.lastCtx) return;
    if (this.beatMatches(b, name, data, this.lastCtx)) this.passBeat(now);
  }
  beatMatches(b, name, data, c) {
    if (name === 'coachTap') return !!b.tap && data.beat === this.bi && data.id === (this.cur && this.cur.id);
    const evs = resolve(b.ev, c); if (!evs) return false;
    const list = Array.isArray(evs) ? evs : [evs]; if (!list.includes(name)) return false;
    if (b.match && !b.match(data, c)) return false;
    const n = resolve(b.n, c);
    if (n) return (this.counts[name] || 0) - (this.base[name] || 0) >= n;
    return true;
  }
  passBeat(now) { const L = this.cur; if (!L) return; this.flags[L.id + ':' + this.bi] = 1; this.beatStart(now, true); }
  // the story moved on: lessons that belonged only to the passed step are closed (learned or not, nothing stays half-shown)
  stepPassed(key) {
    for (const L of LESSONS) if (L.ch === 'b' && L.step === key && !L.to && !this.S.done[L.id] && !L.lingers) this.S.done[L.id] = 1;
    if (this.cur && this.cur.step === key && !this.cur.to) this.drop();
  }
  drop() { this.cur = null; this.bi = -1; this.view = null; }
  beatStart(now, next) { this.beatT = now; this.visT = 0; this.hidT = 0; this.escal = false; this.collapsed = false; this.ignored = 0; this.pos0 = null; if (next) this.bi = -1; }
  // ---- player answers
  notNow(now = Date.now()) {
    const L = this.cur; if (!L) return;
    this.xs[L.id] = (this.xs[L.id] || 0) + 1;
    if (this.xs[L.id] >= 3 && !L.required) { this.S.skip[L.id] = 1; this.drop(); return; }
    this.snooze[L.id] = now + SNOOZE; this.collapsed = true;
    if (!L.required) this.drop(); else this.S.dot = 1;
  }
  ok(now = Date.now()) { const L = this.cur; if (!L) return; const b = L.beats[this.bi]; if (b && b.ok) this.passBeat(now); }
  expand(now = Date.now()) { for (const k in this.snooze) delete this.snooze[k]; this.collapsed = false; this.escal = true; this.beatT = now; this.visT = 0; this.ignored = 0; this.pos0 = null; this.S.dot = 0; }
  tapped(n = 1) { this.ignored += n; }
  replay(id) { const L = LESSON_BY_ID[id]; if (!L) return false; delete this.S.done[id]; delete this.S.skip[id]; this.xs[id] = 0; delete this.snooze[id]; for (const k in this.flags) if (k.startsWith(id + ':')) delete this.flags[k]; this.replayId = id; this.drop(); return true; }
  replayBeginner() { for (const L of LESSONS) if (L.ch === 'b' && L.id !== 'H2') { delete this.S.done[L.id]; delete this.S.skip[L.id]; } this.flags = {}; this.drop(); }
  skipAll(ch, who) { for (const L of LESSONS) if (L.ch === (ch === 'beginner' ? 'b' : ch)) this.S.done[L.id] = 1; if (ch === 'b' || ch === 'beginner') { this.S.grad = 1; if (who === 'gm') this.S.gm = 1; } this.drop(); }
  // ---- which lessons may run now
  inSpan(L, c) {
    if (this.replayId === L.id) return true;
    if (L.step && !L.from && !L.to) return c.at(L.step);
    if (L.from && !c.reached(L.from)) return false;
    if (L.step && !L.from && !c.reached(L.step)) return false;
    if (L.to && c.reached(L.to)) return false;
    return true;
  }
  eligible(L, c, now) {
    const S = this.S;
    if (S.done[L.id] || S.skip[L.id]) return false;
    if ((this.snooze[L.id] || 0) > now) return false;
    if (L.ch === 'b' && S.grad && L.id !== 'H2') return false;
    if (L.ch === 'later' && !(S.grad || c.past('adopt'))) return false;
    if (L.after && L.after.some((a) => !S.done[a] && !S.skip[a])) return false;
    if (!this.inSpan(L, c)) return false;
    if (this.replayId === L.id) return true;
    try { return !!L.when(c); } catch (e) { return false; }
  }
  // ---- the beat to show for a lesson (first one not finished), or -1 (waiting), or beats.length (all done)
  beatOf(L, c) {
    for (let i = 0; i < L.beats.length; i++) {
      const b = L.beats[i], k = L.id + ':' + i;
      if (this.flags[k]) continue;
      if (b.skip && b.skip(c)) continue;
      const replay = this.replayId === L.id;
      if (!replay && b.done && b.done(c)) { if (b.keep) this.flags[k] = 1; continue; }
      if (b.when && !b.when(c)) { if (b.optional) continue; return -1; }
      return i;
    }
    return L.beats.length;
  }
  finish(L, shown) {
    if (L.repeat) { delete this.dyn[L.id]; for (const k in this.flags) if (k.startsWith(L.id + ':')) delete this.flags[k]; if (this.cur === L) this.drop(); return; }
    this.S.done[L.id] = 1; if (this.replayId === L.id) this.replayId = null;
    if (shown) { this.fresh.push(L); if (L.mode === 'spot') this.spotRun++; }
    if (this.cur === L) this.drop();
  }
  tick(c, now = Date.now()) {
    const S = this.S, dt = this.lastNow ? Math.min(1000, now - this.lastNow) : 0; this.lastNow = now;
    c.done = (id) => !!S.done[id]; c.did = (k) => !!S.did[k]; c.cnt = (k) => this.counts[k] || 0;
    for (const k in this.dyn) if (now - this.dynT[k] > 40000) delete this.dyn[k]; // an old tip is not worth showing any more
    c.dyn = this.dyn;
    this.lastCtx = c; const fresh = this.fresh; this.fresh = [];
    // lessons already true in the game (worn, learned...) finish quietly
    for (const L of LESSONS) if (!S.done[L.id] && L.done && !(this.cur === L) && this.inSpanLoose(L, c)) { let d = false; try { d = L.done(c); } catch (e) { d = false; } if (d) S.done[L.id] = 1; }
    if (S.on === 'off') { this.drop(); return { view: null, fresh }; }
    // keep the current lesson while it may run; a boss / combat lesson can cut in during a fight
    let L = this.cur;
    if (L && !this.eligible(L, c, now)) {
      let d = false; try { d = !!(L.done && L.done(c)); } catch (e) { d = false; }
      if (d) this.finish(L, this.shownT > 0);
      this.drop(); L = null;
    }
    const busyFight = c.fighting || c.boss;
    if (!L || (busyFight && !L.combat && !L.boss)) {
      let best = null;
      for (const M of LESSONS) {
        if (M === L || !this.eligible(M, c, now)) continue;
        if (busyFight && !M.combat && !M.boss) continue;
        if (c.boss && !M.boss && M.prio > 2) continue;
        if (!best || M.prio < best.prio) best = M;
      }
      if (best && (!L || best.prio < L.prio || busyFight)) { this.cur = L = best; this.bi = -1; this.shownT = 0; }
    }
    if (!L) { this.freeT += dt; if (this.freeT > BREATHE) this.spotRun = 0; this.view = null; return { view: null, fresh, dot: !!S.dot }; }
    // the beat
    const bi = this.beatOf(L, c);
    if (bi >= L.beats.length) { this.finish(L, this.shownT > 0); return { view: null, fresh: fresh.concat(this.fresh.splice(0)), dot: !!S.dot }; }
    if (bi !== this.bi) { this.bi = bi; this.beatStart(now); this.base = { ...this.counts }; }
    if (bi < 0) { this.view = null; return { view: null, fresh, dot: !!S.dot }; }
    const b = L.beats[bi];
    // note lessons never pop up: they go to Coach notes and put a dot on Quill's face
    let mode = b.mode || (b.world ? 'world' : L.mode);
    if (mode === 'note') { S.dot = 1; this.finish(L, false); return { view: null, fresh, dot: true }; }
    if (S.on === 'quick') {
      if (L.ch === 'later') { S.dot = 1; this.finish(L, false); return { view: null, fresh, dot: true }; }
      if (mode === 'spot') mode = 'nudge';
    }
    // quiet: menus that are not this lesson's, dialogs, cut scenes, being down, just after a teleport
    const quiet = c.busy || (c.sinceScene < CALM_AFTER / 1000) || (c.down && !L.down) || (c.banner && !L.combat)
      || (busyFight && !L.combat && !L.boss) || (c.menu && !this.menuBeat(b)) || (L.ch === 'later' && !c.safe && L.mode !== 'nudge');
    // breathing room: after 3 spotlights in a row, 20 s of free play before the next optional one
    // (not for a chain lesson: it goes on from the one just finished, in the same place, like D2 inside the map after D1)
    const breathe = mode === 'spot' && !L.required && !L.chain && this.spotRun >= 3 && this.freeT < BREATHE && !this.shownT;
    if (quiet || breathe) { this.freeT += quiet ? 0 : dt; this.view = null; return { view: null, fresh, dot: !!S.dot }; }
    this.freeT = 0;
    // later lessons: once per visit to a safe place, retired after 5 showings (2 for experienced heroes)
    if (L.ch === 'later' && !this.shownT) { const n = S.seen[L.id] || 0; if (n >= (c.expert ? 2 : 5)) { this.finish(L, false); return { view: null, fresh, dot: !!S.dot }; } }
    if (!this.shownT) { this.shownT = now; S.seen[L.id] = Math.min(99, (S.seen[L.id] || 0) + 1); }
    // escalation and collapse (docs 5.3), timed by how long the beat has been on screen
    if (c.coachVis !== false) { this.visT += dt; this.hidT = 0; } else this.hidT = (this.hidT || 0) + dt; // only while it is really on screen
    // its button is not on screen for long (hidden on this device, another panel...): let the next lesson have a turn
    if (this.hidT > 10000 && !L.combat && !L.boss) { this.hidT = 0; this.snooze[L.id] = now + 60000; this.drop(); return { view: null, fresh, dot: !!S.dot }; }
    if (!this.pos0 && c.pos) this.pos0 = { x: c.pos.x, z: c.pos.z };
    const walked = this.pos0 && c.pos ? Math.hypot(c.pos.x - this.pos0.x, c.pos.z - this.pos0.z) : 0;
    const lookS = resolve(b.look, c), lookOn = lookS && (!b.lookIf || b.lookIf(c));
    if (lookOn && this.visT >= lookS * 1000) { this.passBeat(now); return { view: null, fresh, dot: !!S.dot }; }
    if (!this.escal && (this.visT > ESCALATE || this.ignored >= 2)) this.escal = true;
    if (!this.collapsed && mode !== 'world' && !lookOn && (this.visT > COLLAPSE || this.ignored >= 4 || (walked > 12 && mode === 'spot'))) {
      this.collapsed = true; S.dot = 1; this.colT = now;
      if (L.ch === 'later' || L.ch === 'fact') { this.snooze[L.id] = now + 240000; this.drop(); return { view: null, fresh, dot: true }; }
    }
    // an optional lesson left collapsed for long is put aside (Coach notes: skipped, Show me brings it back) so the next can come
    if (this.collapsed && !L.required && L.ch === 'b' && mode !== 'world' && now - (this.colT || now) > COLLAPSE) { S.skip[L.id] = 1; this.drop(); return { view: null, fresh, dot: true }; }
    const target = resolve(b.target, c);
    const v = {
      id: L.id, beat: bi, of: L.beats.length, speaker: L.speaker || 'quill', mode, world: b.world || null,
      target: target || null, hand: b.hand || '', key: b.key || '', dim: mode === 'spot' && !busyFight && !this.collapsed,
      ok: !!b.ok, tap: !!b.tap, combat: !!busyFight, escalated: this.escal, collapsed: this.collapsed, small: busyFight || mode === 'nudge',
      text: lineFor(b, c, { more: this.escal }), short: lineFor(b, c, { short: true }), required: !!L.required, scroll: !!b.scroll,
    };
    this.view = v;
    return { view: v, fresh, dot: !!S.dot || this.collapsed };
  }
  menuBeat(b) { const t = b.target; return !!t && (typeof t === 'object' && t.tile) || (typeof t === 'string' && t.startsWith('#panel')); }
  inSpanLoose(L, c) { try { return L.ch !== 'b' || this.inSpan(L, c) || (L.step && c.past(L.step)); } catch (e) { return false; } }
  // ---- Coach notes: [{ id, title, rows: [{ id, line, note, status: 'done' | 'todo' | 'skip', speaker }] }]
  notes(c) {
    const out = [];
    for (const [g, title] of GROUPS) {
      const rows = [];
      for (const L of LESSONS) {
        if (L.group !== g || L.ch === 'tip') continue;
        if (L.ch === 'fact' && !this.S.did['fact:' + L.fact] && !this.S.done[L.id]) continue;
        if (L.ch === 'later' && !this.S.done[L.id] && !(this.S.seen[L.id] > 0)) continue;
        let line = ''; try { line = lineFor(L.beats[0], c || { touch: true, near: {} }); } catch (e) { line = L.note || ''; }
        rows.push({ id: L.id, line, note: L.note || '', status: this.S.done[L.id] ? 'done' : this.S.skip[L.id] ? 'skip' : 'todo', speaker: L.speaker || 'quill', place: L.place || '', world: !!L.beats[0].world });
      }
      if (rows.length) out.push({ id: g, title, rows });
    }
    return out;
  }
  // ---- migration of heroes from before the coach (docs 8.3). P: the hero (step already moved to the new layout);
  // idx(key) -> quest index of a step key. Returns the new coach state.
  static migrate(P, idx) {
    const S = newCoach(), tips = P.tips || {}, past = (k) => idx(k) >= 0 && P.step > idx(k), done = (...ids) => { for (const id of ids) if (LESSON_BY_ID[id]) S.done[id] = 1; };
    S.legacy = 1;
    const ch1 = LESSONS.filter((L) => L.ch === 'b');
    if (past('adopt') || P.level >= 8) { done(...ch1.map((L) => L.id)); S.grad = 1; S.on = 'quick'; }
    else {
      // everything that could have started before the step the hero stands on is behind them now
      for (const L of ch1) { const k = L.from || L.step; if (k && idx(k) >= 0 && idx(k) < P.step) S.done[L.id] = 1; }
      if (P.equip && P.equip.armor) done('C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8');
      if ((P.skills || []).some((r) => r >= 2)) done('B10');
      if (P.equip && P.equip.accessory) done('F4', 'F5');
      if (['weapon', 'armor'].some((s) => P.equip && P.equip[s] && P.equip[s].enh > 0)) done('F7');
      if (P.journal && P.journal.got && Object.keys(P.journal.got).length) done('D3', 'D4', 'D5');
      if ((P.ways || []).length > 1) done('G1');
      if (P.counts && P.counts.deaths > 0) done('E10');
      if (P.step > 0) done('A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7');
      S.on = P.level < 5 ? 'full' : 'quick';
    }
    // old flags: coach.js lessons, tour chains, "did" facts and tip cards
    for (const k in tips) {
      if (k.startsWith('c_')) done('L-' + k.slice(2));
      if (k.startsWith('d_')) S.did[k.slice(2)] = 1;
    }
    const TR = { skills: ['B10'], roll: ['B9'], bag: ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8'], map: ['D1', 'D2'], journal: ['D3', 'D4', 'D5'], shop: ['F1', 'F2', 'F3', 'F4', 'F5'], smith: ['F6', 'F7'],
      hunt: ['E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'], petgear: ['petgear'], petsp: ['petsp'], petsyn: ['petsyn'] };
    for (const ch in TR) if (tips['tr_' + ch]) done(...TR[ch]);
    const DD = { hpow: ['B8'], hroll: ['B9'], hpot: ['C9', 'E6'], hloot: ['E4'], elem: ['L-elem'], ride: ['L-ride'], djump: ['L-djump'], glide: ['L-glide'], fly: ['L-fly'], travel: ['L-travel', 'G13'] };
    for (const k in DD) if (tips['d_' + k]) done(...DD[k]);
    for (const k in FACTS) if (tips[k]) { done('f-' + k); S.did['fact:' + k] = 1; }
    for (const k in FACT_LESSON) if (tips[k]) done(FACT_LESSON[k]);
    // the old flags are not needed any more (keep P.tips itself for anything else)
    for (const k of Object.keys(tips)) if (/^(tr_|tt_|c_|s_|n_|d_)/.test(k) || FACTS[k] || FACT_LESSON[k]) delete tips[k];
    return S;
  }
}
