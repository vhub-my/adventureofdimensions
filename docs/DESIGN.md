# Adventure of Dimensions — design & module contracts (v2)

Browser voxel action-RPG, three.js, **no build step**, ES modules, must run well on phones in
landscape. Solo or co-op up to 5. Everything is procedural (no image/audio asset files).

## Module ownership
| file | owner | contents |
|---|---|---|
| `js/world.js` | world builder | terrain, zones, structures, chunk meshing |
| `js/models.js` | artist | hero / NPC / monster / mount / crop models and animation |
| `js/music.js` | composer | procedural soundtrack + stingers (WebAudio) |
| `js/sfx.js` | sound designer | procedural sound effects (WebAudio), own bus, voice limiting |
| `js/data.js`, `js/rpg.js` | lead | heroes, elements, skills, items, quests; pure game logic |
| `js/ui.js` + CSS in `index.html` | UI | bag, shop, skills, quest log, guide panels |
| `js/main.js` | lead | loop, combat, monsters, net sync, HUD, cutscenes |
Only edit files you own. Keep every export listed here stable.

## Fiction
The twins from the Waking World are **Leo** (boy miner, pickaxe; hero key `leo`) and **Luna**
(winged angel girl, star staff; key `luna`). The names Austin/Abigail must not appear anywhere.
Other heroes: `kael` knight, `rokh` ranger, `ignis` bombardier, `nerissa` tidecaller, `zia`
crystal mage, `yuki` frost blade. Villain: Malgrath the Void King; goal: the Jewel of Dimension.

## Elements
`earth`, `fire`, `water`, `wind` (+ `none`). Cycle: water > fire > wind > earth > water.
Colours: earth 0x8fd14f, fire 0xff6a2c, water 0x3cb8ff, wind 0xd8f4ff (accent 0xb48cff), none 0xdddddd.
Start elements: leo/kael earth, rokh/ignis fire, nerissa/yuki water, luna/zia wind.
Zone themes: 0 valley none, 1 woods earth, 2 sand fire, 3 water water, 4 mountains wind,
5 frost water, 6 crystal wind, 7 lava fire, 8 shadow none(void).

## World (`js/world.js`)  — WORLD = 1280 blocks (4x the old area)
Old layout scaled x2: zone order/ids unchanged
(`valley, woods, sand, water, mountains, frost, crystal, lava, shadow`).
Keep all current exports and `World` methods (see current file). Changes / additions:

- `WORLD = 1280`; `VILLAGE = [x, z]` exported (village centre).
- `ZONES[i] = { id, c:[x,z], camp:[x,z], altar:[x,z]|null, outpost:[x,z]|null, elem }`.
- Every zone 1..7: a **camp** (main hub) and an **outpost** (second, smaller hub far from the camp),
  an **altar** arena (guardian boss), an **elite lair**, 4+ treasure shrines, roads linking them.
  Zone 8 (shadow, island reached only by the Rift Gate): landing camp + Void Throne altar.
- `world.waystones = [{ id, name, x, y, z, zone }]` — one in the village (`id:'village'`), one per
  camp (`'camp1'..'camp8'`), one per outpost (`'post1'..'post7'`). Names:
  village "Valley Village"; camps: Fernhollow Camp, Dune Rest, Port Coral, Highpass Lodge,
  Snowdrift Haven, Prism Hollow, Cinder Outpost, Rift Landing; outposts: Mossgate, Sunwell Oasis,
  Driftwood Bell (an air dome under the Sunken Sea), Eagle's Perch, Glacier Watch, Echo Terrace, Ashfall Ridge.
- `world.npcSpots` (each `[x, y, z]`, y = feet, standing in the open, not inside blocks):
  village: `elder, smith, inn, merchant0, stable, trainer, v1..v5, twinA, twinB`;
  per zone k=1..7: `keeper{k}`, `merchant{k}` (at a market stall in the camp), `scout{k}` (at the outpost).
- `world.restSpots = [{x,y,z,zone}]` — a bed/campfire to rest at in the village inn, every camp, every outpost.
- `world.stashes = [{x,y,z,zone}]` — storage chest (block `B.STASH`) at the inn and every camp.
- `world.boards = [{x,y,z,zone}]` — bounty board (block `B.BOARD`) in the village and every camp.
- `world.temples = { earth, fire, water, wind }` each `{x,y,z,zone,elem}`: an impressive themed temple
  with an `B.ALTAR` block the player touches. Earth in woods, fire in sand, water in the water zone
  (on an island reached by bridge), wind on a mountain peak. Roads lead to them.
- `world.lairs = [{x,y,z,zone}]` index by zone 1..7 — a small ruin/den arena for a named elite.
- `world.farmPlots = [{x,y,z}]` — 8 soil plots (`B.SOIL`) in a fenced field in the village.
- `world.chests = [{x,y,z,zone,id}]`, `world.altars[zone]`, `world.portal`, `world.spawn` as now.
- New blocks (keep existing ids): `ORE_COPPER, ORE_IRON, ORE_SILVER, ORE_GOLD, ORE_VOID` (surface
  veins/boulders: copper valley+woods, iron sand+water+mountains, silver mountains+frost,
  gold crystal+lava, void shadow+lava), `BLOOM` (herb bush, any grassy zone), `STASH`, `BOARD`,
  `SOIL`, plus any decorative blocks you want.
- `GATHER` export: `{ [blockId]: itemId }` for blocks that give a material instead of a block when dug:
  ores -> `ore_copper|ore_iron|ore_silver|ore_gold|ore_void`, `BLOOM` -> `herb`,
  `CRYS_*` -> `crystal_shard`, `LOG/WHITELOG/DEADWOOD` -> `wood`, `CACTUS` -> `cactus_fruit`, `HAY` -> `wheat`.
- Map: `mapColor(col)` as now. `calcColumn` must stay fast (use a spatial grid for sites/roads —
  there will be 100+ sites).
- Terrain should be more dramatic and varied than v1 (lakes, cliffs, plateaus, canyon in the sand
  zone, ice lake, crystal chasm, lava rivers, floating/odd landmarks welcome) but: roads must stay
  walkable with 1-block auto-step, bridges wherever a road crosses water/lava, structures never
  buried, floating or flooded, NPC spots clear.

## Models (`js/models.js`)
- `heroModel(key, look)`; `look = { wTier:0..8, wEnh:0..10, aTier:0..8, elem, harmony }` (all optional).
  Weapon look must clearly improve with tier (material/colour/shape/size: copper, iron, steel,
  silver, golden, crystal, ember, void, star) and with enhancement (+3 faint glow, +6 bright glow
  and larger details, +9 radiant with extra floating bits). Armour tier changes trim/pauldrons/
  helmet colour. `elem` tints the weapon glow. `harmony` = glowing four-colour aura form.
  `userData.parts` keeps `legL, legR, armL, armR, head, torso, weapon, halo` and `gw` (the wing aura pair, see
  Visible gear below). `look.gear = { w, wt, h, m, b }` dresses the hero in visible gear (`wearGear`).
  Weapon extras by enhancement: glow shell at +6, orbiting shards at +9, wider pulsing aura at +10, and
  `userData.parts.wTip` (the business end) from which main.js sheds element-coloured motes from +7 (local hero and
  peers alike, from the synced look). Basic-attack weapon perks (+3/+5/+7/+10) are listed in docs/BALANCE.md.
- `animateHumanoid(g, t, moving, atk, flying, opts)`; `opts = { mounted, dodge, cast }`.
- `mountModel(kind)` kinds `'strider'` (two-legged bird), `'wolf'`, `'drake'`; `userData.anim(t, moving)`,
  `userData.seatY`.
- `mobModel(def)`; `def = { model, color, accent, scale, small, wide, wings, crown, elem, elite }`.
  Archetypes: `blob, quad, biped, flyer, spider, serpent, golem, wisp, treant, drake, elemental`.
  `elite` adds a visible crown/aura; `elem` adds a small coloured aura/eyes.
  Returns group with `userData.{ anim(t, moving, atk), h, r, s }` (h/r in world units after scale).
- `npcModel(key)` — distinct looks for all npcSpot keys (hash unknown keys to a varied look).
- `cropModel(kind, stage)` kinds `wheat, carrot, pumpkin, starfruit`, stage 0..3.
- `nameSprite(text, color)`, `box`, `pivot` as now.

## Visible gear: wings, helmet, mask, boots (`js/data.js`, `js/rpg.js`, `js/models.js`, `js/wings.js`)

![Heroes in full gear sets and the four wing tiers](shots/gear.png)

Every hero has four extra equipment slots that show on the model and give powers, next to weapon, armour and the
old accessory slot (shown as **Charm** in the UI; its id stays `accessory`). Data: `GEAR_SLOTS`, `GEAR_FN`
(power id → [name, kid text]), `WING_TIERS`, `WING_LVL` and the items made by `gear()` in `data.js`.
`rpg.calcStats` returns `fn` (the set of powers from worn gear), `wing = { t, flight, endless }` and
`look.gear = { w, wt, h, m, b }` (look keys). Old saves load: `fixState` adds the four slots (null).

**Powers** (all wired in `main.js`, names in `GEAR_FN`): `djump` double jump, `slowfall` hold JUMP to float,
`glide` hold JUMP to glide (fall −1.3 m/s, +25% speed), `fly` third JUMP in the air takes off (meter), `starfly`
no meter and ×1.6 flight speed, `lamp`/`lamp2` a light around the hero in the dark (world.js `uLamp` + a little
hemisphere light, from sky.js), `dig` ×1.5 digging, `steady` no knockback or pull, `warm` immune to freeze,
`heat` heat shield (the Ember Ward effect: no heat build-up, lava does not burn), `poison` immune to poison (status
and poison/spore pools), `breath` breathe underwater, `swim` strong swimmer speed, `clear` (goggles' clear view,
listed for kids; the breath power already keeps you safe), `seer` sneaking monsters show half-visible and can be
targeted, `treasure` unopened chests within 36 m sparkle, `jump` jump ×1.18, `sand` no quicksand slow, `waterwalk`
/ `lavawalk` stand on the water / lava surface (hold DOWN to go in), `grip` full grip on ice.

**Wings.** Every hero gets Glimmer Wings at level 30 (`rpg.grantWings`, from `onLevelUp` and on load for heroes
already past 30; banner, toast, tip). Luna is born with Angel Wings (`startWings: 'wings_luna'`, same powers as
tier 1; her old white model wings are gone and `h.wings` no longer exists). Aeris the Wingwright stands just east
of the smithy in Valley City (`npcSpots.wingwright`, `NPC.wingwright` wears Zephyr wings) and opens the `wings`
panel: current pair with tier pips and powers, the next tier with new powers, level, coins and materials, and a
Make button (`rpg.upgradeWings`, which replaces the worn pair). Tiers: 1 Glimmer (30) double jump + float,
2 Zephyr (50) glide, 3 Aurora (70) flight on a 25 s meter that refills in 6 s on the ground (shown with the potion
timers), 4 Celestial (90) endless and faster. No wing flight on a mount, in water or in an arena fight; landing
ends a flight. A Cloudwalk Draught still flies before tier 3 (the Sky Isles and their Skystones need it).

**Wing aura (`js/wings.js`).** Not a solid model: each wing is one mesh of curved feather quads (primaries,
secondaries, coverts; membranes of light and trailing ribbons on the higher tiers) drawn by a shader as soft
translucent feathers with a root-to-tip gradient (`WING_PAL` by look), a shimmer band in the hero's element colour,
a halo, faint near the body so the hero shows through, premultiplied glow blending (reads by day and glows at
night), scene fog. Tiers grow in span (0.82 → 1.42) and feather count; tiers 3/4 add a point cloud of drifting
motes. Draw calls: 2 per hero (+1 motes); geometry and materials are cached, one shared time uniform. Motion
(`wingAnim`, from `animateHumanoid` via `g.userData.wst = { air, fly, glide, beat }`): a slow breathing flap at
rest, folded back while walking or riding, spread with quick flaps in the air, spread still when gliding, big beats
when flying, a strong downstroke on a double jump (`beat`).

**Helmets, masks, boots (`wearGear` in models.js).** Plain bevelled boxes, so they merge into the head / leg batch
in `bake()`. A helmet removes what the hero wears above y 0.36 on the head (hats, hoods, hair crowns, the top
ponytail; objects with `userData.keep` stay) and raises the halo; masks sit over the face; boots are a bigger shell
over the hero's boots. Looks: helmets `lantern, storm, delver, frost, magma`; masks `leaf, dive, seer, star`;
boots `spring, dune, tide, frost, ember`.

**Network.** `netState.lk[8]` = the four worn gear items as `GEAR_NET` indexes (+1, 0 = none; append-only list in
data.js); `wb` = wing state bits (1 air, 2 fly, 4 glide, 8 beat). `peerLook` turns `lk[8]` into `look.gear`
(`rpg.gearLook`); older clients send none and are drawn without gear (Luna keeps her wings). Peers' wings flap from
`wb`. The server is unchanged (gm.php net worth still counts weapon, armour and charm only).

**UI.** The Bag's gear stage: left Helmet, Mask, Armour, Boots; right Weapon, Wings, Charm, Mount, Companion; empty
slots show a dim silhouette and say where to get one. Item cards list the powers ("Powers while you wear it").
The potion belt hides survival potions the gear replaces. GM tools: give every helmet/mask/boots, cycle wing tier.

## Music (`js/music.js`)
```js
export const Music = {
  init(audioCtx),                 // after first user gesture
  setEnabled(bool), setVolume(v), // v 0..1
  play(id, opts),                 // loop a track with crossfade; opts.fade seconds
  stop(fade),
  playCutscene(id),               // 'intro_solo' | 'intro_party' | 'ending_solo' | 'ending_party'
  cue(section),                   // jump musically to that section (slide index) of the cutscene
  sectionSeconds(id),             // -> [seconds per section] so the cutscene can auto-advance in sync
  stinger(name),                  // short one-shots layered over the music
  current,                        // id of what is playing
};
```
Recorded instruments (optional): `Music.loadSamples(baseUrl = 'assets/music/', onProgress) -> Promise<Music.samples>`
(never rejects) downloads one small mp3 bank per voice (FluidR3_GM, CC BY 3.0, see docs/CREDITS.md; built by
`tools/buildsamples.mjs`, checked by `tools/samplecheck.mjs`); each voice plays its recording as soon as its bank is
decoded and its synth until then (or for good if the download fails). `Music.samples = { ready, done, loaded, failed,
total, bytes, totalBytes, seconds, error }`, `Music.setSampled(bool)` switches back to the synth voices.
Track ids: `title`, `zone0`..`zone8`, `night` (overlay/variation is fine), `boss1`..`boss8`
(each clearly different; boss8 = final boss, multi-phase feel), `trial` (element temple fight),
`rest`, `victory`, `ending`. Stingers: `levelup, quest, shard, element, chest, death, boss_appear,
night, dawn, harmony`.

### Music direction
- `title` (login/title screen): its own theme — uplifting, warm, cosy **village** feel (folk dance,
  plucked strings / flute-like lead, light percussion). It should make you smile.
- Zone tracks: each with its own scale, tempo, instrumentation and mood matching the dimension
  (valley pastoral, woods mysterious, sand exotic, water flowing, mountains majestic, frost
  glassy and sparse, crystal shimmering, lava heavy and driving, shadow ominous).
- Boss tracks: dramatic, fast, percussion-driven; each boss has its own key, rhythm and motif:
  boss1 Mossback the Elder Treant (earth, lumbering), boss2 Sandscourge the Scorpion King (fire),
  boss3 Captain Brine the Drowned Tyrant (water, sea-shanty menace), boss4 Granitus the Stone
  Colossus (wind/earth, huge), boss5 Frostmaw the Yeti King (water/ice), boss6 Prisma the Shard
  Seraph (wind, fast arpeggios), boss7 Ignarok the Magma Drake (fire, relentless),
  boss8 Malgrath the Void King (final; biggest, choir-like pads, changing intensity).
- Cutscenes are scored **per slide**; each slide is one section. The game shows slide i while
  section i plays and auto-advances when the section ends (the player may tap to skip ahead:
  then `cue(i+1)` must transition musically, e.g. on the next beat with a fill). Sections should
  be about 6–10 s each, long enough to read the text.

`intro_solo` sections (bedroom story):
0. Quiet moonlit night; the twins Leo and Luna asleep in their attic bedroom. (lullaby, music box)
1. They share the very same dream... (drifting, wonder)
2. ...a world broken into dimensions: valleys, deserts, oceans, frost, crystal, fire. (the main theme blooms, sweeping)
3. From the darkest corner a voice whispers: "Find the Jewel of Dimension." (dark, low, villain motif)
4. They wake at the same moment. "Did you dream it too?" (soft, curious)
5. Creeeak. A loose floorboard shifts under Leo's foot. (suspense, pizzicato steps, a creak)
6. Beneath it lies a scroll, grey with a hundred years of dust. (mystery, rising)
7. Their fingers touch the parchment; the ink begins to glow... (big crescendo, tremolo, rising)
8. ...and the bedroom is gone. (white flash: huge hit, cymbal swell, then falling whoosh)
9. In the world of dimensions, six young champions feel the scroll awaken. (heroic main theme, leads into hero select)

`intro_party` sections (the Beacon of Calling):
0. Once the world was whole, one land under one sky, watched over by seven gentle guardians. (warm, hymn-like main theme)
1. Malgrath the Void King steals the Jewel and shatters the world into nine dimensions. (villain motif, shattering hits)
2. Monsters pour from the cracks; the guardians fall under his shadow. (dark march)
3. But in every dimension someone refuses to give up: a knight, a ranger, a bombardier... (hope returns, building)
4. ...a tidecaller, a crystal mage, a frost blade, and two children from the Waking World. (building further, adding voices)
5. Elder Rowan lights the Beacon of Calling; the heroes follow its light. (heroic main theme, full)
6. Alone they would fall; together they might mend the world. The party gathers. (white flash hit, triumphant cadence)

`ending_solo` sections: 0 Jewel blazes, throne cracks (triumph) · 1 dimensions drift together (sweeping
main theme) · 2 the champions say farewell (bittersweet) · 3 the light carries the twins up (rising)
· 4 they wake in the bedroom, morning (lullaby from intro, major and warm) · 5 a small jewel glows on
the windowsill (tender, a wink) · 6 THE END (final cadence, may loop softly).
`ending_party` sections: 0 Jewel blazes (triumph) · 1 dimensions rejoin (sweeping) · 2 feast in Valley
Village (the title village theme, joyful) · 3 one world, whole again (grand finale) · 4 THE END.

## Sound effects (`js/sfx.js`)
Procedural only (oscillators, filtered noise from one cached 1.5 s buffer, envelopes, two-operator FM): no audio files.
It shares the game's AudioContext (`audioInit`) but has its own bus:
voices -> bus -> level gain -> 45 Hz high-pass -> compressor (-14 dB, 8:1, 2 ms / 120 ms) -> soft clipper
(linear to 0.4, ceiling 0.5 = **-6 dBFS**) -> destination. Music has its own chain (ceiling 0.89 x volume, default 0.5).
- **Setting**: Menu > Settings > *Sound effects* cycles Off / Low / Medium / High (`localStorage.aod_sfx` 0..3,
  default 2 = Medium; gains 0, 0.4, 0.7, 1). Music on/off is separate.
- **API**: `Sfx.play(name, { hero, elem, kind, tier, mat, full, dur, big, peer, dist })`, `Sfx.hold(id, k)` for
  sustained voices ('charge' hum, 'fly' wind; they fade out on their own ~0.4 s after the calls stop), `Sfx.release(id)`.
  main.js keeps the stable `sfx.*` wrappers (`sfx.swing(hero?)`, `sfx.whiff()`, `sfx.hit(m?, crit?)`, `sfx.weak(m, crit)`,
  `sfx.skill(elem, kind, dur)`, `sfx.ult(elem)`, `sfx.power(full)`, `sfx.slam(x, z)`, ...): every argument is optional.
- **Anti-clutter**: voice budget 12 (phones) / 20 (desktop) with priorities (3 = always: ult, power, level, hurt, UI;
  0 = other players and far ambience, dropped first at 60 % of the budget); per sound a minimum gap (hits 30 ms) and a
  concurrency cap (hits 4); a sound repeating within 0.3 s (multi-hits, AoE, perks) is ducked 1/(1 + 0.35 n). Every play
  varies pitch +-5 % and level -10..+4 %. Nothing is scheduled while the context is suspended (no burst after the iOS
  unlock); everything is a no-op without a context.
- **Other players**: their attacks (`peerSwing`) and skills (the networked 'cast' fx) play at 45 % and fade out by 40 m;
  boss / monster sounds fade by 55 m. Never louder than your own.
- Thumps always carry an octave above the fundamental so they read on phone speakers (which drop < 200 Hz).

| hero (weapon) | basic attack | power attack (release) |
|---|---|---|
| Leo (pickaxe) | chunky low whoosh + triangle "heft" | + heavy thump, earth rumble/crunch |
| Kael (blade) | bright whoosh + FM steel ring | + thump, element layer |
| Nerissa (trident) | swish + two rising water blips | + thump, splash/bubbles |
| Yuki (daggers) | two quick high swishes + icy tink | (dash) + thump, splash |
| Rokh (bow) | low-passed string twang + slap + arrow whoosh | + crack of the full draw |
| Luna (staff) | FM shimmer + upward zip + sparkle | + thump, gust |
| Zia (orb) | three glassy pings + shard launch | + thump, gust |
| Ignis (bombs) | throw whoosh + fuse fizz/crackle; blast = boom | + thump, fire whoosh-crackle |
Weapon tier 4+ / 7+ adds a quiet high shimmer. Melee that misses plays only a thin airy **whiff**; a swing that
connects plays the full weapon sound plus the **hit** (flesh: soft thump; stone (golems, crystals, earth monsters):
crunchy click; armour: FM clank). Crit adds a bright "shing", super-effective a two-note chime, resisted a dull
muted tonk, shield / immune a light metallic tink, a defeat a bubbly pop + sparkle (bigger thump for bosses).

| element | layer (skills, perk strikes, finishers, power, meteors) |
|---|---|
| fire | low-pass noise swell (whoosh) + crackle spikes + low roar |
| water | falling band-passed splash + 3-5 rising sine bubbles |
| earth | low thump + rumble + band-passed crunch |
| wind | resonant band-pass gust sweep + soft whistle |
Skill kinds add a body: nova = thump + expanding whoosh; volley = the hero's attack sound; beam = resonant saw sweep;
dash = rising whoosh; meteor = falling whistle (each impact: thump + element); buff = rising major arpeggio; heal =
soft sine bells + air; spin = pulsing whirl for its duration; chain = buzzing zap + crackle. **Ultimate**: noise riser
(0.45 s) -> big drop -> double-size element layer -> FM bell chord on the element's root.
Charge (POWER): a saw + octave hum through a resonant low-pass that rises an octave and opens while held (after the
0.2 s tap window), a two-note chime at half, a bright 4-note sparkle at full.
Movement & world: jump "hup", double jump puff + sparkle, wing flap "fwump", flight wind (hold), dodge whoosh; hurt =
soft "oof" thud (+ heartbeat under 30 % HP, at most every 1.2 s); dig crunch, place "tock"; coin two-note chime,
loot pickup chirp, level-up arpeggio, equip clink, error "uh-oh", UI click. Bosses: warm low horn swell on arrival,
rising whine during wind-ups, thud + rumble + debris for slams, growl for phase changes, crack for lightning strikes.

Measured (OfflineAudioContext, High, through the limiter): peaks attacks -17..-23 dBFS, hits -19..-21, crit -16,
skills -6..-20, power -6..-9, ult -6, boss roar / strike -7, UI / pickup / jump / dig -26..-31; 30 hits + 10 big booms + power + ult at once: -6.1 dBFS.

## FX contract (`js/fx.js`, owned by the VFX agent)

Pure visuals, no gameplay. `main.js` decides damage and timing; `fx.js` draws. Every call must be cheap
(phones): pooled meshes, hard caps, no per-frame allocation, no textures loaded from the network.

```js
import { Fx } from './fx.js';
const fx = new Fx(scene, camera, { low: isTouch });   // low = phone budget (about half the particles)
fx.update(dt, time);                                  // once per frame

// primitives (v1 behaviour kept)
fx.burst(pos, color, n = 8, speed = 4);               // little cubes thrown up and out
fx.ring(x, y, z, r, color);                           // expanding ground ring
fx.beam(a, b, color, w = 0.35);                       // fading straight beam between two Vector3
fx.lightning(a, b, color);                            // jagged bolt
fx.pillar(x, y, z, r, color, h = 14);                 // column of light (level up, heal, waystone, meteor impact)
fx.marker(x, y, z, r, color, dur);                    // ground telegraph: circle that fills over dur, then vanishes
fx.trail(pos, color);                                 // one trail puff (called per frame for projectiles)
fx.elemHit(pos, elem, power = 1);                     // impact flavoured by element: fire embers, water splash, earth rock chips, wind swirl; 'none' = white sparks
fx.aura(object3d, kind, color, dur);                  // follows an Object3D: 'guard' shell, 'buff' rising motes, 'heal' green spirals, 'spin' whirling blades/arc, 'burn', 'chill', 'awaken' (4-colour halo, dur = Infinity allowed); returns { stop() }
fx.levelUp(pos); fx.loot(pos, rarity);                // celebration bursts

// skills: one call per skill effect; also replayed on other clients from a net event with the same args
fx.skill(kind, o);
//   kind: 'nova' | 'volley' | 'beam' | 'dash' | 'meteor' | 'buff' | 'heal' | 'spin' | 'chain' | 'cast'
//   o: { pos:[x,y,z], dir:[x,y,z], to:[x,y,z], pts:[[x,y,z],...] (chain targets / meteor impact points),
//        r, len, w, dur, elem:'earth'|'fire'|'water'|'wind'|'none', rank:1..5, ult:bool, obj:Object3D (optional follow target) }
//   Rank must be visible: rank 1 is modest; rank 5 has more layers, bigger, brighter, secondary rings/sparks;
//   ult adds a screen-worthy flourish (sky pillar, shock dome, lingering embers). Element decides palette and particle behaviour.
//   'meteor' draws the telegraph marker at each pts[i], then a falling body and impact, staggered over o.dur (default 1.2 s);
//   fx.meteorDelay(i, n, dur) returns the impact time of strike i so main.js can apply damage in sync.
//   'cast' is the flourish around the caster when any skill starts.

// ambience: called every frame; spawns zone weather around the camera
fx.ambient(zone, nightF, camPos, dt);                 // 0 pollen/butterflies, 1 falling leaves + fireflies at night, 2 blowing sand, 3 sea spray/gulls-less mist,
                                                      // 4 drifting cloud wisps, 5 snow, 6 crystal glints, 7 embers + ash, 8 void motes; night adds fireflies/stars dust
fx.clear();                                           // remove everything (zone teleport, quitting)
```
Colours: element palette comes from `ELEMENTS[e].color` in `data.js` (earth 0x8fd14f, fire 0xff6a2c, water 0x3cb8ff, wind 0xd8f4ff).

## UI contract (`js/ui.js` + `index.html`, owned by the UI agent)

`main.js` owns the 3D game, input and HUD values; `ui.js` owns every panel (full-screen overlays) and the hero-select
screen; `index.html` holds all CSS and static DOM. Game rules live in `js/rpg.js` (pure functions on the player state
`P`) and content in `js/data.js` — the UI never re-implements a rule, it calls `rpg.*` and then `G.changed()`.

```js
import { initUI } from './ui.js';
const UI = initUI(G);          // once, after the DOM is ready
```
Host object `G` (provided by main.js):
```js
G.P                      // live player state: fields of rpg.newState() plus name (string)
G.stats()                // cached rpg.calcStats(P)
G.changed(what)          // call after ANY state change: main recalculates stats, updates the hero model, HUD and save.
                         // what: 'equip' | 'skill' | 'bag' | 'shop' | 'farm' | 'quest' | 'elem' | 'mount'
G.useItem(bagIdx)        // consumables (potions, food, elixirs, scrolls): main applies the effect -> { ok, msg }
G.claimBounty()          // hands in P.bounty (main shows rewards, level-ups) -> { ok, msg, lines }
G.toast(msg, color)      // small message
G.sfx(name)              // 'ui' | 'coin' | 'level' | 'equip' | 'error'
G.isTouch                // boolean
G.portrait(heroKey)      // data URL of a rendered hero portrait
G.quest()                // { steps:[{type,text,zone,n,...}], step:index of current, kc:kills counted, shards:0..7 }
G.zone()                 // index of the dimension the hero stands in (0..8)
G.progress()             // number of shards held (the village shop stock grows with it)
G.dayKey()               // integer game-day number (bounty offers change with it)
G.onOpen(name), G.onClose()   // UI must call these when a panel opens / the last panel closes
```
`UI` object (returned by initUI):
```js
UI.open(name, opts)      // 'bag' | 'skills' | 'quests' | 'guide' | 'shop' {zone, npc} | 'smith' {npc} | 'stash' | 'board' {zone} | 'farm' {plot}
UI.close()               // close whatever is open
UI.isOpen()              // boolean;  UI.current -> name or null
UI.refresh()             // re-render the open panel (main calls it when state changes underneath)
UI.tip(key)              // show TIPS[key] ([title, text]) once per save (set P.tips[key] = 1), non-blocking card, auto-hides, tap to dismiss
UI.showSelect(cb)        // render the hero select screen into #select and call cb(heroKey) when the player confirms
UI.icon(id, px)          // -> HTMLCanvasElement: procedural pixel icon for an item id (also used by main for loot toasts)
UI.badges()              // refresh notification dots on #bBag / #bSkills (unspent SP, new items since the bag was last opened)
```
Panels: Bag (30-slot grid, 3 equipment slots, stat sheet, item details with Equip / Use / Discard, stat comparison
against the equipped item, mounts), Skills (SP, 3 skills + Ultimate with rank pips, current and next-rank numbers from
`rpg.skillLines`, locked slots show `SKILL_SOURCE`, passive talents, element wheel with known elements, mastery levels
and Awakening state), Quests (main quest steps, side quests with progress, bounty, tallies), Guide (`GUIDE`, using
`touch` or `desk` lines for the Controls page; an element wheel picture), Shop (Buy from `rpg.shopStock`, Sell from
the bag), Smith (enhance weapon / armour: cost from `rpg.enhCost`, before and after), Storage (bag <-> stash), Bounty
board (`rpg.bounties(zone, dayKey)`, accept / abandon / claim through `G.claimBounty`), Farm plot (pick a seed to
plant with `rpg.plant`).

HUD / static DOM ids that `main.js` drives (all inside `#hud` unless noted):
- kept from v1: `game hud hurt stats pName hpFill hpText xpBar xpFill lvl coins pots clock shards party mini miniC
  topBtns bMap bPause roomTag quest questText bossbar bossName bossFill banner toasts cross mineBar prompt hotbar
  deskInfo floats downed downText bRespawn touch joy joyKnob tAct tJump tPot tUse title pname pcode bSolo bHost bJoin
  saveInfo titleMsg select cut cutText endStats bCutSkip bCutNext dialog dName dText menu menuT menuBody menuNote
  menuClose mapview bigmap bMapClose flash loading rotate` (removed: `tAbil`, `statLine`, `heroGrid`, `heroInfo` —
  `#select` is now filled by `UI.showSelect`).
- new: `spText` (unspent SP beside coins), `buffs` (row of small buff chips; main writes its innerHTML as
  `<i class="buff b-atk" title="...">ATK 12s</i>`), `questSub` (second line in the quest box: side quest / bounty
  tracking), `bossElem` (element mark beside the boss name; main sets `data-elem` and text), `bBag`, `bSkills` (top
  buttons, each containing a `.dot` badge element), `elemBtn` (round element switch, visible on touch and desktop;
  main sets `data-elem="earth|fire|water|wind"` and its text to the element icon; hidden while only one element is
  known), `skillbar` containing four buttons `sk0 sk1 sk2 sk3` (sk3 = Ultimate, visibly special). Each `.sk` has
  children `.nm` (skill name, short), `.cd` (cooldown seconds text) and `.key` (keyboard hint, hidden on touch).
  main toggles classes `locked` / `cool` / `ready` / `on` and sets the CSS variable `--cd` (1 = just used, 0 = ready)
  for a radial or vertical sweep. On touch the four are round thumb buttons arranged with `tAct`, `tJump`, `tDodge`
  (new roll button), `tPot`, `tMount` (new, hidden when the hero has no mount) and `tUse` on the right side; on
  desktop the skill bar sits at the bottom centre next to the hotbar.
- `bMusic` (title screen music toggle), `cutBar` (thin progress bar on the cutscene; main sets its width %),
  `coachLayer` (made by `js/coachui.js`: Quill the coach, see docs/BEGINNER_COACH.md), `panel` (root element for UI panels, direct child of body).
- Hero frame (December 2026 redesign): `#stats` holds `#heroFrame` = `#portrait` (`data-elem`, `.pw > #portraitImg`
  from `makePortraits`, `#lvl` = the number only, drawn as a gold shield) + `#heroMain` (`#pName`, `#pTitle`, `#hpBar` with
  `#hpLag` behind `#hpFill`, `#xpBar`, `#shards` gems with class `on` and `--c`). `#statRow` has chips `#coins`, `#spText`,
  `#pots` (numbers only, icons from CSS) and `#clock` (`.dial > b` sun/moon turned by `--a`, class `night`, `#clockT`).
  `#heroFrame.hit` flashes on damage, `#stats.low` pulses below 30% HP. The quest box is a parchment scroll (same ids).
- Quick buttons: `#bBag`, `#bSkills`, `#bPause` (`.qb` with `.qi` icon, `.ql` label, `kbd`, `.dot`). There is no Map
  button: the minimap (`#mini`, `#miniTag`) opens the map. The game menu (`js/gamemenu.js`, `#gameMenu` inside `#menu`
  with class `gm`) lists everything else in sections and never repeats Bag, Skills, Quests or Map. `openMenu()` lists
  opened from it get `#menuBack`. Settings → Controls calls `openControls()` in main.js (hook for the controls chooser).
- `#bigmap` canvas is 640x640 (the world is 1280 blocks; main draws at 2 blocks per pixel).

---

# v3 — ten maps, unique monsters, sunlight, party play, level 100

v3 extends v2. Everything above still holds unless this section changes it.

## Maps
Ten dimensions. Zone ids stay as they are and **Caves is zone 9** (no renumbering).
Story order and monster base level (`ZONE_LVL[zone]`):

| order | zone | name | base lvl | camp | boss lvl |
|---|---|---|---|---|---|
| 1 | 0 | Valley | 1 | Valley Village | 8 |
| 2 | 1 | Woods | 8 | Fernhollow Camp | 18 |
| 3 | 2 | Sand | 18 | Dune Rest | 28 |
| 4 | 3 | Water | 28 | Port Coral | 38 |
| 5 | 4 | Mountains | 38 | Highpass Lodge | 48 |
| 6 | 9 | Caves | 48 | Lantern Rest | 58 |
| 7 | 5 | Frost | 58 | Snowdrift Haven | 68 |
| 8 | 6 | Crystal | 68 | Prism Hollow | 78 |
| 9 | 7 | Lava | 78 | Cinder Outpost | 90 |
| 10 | 8 | Shadow | 90 | Rift Landing | 100 |

Max level is 100. Eight shards (zones 1–7 and 9) open the Rift Gate.

### Each map plays differently
| zone | terrain mechanic (block or site) | boss arena | summoning ritual |
|---|---|---|---|
| 0 Valley | gentle farmland, tutorial | Slime Hollow: muddy dell with a pond | `touch` — ring the Old Bell |
| 1 Woods | `BOUNCE` giant mushroom caps (jump pads), `WEB` patches (slow) | Heart Grove: ring of giant trees, roots everywhere | `break` — destroy 3 Corrupted Roots |
| 2 Sand | `QUICKSAND` patches (slow, sink a little), oases | Sunken Colosseum: stepped pit arena | `light` — light 4 Sun Braziers |
| 3 Water | islands, bridges, piers, shallow reefs | Shipwreck Cove: a broken galleon in a lagoon, fight on deck and sand | `waves` — ring the Ship's Bell, beat 2 waves of crew |
| 4 Mountains | `VENT` wind vents that launch you upward, narrow ledges | Summit Crown: a flat peak above the clouds reached by a long climb | `touch` — the Summit Cairn |
| 9 Caves | real underground: tunnels and great caverns, dark, glowing mushrooms and crystals, rich ore veins, underground lake | The Deep Hall: huge cavern with stalagmites and a lake | `light` — light 3 Great Lanterns |
| 5 Frost | `ICE` is slippery, frozen rivers and lakes | Frozen Lake: wide flat ice ringed by ice spires | `break` — shatter 3 Ice Seals |
| 6 Crystal | warp prisms: paired teleport pads (`world.warps`) | Prism Spire: terraced crystal amphitheatre | `light` — align 4 Prism Pylons |
| 7 Lava | lava rivers, geysers that erupt on a timer (`world.geysers`) | The Caldera: island in a lava lake, reached by basalt bridges | `waves` — strike the War Gong, beat 2 waves |
| 8 Shadow | floating islands, low gravity (handled in main.js) | Void Throne: floating platform with a ring of pillars | `break` — break 4 Void Anchors |

### World contract additions (`js/world.js`)
- `ZONES[9]` = caves `{ id: 'caves', c, camp, altar, outpost, elem: 'earth' }`; waystones `camp9` (Lantern Rest) and
  `post9` (Mushroom Grotto); NPC spots `keeper9, merchant9, scout9`; chests, rest spot, stash, board as for other camps.
  `zoneAt(x, z)` returns 9 over the whole cave region. The caves must be truly enclosed (rock ceiling) with at least
  two walk-in entrances reached by road (one from the Mountains side), signposted on the surface.
  `world.surfaceY`/`calcColumn` keep describing the surface above; add `world.caveFloor(x, z)` → floor y of the main
  cavern level at that column, or -1 (main.js uses it for spawning monsters and for the map).
- Valley gets a boss arena too: `altars[0]`.
- `world.arenas[zone]` for zones 0..9: `{ x, y, z, r, kind, name, nodes: [{ x, y, z }, …], spawn: [x, y, z] }`.
  `kind` is the ritual from the table; `nodes` are the ritual objects (bell, roots, braziers, pylons, seals,
  anchors, lanterns, gong); `spawn` is where the boss appears. `r` is the clear fighting radius (≥ 14) —
  the floor inside must be walkable and free of deep holes. `world.altars[zone]` stays as an alias of the
  arena centre (`{ x, y, z, zone }`) so old code keeps working.
  Each arena must be visibly its own place (see table), not a copy of one altar template.
  `light` nodes: a block at `node.y` that main.js swaps to a lit version with `world.set` — export
  `B.BRAZIER_OFF/B.BRAZIER_ON` (also used for lanterns and pylons, or provide separate ids and a
  `node.on`/`node.off` block id pair on each node).
- `world.lairs[zone]` becomes an array of **two** mini-boss dens per zone, for all ten zones:
  `[{ x, y, z }, { x, y, z }]`, each a small distinct set piece (den, nest, ruin, wreck…), ≥ 70 blocks apart.
- `world.rifts[zone]` `{ x, y, z }` for zones 0..9: a Storm Rift site — a cracked stone ring on open flat ground
  (radius ≥ 12 clear) with a Rift Stone in the middle. Party event site.
- `world.vaults[zone]` for zones 1..9: Twin Seal vault
  `{ plates: [[x, y, z], [x, y, z]], door: [[x, y, z], …], chest: { id, x, y, z, zone }, x, y, z }`.
  A small sealed stone vault: two rune pressure plates 6–10 blocks apart outside, a door made of the
  listed blocks (main.js clears them when two heroes stand on both plates), a treasure chest inside. The
  vault chest must **not** be in `world.chests`.
- Mechanic blocks exported in `B`: `ICE` (if not already), `QUICKSAND`, `BOUNCE`, `VENT`, `WEB` (non-solid),
  each with its own tile; `world.geysers` `[{ x, y, z }]` (zone 7, on walkable ground beside paths, ≥ 20),
  `world.warps` `[{ a: [x, y, z], b: [x, y, z] }]` (zone 6, ≥ 4 pairs, each end a visible prism pad).
- Lighting data (see Lighting): per-vertex AO, sky light and block light baked by the mesher.

## Monsters
Every map has its own four species (the fourth is night-only), **two mini bosses** and **one boss**.
No species is reused between maps. `def.model` is the species key; `models.js` has one builder per key.

`atk` = main attack. Melee: `bite` (touch), `charge` (telegraphed dash), `leap` (jump + landing splash),
`slam` (telegraphed ring around itself), `spin`, `swoop` (flyers dive). Ranged: `shot`, `spread` (3–5),
`lob` (arc to a ground marker), `beam` (telegraphed line), `breath` (cone).
Traits: `web`/`freeze` (hit slows), `burn`/`poison` (damage over time), `pull` (hook), `howl` (buffs pack),
`heal` (heals allies), `summon`, `split` (on death or at HP marks), `explode` (on death, with fuse),
`burrow` (untargetable dive, emerges under you), `blink` (teleports), `stealth` (invisible until close),
`shield` (bubble: big damage cut until broken by a Weak hit or it times out), `armor` (basic attacks
do less, skills do full), `leech` (heals on hit).

Movement types respect the terrain (cheap column probes ~4×/s in `landNav`, no pathfinding): **walkers** keep to dry
land (puddles 1 block deep are fine; deeper water and lava are not, unless `lavaproof` / fire-immune), steer along shores
and around 2-block walls, wait at the shore when the hero swims (small ones give up after ~5 s and wander home),
swim to the nearest reachable shore when knocked in (fade / go home if none), and never start attacks while
swimming. Leaps, leap-quakes, blinks and summoned minions land on dry ground; charges stop at the water's edge.
**Fliers** hover over ground *or* water/lava surface and their swoops skim the surface. **Swimmers** stay in water.
Loot: every drop is the local hero's own (rolled in `creditKill`); drops within 16 blocks (3D) arc to the hero at once,
the rest within 64 after ~1.4 s, and drops in water/lava float to the surface. Only a full bag leaves items lying.

| zone | species key — name (element) | attacks |
|---|---|---|
| 0 | `slime` Meadow Slime (none) | hop `bite` |
| 0 | `boar` Wild Boar (none) | `charge` |
| 0 | `wasp` Field Wasp (wind, flyer) | `shot` stinger |
| 0 | `bat` Moon Bat (none, flyer, night) | `swoop`, `leech` |
| 0 mini | `boar` giant — Big Bertha | `charge`, `slam` |
| 0 mini | `wasp` giant — Queen Buzz | `spread`, `summon` wasps |
| 0 boss | `kingslime` — King Gloop, the Great Slime (none) | `leap`, gel pools (slow), `split` at 66% and 33% |
| 1 | `wolf` Thorn Wolf (earth) | `leap`, `howl` |
| 1 | `sprite` Bark Sprite (earth, small twig creature) | `lob` acorns |
| 1 | `spider` Web Spider (none) | `shot` + `web`, `poison` bite |
| 1 | `wisp` Glow Wisp (wind, night) | `shot`, `blink` |
| 1 mini | `wolf` giant — Old Grimfang | `leap`, `howl`, `summon` wolves |
| 1 mini | `spider` giant — Mother Weaver | `spread` + `web`, `summon` spiders |
| 1 boss | `treant` — Mossback, the Elder Treant (earth) | `slam`, root line (`beam`), `summon` sprites |
| 2 | `scorpion` Dune Scorpion (fire) | `bite` + `poison`, `armor` |
| 2 | `mummy` Dust Mummy (earth) | `pull`, slow heavy `bite` |
| 2 | `sandworm` Sand Wyrm (fire) | `burrow`, `shot` spit |
| 2 | `cactus` Cactus Golem (earth, night) | `spread` needles all round |
| 2 mini | `scorpion` giant — Queen Sting | `charge`, `lob` + `poison` |
| 2 mini | `mummy` giant — Pharaoh Dustwrap | `summon` mummies, `pull`, `beam` |
| 2 boss | `scorpionking` — Sandscourge, the Scorpion King (fire) | `charge`, `burrow`, tail `spread`, `slam` |
| 3 | `crab` Reef Crab (water) | `bite`, `armor` |
| 3 | `jelly` Stinger Jelly (water, immune water, floats) | `slam` shock + `freeze` |
| 3 | `sailor` Drowned Sailor (water) | `charge` lunge |
| 3 | `seaserpent` Tide Serpent (water, night) | `beam` water jet |
| 3 mini | `tentacle` — The Kraken's Claw (stationary) | `slam`, `lob` |
| 3 mini | `sailor` giant — Bosun Barnacle | `spin`, `lob` cannonballs, `summon` sailors |
| 3 boss | `captain` — Captain Brine, the Drowned Tyrant (water) | `lob` volleys, `charge`, `summon` crew, `pull` whirlpool |
| 4 | `golem` Rock Golem (earth) | `slam`, `armor` |
| 4 | `harpy` Cliff Harpy (wind, flyer) | `swoop`, `spread` feathers |
| 4 | `ram` Mountain Ram (none) | `charge` |
| 4 | `stormcloud` Thunderhead (wind, immune wind, floats, night) | `lob` lightning strike |
| 4 mini | `harpy` giant — Stormfeather | `swoop`, `spread`, `summon` harpies |
| 4 mini | `golem` giant — Boulderback | `charge` roll, `lob` rocks |
| 4 boss | `colossus` — Granitus, the Stone Colossus (earth) | `slam`, `leap`, rockfall (`lob` ×6), `charge` |
| 9 | `beetle` Lantern Beetle (earth) | `charge`, `armor` |
| 9 | `cavebat` Gloom Bat (wind, flyer) | `swoop`, screech (`web` slow) |
| 9 | `shroom` Spore Cap (earth, mushroom folk) | `lob` spores + `poison`, `explode` |
| 9 | `lurker` Deep Lurker (none, night) | `stealth`, `pull`, `bite` |
| 9 mini | `shroom` giant — Morel, the Fungus King | `lob` spore pools, `summon` shrooms, `heal` |
| 9 mini | `mole` — Old Diggory | `burrow`, `slam`, `lob` rocks |
| 9 boss | `wyrm` — Gloomfang, the Cavern Wyrm (earth) | `burrow`, rockfall (`lob` ×6), poison `breath`, `summon` beetles |
| 5 | `sabrecat` Frost Sabre (water) | `leap`, `freeze` bite |
| 5 | `yeti` Snow Yeti (water) | `lob` snowballs + `freeze`, `slam` |
| 5 | `icicle` Ice Shardling (water, immune water, floats) | `spread`, `explode` |
| 5 | `mammoth` Woolly Tusker (water, night) | `charge` |
| 5 mini | `sabrecat` giant — Whiteout | `stealth`, `leap`, `howl` |
| 5 mini | `snowmage` — Jack Rime | freeze `beam`, `blink`, `summon` shardlings |
| 5 boss | `yetiking` — Frostmaw, the Yeti King (water) | `slam`, snowball `lob` volley, ice `breath`, `leap`, `summon` |
| 6 | `gembeetle` Gem Scarab (earth) | `charge`, `armor` |
| 6 | `prism` Prism Eye (wind, immune wind, floats) | `beam` |
| 6 | `shardgolem` Shard Golem (earth) | `slam`, `spread` |
| 6 | `mirrorknight` Mirror Knight (wind, night) | `blink`, `spin`, `shield` |
| 6 mini | `glassspider` — The Glass Widow | `shot` + `web`, `beam`, `summon` |
| 6 mini | `mirrorknight` giant — Facet, the Twin Mirror | `split` into two at 50%, `blink`, `spin` |
| 6 boss | `seraph` — Prisma, the Shard Seraph (wind, flyer) | sweeping `beam`, `spread` volleys, `blink`, `shield`, `summon` prisms |
| 7 | `imp` Ember Imp (fire) | `shot` fireball, `blink` |
| 7 | `hound` Lava Hound (fire) | `charge`, `burn` bite |
| 7 | `tortoise` Magma Tortoise (fire) | `lob` lava (`burn` pool), `armor` |
| 7 | `wraith` Ash Wraith (fire, night) | `stealth`, `leech` |
| 7 mini | `hound` giant — Cinderjaw | `charge`, `breath` |
| 7 mini | `forgetitan` — Slag, the Forge Titan | `slam`, `lob` pools, `shield` |
| 7 boss | `drake` — Ignarok, the Magma Drake (fire) | fire `breath`, fireball `spread`, `charge`, meteor rain, `summon` imps |
| 8 | `voidknight` Void Knight (none) | `charge`, `spin`, `shield` |
| 8 | `shade` Shade (none) | `stealth`, `blink`, `leech` |
| 8 | `gazer` Gazer (none, floats) | `beam`, `pull` |
| 8 | `voidspawn` Void Spawn (none, night) | `split`, `explode` |
| 8 mini | `shadowhero` — The Hollow Twin | `charge`, `spread`, `blink` |
| 8 mini | `gazer` giant — Oculon, the Dread Gazer | `beam` sweeps, `summon` gazers, `pull` |
| 8 boss | `voidking` — Malgrath, the Void King | everything, cycles elements, three phases |

Other creature keys: `totem` (ritual objects for `break`: `def.variant` = `root | iceseal | anchor`),
`rifthorror` (the Storm Rift boss: a tear in the air with claws), avatars keep their v2 look.

### Models contract additions (`js/models.js`)
- `mobModel(def)`: `def.model` is one of the species keys above; `def.mini` (giant variant: about 1.9× with
  a crest or extra features so it does not read as a recolour), `def.boss`, plus the old options. Unknown
  keys fall back to a generic biped. Returned `userData`: `anim(t, moving, atk, state)` where `state` is
  optional `{ burrow: 0..1, stealth: 0..1, shield: bool, charge: bool, cast: 0..1 }` — burrow sinks the
  body and shows a dirt mound, stealth fades it (materials must allow opacity), shield shows a bubble;
  plus `h, r, s` as now.
- Every mesh keeps working with real-time shadows (`castShadow` is set by main.js on the root, recursively).
- Weapon and armour tiers go to 10 (`look.wTier`, `look.aTier` 0..9).

## Combat numbers (level 100)
- `MAX_LEVEL = 100`. `xpNeed(l) = round(50 + 22 l + 0.45 l²)`. Monster XP `5 + 2.6 L`; mini ×6; boss ×15.
  The tuned numbers and their reasons are in `docs/BALANCE.md`; rerun the model with `node tools/balance.mjs`.
- SP: 1 per level, +1 more every 5th level; skills have **10 ranks** (visual tier = ceil(rank / 2)),
  passives 10 ranks. Quests, bosses, trials, party quests give SP too.
- Gear: 10 tiers, one per map in story order; a tier needs the map's base level to equip.

## Lighting (`js/sky.js` + mesher)
Goal: clear sunlight and readable shadows — the "ray-traced" look — at 60 fps on a mid-range phone.
- Mesher bakes per vertex: ambient occlusion (the classic 3-neighbour voxel AO), **sky light** (0..1,
  open sky = 1, falls off under roofs/canopy/in caves, with a flood-fill so cave mouths glow inward
  ~12 blocks) and **block light** (0..1 from glowing blocks: lava, lamps, braziers, crystals, glow
  mushrooms, torches; ~10 block reach). Face shading by normal stays.
- World materials are lit: final = albedo × AO × (sky × (ambient + sun × N·L × shadow) + block × warm).
  `world.matSolid` / `world.matWater` remain the two materials; they take scene lights and three.js
  shadow maps. `world.lightAt(x, y, z)` → `{ sky, block }` for lighting characters.
- `js/sky.js` exports `class Sky { constructor(scene, renderer, camera, world, { quality }) ;
  update(dt, { phase, nightF, zone, zoneInfo, focus /* Vector3 */, time }) ; setQuality(q) ; quality ;
  sunDir /* Vector3, read-only */ ; dispose() }`. It owns: gradient sky dome with horizon haze, sun
  and moon discs with glow, stars, drifting clouds, the hemisphere + directional lights, the shadow
  camera that follows `focus`, fog colour, and cheap light shafts/lens glow near sunrise and sunset.
  Underground (low sky light at `focus`) it fades ambient and sun for characters.
- Quality: `0` low — no shadow map (AO + sky light + blob shadows under characters, drawn by sky.js for
  objects registered with `sky.addBlob(object3d, radius)` / `removeBlob`); `1` medium — one 1024 shadow
  map, ~30 block radius, refreshed every 2nd–3rd frame, snapped to texels; `2` high — 2048, ~48 block
  radius, soft PCF. `quality: 'auto'` picks by device and steps down if the frame time stays high.

## Quests
Three kinds, all shown in the quest manager (`UI.open('quests')`):
- **Story** — the main chain, grouped by chapter (one chapter per map). Each chapter: meet the keeper,
  thin the monsters, a map-specific task, defeat a mini boss, perform the ritual and defeat the boss.
- **Side** — given by NPCs (marked `!`), turned in to them (`?`): materials, chests, mini bosses,
  farming, mounts, elements, map mechanics.
- **Party** — only progress while at least two heroes are together. Listed for everyone; claimed in the
  quest manager.
- Bounties stay on the boards (repeatable, change each day) and are listed in the manager too.
- The manager can **track** one side or party quest: it shows under the story quest on the HUD and gets
  a marker on the map.

### Party-only activities
- **Storm Rifts** (every map): two or more heroes at a Rift Stone can open it. Three waves of that
  map's monsters, then a Rift Horror. Everyone nearby gets a reward chest. Repeatable daily for loot.
- **Twin Seal vaults** (maps 1–9): two heroes must stand on the two rune plates at the same time to
  open the vault and its treasure.
- **Element combos**: when two different heroes hit the same monster with two different elements within
  4 seconds it triggers a Combo burst for bonus damage.
- **Revive**: stand by a fallen friend to bring them back.
- **Boss rematches**: any defeated guardian can be summoned again at its arena; in a party it is stronger
  and drops better loot.

### UI contract additions (`js/ui.js`, `index.html`)
- Quest manager tabs: Story (chapters, current step highlighted, rewards), Side, Party, Bounties. `Track`
  button on side/party quests calls `G.track(id)`; `G.tracked()` returns the id. Party quests show
  progress and a `Claim` button → `G.claimParty(id)`. With no party, the Party tab explains how to host
  or join one.
- `G.quest()` now returns `{ steps, step, kc, shards, chapters: [{ zone, name, from, to }], stuck /* 0..2 */ }`; every step
  also has `hint`, `where` and `stuck: [first, more explicit]` from `applyHints` in `js/hints.js` (see `docs/STORY.md`).
  The quest box has `#questDir` (arrow, distance, target name) and `#questHint`.
  `G.party()` → `{ on, size, quests: [{ id, name, text, have, need, state /* 0 active, 2 ready, 3 done */, reward }] }`.
- Shards row has 8 slots. Level display fits `Lv 100`. Skill ranks go to 10.
- Pause menu gets Graphics: Auto / High / Medium / Low → `G.setQuality(q)`, `G.quality()`.
- HUD: `#debuffs` row for slow / burn / poison / rooted, shown beside `#buffs` (main.js fills it).

## Music additions
`zone9` (caves: echoing, dripping, low marimba/kalimba, sparse), `boss0` (King Gloop: bouncy, comic
menace), `boss9` (Gloomfang: deep drums, rumbling low brass), `miniboss` (shared mini-boss theme: tense,
driving, shorter loop), `rift` (Storm Rift party event: urgent, heroic, team feel), stinger `combo`.

## Hero traits (v2.13)
Each hero gets one always-on mechanic of their own (`HEROES[k].trait = { name, desc }`, shown on hero select and the
Skills screen), so the eight heroes play differently, not just look different. Leo is first:

- **Ground Cracks** (`main.js` `faultBlow` / `popFaults`): every third melee swing that lands cracks the ground under the
  monster (a charged power blow always does); at most 4 cracks, 6 s each. Effects marked `fault` make cracks in reach erupt
  (130% damage, short stun). Cracks are local to the caster; other players see them drawn (fx `fault`, `faultPop`).
- Skills: **Quake Smash** `rupture` (a line of rock tearing forward), **Boulder Roll** `roll` (a boulder rolling 12-18 blocks along the ground, hitting each monster once and setting off the cracks it crosses),
  **Tunnel Breaker** (`dash` with `tunnel: true`, then a `fault` nova where he bursts out), **Heart of the Mountain**
  `mountain` (stones rise and golden cracks spread, the mountain bursts up at 1.1 s, crashes down at 2 s).
- Damage was matched against the old kit on 4 monsters (Quake Smash equal, ultimate about equal to Earthshatter; Tunnel
  Breaker deals about half of Whirling Pick, because it also moves Leo and keeps him safe). Test: `tools/leocheck.mjs`.

### The other seven (v2.13)
Code: `main.js` "hero traits" (`TRAIT` tunables, `traitMul` / `traitHit` / `traitHurt` / `traitCast` / `traitTick`,
`traitChip` = the HUD chip beside the buffs). Drawing: `fx.js` SK kinds of the same names. Test: `tools/herocheck.mjs`.

| Hero | Trait | Ultimate (replaces) | Damage vs old, 4 monsters |
|---|---|---|---|
| Kael | **Stone Charge**: +14% per blow taken, +5% per landed swing; Shield Bash / Citadel spend it for up to x2 | **Citadel Eternal** `citadel`: stone ring, party guard + attack, monsters inside hurled out every 0.75 s (Aegis of the Mountain) | ~150% (old was mostly a buff) |
| Rokh | **Hunter's Mark**: 3 hits on one monster within 4 s mark it for 8 s; +25% from him | **Eye of the Sandstorm** `sandstorm`: marks all inside, arrows every 0.4 s (Rain of Arrows) | ~105% |
| Ignis | **Heat**: +7 per hit, cools after 3 s; at 100 Overheated 6 s, +30% damage | **Furnace Overdrive** `overdrive`: blast, then Overheated 8-12 s with flame pulses (Meteor Strike) | ~110% |
| Luna | **Guiding Stars**: every 4th bolt that hits heals 3% to her and allies within 8 | **Eclipse Sanctuary** `sanctuary`: following circle, heals + guard + star strikes each second (Starfall) | ~55% + healing |
| Nerissa | **Tidal Rhythm**: heal -> next attack skill +40% (Flow); attack -> next heal +40% (Ebb) | **Leviathan's Awakening** `leviathan`: a sea spirit surging along the aim, + party heal (Leviathan's Call) | ~85% |
| Zia | **Prism Shards**: every 3rd shard hit leaves a crystal (max 5, 10 s); Prism Ray bounces off them (60%) | **Dimensional Refraction** `refract`: 5 prisms + crystals, beams in 3 pulses (Prismatic Storm) | ~100% |
| Yuki | **Frost Marks**: dagger hits stack 3 marks; a skill on 3 marks Shatters (x2, short freeze) | **Frozen Moment** `frozen`: freeze all near with 3 marks, n strikes, then a shatter (Thousand Cuts) | ~100% |

### Every skill fits the hero (v2.13)
The three non-ultimate skills were redone so no two heroes share a skill shape (before, five heroes had a plain
`volley`, three a plain `buff`, and several had a generic `dash` or `meteor`). Each skill now feeds or spends that hero's
trait. New effect kinds (`runEffect` in `main.js`, drawn by the `fx.js` SK kind of the same name, lines in `rpg.js`
`skillLines`):

| Hero | Skill 1 | Skill 2 | Skill 3 |
|---|---|---|---|
| Leo | Quake Smash `rupture` | **Boulder Roll** `roll` | Tunnel Breaker `dash` + `tunnel` |
| Kael | Shield Bash `dash` + `bash` (spends Stone) | **Mountain Guard** `buff` + `retaliate`: blows taken answer with a quake, Stone x2 | **Shield Throw** `shield`: bounces 3-6 times, +8 Stone a hit |
| Rokh | **Sunpiercer** `volley` `tag: 'hunt'`: one piercing arrow, x2 on a mark (uses it up) | **Fire Trap** `trap`: bursts when a monster comes near, marks all it hits | **Vaulting Shot** `vault`: leaps back, an arrow at each of 2-5 monsters, marked ones first |
| Ignis | **Flame Vent** `vent`: a cone of fire, stored Heat makes it up to x2 and is used up | Cluster Bombs `volley` + `burn` (burning ground, one tick a monster per 0.45 s however many pools overlap) | **Rocket Jump** `rocket`: blast at his feet, flies 8-11 blocks, blast on landing |
| Luna | **Comet Dive** `comet`: dives onto the aim point | **Halo Shield** `halo`: damage shield (25-45% max HP) + small heal + guard for friends near | **Whirlwind** `tornado`: a travelling tornado that drags monsters |
| Nerissa | Healing Tide `heal` + splash | **Riptide** `riptide`: a wave out, then the current drags monsters back | **Bubble Prison** `bubble`: traps one monster (half time on bosses), +20% damage from everyone, bursts |
| Zia | Prism Ray `beam` + `refract` | **Crystal Seeds** `seed`: 3 crystals at the aim point, each zaps the nearest monster | **Prism Step** `warp`: to her furthest crystal (else a blink), leaves a crystal behind |
| Yuki | **Shadow Step** `behind`: behind the most frosted monster in reach (else the aimed one), +2 Frost Marks | Frost Fan `volley` `tag: 'frost'` (adds marks, never Shatters) | **Snow Veil** `veil`: snow cloud, freezes monsters near, faster; her next hit Shatters |

Damage was compared with the skill each replaced on 4 monsters in a line: area skills land at 90-155% (Cluster Bombs
~140%, Ignis is the damage hero); single-target and movement skills are lower on that test by design (Shield Throw ~57%,
Fire Trap ~60%, Bubble Prison ~60%, Shadow Step ~55%; each also feeds a trait). Icons for every new skill are in
`icons.js`. Test: `tools/herocheck.mjs` checks each skill's trait link (Stone from Mountain Guard and Shield Throw, marks
from Fire Trap, Heat spent by Flame Vent, the Halo shield, the bubble, seeds and Prism Step crystals, Snow Veil Shatter).

The new ultimates' targets are shown in gold or the hero's colour, never the red used for monster attacks.

Skill unlocks were moved earlier: skill 1 from Trainer Hale, skill 2 after the first hunt outside the walls (Rowan's
"ready" talk), skill 3 when King Gloop falls, the Ultimate when the Woods guardian falls. Old saves get any newly earned
skill on load (`migrateSave` replays every `unlock` before the hero's step).

## Version 2.14: max SP, flying companions, hero tips, hero combos

**SP for everything** (`data.js` `SP_FULL`, `rpg.js` `topUpSp`): every hero has enough SP to take all four skills to
rank 10 and all five talents to rank 10 (234 SP in total). New heroes start with it; `fixState` tops up old saves so
spent + unspent is never below `SP_FULL`. Skill ranks are still gated by level (`rankLevel`); talents are not.

**Companions** (`main.js` `updatePet`, `petSkyWater`, `updatePeerPets`):
- No floating name tag over the companion; the name is on the Companion page.
- When the hero is flying (not on the ground) or swimming, and not riding, the companion is "free": it holds the hero's
  height instead of hopping along the ground and moves 1.8x faster.
- Aura wings (`wingPair('glimmer', 1, element colour)`) fade in while it is in the air, and fade out on the ground,
  under water and while the hero rides. Companions with wings of their own (`userData.fly`) do not get them.
- Under water it gets a small bubble of its own (`auras.js` `petbreath`, sized from the companion's height).
- The hero's own wings only open in the air (jumping, gliding, flying) and fold away (about 0.15 s) on the ground,
  while riding and under water (`wings.js` `wingAnim`: `open` from the wing state; `WST.wet` is sent to friends as wing
  bit 16 and lasts 0.4 s after leaving the water so the surface does not flicker them). With no state (Bag, hero
  select, Aeris the Wingwright) they always show. Test: `tools/petcheck.mjs`.
- Friends' companions do the same, from their hero's `wst.fly` and the water at their position.
- The Companion page shows the real 3D model (`ui.js` `PP`: its own small renderer, drag to turn, slow spin, runs only
  while that page is open). Without WebGL it falls back to the icon. Test: `tools/petcheck.mjs`.

**Hero tips** (`lessons.js` `HERO_LESSONS`, `main.js` `teachTrait`): the first time a hero's trait happens (Leo's first
crack, Kael at 40 Stone, Rokh's first mark, Ignis at 50 Heat, Luna's first star heal, Nerissa's first Tide, Zia's first
crystal, Yuki's first 3 Frost Marks), Quill says what it is, then points at the skill that uses it. Lessons `H-<hero>`,
group "Hero power", nudge mode, after the Beginner's Road. Test: `tools/leocheck.mjs`.

**Hero combos** (`main.js` `heroCombo`, `PRIME`, `HERO_COMBOS`): some skills prime a monster for a few seconds, and a
skill from a *different* player sets it off. Worked out by the monster's owner inside `damageMob`, then sent to
everyone (`{t:'hc'}`; primes as `{t:'hcp'}`, shown only when friends are near).

| Primer | Status | Set off by | Combo | Effect |
|---|---|---|---|---|
| Nerissa | Soaked 6 s | any fire skill | Steam Burst | x1.5 and a splash (3.5 blocks, 50%) |
| Nerissa | Soaked | Yuki | Deep Freeze | x1.6, frozen 2.5 s |
| Yuki | Frosted 5 s | Leo, Kael | Shatter Quake | x2 |
| Ignis | Burning 5 s | Luna | Wildfire | x1.4, spreads Burning within 5 |
| Rokh | Marked 8 s | Zia | Spotlight | x1.5, chains to other marked monsters within 12 |
| Leo, Kael | Launched 1.6 s | Rokh, Luna | Sky Slam | x1.6 |

The bonus is capped (35% of the monster's max HP, 5% on guardians) and never fires from your own primer. Both players
get a "Hero combo" toast and a party-goal tick. Test: `tools/combocheck.mjs` (two browsers, Nerissa + Ignis).

**Docs:** the look is in `docs/ART_DIRECTION.md`; what is done and still open from the Game Director's Review, ranked, is
in `docs/REVIEW_STATUS.md`.

## Version 2.15: busier fields

Since the world grew (2.11) the fields felt empty: wild monsters appeared 20-36 blocks from the hero but only noticed
heroes within 14, so they wandered where they spawned; the cap of 8 filled with these and stopped new spawns; and after a
give-up no spawn was allowed within 40 blocks for 8 s (most of the spawn ring). Measured with `tools/spawncheck.mjs`
(Valley fields, clearing what reaches the hero): 0 monsters a minute came for a standing hero, 0.7 for a walking one.

Now (`js/mobai.js` `SPAWN`, `main.js` `spawnMobs` and `updateMob`):
- Spawns 16-30 blocks away (`minD`, `maxD`), with up to 4 spots tried so the city walls do not swallow them.
- A wild monster notices a hero within 20 (`seeR`; 6 on a mount, 6 for stealthy ones as before).
- Idle wild monsters prowl towards a hero within 36 (`prowlR`), at most 3 chasing at once, never towards a rider.
- An idle wild monster more than 38 from every hero for 25 s goes away (`idleR`, `idleT`), making room for a new one.
- Exploring (moving, nothing chasing): 65% of spawns go ahead of the hero, 22-34 blocks out.
- Running away still works (`fleeT` 8 s): while chased or for 8 s after a chase or give-up, spawns stay out of the cone
  ahead and 20-36 away, sight is back to 14 and nobody prowls. The give-up grace is now 16 blocks for 5 s.

Result: about 11 a minute come for a standing hero, about 7 for a walking one (the test fails under 4).
`tools/leashcheck.mjs` still passes (it now keeps the hero safe while checking that a wolf ignores a rider).
`main.js` `SPN` counts why spawn tries fail (`AOD.SPN`).

## Version 2.16: combat HUD

During a fight the screen gets calmer and the fight parts stay strong (docs/ART_DIRECTION.md section 8, review item 1).

- **When.** `main.js` `updateFightHud` (every frame) uses the old arena / AR-guide fight test: a monster hunting the hero
  within 16, a monster hit in the last 4 s within 22, or a boss bar on screen (`body.boss-on`). While that holds, and
  for 2.5 real seconds after, `body` has the class `fighting` (real seconds: a slow phone runs game time slower).
  `arFightT` still feeds the coach (`fighting` in the coach context) and the AR guide hides on the same signal.
- **What steps back** (index.html, "combat HUD" block, 0.3 s fade): the quest tracker / route chip (opacity .22, slides
  aside, cannot be tapped by mistake), the minimap and Realm tag (.45), Bag / Skills / Menu (.55, still tappable), the
  tool hotbar and the desktop key line (.35), coins / SP / clock and shards (.4; the potion count stays), the XP bar (.5), the Companion chip (.7),
  chat (.35 when idle) and the chat buttons (.5).
- **What stays fully visible**: health, skills, ATTACK / ROLL / POWER / HEAL / RIDE, quick-slot potions, buffs and
  debuffs, the boss bar, the party list, monster plates and danger rings, the revive card, the air / heat meters and
  Quill. The health bar gets a warm glow and the boss bar is 8% larger with a stronger frame.
- **Quill.** Whatever Quill points at gets the class `c-tgt` (js/coachui.js `mark`); a dimmed part that holds it is shown
  at full strength (the XP lesson points at the XP bar, the Skills lesson at Skills). Lessons are unchanged:
  `combat: true` ones still show in fights, the rest still wait.
- **Notes.** `toast(msg, colour, kind)`: kind `'now'` shows at once even in a fight (answers to a button just pressed,
  revives, combos, level up, arena, rift and ritual notes, air / heat / lava warnings, the Fair); every other note waits
  in a queue during a fight and comes back one by one (0.9 s apart) after it. Repeats merge. The queue keeps 10, dropping
  the oldest small talk first; kind `'keep'` (loot, quest complete, rewards, shards, bag grew) is never dropped. Nothing
  waits while a page, the Menu, the map or a dialogue is open, or outside a fight. `banner(big, small, 'calm')` does the
  same for banners that are not about the fight (zone names, wings, new skill or element, Companion news, the princess);
  boss, wave, phase, stage and ultimate banners show at once. Story scenes keep the queue; going back to the title clears it.
- **Test.** `tools/hudcheck.mjs` (phone; `DESKTOP=1` for a desktop window, `SHOTS=dir` for pictures): the class toggles,
  the tracker fades and comes back, health / skills / buttons / boss bar stay at full opacity, a calm note waits and
  shows after, fight notes show at once, no page errors.

## Version 2.16: hero personality

Heroes now act like characters when nothing is happening (docs/ART_DIRECTION.md 5.2 and 9, docs/REVIEW_STATUS.md item 4).
All of it lives in `js/models.js` (`persona`, `IDLE`, `heroVictory`) and is worked out from the model's own state, so it
plays on every hero on screen: mine, the other players' (no new network messages), the Bag preview and hero select.

- **Long idle.** `animateHumanoid` counts how long a hero has stood still and calm (not moving, attacking, casting,
  rolling, riding, flying; `opts.busy` adds swimming, a fight nearby or just hurt, an emote, a fair seat). After 6-8 s,
  then every 8-15 s (`PERSONA`), a 3 s idle of the hero's own plays; anything above stops it in the same frame.
  Leo turns a crystal he found in his hand, pickaxe on his shoulder, then two happy taps. Kael plants his shield and
  rolls his shoulders. Rokh crouches with a hand over his eyes and scans the horizon. Ignis juggles two bombs, bouncing
  on his toes. Luna floats up and twirls with open arms. Nerissa sways with flowing arms in a ribbon of water drops.
  Zia lifts her hand and watches three crystals orbit it. Yuki crouches, spins a dagger, flips it up and catches it.
- **Victory pose.** When a guardian, mini boss, titan, rift horror, trial avatar or Battle Arena stage boss falls
  within 40 blocks (`creditKill`, `arenaCredit`), my hero plays a 2 s pose: Leo hops with the pickaxe raised, Kael
  slams his shield down and lifts his sword, Rokh holds the bow up with a fist on his hip, Ignis jumps with both fists
  up, Luna spins in the air and raises her arms, Nerissa lifts an arch of water between her hands, Zia flings her arms
  wide in a burst of crystals, Yuki slashes twice with spinning daggers and ends with them crossed. It runs as a hidden
  emote (`fair.js` `victory()`, emote id `victory`, not on the wheel), so the other players see it through the emote's
  network field; older clients ignore it. Moving cancels it; not while riding, swimming, seated or knocked down.
- **Low health.** Below a quarter of my health (`opts.low`): a slight hunch and fast, heavy breathing; no long idle.
- Props (Leo's crystal, Ignis's spare bomb, Nerissa's water, Zia's crystals) are built once per model from the cached
  boxes and only shown and hidden; nothing is allocated per frame.
- Test: `tools/posecheck.mjs` (in-game state checks for each hero, plus front-view pictures of the idles and victory
  poses; `SHOW_ONLY=1` for just the pictures).

## Version 2.17: frame rate cap and FPS readout

- Menu > Settings > Frame rate cycles 30 / 60 (default) / Max (no cap), saved as `aod_fpscap`. `frame()` in js/main.js skips a rAF callback that arrives sooner than 900/cap ms; at a 30 cap the per-frame dt limit rises from 0.033 to 0.042 so motion stays correct.
- Show FPS (`aod_fps`) adds a small `#fpsTag` at the top right (green, amber below ~45, red below ~25), updated twice a second.
- tools/fpscheck.mjs fakes a 120 Hz screen and counts draws per cap.

- HUD safe-area margins: `--sl`/`--sr` are now the notch inset minus 46px (never below 0), so the HUD reaches nearly to the edge. Full-screen panels (.screen, #menu, #mapview, #panel, #newsPop, controls editor) keep the full margins through `--slf`/`--srf`.

## Living blocks: the block look (`js/world/mesher.js`)
The blocks read as hand-built toy bricks, not flat tiles. All of it is shader work on the existing geometry: triangles and draw calls are unchanged.
- **Mesher data.** Every solid and water vertex also carries `edg` (Uint8 x4, normalized): x,y = position inside the face (0..1 along the
  face's two tangent axes), z = flags (bit 0..3: which of the four face edges is *exposed*; bit 4: wall foot touches ground in front),
  w = a stable per-block shade (block hash + a slow value-noise field, so big flat areas get soft hand-painted patches). Nothing here
  depends on the camera or on quality, so chunks mesh once. Ground-fill blocks (`GROUND` in mesher.js: grass, dirt, sand, snow, path,
  soil, gravel, mud, ...) flag an edge only where the surface really ends; every other block (stone, bricks, planks, logs, leaves, ore)
  is bevelled per cube, except in concave corners (AO covers those). Water flags the edges where the next cell is not water (shore).
  `world.js` / baking are untouched (the bake in `js/world/baked.js` is zones and roads only).
- **Shader** (`makeWorldMaterials`, `FS_SOLID_COLOR`): per-block shade -0.11..+0.11 with a tiny warm/cool shift; top faces get a bright
  rim on every exposed edge (+45%), wall faces a lit top edge, darker side edges and a dark foot where they meet the ground; q1+ also
  bends the normal toward each exposed edge (width 0.22 block) so sun, hemisphere ambient and torch light round the corner like a
  bevel. Glowing blocks, torch light, AO, smooth light and per-dimension tinting are unchanged (colour is applied before lighting).
- **Water** (q1+): three moving sine layers for the surface normal, a soft sun sheen plus tiny glitter (`pow 90` + `pow 700`), and shore foam:
  a ragged white band along the land edge that breathes with `uTime`, plus a thin outer ring. Quality 0 keeps today's water exactly.
- **Quality levels.** The shader variant comes from the renderer (`gfxOf`): shadow map off = 0, hard map = 1, soft PCF = 2 (the same
  state `Sky.setQuality` sets); `onBeforeRender` flips `userData.gfx` and the material recompiles with `#define AOD_GFX n`, so a level
  that does not use a feature pays nothing for it. q0: colour variation, rims, foot shading (a few ALU ops, no normal bend, no foam, old
  water). q1 and q2: normal bend, new water. (q2 differs from q1 only through the sky's soft shadows.)
- **Test.** `tools/blockcheck.mjs [scenes] [--desktop]` (`QUALITY=0,1,2`, `OUT=prefix`): screenshots of fields, woods, shore, pond, cave, city
  and the dimension camps at each level, triangles / draw calls / frame time, and a page-error check.


## Living blocks: atmosphere and post (`js/sky.js`, `js/post.js`)

One cheap final pass gives every dimension its colour, a soft bloom lights up glowing things, and a sun-shaft pass
paints the low sun. Everything is opt-in per frame; with no feature on the game renders straight to the canvas exactly as
before (no render target is allocated).

- **Entry points.** `skyFx.render(scene, camera)` replaces `renderer.render(scene, camera)` in the frame loop (title, cut-scene
  flyover and play; the Room scenes, Battle Arena, Fun Fair photo, Companion page and Bag preview keep their own renderers).
  `Sky.update` computes the look every frame (`_updateLook`) and writes it into `post.U`; `Post.render` does the passes.
  `skyFx.update(..., { wet })` takes `fogBase` from main.js (under water / in lava) so shafts stop and the grade cools.
- **Where the colour lives.** The scene is drawn into a half-float target holding *display-referred* colour, the same numbers the
  canvas would get (the target is flagged like an XR target so three keeps colour management per material; the hand-written
  glow shaders that skip it are untouched). The final pass decodes to linear, adds bloom, shafts and haze, applies exposure and a
  gentle shoulder/ACES blend, re-encodes, then lift/gain/gamma/saturation/contrast, a light vignette and a 1/255 dither.
  `renderer.toneMapping` stays off on purpose (the custom world shaders do not include the tone-map chunk).
- **Grade per dimension** (`GRADE` in sky.js, index = zone id, tints at most ~12%): Valley warm gold, Woods teal-green, Sand
  ochre, Water sea-blue, Mountains cool grey-blue (less saturated), Caves warm lantern (dark, strong vignette), Frost cold
  white-blue, Crystal violet, Lava red-orange, Shadow desaturated violet. Values ease with `1 - exp(-1.6 dt)` so crossing a
  border or the day never pops. Dusk warms the gain and adds saturation; night cools it, lifts blue shadows and raises
  exposure about 16% so it stays readable; under water it pushes blue.
- **Bloom** (quality 2): bright-pass (soft knee, threshold 0.82 linear) at 1/2 size, dual-filter down to 1/16 and additive up,
  half-float targets (8-bit if the device cannot render to float). Strength per dimension (`b`), stronger at night and in
  Caves/Lava/Crystal. Quality 1 has no blur: a "hot highlights" term in the grade pass (`uFake`) makes bright things a bit hotter.
- **Sun shafts and golden haze.** Quality 2: radial march (18 taps, half-resolution) toward the sun's screen position that counts
  open sky (depth buffer = 1) so trees and walls cut real rays; strongest at low sun, faint at noon, zero at night, when the sun
  is behind the camera, under roofs (`focusSky`), in the void/Shadow dimension and under water. Quality 1 only gets the haze:
  a soft warm glow around the sun position inside the grade shader (no taps).
- **Quality ladder.** `postLevel` 3 = bloom + shafts + grade, 2 = shafts + grade, 1 = grade (+ haze), 0 = none; quality 2 starts
  at 3, quality 1 at 1, quality 0 at 0. Auto keeps its 3-second average-frame-time check (> 22 ms) and now steps: bloom, then
  shafts, then the grade pass, and only then the shadow quality (2 to 1 to 0). It never steps back up in a session. Explicit
  0/1/2 in Settings always gets its full feature set.
- **Lifecycle.** Targets are created lazily on the first frame with a feature on, rebuilt when the drawing-buffer size changes
  (window resize, orientation change, pixel ratio) without any resize hook, freed when the last feature goes off and on `dispose()`.
  `post.targetCount` and `post.stats` ({ calls, tris } of the scene pass) exist for tools.
- **Test.** `tools/postcheck.mjs` takes phone screenshots of every dimension and four times of day at all three qualities
  (`/tmp/.../post-<scene>-q<n>.png`), prints frame time with and without post and draw calls, and asserts no page errors,
  no targets at quality 0, resize and free-on-0.

## Living blocks: living things (`js/life.js`)

Purely visual layers around the hero: grass tufts and flowers, drifting motes, butterflies. They never touch gameplay, saves or
the network: no collision, `raycast` is a no-op on all three meshes (mining and attacks use the voxel raycast anyway), nothing is
written to the world. `main.js` creates one `Life` next to `Fx` (`updateLife(dt, on)` runs after `updateSky`; `AOD.life` for tests)
and hides it while a menu, bag or map covers the screen, on the title/cutscene screens and while the camera is under water or lava.

- **Grass and flowers** (1 draw call, 4 triangles each, up to 8000): crossed quads in one `InstancedBufferGeometry`; the vertex shader
  does the wind sway from `uTime`, shrinks the ring toward its edge (no pop-in), keeps tufts low right around the hero's feet and in a
  fight (`uCalm`, from `fightNear`: red telegraph rings and monsters stay readable) and bends them away from the hero's legs. No CPU
  work per instance per frame. Colour comes from the block below (`KIND` table) with per-instance variation; flower petals are tinted
  from the instance colour. Where they grow is derived from the loaded chunk data: the first non-air block from the sky must be
  grass (Valley, Woods, Water and Mountain meadows), moss grass, dry grass (Sand zone dunes, sparse dry tufts on dune sand), snow grass
  (short pale tufts) or void grass; leaves above are fine (darker), any other roof is not; never on roads/paths (`col.road`), the city
  (`col.city`), water/lava columns, rock, ice, ash, basalt. Positions come from `hash2` of the world column, so they are identical for
  everyone and never change between frames. Chunks are planted lazily (budget 2.5 ms a frame, nearest first) into a per-chunk cache and
  the ring is copied into the instance buffers when the hero crosses a 4-block cell. Every frame 44 instances are re-checked against the
  world (`_validate`); a tuft whose block was dug or built over rebuilds its chunk.
- **Motes** (1 `Points`, 48 / 130 / 240): positions are computed in the vertex shader from a per-point seed, the time and the hero
  position (they wrap around the hero in a 30 block box; no per-frame CPU). Each dimension has two looks in `LOOK`: Valley golden pollen
  + night fireflies, Woods falling leaves + fireflies, Sand wind dust + heat shimmer, Water bubbles + glints, Mountains wind seeds,
  Frost light snow + ice glints, Crystal sparkles, Lava embers + ash, Shadow dark wisps + violet motes, Caves dust + lantern glints. A
  dimension change fades out, swaps and fades in. Blending is premultiplied so one material does both additive glows and dark wisps.
  They stack on top of the older `Fx.ambient` weather; if that ever feels busy, lower one of them.
- **Butterflies** (1 instanced mesh, 8 at quality 2, 4 at 1, none at 0): Valley and Woods by day only, within 26 blocks of the hero,
  skimming 1 to 3 blocks over the ground. The wing flap is in the vertex shader; the CPU only steers 8 headings a frame.
- **Quality** (`skyFx.quality`, so Auto follows): 0 = grass ring 13 blocks, 34 % density, 60 % flowers, 48 motes, no butterflies;
  1 = ring 26, 72 %, 130 motes, 4 butterflies; 2 = ring 38, full, 240 motes, 8 butterflies.
- **Budget**: at most 3 draw calls and about 28 000 triangles (quality 2, thick meadow), 8 000 at quality 1, 1 200 at quality 0.
- **Lifecycle**: `life.hide()` keeps the small cache; `life.clear()` forgets it; `life.dispose()` frees 3 geometries, 3 materials, 2
  textures and removes the group. It survives a resize (sizes are read from the renderer each frame). Test: `tools/lifecheck.mjs`.

## Version 2.18: a living world + HUD

- Living blocks merged: the block look (js/world/mesher.js), atmosphere and post (js/post.js, js/sky.js), living things (js/life.js). See their sections above.
- Travel button (#bTravel) beside Chat: home plus woken waystones; refused in a fight, the arena, the castle and fair games.
- #emoteBtn lives in #commBtns; the Synergy button (#tSyn) shows only in a fight, in a Synergy form, in training, or until the player has learned it (`pet.synT`).
- `--cn` adds up to 8px to `--st` on phones with rounded corners (notch inset over 20px). tools/uicheck.mjs covers the row, Travel and the margin.

## Version 2.19: Sharpness and the speed test

- **Sharpness** (`aod_res`, Auto/Full; js/main.js `tuneRes`): the render pixel ratio is `PR * resScale`, `resScale` 0.67..1. 45 slow frames (over 1.25x the frame budget of the cap) step it down 0.12; about 10 s of calm frames step it up 0.08, and the wait doubles (up to 60 s) if it had to step down again within 15 s. Frames exactly 33 ms apart are taken as iOS Low Power Mode and ignored. Shown in the FPS tag as ` · 79%`. UI is DOM, so it stays crisp.
- **Speed test** (Settings): five 3.5 s steps (as is, no grass, no glow/shafts, no shadows, 70% size) with the frame cap lifted, results in a menu. Everything is restored in a `finally`.
- tools/speedcheck.mjs covers both. Next: tune from the owner's phone numbers (candidates: grass overlap, water shader on Medium, half-resolution bloom/shafts, shadow refresh every other frame on High).
