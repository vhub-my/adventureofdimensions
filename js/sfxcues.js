// Adventure of Dimensions — CUES: every game sound as recorded clips (assets/sfx/*.mp3) layered and placed in time so the
// sound lasts as long as the effect you see (wind-up -> impact(s) -> tail). js/sfx.js plays them (falling back to its
// generated sounds while a clip is not decoded yet); tools/sfxcompare.html plays the same table, and tools/buildsfx.mjs
// copies it into assets/sfx/manifest.json ("cues", "alias") and checks every clip it names exists.
// docs/SFX_SAMPLES.md has the format, the timing table and how the game uses it.
//
//   cue      = { by: [option names], dur: [default, min, max, k], v: { key: variant } }
//              key = the option values joined by '.', most specific first: by ['kind', 'hero'] tries 'beam.zia', 'beam', '*'
//              (booleans read 'true' / 'false'). dur: the o.dur the game passes, clamped to [min, max] and times k.
//   variant  = { db: level trim in dB (matches today's mix, measured with CMP.measure()), l: [layers] }
//   layer    = { c: clip | [clips: one picked at random], at: start s, g: gain, r: rate (pitch), lp / hp: filter Hz,
//                cut: stop after s, loop: play looped for s, pulse: level pulse period s (with loop), rise: rate x at the end,
//                fin: fade-in s, fout: fade-out s before the end, if: 'big' | '!big' | 'elem' | 'tier2' | 'full' (play only
//                when the option holds), rep + every: repeat n times every s (multi-hits; each repeat re-picks and varies),
//                inc: another cue name (its layers, same options; at / g apply on top) }
//              at / cut / loop may be { d: k, b: s } = k x dur + s (sounds that follow a duration: spins, wind-ups).
//              c may contain '{e}' = the element: fire | water | earth | wind, and 'magic' for no element (ALIAS fills gaps).
const L = (c, at = 0, g = 1, more = {}) => ({ c, at, g, ...more });
const V = (db, l) => ({ db, l });
const D = (k, b = 0) => ({ d: k, b });
const TINK = 2760; // Hz of the 'tink' glass ping: chimes are played on it at note pitches
const N = (hz) => +(hz / TINK).toFixed(4);
const arp = (notes, at, step, g) => notes.map((f, i) => L('tink', +(at + i * step).toFixed(3), g, { r: N(f) }));

export const ALIAS = { magic_2: 'magic_1', magic_3: 'heal', magic_tail: 'shimmer' };

const WEAPON = {
  kael: [L(['sword_1', 'sword_2'], 0, 0.9), L(['swish_1', 'swish_2'], 0, 0.35)],
  leo: [L('swish_heavy', 0, 0.9, { r: 0.85 }), L('swish_1', 0.03, 0.5, { r: 0.7 }), L('chop', 0.06, 0.45, { r: 0.9 }), L('whoosh_long', 0, 0.22, { r: 0.8, cut: 0.45, fout: 0.2 })],
  nerissa: [L('swish_2', 0, 0.9), L('splash_s', 0.05, 0.45)],
  yuki: [L('dagger_1', 0, 0.8), L('dagger_2', 0.07, 0.7, { r: 1.06 }), L('ice', 0.05, 0.3)],
  rokh: [L('bow', 0, 0.9), L('arrow', 0.03, 0.6)],
  luna: [L('staff', 0, 0.85), L('tink', 0.02, 0.25, { r: N(3136) }), L('pew', 0.04, 0.25, { r: 0.8 })],
  zia: [L('crystal_1', 0, 0.8), L('crystal_2', 0.035, 0.6, { r: 1.15 }), L('swish_1', 0, 0.4, { r: 1.2 })],
  ignis: [L('swish_1', 0, 0.8, { r: 0.8 }), L('fuse', 0.02, 0.55)],
};
const ULT = [L('riser', 0, 0.8, { r: 0.7, rise: 1.8, fin: 0.4, cut: 0.5 }), L('boom_big', 0.45), L('{e}_3', 0.45, 0.9), L('{e}_2', 0.55, 0.6),
  L('gong', 0.47, 0.5), L('shimmer', 0.5, 0.6), L('boom_low', 0.45, 0.45), L('{e}_tail', 0.6, 0.4, { cut: 2.4, fout: 1.2 })];
const ULT_END = [L('boom_big', D(1), 0.5), L('{e}_3', D(1), 0.55), L('shimmer', D(1, 0.05), 0.45, { cut: 1.6, fout: 0.8 }), L('{e}_tail', D(1, 0.1), 0.4, { cut: 1.8, fout: 1.0 })];
const TIER = L('shimmer', 0.03, 0.4, { cut: 0.6, fout: 0.3, if: 'tier2' });
const weapon = (h) => [...WEAPON[h], TIER];

export const CUES = {
  // ---------------------------------------------------------------- hero attacks (sound at the press; the blow lands 50-100 ms later)
  swing: { by: ['hero'], v: { kael: V(-17.1, weapon('kael')), leo: V(-26.8, weapon('leo')), nerissa: V(-14.7, weapon('nerissa')), yuki: V(-23.5, weapon('yuki')),
    '*': V(-19, weapon('kael')) } },
  shoot: { by: ['hero'], v: { rokh: V(-16.6, weapon('rokh')), luna: V(-19.8, weapon('luna')), zia: V(-17.7, weapon('zia')), ignis: V(-13.2, weapon('ignis')), '*': V(-17, weapon('luna')) } },
  whiff: { by: ['hero'], v: { yuki: V(-11.9, [L(['swish_1', 'swish_2'], 0, 0.45, { r: 1.3, lp: 5000 })]), leo: V(-16.3, [L(['swish_1', 'swish_2'], 0, 0.45, { r: 0.75, lp: 5000 })]),
    '*': V(-13.8, [L(['swish_1', 'swish_2'], 0, 0.45, { lp: 5000 })]) } },
  // ---------------------------------------------------------------- hits (the contact flash and sparks last 0.1-0.3 s: short is right here)
  hit: { by: ['mat'], v: { stone: V(-20, [L(['hit_stone_1', 'hit_stone_2']), L('hit_1', 0, 0.5, { r: 0.85 })]), armor: V(-20, [L(['hit_armor_1', 'hit_armor_2'], 0, 0.8), L('hit_1', 0, 0.6)]),
    '*': V(-20, [L(['hit_1', 'hit_2', 'hit_3'])]) } },
  crit: { by: ['mat'], v: { '*': V(-16.8, [L(['hit_1', 'hit_2', 'hit_3']), L(['hit_heavy_1', 'hit_heavy_2'], 0, 0.8), L('tink', 0.01, 0.3, { r: N(2349) })]),
    armor: V(-16.8, [L(['hit_armor_1', 'hit_armor_2'], 0, 0.8), L(['hit_heavy_1', 'hit_heavy_2'], 0, 0.8), L('tink', 0.01, 0.3, { r: N(2349) })]),
    stone: V(-16.8, [L(['hit_stone_1', 'hit_stone_2']), L(['hit_heavy_1', 'hit_heavy_2'], 0, 0.8), L('tink', 0.01, 0.3, { r: N(2349) })]) } },
  weak: { v: { '*': V(-11, [L(['hit_1', 'hit_2', 'hit_3']), L('tink', 0.03, 0.35, { r: N(1568) }), L('tink', 0.09, 0.35, { r: N(2349) }), L('shimmer', 0.05, 0.3, { cut: 0.8, fout: 0.4 })]) } },
  resist: { v: { '*': V(-19.7, [L('thud', 0, 0.9, { r: 0.9 })]) } },
  block: { v: { '*': V(-9.7, [L(['block_1', 'block_2'], 0, 0.9)]) } },
  // the monster pops in a burst of cubes and a ring (~0.8 s): pop + bubbles + two pings, a sparkle tail; big ones add a deep boom
  kill: { v: { '*': V(-6.3, [L('pop', 0, 0.8), L('bubble', 0.02, 0.35), L('tink', 0.05, 0.22, { r: N(2638) }), L('tink', 0.1, 0.22, { r: N(3520) }),
    L('magic_1', 0.06, 0.22, { cut: 0.8, fout: 0.4 }), L('boom_1', 0, 0.5, { if: 'big' }), L('debris_2', 0.1, 0.25, { if: 'big' })]) } },
  // ---------------------------------------------------------------- elements
  // +7 element strike: perkBurst = big element hit (particles up to ~1.1 s) + ring + crown
  proc: { v: { '*': V(-12.7, [L('{e}_2', 0, 0.8), L('hit_heavy_1', 0, 0.45), L('{e}_1', 0.03, 0.45, { cut: 1.1, fout: 0.5 })]) } },
  // combo finisher: a nova (ring 0.5 s, second ring to 0.83 s, particles to ~1.2 s) or a beam
  finisher: { v: { '*': V(-12.8, [L('{e}_1', 0, 0.95), L('boom_1', 0, 0.5), L('shimmer', 0.04, 0.3, { cut: 0.6, fout: 0.3 }), L('{e}_tail', 0.15, 0.35, { cut: 1.0, fout: 0.5 })]) } },
  elem: { by: ['elem'], v: Object.fromEntries([['fire', 523.25], ['water', 587.33], ['earth', 440], ['wind', 659.25], ['*', 523.25]].map(([e, f]) => [e,
    V(-8.6, [...arp([f * 2, f * 3, f * 4], 0, 0.07, 0.4), L('{e}_2', 0, 0.4)])])) },
  // ---------------------------------------------------------------- power attack
  chargeHalf: { v: { '*': V(-7.4, arp([1319, 1976], 0, 0.06, 0.5)) } },
  chargeFull: { v: { '*': V(-9.8, [...arp([1760, 2217, 2637, 3520], 0, 0.05, 0.45), L('shimmer', 0.15, 0.6, { cut: 0.9, fout: 0.5 })]) } },
  // half: the swing (0.26 s) lands at 0.07 s; full: also a nova at 0.07 s (rings to ~0.9 s, debris to ~1.3 s)
  power: { by: ['full'], v: {
    false: V(-11, [L('swish_heavy', 0, 0.6, { r: 0.8 }), L('boom_1', 0.05, 0.45), L('{e}_2', 0.07, 0.6), L('hit_heavy_1', 0.07, 0.4)]),
    true: V(-11, [L('swish_heavy', 0, 0.8, { r: 0.8 }), L('boom_big', 0.05, 0.65), L('{e}_1', 0.08, 0.85), L('{e}_tail', 0.2, 0.4, { cut: 1.1, fout: 0.6 }), L('debris_1', 0.2, 0.35)]),
  } },
  // ---------------------------------------------------------------- skills (sfx.skill at the cast; the effect starts with it)
  skill: { by: ['kind', 'hero'], dur: [1.2, 0.4, 6, 1], v: {
    // ring + shock dome + debris, radius 4-8 (rank 3: ~1.3 s to the last particle)
    nova: V(-11.5, [L('{e}_1'), L('boom_1', 0, 0.7), L('swish_heavy', 0, 0.4, { r: 0.7 }), L('{e}_tail', 0.1, 0.45, { cut: 1.4, fout: 0.7 }), L('debris_1', 0.2, 0.3)]),
    // volleys: the throw / release, the projectiles' flight (impacts play their own hit / boom sounds when they land)
    'volley.leo': V(-15.2, [L('swish_heavy', 0, 0.8, { r: 0.8 }), L('whoosh_long', 0.05, 0.55, { r: 0.7, cut: 0.75, fout: 0.3 }), L('earth_2', 0, 0.35)]),
    'volley.rokh': V(-15.2, [L('bow', 0, 0.9), L('bow', 0.04, 0.5, { r: 1.08 }), L('arrow', 0.02, 0.45, { rep: 4, every: 0.035 }), L('{e}_2', 0.02, 0.35),
      L('whoosh_long', 0.03, 0.4, { r: 1.3, cut: 0.6, fout: 0.3 }), L('{e}_1', 0.05, 0.3, { cut: 0.9, fout: 0.5 })]),
    'volley.ignis': V(-15.2, [L('swish_1', 0, 0.8, { r: 0.8 }), L('fuse', 0, 0.6), L('fuse', 0.1, 0.4, { r: 1.2 }), L('whoosh_long', 0.03, 0.4, { r: 1.1, cut: 0.65, fout: 0.3 })]),
    'volley.luna': V(-15.2, [L('staff', 0, 0.85), L('magic_1', 0, 0.45, { cut: 1.1, fout: 0.5 }), L('pew', 0.02, 0.3, { rep: 5, every: 0.03 }), L('{e}_2', 0, 0.35),
      L('shimmer', 0.1, 0.35, { cut: 1.3, fout: 0.7 })]),
    'volley.yuki': V(-15.2, [L('dagger_1', 0, 0.8), L('dagger_2', 0.04, 0.7), L(['swish_1', 'swish_2'], 0.02, 0.4, { rep: 3, every: 0.03 }), L('ice_2', 0.05, 0.4, { cut: 1.3, fout: 0.6 })]),
    volley: V(-15.2, [L(['sword_1', 'sword_2'], 0, 0.8), L('{e}_2', 0.02, 0.7), L('swish_2', 0, 0.4)]),
    // layered beam: body ~0.5 s, end glow ~0.55 s, sparks and element puffs to ~0.9 s
    'beam.zia': V(-14.6, [L('crystal_1', 0, 0.6), L('{e}_1', 0, 0.85), L('magic_1', 0, 0.5, { r: 0.8 }), L('whirl', 0, 0.35, { r: 1.3, cut: 0.6, fout: 0.3 }), L('shimmer', 0.05, 0.35, { cut: 0.9, fout: 0.5 })]),
    beam: V(-14.6, [L('{e}_1', 0, 0.9), L('magic_1', 0, 0.5, { r: 0.8 }), L('whirl', 0, 0.35, { r: 1.3, cut: 0.6, fout: 0.3 }), L('{e}_tail', 0.05, 0.35, { cut: 1.0, fout: 0.5 })]),
    // streak, afterimages, three slashes along the path (0-0.12 s), landing ring + glow (~0.6 s), puffs to ~0.9 s
    dash: V(-15.3, [L('swish_heavy', 0, 0.8, { r: 1.1 }), L('cloth_1', 0, 0.6), L('whoosh_long', 0, 0.45, { r: 1.2, cut: 0.5, fout: 0.25 }), L(['swish_1', 'swish_2'], 0.03, 0.45, { rep: 3, every: 0.05 }),
      L('{e}_2', 0.1, 0.5), L('hit_heavy_1', 0.12, 0.35), L('{e}_1', 0.12, 0.3, { cut: 0.9, fout: 0.4 })]),
    // flash ~1 s (glow, rings, pillar); the aura itself lasts the buff (5-12 s) and stays quiet
    buff: V(-14.3, [L('buff', 0, 0.9), ...arp([2094, 2638, 3136, 4186], 0, 0.07, 0.25), L('{e}_2', 0, 0.35), L('shimmer', 0.3, 0.35, { cut: 1.5, fout: 0.8 })]),
    // healing helix 1.4 s, "+" motes to ~2.4 s
    heal: V(-2.2, [L('heal', 0, 0.9), L('cure', 0.05, 0.55), L('shimmer', 0.1, 0.45), L('heal', 0.6, 0.45, { r: 1.12, cut: 1.7, fout: 0.9 }), L('shimmer', 1.0, 0.4, { r: 1.1, cut: 1.3, fout: 0.8 })]),
    // whirling blades for dur; the wind loop and the element texture run the whole time, a last whoosh as they fade
    spin: V(-9.8, [L('wind_tail', 0, 0.9, { loop: D(1), pulse: 0.13, r: 1.1, fin: 0.08 }), L('whirl', 0, 0.35, { cut: 0.8, fout: 0.4 }), L('{e}_2', 0, 0.5),
      L('{e}_tail', 0.05, 0.4, { loop: D(1), fin: 0.2 }), L('swish_heavy', D(1, -0.2), 0.4)]),
    // a bolt to each foe 0.06 s apart (3-8 hops), each bolt 0.3 s
    chain: V(-18.6, [L('zap_1', 0, 0.8), L('zap_1', 0.06, 0.4, { rep: 4, every: 0.065, r: 1.2, cut: 0.2, fout: 0.08 }), L('zap_2', 0, 0.6, { cut: 1.2, fout: 0.6 }), L('{e}_2', 0, 0.3)]),
    '*': V(-13, [L('{e}_1')]),
  } },
  // ultimate: the charge ring closes in 0.42 s (air rush rising), then the sky pillar, dome and lingering particles (~2.5 s).
  // Meteor ultimates (Leo, Rokh, Ignis, Luna, Nerissa) also play 'impact' at every strike and end with a second flourish
  // (fx _ult) when the last strike lands, at dur = min(2.4, 0.9 + 0.07 n); Yuki's blade storm lasts its spin dur.
  // Needs hero and dur in the call (integration: sfx.ult(e) -> Sfx.play('ult', { elem, hero, dur })); without them: '*'.
  ult: { by: ['hero'], dur: [1.6, 0.3, 4.5, 1], v: {
    '*': V(-7, ULT),
    ...Object.fromEntries(['leo', 'rokh', 'ignis', 'luna', 'nerissa'].map((h) => [h, V(-7, [...ULT, ...ULT_END])])),
    yuki: V(-7, [...ULT, L('wind_tail', 0.4, 0.7, { loop: D(1, -0.3), pulse: 0.12, r: 1.15, fin: 0.2 }), L(['dagger_1', 'dagger_2'], 0.5, 0.45, { rep: 10, every: 0.32 }),
      L('ice_2', D(1, -0.4), 0.4, { cut: 1.0, fout: 0.5 }), L('swish_heavy', D(1, -0.1), 0.5)]),
  } },
  // one meteor / rock / star landing (ring 0.45 s, scorch 1.3 s, debris ~1 s)
  impact: { v: { '*': V(-11.4, [L(['boom_1', 'boom_2'], 0, 0.6), L('{e}_2', 0, 0.7), L('debris_1', 0.08, 0.4), L('{e}_1', 0.02, 0.35, { cut: 1.0, fout: 0.5 })]) } },
  // explosion (dome 0.45, ring 0.5, scorch 1.4, debris ~0.9 s)
  boom: { v: { '*': V(-8.9, [L(['boom_1', 'boom_2'], 0, 1, { if: '!big' }), L('boom_big', 0, 1, { if: 'big' }), L('blast', 0, 0.4, { cut: 1.2, fout: 0.6 }), L('debris_2', 0.1, 0.3),
    L('{e}_2', 0, 0.4, { if: 'elem' }), L('boom_low', 0, 0.45, { if: 'big' })]) } },
  // ---------------------------------------------------------------- hero movement (short moves, short sounds)
  jump: { v: { '*': V(-21.1, [L('jump', 0, 0.9)]) } },
  djump: { v: { '*': V(-12.8, [L('cloth_1', 0, 0.8), L('swish_1', 0, 0.4, { r: 0.8 })]) } },
  flap: { v: { '*': V(-24.2, [L('flap', 0, 0.9)]) } },
  roll: { v: { '*': V(-19.8, [L('cloth_1', 0, 0.8, { r: 1.1 }), L('step', 0.14, 0.5)]) } },
  hurt: { v: { '*': V(-18.5, [L('hit_2', 0, 0.9, { r: 0.8 }), L('cloth_2', 0, 0.4)]) } },
  lowhp: { v: { '*': V(-13.3, [L('heart', 0, 1), L('heart', 0.22, 0.75, { r: 0.95 })]) } },
  // ---------------------------------------------------------------- world and menus
  dig: { v: { '*': V(-32, [L('dig', 0, 0.9)]) } },
  place: { v: { '*': V(-22.2, [L('place', 0, 0.9)]) } },
  coin: { v: { '*': V(-8.7, [L(['coin_1', 'coin_2'], 0, 0.9)]) } },
  pickup: { v: { '*': V(-19.2, [L('gem', 0, 0.8, { r: 1.1 })]) } },
  // level up: gold pillar 1.1 s, rings to 0.95 s, motes to ~1.3 s
  level: { v: { '*': V(-8.6, [...arp([1047, 1319, 1568, 2093, 2637], 0, 0.08, 0.5), L('shimmer', 0.35, 0.8), L('coin_1', 0.32, 0.4)]) } },
  equip: { v: { '*': V(-12.7, [L('latch', 0, 0.8), L('cloth_2', 0.03, 0.4)]) } },
  error: { v: { '*': V(-9.9, [L('error', 0, 0.8), L('thud', 0, 0.4, { r: 1.3 }), L('thud', 0.11, 0.35, { r: 1.1 })]) } },
  ui: { v: { '*': V(-8.9, [L('click', 0, 1)]) } },
  // ---------------------------------------------------------------- monsters and bosses
  // bossArrive: cracks and dust for 1.25 s, then pillar + shock ring (~2.3 s in all); also rituals, the arena, the rift
  boss: { v: { '*': V(-10.8, [L('gong', 0, 0.9), L('boom_1', 0, 0.6, { r: 0.7 }), L('earth_tail', 0, 0.55, { cut: 2.2, fin: 0.3, fout: 0.8 }), L('boom_low', 1.25, 0.55)]) } },
  // phase change: implosion 0.55 s, then pillar + dome + crown (~2 s)
  roar: { v: { '*': V(-9.9, [L(['roar_1', 'roar_2'], 0, 0.85), L('boom_low', 0.55, 0.4), L('boom_big', 0.55, 0.35), L('earth_tail', 0.3, 0.35, { cut: 2.1, fout: 0.9 })]) } },
  // the wind-up circle under a boss fills for dur (0.7-1.6 s): rising air + a growing rumble
  warn: { dur: [1, 0.3, 2.5, 1], v: { '*': V(-4.2, [L('whirl', 0, 0.7, { loop: D(1), r: 0.6, rise: 2, fin: D(0.8) }), L('earth_tail', 0, 0.35, { loop: D(1), lp: 900, fin: D(0.9) })]) } },
  // Lava eruption debris (js/hazards/eruption.js): the warning ring fills for dur (up to 2.5 s) while the rock comes
  // down: a rising whistle (the whirl clip played fast and rising, the wind gust on top near the end)
  debris: { dur: [2.5, 0.4, 2.6, 1], v: { '*': V(-13, [L('whirl', 0, 0.55, { loop: D(1), r: 1.5, rise: 1.9, fin: D(0.8), hp: 700 }), L('wind_2', D(1, -0.7), 0.35, { r: 1.5, cut: 0.7, fout: 0.2 })]) } },
  // Mount Cinder wakes (5 s before a surge): a deep rumble that swells (earth tail looped low), thunder far away, a thud
  rumble: { dur: [5, 1, 6, 1], v: { '*': V(-7, [L('earth_tail', 0, 0.85, { loop: D(1), r: 0.6, lp: 420, fin: D(0.5) }), L('boom_low', 0.1, 0.5, { r: 0.8 }),
    L('thunder', 0.9, 0.45, { r: 0.6, lp: 350, cut: 3, fout: 1.5 }), L('boom_low', D(1, -0.6), 0.7, { r: 0.7 })]) } },
  // shock ring 0.5, crater 1.2, debris ~1.1 s
  slam: { v: { '*': V(-8.6, [L('boom_1', 0, 0.9), L('earth_2', 0.03, 0.7), L('earth_tail', 0, 0.5, { cut: 1.3, fout: 0.7 }), L('debris_1', 0.15, 0.5)]) } },
  // bolt 0.3 s, ring 0.4, scorch 1.1 s (the thunder rolls a little longer, as thunder does)
  strike: { v: { '*': V(-11.1, [L('zap_1', 0, 0.6, { r: 0.9 }), L('thunder', 0.02, 0.8, { cut: 1.8, fout: 1.0 }), L('boom_1', 0, 0.5), L('zap_2', 0, 0.3, { cut: 0.8, fout: 0.4 })]) } },
  // the game passes 0.6 x the whirlwind's life as dur; k = 1 / 0.6 makes the sound last as long as the whirlwind
  whirl: { dur: [1.5, 0.4, 3, 1 / 0.6], v: { '*': V(-10.4, [L('wind_tail', 0, 0.7, { loop: D(1), pulse: 0.16, fin: 0.2 }), L('whirl', 0, 0.35, { loop: D(1), fin: 0.3 })]) } },
  pew: { v: { '*': V(-23.3, [L('pew', 0, 0.8)]) } },

  // ================================================================ items and actions (new names; today they play coin / equip /
  // level / ui or a music stinger, see the page's "Items & actions" list)
  // drinking: uncork, two gulps, a soft healing chime (the heal shows as floating "+N" for ~1 s)
  use_potion: { v: { '*': V(-14, [L('uncork', 0, 0.7), L('gulp_1', 0.18, 0.9), L('gulp_2', 0.45, 0.8), L('cure', 0.55, 0.45, { cut: 1.1, fout: 0.6 })]) } },
  use_antidote: { v: { '*': V(-14, [L('vial', 0, 0.7), L('gulp_1', 0.16, 0.9), L('heal', 0.35, 0.35, { cut: 1.0, fout: 0.5 })]) } },
  use_elixir: { v: { '*': V(-14, [L('vial', 0, 0.7), L('gulp_1', 0.15, 0.9), L('buff', 0.35, 0.45, { cut: 1.2, fout: 0.6 })]) } },
  // brews start an aura (1.5 s): uncork, bubbles, gulp, then the brew's own flavour
  use_brew: { by: ['item'], v: {
    breath: V(-14, [L('vial', 0, 0.7), L('brew', 0.1, 0.8), L('gulp_1', 0.3, 0.9), L('brew_loop', 0.4, 0.5), L('water_2', 0.55, 0.3)]),
    fly: V(-14, [L('vial', 0, 0.7), L('brew', 0.1, 0.6), L('gulp_1', 0.3, 0.9), L('wind_1', 0.45, 0.4, { cut: 1.1, fout: 0.5 }), L('flap', 0.6, 0.4)]),
    heat: V(-14, [L('vial', 0, 0.7), L('brew', 0.1, 0.6), L('gulp_1', 0.3, 0.9), L('fire_2', 0.45, 0.5), L('fire_tail', 0.5, 0.35, { cut: 1.0, fout: 0.5 })]),
    phoenix: V(-14, [L('vial', 0, 0.7), L('gulp_1', 0.2, 0.9), L('fire_2', 0.4, 0.5), L('shimmer', 0.45, 0.5, { cut: 1.3, fout: 0.7 }), L('flap', 0.5, 0.4)]),
    '*': V(-14, [L('vial', 0, 0.7), L('brew', 0.1, 0.7), L('gulp_1', 0.3, 0.9), L('buff', 0.45, 0.4, { cut: 1.1, fout: 0.5 })]) } },
  // eating: two crunchy bites (stews: spoon + gulp), a small healing chime
  use_food: { by: ['item'], v: {
    stew: V(-14, [L('spoon', 0, 0.8), L('gulp_1', 0.4, 0.8), L('cure', 0.6, 0.35, { cut: 0.9, fout: 0.5 })]),
    '*': V(-14, [L(['crunch_1', 'crunch_2'], 0, 0.9), L(['crunch_1', 'crunch_2'], 0.32, 0.8, { r: 1.05 }), L('cure', 0.6, 0.3, { cut: 0.9, fout: 0.5 })]) } },
  // Waystone Scroll: unroll, then the teleport (flash + light pillar 0.8 s at the destination)
  use_scroll: { v: { '*': V(-14, [L('page', 0, 0.8), L('teleport', 0.1, 0.9), L('shimmer', 0.3, 0.3, { cut: 1.0, fout: 0.5 })]) } },
  // Thunder Flask: thunderclap ring (radius 7) + sparks
  use_flask: { v: { '*': V(-12, [L('uncork', 0, 0.5), L('zap_1', 0.05, 0.7), L('thunder', 0.07, 0.7, { cut: 1.4, fout: 0.8 }), L('boom_1', 0.07, 0.6)]) } },
  // Companion Treat / Grove Feast: crunching, a happy pop and chime (heal aura on the companion, 1 s)
  use_treat: { by: ['item'], v: {
    pet_feast: V(-14, [L('crunch_1', 0, 0.8), L('crunch_2', 0.22, 0.7, { r: 1.1 }), L('crunch_1', 0.45, 0.6, { r: 1.15 }), L('pop', 0.7, 0.6), ...arp([2094, 2638, 3136], 0.72, 0.07, 0.25), L('cure', 0.75, 0.3, { cut: 0.9, fout: 0.5 })]),
    '*': V(-14, [L('crunch_1', 0, 0.8), L('crunch_2', 0.25, 0.7, { r: 1.1 }), L('pop', 0.5, 0.6), ...arp([2094, 2638], 0.52, 0.08, 0.25)]) } },
  // learning a mount (whistle / horn): whistle, hooves
  use_mount: { v: { '*': V(-14, [L('arrow', 0, 0.7, { r: 0.85 }), L('trot', 0.2, 0.8), L('shimmer', 0.25, 0.3, { cut: 0.9, fout: 0.5 })]) } },
  // equipping by kind (bag: Equip / Take off / Equip best; companion gear; storage moves)
  equip_item: { by: ['slot'], v: {
    weapon: V(-12, [L('unsheathe', 0, 0.9), L('latch', 0.12, 0.45)]),
    armor: V(-12, [L('armor', 0, 0.9), L('chainmail', 0.06, 0.5), L('cloth_2', 0.02, 0.4)]),
    charm: V(-12, [L('beads', 0, 0.9), L('tink', 0.06, 0.3, { r: N(3136) })]),
    pet: V(-12, [L('belt', 0, 0.9), L('leather', 0.06, 0.7)]),
    off: V(-12, [L('cloth_2', 0, 0.8), L('leather', 0.05, 0.7)]),
    store: V(-12, [L('cloth_2', 0, 0.7), L('place', 0.08, 0.5)]),
    '*': V(-12, [L('latch', 0, 0.8), L('cloth_2', 0.03, 0.4)]) } },
  // smith: three anvil strikes, the piece rings, a sparkle (+1)
  enhance: { v: { '*': V(-14, [L('anvil', 0, 0.9), L('hammer', 0.55, 0.45), L('shimmer', 0.62, 0.35, { cut: 1.0, fout: 0.5 })]) } },
  buy: { v: { '*': V(-12, [L('coins_shake', 0, 0.8), L('coin_1', 0.32, 0.6), L('pouch', 0.5, 0.5)]) } },
  sell: { v: { '*': V(-12, [L('pouch', 0, 0.5), L('coins_shake', 0.08, 0.8), L('coin_2', 0.3, 0.6), L('coin_1', 0.4, 0.5, { r: 1.1 })]) } },
  bag_open: { v: { '*': V(-14, [L('pouch', 0, 0.8), L('leather', 0.08, 0.5)]) } },
  stash_open: { v: { '*': V(-14, [L('drawer', 0, 0.8)]) } },
  // chest: the lock, the lid creaks open, coins, the loot beam (1.6 s)
  chest_open: { v: { '*': V(-12, [L('lockbox', 0, 0.55, { cut: 0.4, fout: 0.15 }), L('chest', 0.15, 0.9), L('coin_spin', 0.55, 0.35), L('shimmer', 0.6, 0.3, { cut: 1.0, fout: 0.5 })]) } },
  // loot picked up, by kind
  loot: { by: ['kind'], v: {
    coin: V(-10, [L(['coin_1', 'coin_2'], 0, 0.9), L(['coin_1', 'coin_2'], 0.06, 0.55, { r: 1.12 })]),
    item: V(-12, [L('gem', 0, 0.7, { r: 0.9 }), L('pouch', 0.05, 0.4)]),
    rare: V(-12, [L('gem', 0, 0.8), ...arp([2094, 2638, 3136, 3951], 0.03, 0.05, 0.3), L('magic_1', 0.05, 0.4, { cut: 1.0, fout: 0.5 }), L('shimmer', 0.1, 0.5, { cut: 1.8, fout: 0.8 })]),
    '*': V(-12, [L('gem', 0, 0.8)]) } },
  harvest: { v: { '*': V(-12, [L('twigs', 0, 0.8), L('soil', 0.05, 0.6), L('pop', 0.15, 0.6), L('coin_1', 0.22, 0.45)]) } },
  plant: { v: { '*': V(-12, [L('soil', 0, 0.9), L('place', 0.1, 0.4, { r: 0.8 })]) } },
  // fishing: cast (line flies, plops), bite (plop + splash), reel tug, catch (splash, chime)
  fish: { by: ['step'], v: {
    cast: V(-12, [L('swish_1', 0, 0.8, { r: 0.8 }), L('arrow', 0.03, 0.3, { r: 1.2 }), L('drop', 0.5, 0.7)]),
    bite: V(-12, [L('drop', 0, 0.8), L('splash_s', 0.04, 0.5)]),
    reel: V(-12, [L('latch', 0, 0.5, { r: 1.4 }), L('splash_s', 0.02, 0.35, { r: 1.2 })]),
    catch: V(-12, [L('water_2', 0, 0.8), L('splash_s', 0.1, 0.6), ...arp([1568, 2094, 2638], 0.3, 0.07, 0.3), L('coin_1', 0.5, 0.4)]),
    '*': V(-12, [L('drop', 0, 0.8)]) } },
  cook: { v: { '*': V(-12, [L('spoon', 0, 0.8), L('pot', 0.2, 0.7), L('fire_tail', 0.1, 0.45, { cut: 1.2, fout: 0.5 }), L('brew_loop', 0.25, 0.35), ...arp([1568, 2094, 2638], 1.0, 0.07, 0.3)]) } },
  // workshop: making / upgrading wings
  craft: { v: { '*': V(-12, [L('hammer', 0, 0.7), L('anvil', 0.2, 0.5), L('flap', 0.6, 0.6), L('shimmer', 0.7, 0.35, { cut: 1.0, fout: 0.5 })]) } },
  sticker: { v: { '*': V(-12, [L('paper_tear', 0, 0.7, { cut: 0.6, fout: 0.2 }), L('place', 0.5, 0.5, { r: 1.2 }), L('tink', 0.55, 0.3, { r: N(2638) })]) } },
  journal: { v: { '*': V(-12, [L('page', 0, 0.8), L('coins_shake', 0.2, 0.5), ...arp([2094, 2638, 3136], 0.3, 0.07, 0.3)]) } },
  quest_done: { v: { '*': V(-12, [L('bell_quest', 0, 0.8), L('coins_shake', 0.1, 0.45), L('coin_1', 0.25, 0.4)]) } },
  waystone_wake: { v: { '*': V(-12, [L('teleport', 0, 0.6), L('shimmer', 0.1, 0.5), ...arp([1047, 1568, 2094], 0.1, 0.09, 0.35)]) } },
  travel: { v: { '*': V(-12, [L('teleport', 0, 0.9), L('whoosh_long', 0.05, 0.4)]) } },
  mount_call: { v: { '*': V(-14, [L('arrow', 0, 0.7, { r: 0.85 }), L('trot', 0.15, 0.8), L('jump', 0.1, 0.5)]) } },
};

// Level trims (dB) per 'cue:variant', measured so that New is as loud as Now (or as the sound it replaces, for items):
// sfxcompare.html CMP.calibrate() renders both offline (loudest 400 ms, ~K-weighted) and tools/... writes this table.
// They override the db written in the variants above.
const LEVELS = {
  'bag_open:*': -15.3, 'block:*': -9.9, 'boom:*': -9.0, 'boss:*': -10.1, 'buy:*': -10.5, 'chargeFull:*': -9.8, 'chargeHalf:*': -7.7,
  'chest_open:*': -16.9, 'coin:*': -9.5, 'cook:*': -4.4, 'craft:*': -21.8, 'crit:*': -17.3, 'crit:armor': -15.2, 'dig:*': -31.5,
  'djump:*': -12.6, 'elem:earth': -9.9, 'elem:fire': -8.6, 'elem:water': -7.4, 'elem:wind': -7.7, 'enhance:*': -25.3, 'equip:*': -13.3,
  'equip_item:armor': -21.3, 'equip_item:charm': -13.2, 'equip_item:off': -18.8, 'equip_item:pet': -17.3, 'equip_item:store': -18,
  'equip_item:weapon': -15.5, 'error:*': -9.8, 'finisher:*': -13.4, 'fish:bite': -1.8, 'fish:cast': -18.7, 'fish:catch': -5.8,
  'fish:reel': 0.3, 'flap:*': -23.7, 'harvest:*': -12.5, 'hit:*': -19.8, 'hit:armor': -16.3, 'hit:stone': -18.7, 'hurt:*': -19.3,
  'impact:*': -13.9, 'journal:*': -4.3, 'jump:*': -21, 'kill:*': -7.2, 'level:*': -8.6, 'loot:coin': -20.3, 'loot:item': -14,
  'loot:rare': -3.4, 'lowhp:*': -13.1, 'mount_call:*': -23.4, 'pew:*': -23.3, 'pickup:*': -19.4, 'place:*': -22.8, 'plant:*': -16.9,
  'power:false': -11.1, 'power:true': -9.4, 'proc:*': -12.9, 'quest_done:*': -11.4, 'resist:*': -20.3, 'roar:*': -10.5, 'roll:*': -19.2,
  'sell:*': -11.2, 'shoot:ignis': -14.8, 'shoot:luna': -20.1, 'shoot:rokh': -16.8, 'shoot:zia': -17.0, 'skill:beam': -16.5,
  'skill:beam.zia': -16.1, 'skill:buff': -13.4, 'skill:chain': -17.0, 'skill:dash': -18.5, 'skill:heal': -3.5, 'skill:nova': -12.2,
  'skill:spin': -16.6, 'skill:volley.ignis': -9.7, 'skill:volley.leo': -17.1, 'skill:volley.luna': -19.5, 'skill:volley.rokh': -14.5,
  'skill:volley.yuki': -13.3, 'slam:*': -8.2, 'stash_open:*': -16.6, 'sticker:*': -18.3, 'strike:*': -11.2, 'swing:kael': -19.7,
  'swing:leo': -24.6, 'swing:nerissa': -15.1, 'swing:yuki': -23.6, 'travel:*': -7.9, 'ui:*': -8.2, 'ult:*': -6.3, 'ult:ignis': -6.8,
  'ult:leo': -6.5, 'ult:luna': -6.9, 'ult:nerissa': -7.4, 'ult:rokh': -6.0, 'ult:yuki': -7.9, 'use_antidote:*': -12.7,
  'use_brew:breath': -6.4, 'use_brew:fly': -5.5, 'use_brew:heat': -5.6, 'use_brew:phoenix': -3.0, 'use_elixir:*': -14.5,
  'use_flask:*': -10.6, 'use_food:*': -11.4, 'use_food:stew': -12.9, 'use_mount:*': 0.4, 'use_potion:*': -14.1, 'use_scroll:*': -17.2,
  'use_treat:*': -17.3, 'use_treat:pet_feast': -18.2, 'warn:*': -6.9, 'waystone_wake:*': -7.3, 'weak:*': -10.9, 'whiff:*': -12.7,
  'whiff:leo': -17.8, 'whiff:yuki': -11.1, 'whirl:*': -19.6,
};
for (const [k, db] of Object.entries(LEVELS)) { const i = k.indexOf(':'), c = CUES[k.slice(0, i)], v = c && c.v[k.slice(i + 1)]; if (v) v.db = db; }
