// Story, zones, monsters, quests and shop data.

// style: melee | bolt | arrow | bomb | pierce.  Multipliers are relative to the base hero.
export const HERO_ORDER = ['austin', 'kael', 'rokh', 'ignis', 'abigail', 'nerissa', 'zia', 'yuki'];
export const HEROES = {
  austin: {
    name: 'Austin', sex: 'm', title: 'The Miner', role: 'Fighter', weapon: 'Pickaxe', style: 'melee',
    hp: 1.15, atk: 1.15, speed: 1, range: 3.3, cd: 0.42, mine: 2.2,
    blurb: 'A fearless boy from the Waking World. His pickaxe hits hard and digs through anything.',
    ability: { name: 'Quake Smash', cd: 9, desc: 'Slams the ground, damaging every monster around him.' },
  },
  kael: {
    name: 'Kael', sex: 'm', title: 'The Mountain Knight', role: 'Tank', weapon: 'Sword & Shield', style: 'melee',
    hp: 1.5, atk: 0.95, speed: 0.95, range: 3.2, cd: 0.48, def: 3,
    blurb: 'Sworn shield of Highpass. Slow, steady and almost impossible to knock down.',
    ability: { name: 'Iron Guard', cd: 13, desc: 'Raises his shield: he and nearby allies take far less damage for 5 seconds.' },
  },
  rokh: {
    name: 'Rokh', sex: 'm', title: 'The Dune Ranger', role: 'Ranged', weapon: 'Longbow', style: 'arrow',
    hp: 0.95, atk: 0.85, speed: 1.08, cd: 0.36,
    blurb: 'A desert scout whose arrows fly fast and far.',
    ability: { name: 'Arrow Storm', cd: 9, desc: 'Looses a fan of nine arrows at once.' },
  },
  ignis: {
    name: 'Ignis', sex: 'm', title: 'The Bombardier', role: 'Area damage', weapon: 'Fire Bombs', style: 'bomb',
    hp: 1.05, atk: 1.05, speed: 0.98, cd: 0.8,
    blurb: 'A forge apprentice from the lava fields. Lobs bombs that explode over a wide area.',
    ability: { name: 'Inferno', cd: 12, desc: 'A ring of fire erupts around him, scorching everything close.' },
  },
  abigail: {
    name: 'Abigail', sex: 'f', title: 'The Angel', role: 'Ranged flier', weapon: 'Star Staff', style: 'bolt',
    hp: 0.95, atk: 0.92, speed: 1.05, cd: 0.44, wings: true,
    blurb: 'A girl from the Waking World, given wings by the scroll. Double-jumps, glides and fires bolts of starlight.',
    ability: { name: 'Starburst', cd: 10, desc: 'Starlight bolts burst out in every direction.' },
  },
  nerissa: {
    name: 'Nerissa', sex: 'f', title: 'The Tidecaller', role: 'Healer', weapon: 'Trident', style: 'melee',
    hp: 1.1, atk: 1, speed: 1, range: 4.3, cd: 0.5, swim: true,
    blurb: 'A sea-priestess of Port Coral. Her long trident keeps foes at bay and her magic heals the party.',
    ability: { name: 'Healing Tide', cd: 15, desc: 'Heals herself and every ally nearby for 40% of their health.' },
  },
  zia: {
    name: 'Zia', sex: 'f', title: 'The Crystal Mage', role: 'Piercing magic', weapon: 'Prism Orb', style: 'pierce',
    hp: 0.9, atk: 0.8, speed: 1, cd: 0.5,
    blurb: 'A scholar of Prism Hollow. Her crystal shards pass straight through whole lines of monsters.',
    ability: { name: 'Prism Ray', cd: 11, desc: 'A blinding beam that strikes every monster in a line.' },
  },
  yuki: {
    name: 'Yuki', sex: 'f', title: 'The Frost Blade', role: 'Scout', weapon: 'Twin Daggers', style: 'melee',
    hp: 0.95, atk: 0.62, speed: 1.25, range: 2.9, cd: 0.24,
    blurb: 'The fastest hunter of the frozen north. Strikes in a blur and is gone before the snow settles.',
    ability: { name: 'Blink Dash', cd: 6, desc: 'Dashes forward in a flash, cutting everything in her path.' },
  },
};

export const TIERS = ['Copper', 'Iron', 'Steel', 'Silver', 'Golden', 'Crystal', 'Ember', 'Void', 'Star'];
export const TIER_COST = [30, 70, 130, 220, 340, 500, 700, 950];
export const POTION_COST = 12;

// sky = [r,g,b] 0..1, light multiplies world brightness
export const ZONE_INFO = [
  {
    name: 'Dimension of Valley', place: 'Valley Village', sky: [0.53, 0.78, 0.96], light: 1,
    mobs: [
      { name: 'Meadow Slime', model: 'blob', color: 0x6cd96c },
      { name: 'Wild Boar', model: 'quad', color: 0x8a5a3a },
    ],
  },
  {
    name: 'Dimension of Woods', place: 'Fernhollow Camp', keeper: 'Ranger Fern', sky: [0.46, 0.7, 0.62], light: 0.9,
    shard: 'Leaf Shard', shardColor: '#5fd35f', altarName: 'Grove Altar',
    mobs: [
      { name: 'Thorn Wolf', model: 'quad', color: 0x5d6b4a },
      { name: 'Bark Sprite', model: 'biped', color: 0x7a5a36, small: true },
    ],
    boss: { name: 'Mossback, the Elder Treant', model: 'biped', color: 0x5a4226, accent: 0x3f9a3f, scale: 2.6, moves: ['slam', 'summon'] },
    hello: ['Easy now, traveller. These woods bite back.', 'Something has soured the old treant Mossback. His roots choke every path.', 'Thin out the monsters first — prove you can handle yourself.'],
    done: ['Well fought! Mossback guards the Leaf Shard at the Grove Altar, south-east along the road.', 'Touch the altar when you are ready. Take this — you will need it.'],
  },
  {
    name: 'Dimension of Sand', place: 'Dune Rest', keeper: 'Nomad Zahra', sky: [0.93, 0.82, 0.58], light: 1.05,
    shard: 'Sun Shard', shardColor: '#ffc93c', altarName: 'Sun Altar',
    mobs: [
      { name: 'Dune Scorpion', model: 'quad', color: 0xb0843c },
      { name: 'Dust Mummy', model: 'biped', color: 0xd8cfa8 },
    ],
    boss: { name: 'Sandscourge, the Scorpion King', model: 'quad', color: 0x8c5a1e, accent: 0xffc93c, scale: 2.8, moves: ['charge', 'volley'] },
    hello: ['Water, shade and a friendly face — rare things out here.', 'The Scorpion King Sandscourge hoards the Sun Shard beyond the western dunes.', 'His brood crawls everywhere. Clear some away and I will show you the altar.'],
    done: ['The dunes are quieter already. Follow the road north-west to the Sun Altar.', 'Watch his charge — step aside at the last moment.'],
  },
  {
    name: 'Dimension of Water', place: 'Port Coral', keeper: 'Captain Marlo', sky: [0.42, 0.74, 0.95], light: 1,
    shard: 'Tide Shard', shardColor: '#3cc8ff', altarName: 'Tide Altar',
    mobs: [
      { name: 'Reef Crab', model: 'quad', color: 0xd9573c },
      { name: 'Sea Wisp', model: 'flyer', color: 0x58d6e8 },
    ],
    boss: { name: 'Captain Brine, the Drowned Tyrant', model: 'biped', color: 0x2c6a78, accent: 0x9be8d8, scale: 2.4, moves: ['volley', 'charge'] },
    hello: ['Ahoy! You crossed the long bridge on foot? Braver than my whole crew.', 'My old captain, Brine, went down with his ship — and came back wrong.', 'Sink a few of his sea-spawn, then we talk about the Tide Altar.'],
    done: ['Ha! A true sailor. The long bridge south leads to the Tide Altar on Stormrock isle.', 'Brine throws cursed water. Keep moving and he cannot hit you.'],
  },
  {
    name: 'Dimension of Mountains', place: 'Highpass Lodge', keeper: 'Climber Bjorn', sky: [0.6, 0.76, 0.92], light: 0.98,
    shard: 'Stone Shard', shardColor: '#b8bcc8', altarName: 'Summit Altar',
    mobs: [
      { name: 'Rock Golem', model: 'biped', color: 0x8a8c94, wide: true },
      { name: 'Cliff Harpy', model: 'flyer', color: 0xa87848 },
    ],
    boss: { name: 'Granitus, the Stone Colossus', model: 'biped', color: 0x6c6e78, accent: 0xffe08a, scale: 3, wide: true, moves: ['slam', 'charge'] },
    hello: ['You climbed all this way? Sit by the fire a moment.', 'The colossus Granitus woke when the dimensions split. Each step of his is a landslide.', 'Golems and harpies block the pass. Help me clear it.'],
    done: ['The pass is open! The Summit Altar is north-west, up the high road.', 'When he leaps, get away from where he lands.'],
  },
  {
    name: 'Dimension of Frost', place: 'Snowdrift Haven', keeper: 'Trapper Odo', sky: [0.8, 0.88, 0.96], light: 1.05,
    shard: 'Frost Shard', shardColor: '#bfeaff', altarName: 'Glacier Altar',
    mobs: [
      { name: 'Ice Wolf', model: 'quad', color: 0xcfe6f4 },
      { name: 'Snow Yeti', model: 'biped', color: 0xf0f4f8, wide: true },
    ],
    boss: { name: 'Frostmaw, the Yeti King', model: 'biped', color: 0xe6eef6, accent: 0x66c8ff, scale: 3, wide: true, moves: ['slam', 'volley', 'summon'] },
    hello: ['Brrr! Come close to the fire before your nose falls off.', 'Frostmaw the Yeti King has frozen the rivers solid and stolen the Frost Shard.', 'His pack hunts around the camp. Drive them off, would you?'],
    done: ['You are tougher than you look. The Glacier Altar lies north-east across the ice.', 'He hurls ice and calls his pack. Deal with the little ones quickly.'],
  },
  {
    name: 'Dimension of Crystal', place: 'Prism Hollow', keeper: 'Sage Lumi', sky: [0.72, 0.62, 0.92], light: 1,
    shard: 'Prism Shard', shardColor: '#e08cff', altarName: 'Prism Altar',
    mobs: [
      { name: 'Shardling', model: 'biped', color: 0xe07cc4, small: true },
      { name: 'Crystal Wisp', model: 'flyer', color: 0x9fe8f4 },
    ],
    boss: { name: 'Prisma, the Shard Seraph', model: 'flyer', color: 0xd890ff, accent: 0x9ff4ff, scale: 3, moves: ['volley', 'summon', 'charge'] },
    hello: ['The crystals sing of you, child of another world.', 'Prisma, the Shard Seraph, once guarded this place. Malgrath\'s shadow twisted her light.', 'Quiet the restless shardlings, and the song will lead you onward.'],
    done: ['The song is clearer now. The Prism Altar waits to the north-east.', 'She strikes from the air. Dodge her light, then strike back.'],
  },
  {
    name: 'Dimension of Lava', place: 'Cinder Outpost', keeper: 'Forgemaster Ash', sky: [0.36, 0.14, 0.1], light: 0.86,
    shard: 'Ember Shard', shardColor: '#ff6a2c', altarName: 'Ember Altar',
    mobs: [
      { name: 'Magma Slime', model: 'blob', color: 0xff7a2c },
      { name: 'Fire Imp', model: 'biped', color: 0xc8321e, small: true },
    ],
    boss: { name: 'Ignarok, the Magma Drake', model: 'quad', color: 0x7a2416, accent: 0xffa030, scale: 3.2, wings: true, moves: ['charge', 'volley', 'slam'] },
    hello: ['Mind the lava! It does not care how brave you are.', 'The drake Ignarok nests below the volcano with the last shard — the Ember Shard.', 'Cool down a few of these fire-pests and I will point the way.'],
    done: ['Ha! You fight like a forge hammer. The Ember Altar is south-west, past the lava fields.', 'Seven shards will open the Rift Gate. Finish this!'],
  },
  {
    name: 'Dimension of Shadow', place: 'Rift Landing', sky: [0.1, 0.05, 0.18], light: 0.72,
    altarName: 'Void Throne',
    mobs: [
      { name: 'Shade', model: 'flyer', color: 0x6a3ca8 },
      { name: 'Void Knight', model: 'biped', color: 0x2a2238 },
    ],
    boss: { name: 'Malgrath, the Void King', model: 'biped', color: 0x1c1428, accent: 0xb44cff, scale: 3.2, crown: true, moves: ['volley', 'charge', 'slam', 'summon'] },
  },
];

// ---- the main quest line
export function buildQuest() {
  const S = [];
  S.push({
    type: 'talk', npc: 'elder', text: 'Find Elder Rowan in Valley Village (stone hall, north-west of the plaza)', xp: 10,
    lines: [
      'By the old stars... heroes, answering the call of the scroll! And children of the Waking World among you.',
      'Long ago our world was one. Then Malgrath, the Void King, shattered it into nine dimensions and hid the Jewel of Dimension upon his throne.',
      'While he holds the Jewel, the dimensions drift apart — and Austin and Abigail can never go home.',
      'But first, show me you can fight. Slimes are nibbling our crops — deal with a few outside the village. Stay together: a party that fights side by side grows stronger.',
    ],
  });
  S.push({ type: 'kill', zone: 0, n: 4, text: 'Defeat monsters in the meadows outside the village', xp: 20 });
  S.push({
    type: 'talk', npc: 'elder', text: 'Return to Elder Rowan', xp: 30, coins: 40, potions: 2,
    lines: [
      'Well done! You have a hero\'s heart.',
      'Seven guardians hold seven shards. Bring them all here and the Rift Gate in our plaza will open the way to Malgrath.',
      'Only the Jewel of Dimension can mend the world and open the way home.',
      'Take these coins — Brenna the smith can strengthen your gear, and Mira at the inn sells potions.',
      'Follow the east road to the Dimension of Woods. Touch the waystones you find; they remember you.',
    ],
  });
  for (let k = 1; k <= 7; k++) {
    const z = ZONE_INFO[k];
    S.push({ type: 'talk', npc: 'keeper' + k, zone: k, text: `Travel to ${z.place} in the ${z.name} and speak with ${z.keeper}`, xp: 15 + k * 10, lines: z.hello });
    S.push({ type: 'kill', zone: k, n: 5, text: `Defeat monsters in the ${z.name}`, xp: 20 + k * 12 });
    S.push({ type: 'talk', npc: 'keeper' + k, zone: k, text: `Return to ${z.keeper} at ${z.place}`, xp: 30 + k * 20, coins: 25 + k * 18, potions: 1, lines: z.done });
    S.push({ type: 'boss', zone: k, text: `Defeat ${z.boss.name} at the ${z.altarName}` });
  }
  S.push({
    type: 'talk', npc: 'elder', text: 'Bring the seven shards to Elder Rowan in Valley Village', xp: 200, potions: 3,
    lines: [
      'All seven... I never thought I would live to see them together again.',
      'Listen — the Rift Gate is humming. It will carry you to the Dimension of Shadow, to Malgrath\'s throne.',
      'He will be stronger than anything you have faced. If a friend falls, stand beside them and lift them up.',
      'Go with all our hope, heroes of the dimensions.',
    ],
  });
  S.push({ type: 'portal', text: 'Step through the Rift Gate in the village plaza' });
  S.push({ type: 'boss', zone: 8, text: 'Reach the Void Throne and defeat Malgrath, the Void King' });
  S.push({ type: 'jewel', text: 'Claim the Jewel of Dimension' });
  return S;
}

export const VILLAGERS = {
  v1: { name: 'Farmer Tobin', lines: ['Slimes ate half my hay again!', 'If you break blocks with your tool, you can place them again. Handy for crossing gaps.'] },
  v2: { name: 'Little Pip', lines: ['Are you REALLY from another world? Do they have slimes there?', 'My gran says treasure chests are hidden in little shrines in every dimension!'] },
  v3: { name: 'Old Wren', lines: ['Roads lead from the plaza to every dimension. Stay on them and you will not get lost.', 'Where the road meets water, there is always a bridge.'] },
};

export function introSlides() {
  return [
    { cam: 'wide', text: 'It was a quiet, moonlit night. Abigail and Austin were fast asleep in their attic bedroom.' },
    { cam: 'beds', text: 'That night, they shared the very same dream...' },
    { cam: 'dream', text: '...a world broken into dimensions — green valleys, burning deserts, endless oceans, mountains of frost, crystal and fire.' },
    { cam: 'dream', text: 'And from the darkest corner of the dream, a voice whispered: "Find the Jewel of Dimension."' },
    { cam: 'awake', text: 'They woke at the very same moment. "Did you dream it too?" whispered Abigail. Austin nodded.' },
    { cam: 'plank', text: 'Creeeak. Under the old rug, a loose floorboard shifted beneath Austin\'s foot.' },
    { cam: 'scroll', text: 'Beneath it lay a scroll, grey with a hundred years of dust — a map of a world that should not exist.' },
    { cam: 'touch', text: 'Their fingers touched the parchment together. The faded ink began to glow...' },
    { cam: 'flash', text: '...and the bedroom was gone.' },
    { cam: 'dream', text: 'In the world of dimensions, six young champions felt the scroll awaken — and set out to meet the children it had chosen.' },
  ];
}
// Opening for party play: works for any number and mix of heroes.
export function partyIntroSlides() {
  return [
    { cam: 'zone0', text: 'Once, the world was whole — one land beneath one sky, watched over by seven gentle guardians.' },
    { cam: 'zone8', text: 'Then Malgrath, the Void King, stole the Jewel of Dimension. With one terrible word he shattered the world into nine drifting dimensions.' },
    { cam: 'zone7', text: 'Monsters poured from the cracks between them. One by one the guardians fell under his shadow, and the roads grew dark.' },
    { cam: 'zone4', text: 'But in every dimension someone refused to give up: a knight of the mountains, a ranger of the dunes, a bombardier of the lava fields...' },
    { cam: 'zone6', text: '...a tidecaller of the sea, a mage of the crystal hollows, a blade of the frozen north — and two children from the Waking World, pulled in by a dusty old scroll.' },
    { cam: 'zone0', text: 'In Valley Village, Elder Rowan lit the Beacon of Calling. Its light crossed every dimension, and the heroes followed it.' },
    { cam: 'flash', text: 'Alone, each of them would fall. Together, they might just mend the world. Your party gathers at the fountain...' },
  ];
}
export function endingSlides(party) {
  if (party) return [
    { cam: 'zone8', text: "The Jewel of Dimension blazed in the party's hands. Malgrath's throne cracked, and the shadows fell apart like smoke." },
    { cam: 'zone6', text: 'The nine dimensions drifted together again: valley and woods, sand and sea, mountain, frost, crystal and fire.' },
    { cam: 'zone0', text: 'In Valley Village the Beacon burned gold. Elder Rowan wept, the smith rang her anvil like a bell, and the feast lasted three days.' },
    { cam: 'zone0', text: 'No single hero could have done it. They had crossed every dimension side by side — and one world, whole again, would never forget their names.' },
    { cam: 'zone0', text: 'THE END', end: true },
  ];
  return [
    { cam: 'dream', text: "The Jewel of Dimension blazed. Malgrath's throne cracked, and the shadows fell apart like smoke." },
    { cam: 'dream', text: 'The nine dimensions drifted together again: valley and woods, sand and sea, mountain, frost, crystal and fire. One world, whole.' },
    { cam: 'dream', text: 'Kael, Rokh, Ignis, Nerissa, Zia and Yuki raised their weapons in farewell. "The road home is open. Go — and remember us."' },
    { cam: 'touch', text: 'Austin and Abigail held the Jewel together, and the light carried them up, up, up...' },
    { cam: 'morning', text: '...and they woke. Morning sun. The same attic bedroom. The same creaky floorboard.' },
    { cam: 'jewel', text: 'But on the windowsill sat a small jewel, glowing softly. It had not been there the night before.' },
    { cam: 'jewel', text: 'THE END', end: true },
  ];
}
