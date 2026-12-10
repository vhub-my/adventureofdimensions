# Adventure of Dimensions — design & module contracts (v2)

Browser voxel action-RPG, three.js, **no build step**, ES modules, must run well on phones in
landscape. Solo or co-op up to 4. Everything is procedural (no image/audio asset files).

## Module ownership
| file | owner | contents |
|---|---|---|
| `js/world.js` | world builder | terrain, zones, structures, chunk meshing |
| `js/models.js` | artist | hero / NPC / monster / mount / crop models and animation |
| `js/music.js` | composer | procedural soundtrack + stingers (WebAudio) |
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
  Driftwood Isle, Eagle's Perch, Glacier Watch, Echo Terrace, Ashfall Ridge.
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
  `userData.parts` keeps `legL, legR, armL, armR, head, torso, weapon, wingL, wingR, halo`.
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
  `tipCard` (owned by UI.tip), `panel` (root element for UI panels, direct child of body).
- `#bigmap` canvas is 640x640 (the world is 1280 blocks; main draws at 2 blocks per pixel).
