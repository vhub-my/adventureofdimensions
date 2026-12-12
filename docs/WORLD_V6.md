# World v6: a 1600 x 1600 continent, unique towns, a 4x Valley City and a castle fun fair

Status: **phase 0 (the `js/world.js` split), phase 1 (the 2000 x 2000 continent) and phase 2 (navigation and the
leash) are built**: see section 15 for what phase 1 changed, section 16 for phase 2, and section 14 for the module
map. Phases 3 to 5 are still plan. Preview:
`tools/mockups/world-v6.html` (serve the repository, e.g. `php -S`, and open it). It has two views: the plan
prototype `buildLayoutV6()` (1600 x 1600, the numbers marked *(preview)* below), and a **"Show the BUILT continent"**
button that imports `js/world.js` and draws the real phase 1 map (zones, roads, sites, towns, landmarks, the city's
growth ring), so it always matches the game.

Screenshots of today's world for comparison, and of the preview, are in
`/tmp/claude-0/s/843726532231/scratchpad/worldv6/` (`now_*.png` = the live game today, `v6_*.png` = the preview).

---

## 0. What the owner asked, and where each answer is

| Request | Section |
|---|---|
| Continent less square, 1600 x 1600, redesigned map | 1 |
| Forest hard to navigate (low trees block the view, too dense, no sense of direction) | 2.1 |
| Caves too narrow in places | 2.2 |
| Mobs keep chasing after you run far away | 9 |
| Towns all look the same; each town its own music, different from outside | 5 |
| Water dimension fully under deep water except the town; Bubble Brew needed | 3 |
| Lava dimension 95% lava; eruption debris with ground marks | 4 |
| Teleport scroll goes anywhere like a waystone, unlocking with the story | 8 |
| Valley City at least 4x larger, castle keep the same size | 6 |
| No player homes, everyone spawns near the fountain | 6.3 |
| More walking NPCs, dogs, cats, chickens in the city | 6.4, 6.5 |
| More things to do in the castle: mini games, party interactions, fun fair with a Ferris wheel | 7 |

---

## 1. The new continent

### 1.1 Why today's map looks square

`js/world.js` today: `WORLD = 1280`, one Voronoi seed per zone (`ZONES[i].c`, `natural()` at ~line 677) with one
gentle warp (38 blocks at scale 170). The land runs to within 40 blocks of every edge (`e < 40` ramp), so the coast
is the map's own square border, and each zone is one big convex cell. Water covers 60% of the Water zone and lava 25%
of the Lava zone today (measured with `calcColumn` over the whole map).

### 1.2 The new shape (preview: `LAND`, `BAYS`, `ISLES`, `landField()`)

- **World 1600 x 1600** (`WORLD = 1600`, 100 x 100 chunks). Same `WH = 80`, `SEA = 20`, `LAVA_LVL = 23`.
- **Coastline** = smooth union of 11 land ellipses, minus 11 bays, plus 6 islands, warped by 60 blocks at scale
  240 and roughened by two noise octaves (0.16 at scale 110, 0.045 at scale 36). Ocean is forced within 70 blocks of
  the map edge, so the square border never shows. Result: a ragged coast with Gull Bay and a fjord in the north-west,
  two fjords in the north, a cove in the east, the Sunken Sea opening south, and islands (the Shadow isle, two Pearl
  islets, a north skerry).
- **Size** *(preview)*: 1.45 km² of dry land plus the 0.33 km² Sunken Sea = 1.78 km² playable, against 1.64 km²
  today (1.32 dry + 0.32 wet). The extra map area goes to ocean margin, a bigger city and wider spacing. This is the
  first owner decision (section 12): the plan grows **playable** area only ~9%, on purpose (walking times on phones,
  section 1.5); scaling `LAND` radii by 1.1 gives about +25% if the owner wants more.

### 1.3 Zone placement and natural borders (preview: `SEEDS`, `RIVERS`, `RIDGES`, `zoneAt()`)

- Each zone has **2 to 5 weighted seeds** (a power diagram: distance minus weight), so zones are long, bent,
  non-convex shapes, not one cell each.
- **Two-scale domain warp** (95 blocks at scale 300, 26 at scale 75) makes every border wavy.
- **Rivers and ridges are borders**: a seed on the far side of the Fernbrook, the Frostmelt or a mountain spine gets
  +110 distance, so the zone edge snaps to the river or ridge. In the preview the Valley/Woods border *is* the
  Fernbrook and the Mountains/Frost border *is* the Frostmelt.
- **The caves massif** is an ellipse (`CAVE`, 150 x 105 at x 470, z 420), always land, zone 9 on top, caverns below.
- Engine port: `zoneAt()` is too slow to run per column (38 seeds x border tests). Bake it at world start into a
  `Uint8Array(400 * 400)` zone grid (4-block cells, ~0.5 s on desktop, budget 1.5 s on an iPhone, or ship it baked,
  see WP-A2), plus per-cell top-3 blend weights from a 24-block box filter of the one-hot zone masks. `calcColumn`
  then does a bilinear lookup and blends `zoneH()` with those weights, as `natural()` does today with `BW = 64`.

### 1.4 Layout: story order flows outward from the city

| # | Zone (id) | Lv | Where | Town | Walk from the Fountain *(preview)* |
|---|---|---|---|---|---|
| 1 | Valley (0) | 1 | centre | Valley City (800, 760) | - |
| 2 | Woods (1) | 8 | east, across the Fernbrook | Fernhollow (1150, 760) | 412 m, 66 s on foot |
| 3 | Sand (2) | 18 | west, Dry Wash canyon | Dune Rest (450, 805) | 358 m, 58 s |
| 4 | Water (3) | 28 | south, the Sunken Sea | Port Coral (805, 1100), on the causeway | 302 m, 49 s |
| 5 | Mountains (4) | 38 | north, two spines | Highpass Lodge (790, 475) | 305 m, 49 s |
| 6 | Caves (9) | 48 | under the north-west massif | Lantern Rest (470, 420) underground | via the north mouth |
| 7 | Frost (5) | 58 | far north | Snowdrift Haven (760, 215) | 579 m, 93 s |
| 8 | Crystal (6) | 68 | north-east | Prism Hollow (1215, 450) | 739 m, 119 s |
| 9 | Lava (7) | 78 | south-west peninsula | Cinder Outpost (455, 1165) | 765 m, 123 s |
| 10 | Shadow (8) | 90 | south-east island | Rift Landing (1300, 1280) | Rift Gate only |

The first four towns are each about one minute's walk from the Fountain in the four compass directions (kids learn
"Woods = east gate"); later zones are reached through earlier towns. All altars, outposts, temples, dens and the two
cave mouths are listed in `SITES` in the preview with coordinates.

### 1.5 Roads (preview: `EDGES`, `astar()`)

- 42 roads, **8.9 km** *(preview)*, found by **A\*** over the 4-block grid: cost = distance x (1 + 0.9 x slope, +6
  above a 3-block step, +7 to bridge water, +0.8 to causeway lava, + height above 48); the city interior, the Sunken
  Sea and the massif are no-go. Then Douglas-Peucker (3 blocks) and Chaikin smoothing. Roads follow valleys and
  cross rivers where they are narrow, instead of today's hand-placed axis exits.
- **Run it offline, not on the phone**: `tools/worldbake.mjs` (new) runs the A\*, keeps the simplified control points
  (`r.ctrl`), and writes them to `js/world/roads.js`. At runtime the existing `polyPath()` + profiling code in
  `initLayout()` builds the samples exactly as today. Load time does not change.
- Fixed pieces: the **causeway** from the south gate to Port Coral (stone bridge + pier, 150 m) and the four city
  gates.

### 1.6 Landmarks, sight lines, signposts

Kids get lost when everything looks alike and nothing is visible far away. Each zone gets a tall landmark
(`LANDMARKS`), visible from anywhere in its zone and from the neighbours:

| Zone | Landmark | Top y |
|---|---|---|
| Valley | Castle Keep (unchanged, already the tallest thing) | 78 |
| Woods | The Elder Tree, a giant tree with a gold canopy at Fernhollow | 66 |
| Sand | Sun Pyramid (exists) and the Sandglass Needle by the Colosseum | 46 / 52 |
| Water | Coral Lighthouse on Port Coral's atoll, a turning beam at night | 58 |
| Mountains | Summit Crown (exists) | 66 |
| Caves | Lantern Spire, a lit chimney rising out of the massif over Lantern Rest | 62 |
| Frost | Frostfang Spire, an ice needle at the Frozen Lake | 70 |
| Crystal | The Prism, a giant glowing crystal at Prism Spire | 74 |
| Lava | Mount Cinder, the volcano, with a smoke column | 76 |
| Shadow | Void Throne tower | 64 |

- **Phones only load 4 chunks around the hero** (`world.viewDist = isTouch ? 4 : 6`, 64 blocks), so voxels alone are
  never "visible from afar". New `js/landmarks.js`: one low-poly impostor per landmark (under 300 triangles each, one
  merged geometry, vertex colours, fog factor 0.25 so it shows through the distance fog), hidden when its chunks are
  meshed. Cost: 1 draw call. `js/horizon.js` keeps the far terrain (its step stays 8 on phones: 201 x 201 vertices).
- **Signposts** at every road junction (voxel post + a text sprite "Port Coral 320 m", drawn within 24 blocks), and
  **wayposts** every 64 blocks along roads: a post topped with a lantern in the colour of the zone the road leads to.
- The minimap and world map draw the landmark icons, so "walk towards the big crystal" matches what the map shows.

---

## 2. Navigation fixes per dimension

### 2.1 Forest (Woods)

Measured today (`feature()`, zone 1): a tree on 2.2% of columns (one every ~45 m², ~7 blocks apart), canopies
starting 3 to 5 blocks up (`blobTree` leaves from `th - 2`), single leaf blocks and webs on the ground, plus
`giant` / `shroom` mega features. The third-person camera sits 1.75 up and 4.6 behind and pulls in on any solid
block (`updateCamera()`, main.js ~line 761), so under a canopy it snaps into the hero's back (see
`now_forest2.png`).

Changes (`js/world/flora.js`, new, called from `feature()`):
1. **Tall trees with high canopies**: Woods trees get a bare trunk of at least 7 blocks before the first leaves
   (`tallOak` trunk 8 to 11, canopy radius 3 to 4, two layers; `redwood` 2 x 2 trunk 16 to 24, canopy from 12 up).
   Camera height is at most ~4.5 above the feet at normal pitch, so it stays under the leaves.
2. **Wider spacing**: replace the per-column random test with a jittered 9 x 9 grid (one candidate per cell, 55%
   kept): average spacing ~11 blocks, never closer than 5. Tree count falls by about 60%.
3. **Clearings**: noise clearings (radius 14 to 24) every ~120 blocks, each with a stump circle, flowers and often a
   shrine or chest. No trunks within 3 blocks of any road or trail.
4. **Trails**: 2-block dirt trails (not roads, no headroom rule) link clearings to the nearest road, drawn from the
   same baked network (WP-A2).
5. **Undergrowth that does not block**: drop the single solid leaf blocks; use ferns / flowers (non-solid).
   Webs only inside the Heart Grove ring.
6. **Landmark**: the Elder Tree at Fernhollow (impostor, 1.6).
7. **Camera**: in `updateCamera()` the pull-in ray ignores `LEAFY` blocks (export it from world.js) above the
   hero's head height. Leaves never yank the camera in again.

Test: a node script `tools/navcheck.mjs` (new) samples 2,000 random Woods columns and asserts: no leaf block
between y + 1 and y + 6 above the ground, at most one trunk per 9 x 9 cell, every clearing reachable from a road. A
playwright shot at the same spots as `now_forest1.png` / `now_forest2.png` for the owner.

### 2.2 Caves

Measured today (`buildCaveGrid()`): along the lit path (`CK_PATH`) the open width is 7 to 9 blocks for most cells
but **only 1 to 5 blocks for 72 path cells** (mouths and bends), and the ceiling is only **5 to 8 blocks over 743
of 1,850 path cells**. Pillars, stalagmites and crystal clusters (the decor branch in `genChunk`) narrow it further.

Changes:
- **Minimum bore**: tunnel radius from `4.7 + 0.4 wob` to **5.5 + 0.4 wob** (width 11 or more); the preview's
  `CTUN` gives each tunnel a width (9 to 13). Rooms 20 to 30% bigger (`CROOM` in the preview).
- **Minimum headroom**: ceiling at least floor + 7 on `CK_PATH | CK_SIDE` cells (today's `Math.max(3, ...)` becomes
  `max(7, ...)` there); the camera needs ~5.
- **Clear path**: no decor on path cells or within 3 blocks of them (only the lantern posts already on `CK_SIDE`).
- **Lit path**: lantern posts every 10 blocks along the path (today 4% chance per side cell) and a line of glow moss
  in the floor ("follow the blue moss to Lantern Rest"); a coloured lantern marks each fork (gold = camp, red = lair).
- **Mouths**: the mouth trench at least 9 wide with steps; a signpost at each mouth.
- The princess's cell crack stays deliberately narrow (it is a secret).

Test: extend `tools/questcheck.mjs` walk test with the width / headroom histogram above (it already loads the real
world): fail if any `CK_PATH` cell has open width < 9 or headroom < 7.

### 2.3 The other dimensions

- **Sand**: quicksand never within 6 blocks of a road; the Dry Wash canyon gets ramps every 120 blocks.
- **Mountains**: road slopes stay at `ROAD_SLOPE = 0.25`; railings on every cliff-edge road (the `RAIL` blocks
  exist); wind vents marked with flags.
- **Frost**: ice only off-road; a snow-lantern waypost every 48 blocks because snow blindness makes the land look
  the same.
- **Crystal**: the chasm (Glimmer) has bridges every 150 blocks; warp prisms show where they lead.
- **Shadow**: low gravity stays; paths lit with purple crystals.
- **Everywhere**: the minimap arrow, signposts and the quest arrow (exists) point the same way.

---

## 3. The Water dimension, fully submerged

### 3.1 How it works today (main.js)

- Air: `AIR_MAX = 15` s (30 with the Pearl accessory); drains while the head is in water (`updateSurvival()`), refills
  at 6/s at the surface, 8/s in a bubble vent (`world.inVent`). At 0 air: 12% max HP per second.
- Bubble Brew = `potion_breath` (data.js: 45 coins, 120 s, sold at Port Coral, given x3 by the Abyss quest). Diving
  Goggles (`gear('breath')`) breathe forever. While breathing, swimming is 1.45x faster.
- Swimming speed: 0.62x walk (6.2 b/s), so one breath carries a hero **~57 blocks**.
- Monsters: `m.swim` (Abyss mobs) use `swimMove`; the Water zone's normal mobs (Reef Crab, Stinger Jelly, Drowned
  Sailor, Tide Serpent) are land / float mobs.
- The Sunken Abyss (`SP_AB`, world.js ~line 1216) is a sealed underwater hall: the model for the whole new zone.

### 3.2 The Sunken Sea (preview: zone 3, `zoneTerrain` case 3, `AIR`, `TRAILS`)

- The whole zone is sea floor at y 4 to 15 under water to y 20: **100% of the zone outside Port Coral and the
  causeway is 4+ blocks deep** *(preview)*. Reefs, kelp forests, wrecks, ruins and a trench (the Abyss entrance)
  make the floor worth exploring.
- **Port Coral** is the only dry place: an atoll town (radius 36) at the end of the causeway, with the lighthouse.
- **Air domes and bells**: glass domes with air inside (static voxels: water does not flow, so a dome of `GLASS`
  with an `AIR` inside simply works). Big domes (radius 22) hold the guardian arena (Shipwreck Cove), the outpost
  (Driftwood Bell) and the temple; small bells (radius 7) stand along **bubble trails** (glowing buoy chains on the
  surface and blue lantern posts on the floor) from Port Coral to every site. Spacing is **at most 110 m**
  *(preview, `airGapMax`)*: about two breaths, so a Bubble Brew is needed, but a hero who runs out is never far from
  air.
- **Every waystone in the zone stands inside a dome**, so travel never drops you into water without air.
- **Bubble vents** (exist) every ~40 m along trails as a top-up, never a full replacement for the brew.

### 3.3 Brew and safety rules (main.js `updateSurvival`, data.js items)

- Captain Marlo gives **3 free Bubble Brews** on arrival (story step), and the Port Coral fountain "Bubble Tap" gives
  **1 free brew per real day**.
- Price drops from 45 to **30**; the shop in Port Coral and the dome kiosks (Driftwood Bell) sell it.
- Brew time stays 120 s (stacks to 240 s). The HUD air meter (exists, `#airMeter`) gains a brew timer ring and a
  **"nearest air" arrow** when air or brew time is below 40%.
- Warnings at 50% and 25% (exist for air, add for brew time: "Brew ends in 20 s: the bell to the east is 40 m").
- **Bubble rescue (no death spiral)**: when HP falls under 30% from drowning, a rescue bubble carries the hero to the
  nearest dome or bell (flash, 3 s of `safeT`). It costs no coins and happens at most once a minute; after that the
  normal 12%/s rule applies. Kids learn the rule without losing progress.
- Movement: with breathing active the hero may **walk on the sea floor** (gravity 0.6x, jump 1.5x) and JUMP / DOWN
  swim up and down; without it, today's swim.
- Monsters: the four Water mobs get underwater variants (`swim: true` for Tide Serpent and Stinger Jelly; Reef Crab
  and Drowned Sailor walk the floor with `floorWalk: true`, a small change to `groundMove`). Captain Brine fights in
  his dome (in air). Mobs never enter domes (domes count as safe places: `inSafe`).
- Quests and hints: `js/hints.js` builds text from real positions, so "south-east of Port Coral" stays right; add the
  word "underwater" and "follow the bubble trail" to hints for zone 3 sites. `tools/questcheck.mjs` walk test treats
  water as walkable when the hero has breath (it already floods through water up to depth rules; add a breath budget
  check: every zone 3 target must be reachable with gaps between air <= 130 m).

### 3.4 Performance of big water volumes

- Meshing: water draws only its top surface and faces against air (`MB_WATER`), so a deep sea costs no more than a
  shallow one. The sea floor is ordinary solid mesh.
- Underwater the view is fogged (`underView()`); drop the chunk radius to 3 on phones while the head is under water
  (fewer chunks queued, faster turning), back to 4 on surfacing.
- Cap swimmers near the hero at 6 (today 8 / 12 for land mobs).
- Light: water lets sky light through at a cost per block (`LCOST`); check the floor at y 4 is not pitch black. If
  it is, add a "deep glow" ambient term for zone 3 (one uniform in `makeWorldMaterials`).

---

## 4. The Lava dimension, 95% lava

### 4.1 Shape (preview: `zoneTerrain` case 7, `VOLCANO`, causeways in the road pass)

- The zone floor sits at y 17 to 21 under a lava level of 23. Walkable ground is: basalt **causeways** (the roads,
  3 to 5 blocks wide at y 25 with an obsidian kerb), **islands** for every site (town, outpost, altar, dens, shrines),
  rare natural basalt islets (noise > 0.9), the rim where the lava meets the ocean (obsidian cliffs, 1 to 2 blocks),
  and Mount Cinder with **lava streams down its flanks** and a crater lake.
- Coverage *(preview, 4-block grid)*: **93.5% lava in the open field** (outside towns, site pads and causeways),
  **87% over all of the zone's land**. The remaining knobs to reach 95% overall: causeways 3 wide instead of the
  grid's 4, the rim 1 block, more flank streams. Owner decision: count towns and causeways as "the 5%" (recommended).
- Lava rules (main.js ~line 1361 today: 6 + 6% max HP every 0.5 s, ~12% per second): add **lava bounce**: stepping
  into lava without heat protection throws the hero back to the last safe standing spot after 0.6 s with one hit of
  15% max HP and a burn tick. Ember Ward Tonic (`potion_heat`) / Magmaward Helm: wade freely at 1.3x (as today).
  Monsters already avoid lava (`lavaOk`).

### 4.2 Eruption debris (new, `js/hazards/eruption.js`)

Modelled on the lava geysers (main.js ~line 3660), which already use the **wall clock** so every player sees the same
rhythm without network traffic.

- The zone is split into 24 x 24 cells. Every 4 s (`tick = floor(Date.now() / 4000)`), each cell within 40 blocks
  of the hero rolls `hash2(cellX, cellZ, tick) < 0.06`. A hit picks a spot in the cell from the same hash.
- **Warning**: a red ring on the ground that fills over **2.5 s**, a rising whistle, a shadow that grows; then the
  rock lands: radius 2.5, damage **8% max HP** + a 2 s burn, knock-back 6, a cooling magma decal for 6 s (an effect,
  not a world edit).
- **Surges**: every 180 s the volcano rumbles (camera shake 0.2, sky tint, toast "Mount Cinder is waking!") 5 s
  before a 20 s surge with chance 0.18 per cell.
- **Never unfair**: no strikes inside towns + 12 blocks, outposts, domes, waystone pads, boss arenas during a ritual
  or fight, or within 3 blocks of a downed hero; never two strikes within 4 blocks in the same tick; the first visit
  has a 2-minute grace at half the rate with a coach tip. Rough rate *(preview cells)*: about one strike within 20
  blocks every 10 to 12 s, every 4 s during a surge.
- **Heat ward**: Ember Ward / Magmaward halve debris damage and cancel the burn.
- Network: nothing to send (wall-clock + hash). Each client applies damage only to its own hero.

Test: `tools/eruptcheck.mjs` (node): replays 1 hour of ticks and asserts no strike centre within any safe radius,
the per-tick spacing rule, and the average rate band.

---

## 5. Ten different towns, each with its own music

### 5.1 Today

`buildCamp()` (world.js ~line 2028) builds every town from one template: a round palisade at `TOWN_R = 27`, a
campfire plaza, six houses at fixed offsets, an inn in the north-west, a stall, waystone, chest and board; only the
palette changes (`PAL`, `WALL`, `floors`). Music: one shared `town` track (`updateMusic`, main.js ~line 4878).

### 5.2 One builder per town (`js/world/towns/*.js`, one file per town, so agents never edit the same file)

Every town keeps the **contract** other code relies on: `world.towns[z] = { x, z, y, r, name, innName, inn, bed, door }`,
npc spots `keeperZ`, `merchantZ`, `innZ`, a waystone id `campZ`, a chest, a stash and a board. Only the shape and
the look change.

| Town | Theme and layout | Palette | Signature |
|---|---|---|---|
| Valley City | Walled city, districts (section 6) | brick, marble, cobble | Castle keep, Fountain Plaza |
| Fernhollow (Woods) | Treehouses on 4 giant trunks joined by rope bridges, ground floor = market ring in a clearing, no palisade (a ring of hedges) | log, planks, leaves, moss | The Elder Tree |
| Dune Rest (Sand) | Oasis bazaar: flat-roofed houses around a palm pool, covered market street with cloth awnings, wind tower | sandstone, clay, wool awnings | Palm pool + wind tower |
| Port Coral (Water) | Stilt houses on the atoll and piers, a harbour with moored boats, coral gardens, the only dry land in the zone | white log, blue wool, coral | Coral Lighthouse, Bubble Tap fountain |
| Highpass Lodge (Mountains) | Three stone terraces up a pass, switchback stairs, a big timber lodge on top | cobble, spruce, dark plank | Eagle statue on the top terrace |
| Lantern Rest (Caves) | Mining town in a cavern: houses on mushroom stalks, mine-cart rails, hanging lanterns | cobble, glowshroom, rails | Lantern Spire chimney |
| Snowdrift Haven (Frost) | Igloos and longhouses in a ring around steaming hot springs | snow, packed ice, dark plank | Hot spring pools |
| Prism Hollow (Crystal) | Amphitheatre town: houses on stepped crystal terraces facing a singing stage | marble, crystal | The singing stage |
| Cinder Outpost (Lava) | Forge fortress on a basalt mesa, walls with lava moats, smithies everywhere | basalt, brick, magma | Great forge chimney |
| Rift Landing (Shadow) | Floating ruin platforms tied with chains, low gravity jumps between them | void, obsidian, crystal | Chained floating plaza |

Rules for all towns: radius 30 to 36, flat walkable core, a road entry, monster-free (`inSafe`), lamps at night, no
eruptions / drowning inside.

### 5.3 Town music (`js/music.js`, main.js `updateMusic`)

- New tracks **`town1` .. `town9`** in the existing pattern-data format (`T.townN = { key, sc, bpm, s: [...] }`).
  Each is calmer and warmer than the zone track and uses different lead voices, so entering a town is audible:

| Town | Feel | Lead instruments (existing `INS` / sampler voices) |
|---|---|---|
| Fernhollow | 6/8 folk jig | flute, pizz, harp |
| Dune Rest | slow bazaar groove | oud, reed, light tabla-like perc |
| Port Coral | island lilt | marimba, glock, bass |
| Highpass Lodge | hearth song | horn, accordion, cello |
| Lantern Rest | music box lullaby | mbox, pizz, warm pad |
| Snowdrift Haven | cosy winter waltz | celesta, bell, strings |
| Prism Hollow | shimmering arps | glass, harp, choir |
| Cinder Outpost | anvil work song | brass, tuba, anvil-like perc |
| Rift Landing | hopeful hymn | choir, harp, piano |

- Valley City keeps `city` / `citynight`, plus new `fair` (a calliope-style waltz for the fairground) and `hall`
  (Heroes' Hall). `castle` stays inside the keep.
- `updateMusic()`: `want = Music.has('town' + z) ? 'town' + z : 'town'`. Hysteresis so the edge does not flap:
  enter at `r + 2`, leave at `r + 8`. **Crossfade**: `setMusic(id, { fade: 2.5 })` (`Music.play(id, { fade })`
  already crossfades two decks, `begin()` / `fadeBus()`).
- Test: extend `tools/samplecheck.mjs` / a playwright page to `Music.has()` every new id, render 8 s of each
  offline and check RMS level against the documented bands (-21 dBFS zone, -23 calm).

---

## 6. Valley City, four times larger

### 6.1 Size

Today: curtain wall at octagon distance 66 to 70, moat 72 to 83, edge 85 (`C_WALL0`, `C_MOAT0`, `C_R`), the keep
33 x 33 in the middle (`keepCol`, `K_TURRETS`). New: **wall 132 to 137, moat 140 to 156, edge 160**. Inside the wall
57,738 m² = **4.00x** today's 14,435 m² *(preview)*. **The keep code (`keepCol`, `keepRoofCol`, `keepDecor`) is not
touched**; it is stamped at the same offsets from the new centre.

### 6.2 Districts (see the preview zoomed on the city)

- **Castle Ward** (octagon distance <= 58, inner curtain wall): the keep, the **Fairground** north of it, the Royal
  Hedge Maze east, the Tourney Yard west (section 7).
- **Fountain Plaza** (centre 82 south of the keep, radius 24): grand three-tier fountain, the city waystone, notice
  board, Quill the coach, **the spawn point**. Avenue to the castle gate.
- **Heroes' Hall** (east side of the plaza): replaces Heroes' Row (6.3).
- **Market Row** (south avenue to the south gate): Tilly, bakery, stalls, Angler Gilly at the south bridge.
- **Crafts Quarter** (east): smithy, Aeris the Wingwright, stable and paddock.
- **Rift Court** (north-east): the Rift Gate (`PORTAL_POS` becomes centre-relative).
- **Lantern Lanes** (north): homes for townsfolk, Quill's school.
- **Old Town** (north-west): Elder Hall, library.
- **Riverside** (west): the Silverrun flows through the city with two water gates, three bridges, a water wheel and
  fishing docks.
- **Grove & Farms** (west): Companion Grove, the farm (keep the 8 plots and their order; room for 8 more later),
  windmill.
- **Arena Quarter** (south-west): Battle Arena and PvP arena.
- Streets: four avenues gate to ward, a ring road at octagon distance 100, diagonals. A **city carriage** (bench at
  each gate and the plaza, 3 s ride, free) because walking gate to plaza is ~130 blocks (21 s).
- Building: a lot placer (`js/world/city/lots.js`) fills street frontage with 60 to 80 small houses from 6 house
  types x district palettes, so the city is big without hand-placing every house.

### 6.3 Removing player homes (Heroes' Row)

Today `buildHeroRow()` builds 8 cottages; `world.homes[hero]` gives bed (free rest + respawn `homeSpot()`), mirror
(Wardrobe `openUI('style')`, `wardrobeAway()`), and a cooking pot (`activities.homePot()`). Where it goes:

| Home feature | New place |
|---|---|
| Spawn / respawn in the Valley | Fountain Plaza (`homeSpot()` returns the plaza spawn) |
| Free bed, full heal | Heroes' Hall bunk room (free) and the plaza fountain ("splash: full heal", free, 30 s cooldown) |
| Wardrobe mirror | Heroes' Hall mirror wall (one big mirror for all heroes); also a mirror in the castle dressing room |
| Cooking pot | Heroes' Hall kitchen (and Baker Suli's, exists) |
| Storage | the stash chest in Heroes' Hall (same shared storage as camp stashes) |
| Hero flavour (Leo's ores, Zia's books...) | trophy alcoves in Heroes' Hall, one per hero kind |
| "Go home" unstuck button | goes to the plaza |

Code: `homeSpot()`, `restHome()`, `wardrobeAway()`, interactables (main.js ~line 3918), `activities.homePot()`,
`lessons.js` line 252 text ("you wake up at home"), the `data.js` guide page "Rest and healing", `NPC`
champion lines. `P.home === 'home'` becomes `'village'`; `'innN'` stays.

### 6.4 Townsfolk (new `js/townsfolk.js`)

- **Budget**: 40 walkers in the city; at most **24 drawn on desktop, 12 on phones**, only within 60 blocks; animation
  only within 30 blocks.
- **Cheap, shared AI**: at city build time, bake a street graph (nodes at junctions and doors, edges along streets).
  Each walker owns a **looping route** through the graph with pauses at stalls, benches and the fountain. Its
  position is a pure function of `Date.now()` and its seed, so **every player sees the same townsfolk with zero
  network traffic** and zero pathfinding.
- Schedules: day (all 40, market busy), evening (lamplighter walks the lanes, fewer walkers), night (8 walkers:
  guards, lamplighter, a baker).
- Models: `npcModel` style villagers with 4 body x 6 palette x 5 hat variants; one `InstancedMesh` per body part
  type, so 24 walkers cost about 6 draw calls.
- Talking: tap a walker for a one-line greeting (`VILLAGERS` lines exist); they stop for 3 s and face you.

### 6.5 Animals

- **Dogs (8), cats (10), chickens (14)** in the city, plus a few in towns that fit (chickens in Fernhollow, cats in
  Dune Rest, a sled dog in Snowdrift Haven). Draw cap 10 near the hero on phones.
- New models in `js/models.js` in the current box style: `dogModel` (~12 boxes, 3 coat colours), `catModel` (~11
  boxes, 4 coats), `chickenModel` (~8 boxes). Leg / tail / head bob animation like `petModel`.
- Behaviour (local, per client; seeds shared so they start in the same places):
  - Chickens wander a yard, flee (run 4 blocks away, flap) if a hero runs within 3 blocks.
  - Cats sit on walls, sunny steps and the fountain rim; walk away slowly; sometimes follow for 5 s.
  - Dogs trot the streets; after a pet they **follow** the hero for 20 s inside the city, then go home.
- **Petting**: interact button "PET" within 2 blocks: hearts, a happy sound, the animal's reaction; a journal sticker
  "Best Buddy" (pet 10 different animals). Never inside combat.

### 6.6 Save migration for the city and homes: see section 10.

---

## 7. Castle activities (keep size unchanged)

Everything goes in the **Castle Ward** around the keep (new space, because the city is 4x) and in existing keep
rooms (`world.city.rooms`: hall, kitchen, library, barracks, chambers, princessRoom, throne, roof).

### 7.1 Fairground (north of the keep, inside the ward)

- **Ferris wheel** ("the Starwheel"): a three.js model, not voxels (diameter 24 blocks, 10 gondolas x 4 seats,
  under 2,000 triangles, one material). It turns on the **wall clock** (one turn = 90 s), so every client agrees on
  where each gondola is. Board at the bottom platform: the hero is seated (`P.ride = { wheel, car, seat }`, like a
  mount: no combat, camera orbits); **party members can board the same gondola**; step off at the bottom. Network:
  send `ride` in the state so others see you seated. At the top: a view over the whole city (great for the 4x city).
- **Carousel** with animal seats (dogs, slimes, drakes from the mob set): free ride, music box tune.
- **Game booths** (5), each a small timed game, **tickets by score tier** (never random):
  1. **Hoop Toss**: tap when the spinning hat lines up (timing ring, 5 throws).
  2. **Star Gallery**: pop balloon targets with your element bolts (uses the existing aim), 45 s.
  3. **Fair Fishing Pond**: hook toy ducks with the existing reel game (`activities.js` fishing UI), 60 s.
  4. **Slime Derby**: cheer your slime on by tapping in rhythm; every slime reaches the end, faster cheering =
     higher place. No bets.
  5. **Bell Striker**: hold-and-release power meter.

### 7.2 Around the ward and in the keep

- **Royal Hedge Maze** (east): find 3 royal ducks; time trial; party can play together.
- **Tourney Yard** (west): **Ward Race**, a mounted race with checkpoints around the ward (party race; ghost of your
  best time); **Tug of Ropes**, team game for 2 to 8 heroes (tap rhythm).
- **Great Hall** (keep, ground floor): **Bard's Beat**, a rhythm game driven by `js/music.js` (notes on the beat of
  a city tune, the scheduler already gives exact beat times); the party dances together (emote sync).
- **Library**: picture riddles about the world (answers are places on the map).
- **Kitchen**: Cook-off with Bertram (uses recipes in `activities.js`).
- **Roof**: telescope: spot the ten landmarks (teaches orientation; sticker for all ten).
- **Throne room**: a **photo spot** (frame overlay + party poses, saves an image to the device only).

### 7.3 Party interactions

- **Emote wheel** (wave, cheer, dance, sit, high five, bow): sent as `em` in the realm state; high five needs two
  heroes facing each other within 2 blocks.
- **Seats**: benches, fountain rim, gondolas, carousel; `sit` emote snaps to the nearest seat.
- Shared rides (Ferris wheel, carousel), team games (Tug of Ropes, Ward Race, maze), photo spot.

### 7.4 Rewards: kid-friendly, no gambling

- New currency **Fair Tickets** (`P.tickets`, in `R.PERSIST`). Earned only by playing: score tiers in each game
  (e.g. 1 / 2 / 3 tickets), first game of the day +2, party bonus +1 when 2 or more play together.
- **Prize Booth**: fixed prices, everything visible, no random rewards, no coin-for-ticket exchange: hats, balloons
  (held item that floats), plushies (decor), emotes, photo frames, pet treats, fireworks.
- Daily cap of 30 tickets from games so it never replaces adventuring.

---

## 8. The teleport scroll

Today: `scroll_home` ("Waystone Scroll", data.js line 379, 40 coins, sold in every town, a quest reward) uses
`use: { home: true }`, which teleports to `homeSpot()` (useItem, main.js ~line 906). Waystone travel is
`useWaystone()` (~line 4085): it lists waystones that are touched (`P.ways`) and awake (`wayOpen()`: the city, or the
zone's guardian beaten, or woken early by the camp keeper).

New behaviour:
- Using a Waystone Scroll opens the **world map in pick mode** (`openMap({ text, fn })`, exactly how
  `gmMapTeleport()` works) showing every destination as a glowing waystone icon; tap one, confirm, teleport
  (`teleport(t.x + 1.5, t.y, t.z + 0.5)` as `useWaystone` does). Cancel = scroll not used.
- **Destinations** = every waystone with `wayOpen(w)` **whether or not it was touched**, plus the Fountain Plaza,
  plus the inn you last rented. So the scroll "unlocks with the storyline": beating a guardian opens that zone's
  camp + outpost; talking to the next keeper opens the next camp early (the existing `wayEarly`).
- Story unlock table (from `STORY = [0,1,2,3,4,9,5,6,7,8]` and `wayOpen`): start = city; after Slime King = Woods
  camp; after each guardian = that zone's camp and outpost + the next zone's camp when its keeper is met; Shadow =
  Rift Landing after the portal step.
- Underwater destinations land inside their dome (3.2). Lava destinations land on the pad (no debris, 4.2).
- Cost: consumed on use, price stays 40, the story gift (`guardians` step) stays. Not usable in boss fights,
  arena, special areas, or while downed (same blocks as today). Desc text: "Opens your map: tap any awakened waystone
  to travel there."

Test: playwright: give scrolls, set `P.bosses`, open the picker, assert the list equals `world.waystones.filter(wayOpen)`
plus plaza; teleport lands on a standable block.

---

## 9. Monsters stop chasing (the leash)

### 9.1 Why they keep chasing today (main.js `updateMob`, ~line 3014)

- Small monsters lose interest only when the hero is more than **30 blocks** away (`m.aggro && td > 30`). They run
  at 3.2 to 4.2 b/s (+0.6 for wolves and boars, plus leaps); the hero runs 6.2 b/s, so it takes ~10 s of straight
  running to get 30 blocks clear, longer on slopes and in forests.
- Worse: while you run, **new monsters spawn around you every ~1 s** 20 to 36 blocks away (`spawnMobs`, cap 8 by day /
  12 at night within 48), and any within 14 blocks aggro. Running away keeps feeding new chasers. That is what
  kids feel as "they keep chasing".
- Small monsters have a `home` (spawn point) but no leash to it; big ones have an area leash.

### 9.2 New rules (one table `LEASH` in a new `js/mobai.js`, used by `updateMob`)

| Rule | Small mobs | Mini bosses | Guardians | Rift / titans |
|---|---|---|---|---|
| Leash radius from home | **32** (night 40) | 18 + 7 (as today) | arena radius + 7 (today) | arena (today) |
| Give up when the hero is farther than | **20** | 30 | stays in arena | stays |
| Give up after chasing without a hit | **8 s** (hero not hit, mob not hit) | 15 s | - | - |
| Then | walk home at 1.2x, **heal 20% max HP per second**, ignore heroes for 6 s (re-aggro only if hit) | walk home, full heal after 8 s with nobody within 30 | ritual resets when all heroes leave 60 (today) | today |
| Fail-safe | homing > 10 s: fade out and despawn | blink home (today) | blink home (today) | today |

- **Spawn grace**: after a monster gives up, no new spawn within 40 blocks for 8 s; never spawn ahead of a hero
  moving faster than 5 b/s (a 90 degree cone along the velocity); a mounted hero is not aggroed by spawns farther
  than 6 blocks.
- Flyers use the same table, flying home.
- Multiplayer: the owner client (`m.mine`) runs the leash; healing shows as green numbers on all clients through the
  existing hp sync.
- Test: `tools/leashcheck.cjs` (playwright, like the scratch `leash.cjs` pattern): spawn a Woods wolf next to the
  hero, script the hero running away at 6.2 b/s; assert `m.aggro === false` within 9 s, the wolf's distance to home
  falls, its hp rises; repeat at night and mounted; assert no new aggro within 8 s.

---

## 10. Migration and compatibility

### 10.1 Saves (main.js `saveGame`, `applySave`, `migrateSave`)

- Add `wv: 6` (world version) to the save. On load with `wv !== 6`:
  - **Position**: if the old zone is unlocked, put the hero at that zone's new town waystone; otherwise the Fountain
    Plaza. (Old x / z mean nothing on the new map.)
  - **Edits** (`s.edits`): dropped (the land heals daily anyway); a toast: "The world has grown! Your hero wakes at
    ...".
  - **Fog of war** (`fogString`, `FOGN = WORLD / 16`): the grid grows from 80 to 100 cells: drop it, then reveal the
    city and the towns of every zone whose guardian is beaten.
  - `P.home === 'home'` becomes `'village'`; `'innN'` unchanged.
  - `P.ways`: **keep waystone ids stable** (`village`, `campZ`, `postZ`), so nothing changes. New dome waystones get
    new ids.
  - `P.farm`: keep `world.farmPlots` count and order (8 plots, same index).
  - `P.chests`: chest ids are generated per site; keep id rules stable or remap by `(zone, kind, index)`.
  - Quest step, `P.bosses`, `P.side`, shards: untouched (positional quest targets are recomputed by `hints.js`).
  - Effects (`fx`): kept.
- `qv` stays the quest-layout version; `wv` is separate.

### 10.2 Multiplayer and server

- Clients with different `wv` must not share a realm (positions would not match): add `wv` to the join message and
  have the server put realms per version, or have the client ignore peers with another `wv` and show "Please reload
  for the new world". The `?v=dev` import map in `index.html` gets a new version so phones fetch the new files.
- `server/gm.php` line 293 clamps teleports to 1..1279: make it 1..1599 (`WORLD - 1`).
- Rooms / realm files store state blobs only (no world data): no change.

### 10.3 Tools

- `tools/questcheck.mjs`: works on any world (it loads `js/world.js`); add: the cave width / headroom check (2.2),
  the breath-gap check for zone 3 (3.3), every town contract field present, every site on standable ground, lava
  causeways connect every lava site.
- `tools/questplay.mjs`: update starting position (Fountain) and any scripted coordinates.
- `js/citymap.js` (city map) and `js/horizon.js`: use `WORLD`; check the city map zoom for the bigger city.
- Hard-coded world numbers outside world.js are few (`VILLAGE` 10x and `WORLD` 28x in main.js, `SP_AR` in arena.js,
  `VILLAGE` in activities.js): grep `VILLAGE|WORLD|PORTAL_POS|SP_AR|1279|1280` in a WP.

### 10.4 Performance budget (iPhone)

Measured today (node, `tools`-style loader, scratch `perf0.mjs`): world module init ~40 ms, chunk generation 0.6 to
1.3 ms per chunk, `calcColumn` 1.3 µs per column, 18 MB heap after 486 chunks.

| Item | Today | v6 budget |
|---|---|---|
| Chunk radius (phone / desktop) | 4 / 6 | 4 / 6 (3 underwater on phone) |
| Chunks meshed on phone | ~57 | ~57 (unchanged: per-frame cost does not grow with the map) |
| World init (layout, roads, caves) | ~40 ms | <= 250 ms on phone (zone grid baked offline if over) |
| Horizon mesh (phone step 8) | 161² verts | 201² verts |
| Landmark impostors | 0 | 1 draw call, < 3,500 triangles total |
| City at the Fountain: chunks with structures | ~45 | ~45 within the radius (the bigger city does not load at once) |
| Townsfolk / animals drawn on phone | 5 static NPCs | 12 walkers + 10 animals, ~10 draw calls (instanced) |
| Ferris wheel + carousel | - | 2 draw calls, < 4,000 triangles |
| Mobs near hero | 8 / 12 night | same; swimmers 6 |

How to measure: (1) node: `perf0.mjs`-style script (scratch) for init and chunk times, run before and after each
phase; (2) playwright on the dev server at 844 x 390 with `isMobile`, sample `renderer.info.render.calls`,
`renderer.info.render.triangles`, `performance.memory` and frame time while walking scripted routes (Fountain to
each gate, through the Woods, the Sunken Sea); (3) a real iPhone check by the owner at each phase end: the FPS meter
(add `?fps=1`).

---

## 11. Phased build plan (work packages)

Rule: **one owner per file per phase**. `js/world.js` is split first so later packages work in parallel. Every phase
ends shippable (old saves migrate, questcheck passes, phone perf checked).

### Phase 0: preparation (1 agent, after the tutorial rebuild lands)

- **WP-0 Split world.js** into modules with no behaviour change: `js/world/noise.js`, `layout.js` (zones, shapes,
  CP, sites, roads, `calcColumn`), `caves.js`, `city.js` (cityCol, keep*, buildCity, grove, hero row), `towns.js`
  (buildCamp, outposts), `special.js` (abyss / sky / magma / arena geometry), `flora.js` (trees, `feature`,
  megas), `mesher.js` (buildMesh, light), and `js/world.js` re-exporting the same API.
  Acceptance: `node tools/questcheck.mjs` identical output; a hash of 200 generated chunks equals before; playwright
  smoke (enter game, walk, open map) clean.
  **Done (2026-12-12)**: 11 modules under `js/world/` (`noise.js` became `util.js`, which also holds the shared
  stamping helpers; `layout.js` is data only and the height field / roads / `calcColumn` went to `terrain.js`).
  Every chunk of the map hashes identical (`tools/worldhash.mjs`). Module map, rules and phase-1 notes: section 14.

### Phase 1: the new continent (parallel after WP-A1)

- **WP-A1 Layout** (`js/world/layout.js`): port `buildLayoutV6()` (zone grid, `landField`, `zoneH` blend, rivers,
  ridges, sites, `WORLD = 1600`). Acceptance: zone at every site matches; coverage numbers within 1% of the preview;
  questcheck passes the walk test.
- **WP-A2 Bake tool** (`tools/worldbake.mjs`, `js/world/roads.js`): A* roads, trails, signpost spots, written as data.
  Acceptance: every edge found; max slope 0.25; no road in no-go areas; bake is deterministic.
- **WP-A3 Landmarks & signposts** (`js/landmarks.js`, `js/world/flora.js` signposts): impostors + signposts.
  Acceptance: each landmark visible from its town at viewDist 4 (screenshot), 1 draw call.
- **WP-A4 Migration** (`js/main.js` save code only; coordinate with the tutorial owner): `wv`, positions, fog, homes,
  `server/gm.php` clamp, realm version. Acceptance: three old saves (start, mid, end game) load at the right town.
- **WP-A5 Tools**: questcheck / questplay updates. Acceptance: both pass.
Ship: new map with today's towns (template) and today's city scaled into the centre.

### Phase 2: navigation and the leash (parallel)

- **WP-B1 Forest** (`js/world/flora.js`, `updateCamera` 3-line change in main.js): 2.1. Acceptance: `navcheck.mjs`;
  side-by-side screenshots.
- **WP-B2 Caves** (`js/world/caves.js`): 2.2. Acceptance: width >= 9, headroom >= 7 on every path cell.
- **WP-B3 Leash** (`js/mobai.js` + the call sites in `updateMob` / `spawnMobs`): section 9. Acceptance:
  `leashcheck.cjs`.
- **WP-B4 Other dimensions** (2.3, in `layout.js` / `flora.js` after B1).

### Phase 3: Water and Lava (parallel)

- **WP-C1 Sunken Sea geometry** (`layout.js` zone 3 terrain, domes in `js/world/special.js`).
- **WP-C2 Underwater play** (`js/survival.js` split out of main.js `updateSurvival`: brew rules, rescue bubble,
  floor walking, HUD arrow in `js/ui.js`). Acceptance: playwright dive from Port Coral to Shipwreck Cove with one
  brew; rescue triggers under 30%.
- **WP-C3 Underwater mobs** (`js/data.js` zone 3 mob flags, `groundMove` floor walk). 
- **WP-C4 Lava field + eruptions** (`layout.js` zone 7, `js/hazards/eruption.js`, lava bounce in survival.js).
  Acceptance: `eruptcheck.mjs`; coverage >= 95% open field.

### Phase 4: Valley City and towns (parallel by file)

- **WP-D1 City shell** (`js/world/city.js`): walls, moat, districts, streets, plaza spawn, Heroes' Hall, carriage,
  keep stamped unchanged. Acceptance: keep chunk hash equals before (relative to centre); spawn at the plaza; area 4x.
- **WP-D2 Lots** (`js/world/city/lots.js`): houses on frontage.
- **WP-D3 Townsfolk** (`js/townsfolk.js`, villager models in `js/models.js` section of its own).
- **WP-D4 Animals** (`js/animals.js`, dog/cat/chicken models, petting, sticker in `activities.js`).
- **WP-D5..D13 One town each** (`js/world/towns/<name>.js`), one agent per town or two towns per agent.
  Acceptance per town: contract fields present, questcheck, a screenshot from the road and the plaza.
- **WP-D14 Town music** (`js/music.js` tracks + `updateMusic` hysteresis). Acceptance: 2.5 s crossfade on the town
  edge, no flapping when standing on it.

### Phase 5: the castle and the scroll (parallel)

- **WP-E1 Fairground rides** (`js/fair.js`: Ferris wheel, carousel models, ride state, net `ride`).
- **WP-E2 Booth games** (`js/minigames/*.js`, one file per game, UI in `js/ui.js` only through a small host API).
- **WP-E3 Maze, races, rhythm, photo, emotes** (`js/minigames`, net `em`).
- **WP-E4 Tickets and Prize Booth** (`js/rpg.js` PERSIST, `js/data.js` prize table).
- **WP-E5 Teleport scroll** (main.js `useItem` + `openMap` pick mode). Acceptance: section 8 test.

Order: 0 -> 1 -> (2, 3, 4, 5 in parallel; 4 needs 1; 3 needs 1; 5 needs D1 for the ward). The tutorial (Quill)
lessons that mention home, the city layout or positions are updated by the tutorial owner in phase 4.

---

## 12. Decisions for the owner

1. **How much bigger should the land be?** The plan keeps playable area ~9% above today (1.78 vs 1.64 km²) and puts
   the extra map into ocean, coast and the city, to keep walking times phone-friendly. +25% is one number.
2. **Lava 95%**: count towns, site islands and the basalt causeways as the 5% (recommended), or shrink them.
3. **Bubble rescue**: OK to carry a drowning hero to the nearest air once a minute (recommended for kids)?
4. **Teleport scroll**: may it go to awakened waystones **never touched** (this plan), or only touched ones?
5. **Fair Tickets**: separate currency (this plan) or plain coins? Daily cap 30?
6. **City carriage**: OK to add a free in-city fast ride, since the city is 4x bigger?
7. **Homes**: Heroes' Hall keeps a trophy alcove per hero kind; is that enough of "my place"?
8. **Old saves**: wake at the town of the zone they were in (this plan) or always at the Fountain?

## 13. Risks

- **Conflicts with the tutorial rebuild**: lessons and coach targets reference the city (Hale's yard, the plaza, the
  waystone, "home"). Phase 0 must wait for that work to land, and the coach owner updates lessons in phase 4.
- **Scope**: nine bespoke towns + a 4x city + a fair is the largest part. Ship towns one by one behind the template
  (the old `buildCamp` stays as the fallback).
- **Phone load time**: the zone grid and roads must be baked offline if init passes 250 ms.
- **Multiplayer during rollout**: mixed versions in one realm would show players in wrong places: the `wv` gate is
  required before the first deploy.
- **Underwater difficulty**: kids may still find the sea stressful; the rescue bubble and trails are the safety net,
  watch the first play-tests.
- **Eruption fairness on slow phones**: strikes are wall-clock based; a frame stall could hide a warning. Damage only
  applies if the warning ring was on screen at least 1.5 s on this client.
- **Save edits lost** once (the land heals daily anyway; tell players in the news).

## 14. Module map (phase 0 result)

`js/world.js` was split with no behaviour change. It is still the only file other code imports (`main.js`,
`catalog.js`, `activities.js`, `tools/*.mjs` ...), with exactly the same exports. The rest lives in `js/world/`.
The builder modules hold their `World` methods in a plain class (`CityBuilders`, `TownBuilders` ...) that
`js/world.js` copies onto `World.prototype` at load, so inside them `this` is the World as before
(`this.npcSpots`, `this.colCache()`, `this.house()` ...). Line counts are at the split.

| File | Lines | Owns | Phase owner |
|---|---|---|---|
| `js/world.js` | 437 | Public entry: re-exports the API. `World` core: constructor (all world tables: `npcSpots`, `waystones`, `chests`, `stashes`, ...), column cache (`colCache`, `colH`, `caveFloor`, `zoneAt`), `buildStructures` (the site kind -> builder switch), `genChunk` (per-zone surface / sub-surface blocks, fluids, glacier / strata / chasm / volcano tags, cave hollowing and cave decor, bridges, the feature and mega scan, road headroom, structure stamping, player edits), chunk store (`chunk`, `get`, `solid`, `set`, `surfaceY`, `groundBelow`), edits (`exportEdits`, `importEdits`), streaming (`update`, `reset`, `dispose`, `remeshNow`), `raycast`; installs the builder classes; `mapColor` | shared: change only with the phase lead's OK (C1/C4 may need the per-zone surface switch in `genChunk`: move it out to `terrain.js` first if two packages need it) |
| `js/world/blocks.js` | 412 | Block ids `B`, tile ids, block definitions `BLOCKS` (`DEF`), glow values, `GATHER`, `N_BLOCKS`, `SOLID` / `OPAQUE`, the procedural texture atlas (`makeAtlas`, `tileCanvas`, `blockIconUV`, `ATLAS_N`) | any package adding blocks (append ids only; the catalogue reads `BLOCKS` / `GATHER`) |
| `js/world/util.js` | 59 | Noise `hash2`, `vnoise`, `sn`, `sn2`; `smooth`, `lerp`; chunk `key`; `DIRS`; stamping helpers `fill`, `column`, `blobTree`, `palmTree` | frozen (the noise must stay bit-identical; the layout preview uses the same functions) |
| `js/world/layout.js` | 165 | Map layout as data: `CH`, `WH`, `SEA`, `WORLD`, `LAVA_LVL`, `NCH`; `VILLAGE`, `ZONES`, camp / inn / outpost names, `TOWN_R`, `TOWN_SITE`, `ARENAS`, `SUMMIT`, `CALDERA`, `VOLCANO`, `SHADOW_A/B`, `PORTAL_POS`; `SITES` / `SITE_BY` / `site()` with every site list (lairs, `V3_SITES`, temples, nodes, pyramid, lighthouse, wreck, ruins, `SHRINES`); the walled city's geometry (`CITY_X/Z`, `C_WALL0..C_R`, moat profile, gates, `C_ARENA`, `octD`, `cityHas`); road graph `EDGES`; `SHAPES`; `TAG_*`; carved paths `CP` | WP-A1 |
| `js/world/terrain.js` | 475 | Height field: `zoneH` (one case per zone), `natural` (zone blend), `ground0` (shapes, cave massif, canyon uplift), `carve` (rivers, canyon, chasm, basins), `sitePads`; spatial grids (`SHG`, `STG`, `gidx`); `polyPath`; `initLayout` (runs at import: shapes, carve samples, site heights + islands, cave grid, road baking into `ROADS` / `roadSamples()`); `calcColumn`; per-zone road / bridge / pillar materials, `STRATA`, `CAVE_ORE` | WP-A1 (roads: WP-A2 should move road baking into `js/world/roads.js` as the plan says, in agreement with A1) |
| `js/world/caves.js` | 148 | Cave massif outline (`CAVE`, `caveE`), the cavern grid (`CF` floor, `CC` ceiling, `CWL` water, `CK` flags `CK_*`), rooms `CROOM`, tunnels `CTUN`, lake `CLAKE`, the three cave hub sites on `ZONES[9]`, `buildCaveGrid`; `CaveBuilders`: `buildCaves`, `buildCell` | WP-B2 |
| `js/world/special.js` | 422 | Potion-only areas as pure geometry functions: Sunken Abyss (`SP_AB`, `abyssGeo`), Sky Isles (`SP_SKY`, `skyGeo`), Battle Arena island (`SP_AR`, `arenaGeo`), Magma Heart (`SP_MG`, `magmaGeo`), tunnel helpers `mkPath` / `pathD2` / `pathNear`, `specialNear`; `SpecialAreas`: `buildSpecial`, `specialAt`, `isHot`, `inVent` | WP-C1 (domes), WP-C4 |
| `js/world/flora.js` | 328 | Trees, rocks and landmark features: `pineTree`, `tallPine`, `spire`, `outcrop`, `blob`, `bounceShroom`, `MEGA`, `stampMega`; `FloraFeatures`: `feature` (per-zone scatter), `megaAt`, `bounceFeature` | WP-B1, WP-A3 (signposts), WP-B4 |
| `js/world/city.js` | 697 | The walled city: `cityCol` (wall / moat / gate columns), `gateCol`, towers, the keep (`keepCol`, `keepRoofCol`, `keepDecor`); `CityBuilders`: `buildCity`, `inCity`, `buildGrove`, `buildPvpArena`, `cottage`, `buildHeroRow` | WP-D1 (lots: new `js/world/city/lots.js`) |
| `js/world/towns.js` | 269 | `TownBuilders`: the building kit (`house`, `lamp`, `waystone`, `chest`, `stall`, `tent`, `board`, `stashAt`), `buildCamp` (the shared town template), `buildOutpost` | WP-D5..D13 add `js/world/towns/<name>.js` next to it; keep the kit stable |
| `js/world/sites.js` | 737 | `SiteBuilders`: boss arenas (`buildArena`), `buildLair`, `buildRift`, `buildVault`, `buildMouth`, `buildSpire`, `buildBounce`, `warpPad`, `buildMechanics` (warp prisms, geysers, wind vents), `buildShrine`, `buildRuin`, `buildNode`, `buildPyramid`, `buildLighthouse`, `buildWreck`, `buildTemple`; helpers `ringPts`, `backSide`, `approach` | WP-A1 for placement fixes, otherwise per feature |
| `js/world/mesher.js` | 407 | Meshing and light: `FACES`, block light tables, `initLight`, `chunkLightInfo`, `lightSpread`, `bakeLight`, `MeshBuf`, the lit materials (`makeWorldMaterials`, shader patches); `ChunkMesher`: `buildMesh`, `lightAt` | perf work only |

Import order (each file imports only from files above it; nothing in `js/world/` imports `../world.js`):
`blocks`, `layout` -> `util` -> `mesher`, `caves` -> `terrain` -> `special` -> `flora` -> `towns`, `city`, `sites` ->
`js/world.js`.

Rules for the next phases:

- **No import cycles.** A file in `js/world/` never imports `../world.js` or a file below it in the order above. If
  two modules need the same thing, move it down (usually into `layout.js` or `util.js`).
- **Mutable state stays with its writer.** ES module imports are read-only: a `let` (for example `RX` / `RZ` / `RP`,
  the `_zone` / `_tag` scratch of the height field, `_sk` / `_ss` of the special areas) can only be assigned in the file
  that declares it. Other files may read it (live binding) or call a function of that file.
- **New `World` methods** go into your module's builder class. `js/world.js` throws at load if two classes define the
  same method name, so parallel packages notice clashes at once.
- **A new module** needs an `index.html` import-map entry (`"./js/world/x.js": "./js/world/x.js?v=dev"`) and a line in
  the deploy file list. Keep the count low (phones fetch each file; 11 + `world.js` today).
- **Proof tool**: `node tools/worldhash.mjs` hashes every chunk of the map (blocks), the exported tables, the world's
  tables after `buildStructures` (NPC spots, waystones, chests, homes, stashes, rest spots ...), `calcColumn` +
  `mapColor` on a grid, and the meshes / baked light of eight chunks (~4 s; `--fast` ~2 s; `--verbose` lists one hash
  per part so a change can be traced). A refactor must keep the hash; a feature changes it on purpose (say so in the
  commit). Baseline at the split (before = after): full `fa45db03c553bed9dcdce43ef8aff0511212dff59c8f001cd0a1a2261e1781d2`,
  `--fast` `73b1b0cdcbb1fb2705854726bf831b5b01414f5f72eb19524e63b5fa9a62fa01`.

Notes for phase 1 (found while splitting):

- `terrain.js`: `SGN = WORLD >> 5` (shape / site grid) truncates. With `WORLD = 2000` it is 62 cells (1984 blocks), so
  `gidx()` and `calcColumn` index past the grid for x or z >= 1984. Use `Math.ceil(WORLD / 32)` (and check every
  `>> 4` / `>> 5` grid: `RGN = WORLD >> 4` is fine for 2000, `NCH = WORLD / 16` = 125 is fine).
- Hard-coded coordinates outside `layout.js`: the special areas (`SP_AB`, `SP_SKY`, `SP_AR`, `SP_MG` and their tunnel
  points in `special.js`), the cave grid box (`CGX`, `CGZ`, `CGW`, `CGD` and `CROOM` in `caves.js`), the river / lava /
  canyon / chasm points (`CP`) and `SHAPES` in `layout.js`, the Summit vents in `sites.js` (via `SUMMIT`), and the
  numbers listed in 10.3 (main.js, arena.js, activities.js).
- `terrain.js` runs `initLayout()` when it is imported (most of the ~40 ms world module init measured in 10.4). Keep the 250 ms budget in mind; bake to
  data if the v6 layout makes it slower.
- `flora.js` `megaAt` keys its cache with `(mx + 64) * 4096 + mz + 64`, and `util.js` `key()` uses `cx * 4096 + cz`:
  both fine for a 2000 map (125 chunks), keep them if the map grows further.
- The line numbers quoted in sections 1 to 10 refer to the old single `js/world.js`; search by name instead.

## Owner decisions (2026-12-12)

These override the numbers above where they differ.

1. **World size 2000 x 2000** (not 1600). The Valley dimension must be much larger: today the walled city dominates it so
   it reads as "just a walled city". Give the Valley real countryside (meadows, farms, river, woods edge, hills, Slime
   Hollow) around the 4x city, and grow the walkable land, not just the ocean.
2. **Lava 95%:** towns, site islands and causeways count as the dry 5%.
3. **Rescue bubble:** at most once every **3 minutes** per hero. The oxygen counter becomes a **line/bar** instead of
   dots, and moves to a spot no other HUD covers (it is blocked today; pick a clear place, e.g. under the HP/Synergy
   block or centred above the hero, and check 844x390 / 667x375 / desktop).
4. **Teleport scroll:** reaches any waystone, including untouched ones, **once the player has spoken to the NPC who
   unlocks that waystone** in the story.
5. **Fair Tickets:** separate currency, daily cap 30. Yes.
6. **Free city carriage:** yes.
7. **Trophy alcove in Heroes' Hall** replaces homes: yes.
8. **Old saves wake at the town of the dimension they were standing in when they quit** (by their saved position).

---

## 15. Phase 1 as built (2026-12-12)

### 15.1 How the continent is made

- **Per-dimension transform** (`js/world/layout.js` `XF`, `P()`): every dimension's v5 content (towns, altars, dens,
  temples, vaults, rifts, shrines, arenas, caves, potion places) keeps its shape and moves as one piece to its new
  anchor on the 2000 x 2000 map; the Valley is scaled 1.9x (Woods 1.25x) so its countryside spreads out while the
  city stays the same size. Fixed geometry (`CAVE_SHIFT`, `SP_SHIFT` for the Abyss / Sky / Arena / Magma places,
  `SUMMIT`) moves with a plain shift. `chestIdsV5()` and `zoneV5()` keep the v5 rules for migration.
- **Zone grid baked offline** (`tools/worldbake.mjs` writes `js/world/baked.js`, 17.7 KB): a 500 x 500 grid (4-block
  cells) of zone and land/sea, run-length coded (12.4 KB), plus the A* control points of all 73 roads (11.6 km). The
  game decodes it at start (no A* on phones). `node tools/worldbake.mjs --check` fails when layout.js, terrain.js,
  caves.js, util.js or the tool changed since the bake; questcheck runs it.
- **Coastline**: organic land field (site anchors, 10 bays, 7 islets, warped noise); at runtime a chamfer signed
  distance to the coast gives beaches, sea cliffs at the lava coast and a sloping ocean floor. The map edge (80
  blocks) is always ocean.
- **Borders**: zones are a power diagram of several seeds per zone (`SEEDS_EXTRA`, `SEED_W`) with site claims,
  warped; three natural borders carry a crossing penalty: the **Fernbrook** river (Valley / Woods), the **Frostmelt**
  river (Mountains / Frost) and the **Greyback** ridge (Woods / Crystal). The **Silverrun** river runs through the
  western Valley. Terrain blends across borders over 32 blocks.
- **Valley countryside**: 5 farms (`FARMS`: mill, orchard and three field farms: cottage, fenced crop rows,
  scarecrow, hay), the Millpond, copses of trees, meadows and ponds, the Silverrun, farm lanes; Slime Hollow and the
  old Valley sites keep their content. `CITY_RESERVE` = 170 blocks around the Fountain stays free of sites for the 4x
  city (phase 4).
- **Landmarks** (`LANDMARKS`, `sites.js buildLandmarks`, `js/landmarks.js`): one tall landmark per dimension (Castle
  Keep, Elder Tree, Sun Pyramid, Coral Lighthouse, Summit Crown, Frostfang Spire, The Prism, Mount Cinder, Void
  Throne, Lantern Spire), drawn far away by one merged impostor mesh (280 triangles, 1 draw call) that fades out
  where the real blocks are loaded.
- **Signposts and wayposts** (`sites.js buildRoadMarks`): 51 signposts at hub exits name the places down that road
  with distance and compass direction (text shown within 24 blocks); 166 waypost lanterns every 64 blocks along the
  roads, topped with the colour of the dimension.
- **Zone level flow**: wild monsters get +1 at 140 blocks and +2 at 280 blocks from their dimension's town.
- The zone banner / music switch only after 0.8 s in the new zone (no flicker on borders).
- **World map** (`main.js renderMap`): markers are drawn first; text labels (Valley City, dimension names, towns,
  landmark names past zoom 5, potion places, waystones) are then placed by priority in the first free spot around
  their marker, kept inside the map, one per name (a town and its waystone share one label). The key (`mapKey` in
  `js/citymap.js`, also used by the City tab) wraps to two lines on phones and the world fits above it. The map
  image gets a rough pass first (one sample per 16 blocks) and then the full rows, on a time budget per frame
  (1.5 ms while playing, 16 ms while the map is open, which also redraws it every 0.25 s with a "Drawing the map"
  note). Signpost text keeps at least ~11 px on screen (the board grows with distance) and is as wide as its text.

### 15.2 Numbers

Land = columns above the water / lava level, counted every 4 blocks (`calcColumn`).

| Dimension | Land v5 (m²) | Land v6 (m²) | x | Zone incl. sea v6 (m²) |
|---|---|---|---|---|
| Valley (0) | 82,672 | 465,312 | 5.6 | 506,736 |
| Woods (1) | 156,528 | 269,024 | 1.7 | 343,152 |
| Sand (2) | 252,560 | 414,576 | 1.6 | 617,392 |
| Water (3), dry land | 68,288 | 95,968 | 1.4 | 397,488 |
| Mountains (4) | 121,072 | 217,488 | 1.8 | 234,960 |
| Frost (5) | 177,264 | 205,216 | 1.2 | 408,096 |
| Crystal (6) | 205,408 | 363,760 | 1.8 | 528,912 |
| Lava (7), above the lava | 143,136 | 247,296 | 1.7 | 472,736 |
| Shadow (8) | 27,888 | 42,176 | 1.5 | 460,384 |
| Caves (9), footprint | 30,176 | 29,552 | 1.0 | 30,144 |
| **All** | **1,264,992** (of 1.64 M) | **2,350,368** (of 4.0 M) | **1.86** | |

Road walk from the Fountain (control points of the baked roads, 6.2 blocks/s; printed by `tools/questcheck.mjs`):
Fernhollow Camp 544 m 1.5 min, Dune Rest 575 m 1.5 min, Port Coral 469 m 1.3 min, Highpass Lodge 458 m 1.2 min,
Snowdrift Haven 748 m 2.0 min, Prism Hollow 1,065 m 2.9 min, Cinder Outpost 1,070 m 2.9 min. Rift Landing: Rift Gate
only. Lantern Rest: through the cave mouths.

Performance, 844 x 390 phone emulation (swiftshader, playwright, two runs each, heap after a forced GC):

| | v5 (before) | v6 phase 1 |
|---|---|---|
| Title screen | 2.85 s | 2.45 to 2.5 s |
| Enter to play / all chunks loaded | 0.70 to 1.01 s / 0.81 to 1.14 s | 0.52 to 0.71 s / 0.67 to 0.79 s |
| Download (files) | 4,727 KB (73) | 4,784 KB (75), +1.2% |
| Frame time while running (median / p95) | 45.7 to 51 / 50.5 to 57 ms | 45.7 to 45.8 / 50.9 to 51.5 ms |
| Chunks / draw calls / triangles | 158 / 268 / 165 k | 158 / 271 / 187 k (+13%: horizon 201² verts, landmarks) |
| JS heap | 116 to 117 MB | 93 to 94 MB |
| node: World() / per chunk | 34 ms / 0.5 to 0.9 ms | 49 ms / 0.65 ms |

### 15.3 Saves, realms, server

- Saves carry `wv: 6`. A save without it (or another `wv`) is migrated once in `applySave` (`migrateWorld`): the
  hero wakes at the town waystone of the dimension they stood in (`zoneV5` of the saved position; the Arena stage
  counts as the city; the caves wake at Lantern Rest), or at the city when the story has not reached that dimension
  yet. Dug blocks and the fog of war are dropped (the towns of beaten guardians are revealed again); waystone ids,
  farm plots, quest, bosses, effects are kept; opened chests are remapped by their v5 ids. A toast says "The world
  has grown! Your hero wakes at ...". Tested for every dimension (scratch `migrate.cjs`, 12 cases).
- `api.php` JOIN takes `wv` (default 5): realms of another world version are never joined.
- `server/gm.php`: teleports clamp to 1..1999; an offline teleport of an old save also sets `wv: 6` and drops its
  edits and fog.

### 15.4 Tools

- `tools/worldbake.mjs` (new): bakes `js/world/baked.js`; `--check` for staleness.
- `tools/questcheck.mjs`: section 7 (bake fresh, every site on land in its own dimension and outside the city's
  growth ring, walk times, at most 6 min to any town) and the walk test also reaches every town and waystone.
- `tools/navcheck.mjs` (new): the forest rules of 2.1, report only until phase 2 (`--strict` to enforce). Today:
  27% of Woods columns have leaves 1 to 6 blocks up, 55% of 9 x 9 cells hold more than one trunk.

### 15.5 Open items for phases 2 to 5

- The forest, caves, water and lava content is v5 content moved, not rebuilt: navcheck numbers above, cave widths
  (2.2), the submerged Sunken Sea (3) and 95% lava (4) are still to do. The Water and Lava zones already have the
  space for it (397 k / 473 k m² incl. sea).
- Valley City is the v5 size; `CITY_RESERVE` (170) keeps a ring free for the 4x city. The farms, the Millpond and
  the first signposts sit just outside it and move if the city needs more.
- Roads cross the Fernbrook and Frostmelt as plain road over the water bed; bridges are a phase 2 nicety.
- The Shadow island and Rift Landing are reached only by the Rift Gate (as in v5).
- Signpost text is a sprite; a few signs on steep exits may stand on a slope.
- Waystone positions changed, so heroes who remembered a v5 spot will find it moved; the map shows the landmarks to
  help.

---

## 16. Phase 2 as built (2026-12-12)

### 16.1 WP-B1 The open forest (`js/world/flora.js`, the feature scan in `js/world.js`)

- **One tree per 9 x 9 cell at most** (`forestSlot`): the trunk is jittered 2..6 inside its cell, and 66% of cells
  hold a tree, so trunks stand 4+ blocks apart and about 11 apart on average (was: any column with a 6% roll, 55%
  of 9 x 9 cells held more than one trunk). Only the Woods (zone 1, 6+ blocks from a road) use the slots; the old
  low Woods trees are gone, Plains copses keep 4 blocks off the Woods border.
- **High crowns**: the lowest leaf is at least 7 blocks above the trunk's foot and 8 above the highest ground under
  the crown (`cb = max(y + 7, hi + 9)`); no tree on a cliff edge or steep bank (crown footprint spread > 5 down or
  4 up). Kinds: tall oak (crown 3.4 to 4.2), 2 x 2 redwood (crown starts 4 higher, top 18 to 24 over the crown
  base), tall spruce, white birch with gold leaves. Non-tree slots: bounce shrooms, fallen logs, stumps.
- **Clearings with trails**: one possible clearing per 120 x 120 cell (radius 14 to 24) with a mossy cairn and a
  lantern in the middle and a flower ring; a 3-wide path (planks over streams) runs from its rim to the nearest
  road. 17 clearings on the built map, every one with a trail (1140 trail blocks). Megas keep 9 blocks from them.
- **Camera**: no camera change was needed, so `updateCamera` is untouched: with 8+ clear blocks under every crown a
  camera at 7 m behind and up to 3 m over the hero stays below the leaves.
- `navcheck.mjs --strict` passes: 0% of Woods land columns with leaves 1 to 6 blocks up (phase 1: 27%), 0 crowded
  9 x 9 cells (phase 1: 55%), every clearing joined to a road. Also 0 / 0 on seeds 1 to 3.

### 16.2 WP-B2 Wide caves (`js/world/caves.js`, the cave branch of `genChunk`)

- Tunnels are carved with radius `max(5.4, 5.8 + 0.4 x wobble)` (was about 2.5 to 4); the ceiling over the path
  and its sides is at least 8 (`HEAD_MIN`). Decor stays off the path and its sides (`SIDE_R` 5.5); no ore veins in
  the mouth trenches.
- Wayfinding: the path floor is cobble with a glow-moss centre line (`CK_LINE`); lanterns hang from the ceiling
  every 10 blocks on alternating sides (`CK_LAMP`, 24 on the map); nothing is placed in the mouth trenches.
- `questcheck.mjs` section 8 measures every tunnel path cell by walking the floor across the tunnel: **660 cells,
  narrowest 9.0, lowest headroom 8** (widths: 9: 44, 10: 27, 11: 189, 12: 211, 13: 101, 14: 41, 15+: 47). Phase 1
  measured the old way: 435 of 2071 path cells narrower than 9, 139 lower than 7.

### 16.3 WP-B3 The leash (`js/mobai.js`, call sites in `updateMob`, `spawnMobs`, `damageMob`, projectiles)

| | wild monster (`mob`) | mini boss |
|---|---|---|
| gives up when the hero is farther than | 20 blocks | 30 blocks |
| or when chasing without a hit for | 8 s | 15 s |
| or when farther from home than (and no hit for 2 s) | 32 blocks (40 at night) | its den area (homing, as before) |
| after giving up | walks home at 1.2x, heals 20% of max HP per second until full, fades if not home in 10 s | walks home; full heal after 8 s with no hero within 26 |
| calm (no re-aggro) | 6 s | 6 s |

- A hero on a mount is noticed by wild monsters only within 6 blocks (on foot 14).
- Spawning: no spawn within 40 blocks of a give-up for 8 s, and none in the 90-degree cone ahead of a hero moving
  faster than 5 blocks/s.
- Not leashed: practice and synergy dummies, bound summons, rift and arena stage monsters, decoys, anything in the
  Arena; big bosses keep their area rule (homing + `blinkHome`).
- Healing shows as green `+N` numbers about once a second, "Healed" for a mini boss.
- `tools/leashcheck.mjs` (new, game-time based): day, night and mounted chases (give-up at about 4.6 s / 5.5 s /
  2.8 s, walks home, heals to full, no re-chase, no new chase within 8 s), a mounted hero unnoticed at 10 blocks,
  a hero on foot noticed at 10, and a mini boss that gives up and heals fully.

### 16.4 WP-B4 The other dimensions (`js/world/sites.js`, `terrain.js` `carveSamples()`)

- **Crossings** (`buildCrossings`, listed in `world.crossings`): marble bridges with crystal rails over the Glimmer
  chasm (2 on the map, spans 24 and 26), sandstone stairs down into the Dry Wash canyon (2, on alternating sides).
- **Mountains**: fence railings on road edges where the ground falls 5+ blocks within 12 (230 rail blocks); the
  wind vents have a red flag pole beside them.
- **Frost**: a snow-lantern waypost every 48 road blocks (173).
- **Crystal**: each warp prism has a sign "Warp to ...". **Shadow**: obsidian posts with purple crystals every 16
  road samples, alternating sides.
- **Sand**: quicksand keeps 8.5 blocks from a road's centre (6 from its edge).
- **Signposts** stand on a level 3 x 3 cobble base next to the road (no more signs on slopes).
- Rivers: the 7 road crossings already had bridge decks from phase 1 (checked), so nothing new was needed there.

### 16.5 Saves

- Saves carry `wp: 2` (world patch). A phase-1 save (`wp` missing or 1) drops its dug/placed blocks once, because
  trees, clearings and cave walls moved. `teleport()` steps aside up to 3 blocks before lifting the hero when the
  ground spot is blocked, so an old position inside a new trunk or cave wall ends up next to it, not on top.

### 16.6 Performance (perf.cjs, start in Valley City, swiftshader, 2 runs)

| | before (phase 1) | after |
|---|---|---|
| title / play / loaded (ms) | 4882, 2994 / 1123, 878 / 1248, 983 | 3235, 3298 / 843, 946 / 967, 1067 |
| frame median / p95 (ms) | 51.3, 47.7 / 75.9, 57.2 | 53.5, 54.4 / 62.9, 65.5 |
| triangles / draw calls | 186.9 k / 271 | 196.5 k / 274 |
| JS heap | 96, 93 MB | 93, 94 MB |
| download | 4834 KB, 76 files | 4869 KB, 77 files |

### 16.7 Open items

- Only 2 chasm bridges and 2 canyon stairs fit the spacing and rim rules on this map; more need a looser rim rule.
- The mounted-notice step of `leashcheck` failed once in about 8 runs on swiftshader (not reproduced since; the
  test now prints why the wolf noticed if it happens again).
- The forest start view in perf was not measured separately (the perf run starts in the city).


## §17 Phase 4 city built (2026-12-12)

World version 7 (`WORLD_VERSION` in `js/world/layout.js`). The castle and the old walled town are untouched; a new
outer ring of districts, a new outer wall and a wider moat were built around them.

### 17.1 Size

| | before (world 6) | after (world 7) |
|---|---|---|
| inner wall (the old town wall, kept as the castle ward wall) | octagon 66..70 | same (`C_IN0`, `C_IN1`) |
| outer wall | — | octagon 132..137 (`C_WALL0`, `C_WALL1`), 4 gates with 12-wide gatehouses, round towers at the corners and along each side |
| moat | 70..86 | 140..156 (`C_MOAT0`, `C_MOAT1`), stone bridges with piers at the 4 gates |
| city edge | ~86 | 160 (`C_R`); city box 318 x 318 |
| ground inside the walls | 14,435 m² | 57,738 m² (4.00x) |
| `CITY_RESERVE` | 170 | 200 (re-baked: 73 roads, 0 failed, 10.8 km; every site stays >= 244 from the centre) |

The keep is the same block for block: a hash of every block within 21 of the centre (y -2..60) is equal before and
after (`7f8f00d7c189e9b7`).

### 17.2 What is in the ring (js/world/city.js `buildDistricts`, js/world/city/lots.js)

- Streets (`streetAt`): an inner ring street just outside the old wall, 4 avenues from the inner gates to the outer
  gates, an outer ring road (98..104), 4 diagonal lanes and a lane along the wall.
- 6 named districts with their own house palettes (Lantern Lanes, Crafts Quarter, Market Row, Grove and Farms,
  Riverside, Old Town) and
  76 houses placed on a grid by `placeLots` (every door has a path to a street); none can be entered.
- Market Row stalls on the south avenue, Silver Pond with a dock (west), the chicken yard and coop (south-west), the
  sawmill yard and weaver (east), the Old Town library (north-west), 3 small parks, up to 36 trees, lamps.
- The Heroes' Hall (east of the Fountain Plaza, where Heroes' Row stood): bunks (sleep = the old home rest), the
  Wardrobe mirror wall, a storage chest + stash, the kitchen pot, and a trophy alcove for each of the 8 heroes.
- The fountain is a three-tier fountain on the same footprint; SPLASH heals fully (30 s cooldown).
- Carriage: 5 stops (Fountain Plaza and inside each outer gate). RIDE opens a menu; the ride is free and instant.
- Fairground plaza for the fun fair: a flat paved 60 x 49 square just outside the inner north gate
  (`FAIR` in city.js: x -30..29, z -127..-79 from the centre; `world.city.fair = { x, z, w, d, y, x0, z0, x1, z1 }`).
  It sits in the new ring because the old inner ward has no 60 x 50 free space without moving Rowan's hall and the
  Rift Gate. No lots, trees or walker loops cross it.

### 17.3 Townsfolk and animals

- `js/townsfolk.js`: up to 40 walkers on looping paths (`world.city.walks`), position = pure function of the clock
  (every player sees them at the same place, no network). One InstancedMesh; at most 24 shown (12 on phones), only
  within 60 blocks; animation within 30. No raycast, never block doors. HELLO when close (not while fighting).
- `js/animals.js`: dogs, cats (on perches) and chickens (yard) from `world.city.pets`; at most 12 shown (10 on phones)
  within 45 blocks, one InstancedMesh. PET shows a heart and plays an existing sound; dogs follow you a little; the
  "Best Buddy" sticker is for petting 10 different animals (`P.journal.pals`).

### 17.4 Saves

- `P.home === 'home'` becomes `'village'`: everyone wakes / respawns at the fountain (`world.spawn`, unchanged).
- A world-6 save (`migrateCity`): a hero who was in the Valley wakes at the fountain; one in another dimension at
  its town waystone (if the story reached it). Placed blocks within 200 of the centre (homes included) are refunded
  to the block bag with a toast. Nothing outside the city moved.
- Older saves (world 5) still go through `migrateWorld` as before.
- Angler Gilly moved to the south bank of the new outer moat; every other NPC stands where it stood (the old town
  is unchanged). The City map tab shows the new places and district names.
- `server/gm.php` offline teleport writes `wv: 7`. Realms are split by `wv` (api.php JOIN), so world-6 and world-7
  clients never share a realm.

### 17.5 Performance (phone 844 x 390, swiftshader, city/perf.cjs, two runs each)

| | before | after |
|---|---|---|
| boot to title | 3660 / 3922 ms | 3662 / 3751 ms |
| download | 4834 KB, 76 files | 4885 KB, 79 files |
| play / chunks loaded | 1129-1206 / 1262-1475 ms | 970-1116 / 1099-1246 ms |
| frame median / p95 (12 s run) | 60.3-66.1 / 79.8-83.9 ms | 51.9-58.5 / 65.9-76 ms |
| draw calls / triangles | 271 / 186,932 | 256 / 185,882 |
| JS heap | 95-96 MB | 96 MB |

(Software GL: absolute frame times are much slower than an iPhone; compare only before vs after.)

## 18. Fair built (phase 5: WP-E1, E2, E4 and emotes, 2026-12-12)

The Castle Fair: a fairground on the city's fair plaza north of the castle (the keep itself is unchanged).

- **Anchor.** `js/world/fairground.js` places everything from one anchor. With the 4x city it is the centre of the
  city's fair plaza `world.city.fair` (60 x 49, just outside the inner north gate): `buildFairground(this, cx, cz, y, add,
  plaza)` takes the plaza as its 6th argument, or reads `world.city.fair` if that is already set when it runs. Without a
  plaza it falls back to `FAIR_OFF = [17, -48]` from the keep centre (inside the old ward). `fairAnchor(world)` follows the
  same order. The layout fills the whole plaza (`FAIR_RECT`, 58 x 47 inside its brick edge): the Starwheel on its fenced lawn at the north end (paths round it to the outer north gate), a promenade from a "Castle Fair" arch at the inner gate up to the wheel's gate, the carousel west of it and the Fishing Pond east, the booths (Hoop Toss, Star Gallery, Prize Booth, Slime Derby, Bell Striker) in one row across the south half with their counters facing the gate, six benches, lanterns, lawns with trees.
  `city.js` has one import line and one call line, after its own buildings, so the fair clears its rectangle. It fills
  `world.fair` (wheel, carousel, booth stands, benches, signs, bell) and `world.npcSpots.fairkeeper`. Voxels only: paving,
  fences, booths, the bell pole, lanterns.
- **Models** (`js/fair.js`): one shared vertex-colour Lambert material with a shader patch (`aFx`: night glow for the bulbs,
  carousel animals bobbing in the vertex shader). Starwheel (24 blocks across, 10 instanced gondolas, about 1,800
  triangles, one turn every 90 s of wall-clock time so every hero sees the same angle), carousel (8 original box-built
  ponies, slimes and drakes, 24 s a turn), benches and sign posts merged into one static mesh, all signboards one textured
  quad mesh. 5 draw calls for the whole fair; animated only when the camera is within 170 blocks, hidden past 300.
- **Rides.** Board the wheel at its gate (the gondola nearest the bottom; a party member already riding is joined in the
  same gondola), the carousel from its edge, benches with SIT. Seated like a mount, no fighting, step off any time (the
  wheel puts you back at its gate). The camera orbits as usual and pulls back on the wheel. Network: `ride: [kind, i, seat]`
  in the player state; other heroes are posed in their seats locally. The carousel plays its own music-box waltz ('fair').
- **Booth games** (`js/minigames/*.js`, one file each, a small host API from `js/fair.js`, one compact panel; the HUD dims
  like fishing): Hoop Toss, Star Gallery (balloons in the booth, element bolts), Fair Fishing Pond (the fishing reel bar),
  Slime Derby (tap on the drum beat; no bets), Bell Striker (rings the real bell for everyone).
- **Tickets** (`js/fairdata.js`, `P.tickets` + `P.fair` in PERSIST): finish = 1, good score = 2, great = 3; +2 for the
  first game of the (real) day, +1 when a party member is at the fair; at most 30 a day (then "play just for fun").
  Coins never buy tickets; prizes cannot be sold.
- **Prize Booth** (Fair Keeper Wren): fixed prices, all on show: 3 hats (helmets with their own looks), 3 balloons and
  3 plushies (carried, shown to others as `fh`), 3 emotes, 3 photo frames (the fair camera: a framed picture to save),
  Companion Treats, Fair Fireworks (used from the Bag; others nearby see them). All in the Item Catalogue (tab "Fair
  prizes", source "Castle Fair, Prize Booth").
- **Emotes**: key 7 or the smile button (touch, in the city): wave, cheer, dance, sit, high five, bow, plus prize emotes.
  Sent as `em: [id, seq]`. Sit snaps to a bench within 4 blocks; a high five needs two heroes within 2 blocks, facing
  each other, picking it within 3 s.
- Quill: one optional fact ('fair') the first time near the fair; no lesson.
- Test: `tools/faircheck.mjs` (two heroes: rides, every game's tier, the daily cap, prizes, emote sync, high five, firework).
- Still to do (section 7): hedge maze, Ward Race, Tug of Ropes, Bard's Beat, library riddles, telescope, a fixed photo
  spot (the frame camera works anywhere for now).

## 20. Lava field built (phase 3, WP-C4, 2026-12-12)

The owner's ask: 95% of the Lava dimension is lava, with eruption debris falling from the sky (marked on the
ground first). Owner decision: towns, site islands and basalt causeways are the 5% of dry ground.

### 20.1 Shape (js/world/terrain.js, zone 7 paths only)

- `zoneH` case 7 sits at 19 to 21 (under `LAVA_LVL` 23) everywhere except rare basalt islets (`ISLET` 0.8 of a
  noise, 25 to 27 tall). The lava coast meets the sea at a 25-high shore; the old wide rim is now one 27.5-high
  ledge on the other zones' cells that touch zone 7 (`RIM7`), so no lava spills into a neighbour.
- Mount Cinder (`cinderFlow`): six winding lava streams run down the cone below the crater; the crater, the Magma
  door and the sites on the slope stay dry. The cone is about 77% lava.
- Causeways: inside zone 7 a road over lava is a raised path, `ROAD_W` wide plus a 1-block kerb (`TAG_KERB`,
  obsidian with a few magma blocks, `js/world.js`), with no lava on top. Site pads blend in 4 blocks
  (`layout.js`), and the island under a sunk site is r + 5 (was r + 16). Ashfall Ridge mesa is 27 wide (was 36).
- Five new roads link the shrines 36 to 40 (appended to `EDGES` after the v3 roads, so no old road changes its
  seed). Geysers stand on the kerb (36, every 34 samples); the signposts and wayposts move closer to the road.
- `js/world/baked.js` was rebaked. Only the zone 7 roads and the camp2 > camp7 road changed. 62 chunks outside
  zone 7 differ by a few blocks: a Woods clearing trail ends at every second road sample, so longer zone-7 roads
  move a few trail ends by one sample (MOSSGRASS to PATH, 3 or 4 blocks).

Coverage (`node tools/eruptcheck.mjs`, 1 m² = 1 column, zone 7 land only):

| part | m² | lava |
| --- | ---: | ---: |
| whole zone | 264,400 | 88.9% |
| towns (r + 12) | 5,056 | 29.9% |
| site islands (r + bl + 6) | 14,512 | 46.8% |
| causeways (within 3.8 of a road) | 8,288 | 13.9% |
| open field | 236,544 | **95.4%** |
| of which Mount Cinder (r < 75) | 16,024 | 77% |
| open field without Mount Cinder | 220,520 | 96.7% |

### 20.2 Eruption debris (js/hazards/eruption.js)

- No network: everything comes from the wall clock and a hash, so every client sees the same rocks. A 4 s tick
  `k`, 24 x 24 cells, `hash2(i, j, k)`, P 0.06 (0.18 in a surge). Each rock starts within the tick (up to 1.2 s
  spread), shows a red ring that fills for 2.5 s, a shadow that grows and a glowing rock that falls in from the
  volcano's side for the last 0.9 s. A cooling magma mark stays for 6 s. All of these are effects: no blocks change.
- Fair rules: there are no rocks on flat (site) ground, in the sea, inside any safe circle (a town r + 12, an outpost or
  altar r + 6, lairs, the arena, waystones r 6, the Magma door, geysers; 56 circles) widened by the 2.5 ring radius,
  or within 4 blocks of an earlier rock in the same tick. A hit counts only if my hero saw the ring for at least 1.5 s,
  once per rock, within 3 blocks up or down. A roll dodges it. There are no rocks during a boss fight (the boss bar), a ritual
  wave, the arena or a special place, near a downed teammate (3 + R), or in the first two minutes on the field
  (`P.counts.lavaT` < 120 s halves the rocks, as a subset of what others see).
- Hit: 8% max HP (half with Ember Ward Tonic or Magmaward Helm), a 2 s burn (none with the ward), knockback 6
  and a small hop.
- Surges: every 180 s. A rumble starts at 155 s (toast "Mount Cinder is waking! Watch for red rings!", a shake and
  the `rumble` cue), then 20 s of surge from 160 s (toast, sky tinted red, 3x rocks).
- Rates (eruptcheck, one hour): 28,161 rocks over the zone (469/min). A rock lands within 20 blocks of a spot on
  the open field every 33 s (every 11 s in a surge), and within 40 blocks every 9 s (every 3 s in a surge).
- Sounds: `debris` (a rising whirl with a wind tail) and `rumble` (a low earth rumble with booms and thunder) are
  cues in `js/sfxcues.js` built from existing clips. `js/sfx.js` has generated fallbacks. Impact uses `impact` fire.
- Phones: 5 InstancedMesh (ring, fill, shadow, rock, mark; 24 each), so at most 5 extra draw calls, and none when
  no rock is near. The plan for a tick is computed once and cached.
- Quill: the optional fact `eruption` (js/lessons.js) is shown the first time a ring is near.

### 20.3 Lava bounce (js/hazards/lava.js)

- `LavaGuard` remembers a dry spot every 0.2 s. After 0.6 s in lava without heat protection, the hero is thrown back
  to it (or the one before it, the nearest dry spot within 24 blocks, or else the respawn point). The bounce costs
  15% max HP plus a short burn. With Ember Ward Tonic or Magmaward Helm the hero wades as before (1.3x).
- Mobs spawn on dry ground in zone 7 (`drySpawn`), and walkers still avoid lava (lavaOk).

### 20.4 Saves

- `WORLD_VERSION` is unchanged (the city branch uses 7). A save standing in what is now lava wakes at the Lava town
  waystone (`wakeSpot` in `applySave`, toast "The lava has risen! ..."). `WORLD_PATCH` is unchanged, so block edits
  made earlier the same day in zone 7 are kept (they may float over lava).

### 20.5 Checks

- `tools/eruptcheck.mjs` (new) replays an hour of ticks and checks the warning time, zone/flat/sea, every safe circle,
  the per-tick spacing, that a plan does not depend on the window, the rate bands and the grace. It then prints the
  coverage table above and fails if the open field is under 95%.
- `tools/questcheck.mjs` also walks to every zone 7 site on dry ground.
- Perf on phone emulation (844 x 390, software GL, 6 s, 3 runs each). Draw calls: causeway 490 to 524 (HEAD 501 to
  504), Mount Cinder 84 to 104 (HEAD 74 to 79, the extra calls are the rings), town 480 to 493 (HEAD 483 to 508),
  surge 161 to 184. FPS on a causeway 14 to 22 (HEAD 14 to 19). Software GL is noisy; there is no clear change.
- Open: a ring on bright lava reads less clearly than on stone. Old edits in zone 7 can float.

## 19. Sunken Sea built (phase 3: WP-C1, C2, C3)

The Water dimension (zone 3) is now deep sea everywhere except Port Coral. What section 3 planned, as built:

### 19.1 Terrain and air (js/world/terrain.js case 3, js/world/layout.js, js/world/sea.js)

- **Floor**: y 4.4 to 14.6 (base about 8.6, reef ridges up to 14.6, deep hollows down to 4.4), water to y 20 (`SEA`).
  Zone 3 sites (except Port Coral and the lighthouse islet) carry `s.sea`; the guardian altar, the outpost and the
  temple carry `s.dome = 22` and sit on a pad at y 3, the others on the sea floor (y 5 to 12). The questcheck rule
  "no site under water" skips `s.sea` sites. Sea stacks (flora) are gone from zone 3.
- **Roads**: every road edge touching a sea site moved from `EDGES` to `SEA_TRAILS` (13 trails), so the road A* no
  longer paves the sea; Port Coral keeps its causeway road. `node tools/worldbake.mjs` re-run (65 roads).
- **Air pockets** (`world.sea = makePlan()`, pure: the same on every client and in the tools):
  - Port Coral (radius 40, the dry island), 3 big **domes** (radius 22, 15 high, glass with sea-glass ribs, 4 doors
    3x3 at floor level): **Shipwreck Cove** (guardian arena), **Driftwood Bell** (the outpost, was "Driftwood Isle";
    waystone post3 inside), **Temple of Water**. The floor inside a dome is dug down to the dome's level and a ramp
    of water leads down through the higher sea floor to every door.
  - 9 **air bells** (radius 7, 6 high, a lantern inside) along the trails: a new bell wherever the trail is 80 blocks
    (`bellGap`) from the nearest air's edge, bells within 32 blocks are merged, and any sea site further than 30 from
    air gets one beside it. **Longest swim between two airs on the way to anything: 103 blocks** (max allowed
    `airGapMax` 130); furthest zone 3 target from air: 39 blocks (the Kraken's tide pool).
  - **Bubble trails**: a red buoy with a sea-glass light on the surface every 16 blocks and blue sea-glass lantern
    posts on the floor every 8 (alternating sides), from 4 **docks** (palisade gap + plank pier) out of Port Coral.
  - 17 **bubble vents** on the floor beside the trails, 45 apart: they top air up to **half** only (never a full breath).
  - Floor decor per chunk (`seaDecor`): kelp forests, coral, glow moss, sea glass; ~17 **wrecks and ruins** (one try
    per 96-block cell, never on a trail, site or special area).
  - **Bubble Tap** on Port Coral's first dock (one free Bubble Brew per real day) and a **brew kiosk** in Driftwood
    Bell (30 coins).
- World queries: `seaAirAt`, `seaSafe` (domes and bells are safe places: no spawns, monsters fade inside),
  `nearestAir`, `seaSpot`, `seaVentAt`, `seaOpen`, `seaWake`.

### 19.2 Survival (js/survival.js, split from main.js `updateSurvival`)

- main.js keeps potion timers, wings and heat (the lava work hooks in beside the heat code, marked with a comment);
  `SW.water(dt)` owns air. Air 15 s (30 with the Pearl), refill 6/s at the surface, 8/s in Abyss vents.
- **The swell**: in the open sea (zone 3, 4+ deep, off the road, outside Port Coral's 60-block lagoon) a hero who
  cannot breathe underwater is pulled down (feet kept below y 19.1, head under). One breath carries ~57 blocks and
  the gaps are 53 to 103, so the sea needs a **Bubble Brew** (or Diving Goggles).
- **Bubble Brew**: 30 coins (was 45), 120 s; Captain Marlo gives 3 on the chapter's first talk step; Port Coral shop,
  the Driftwood Bell kiosk, the Bubble Tap (1 per day). Swimming with breath is 1.45x faster: one brew covers about
  660 blocks. Warnings at half and 20 s left name the nearest air and its direction.
- **Rescue bubble**: when drowning takes health below 30%, the hero is carried to the nearest air (3 s safe), at most
  **once every 3 minutes** (owner decision). The time is saved (`s.sw.b`, wall clock), so a reload does not reset it.
  After that the normal 12%/s drowning applies.
- **Monsters**: Stinger Jelly and Tide Serpent swim (jelly basic attack is now a sting: a slam cannot hit a swimmer);
  Reef Crab, Drowned Sailor and every other zone 3 walker (`floorWalk`) sink and walk the sea floor. Swimmers near
  the hero are capped at 6. Swimmers spawn between the floor and 2 below the surface.
- **Phones**: chunk radius 3 while deep under the open sea (4 otherwise); chunks past it are hidden.
  Measured on phone emulation (844x390, software GL, so only the ratios matter), before -> after: open sea
  16.3 -> 19.3 fps, 567 -> 530 draw calls, 266 k -> 207 k triangles; sea floor 15.3 -> 19.2 fps, 582 -> 560 calls,
  260 k -> 208 k triangles; Port Coral 17.8 -> 17.0 fps (same view distance, a few more blocks).
- Not done from the plan: floor walking with special gravity while breathing (a hero with a brew simply swims and
  can stand on the floor); a "deep glow" light term was not needed (the floor at y 4 is sky lit through the water).

### 19.3 HUD

- The air dots are replaced by `#airBar`: a horizontal air line, a thin green Bubble Brew line with its timer (m:ss),
  and an arrow + name + distance to the nearest air when air (under water) or brew time is below 40%. It sits in the
  left column right under the hero panel, in the normal flow: the quest box moves down (its text clamps to one line
  on phones), so no other element covers it. On phones the zone banner is kept narrower while the bar shows.
  Checked at 844x390, 667x375 and 1280x720 (tools/divecheck.mjs).

### 19.4 Saves and compatibility

- No `WORLD_VERSION` change (positions and ids are the same; only zone 3 terrain changed). Saves carry `sw`
  ({ b: last rescue time, t: Bubble Tap day }). A save without `sw` (from before the Sunken Sea) standing in what is
  now deep water outside any air wakes at Port Coral with a toast.

### 19.5 Tools

- `tools/questcheck.mjs`: section 9 breath budget (every air linked to Port Coral with swims of at most 130 between
  airs, every zone 3 target within 65 of air); the walk test can now dive from the surface.
- `tools/divecheck.mjs` (new, playwright): the Port Coral to Shipwreck Cove dive on one brew with the real controls,
  the swell and the calm lagoon, the rescue bubble and its 3-minute rule, the air bar at three sizes, an old save in
  deep water.
