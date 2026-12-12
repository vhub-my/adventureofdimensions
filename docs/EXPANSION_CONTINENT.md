# Expansion: Halcyra, the Far Continent ("The Shattered Crown")

Status: **design draft, nothing built.** Mockup: `tools/mockups/new-continent.html` (travel gate with the three
requirement meters, continent map, a heroic guardian card and a weekly goal card; phone landscape first).

This expansion adds a second continent across the sea, a new story arc after the Shadow chapter, heroic rematches of the
ten guardians, weekly goals (personal and shared by the whole server) and progression at the level cap. **The level cap
stays at 100.** Ascension ("star levels") is planned as a later phase and is not in phases 1 to 3.

Owner decisions this design follows:

- (a) A new story arc after Malgrath, **The Shattered Crown**: the Void King's crown jewel cracks, and its shards make
  twisted *Echo* versions of places, with new mini bosses and guardians.
- (b) **Heroic rematches** of the ten guardians, each with one new move, dropping the best hero gear and Companion gear.
- (c) **Weekly realm goals**: personal weekly goals plus one goal shared by the whole server.
- (d) **Ascension** star levels after 100, as a later phase only ("cap it first").
- The arc is set on a **new continent**. Players need enough **coins**, good enough **gear** and a high enough **net worth**
  to go there. The game shows each requirement, how far the player has got and how to raise it.

Everything below uses the game's real numbers (`js/data.js`, `js/rpg.js`, `js/arena.js`, `node tools/balance.mjs`). A
scratch script computed the gear scores and net worths quoted here from the real item table.

---

## 1. The fiction, in one paragraph

Malgrath's second phase is already called *The Crown Cracks*. When he fell, his crown rolled off the Void Throne. The
twins took the Jewel of Dimension, but nobody picked up the crown. Its eight-pointed jewel (one point for each guardian
the heroes beat) split, and the shards flew west over the Sunset Sea to a continent no map in Valley City shows:
**Halcyra**. Wherever a shard landed, it copied a place the heroes had saved, from memory, slightly wrong. These copies
are the *Echoes*: a meadow with glass grass, a harbour whose water runs uphill. Something on Halcyra is gathering the
shards to build a new crown. It is the crown's own echo, **Gloamcrown, the Shattered King**. The heroes sail after
the shards, mend what the Echoes twisted, and in the end seal the crown inside Halcyra's great lighthouse, the Beacon.

Tone: the same as the home story. It is brave and warm, there is nothing truly scary, and every boss is beatable.

## 2. Getting there: the Voyage Charter

### 2.1 The ship

The **Dawnstrider** is a sky-barque: a sailing ship with folding cloth wings, built by Aeris the Wingwright with
Captain Marlo's shipwrights. It skims the waves and lifts over storms. It is moored at a new pier in **Port Coral**
(Dimension of Water), the home dimension nearest the western sea. Its skipper is **Skipper Juniper**, a cheerful
navigator who talks to her compass. The charter office on the pier belongs to **Harbourmaster Odalys**, who checks
the requirements.

- **Boarding:** talk to Skipper Juniper and choose *Sail to Halcyra*. A 15 to 20 second voyage scene plays (sea, clouds,
  a whale-sized shadow under the waves, the Beacon on the horizon). It can be skipped after the first time, and it also
  covers the time it takes to build the other continent.
- **Coming back:** the Dawnstrider waits at Lanternwharf. Sailing home is free and has no requirements. A home Waystone
  Scroll on Halcyra takes the hero to Lanternwharf's inn, never across the sea.
- After the first voyage every trip is free. The requirements are checked **once**, when the hero gets the charter.
  After that, spending coins never locks a hero out. This matters most for kids, who must never be punished for buying
  something.

### 2.2 The four checks on the charter

The charter is a little "Voyage Passport" with four stamps. Each stamp is a progress meter that lights up gold when its
target is met.

| # | Stamp | Target | Why this number |
|---|---|---|---|
| 1 | **Hero of the Ten Dimensions** | Malgrath beaten and the Jewel claimed (`P.ended`). Level 100. | The arc continues the story. Halcyra's monsters are level 100. A story-only player finishes at about 97 to 100, and the last levels come fast from Shadow monsters. |
| 2 | **Coins** | Hold **60,000 coins**. The charter costs **20,000** of them, paid once. | The model's typical hero holds about 53,000 coins at the end of the story. The charter fee is the expansion's first coin sink. |
| 3 | **Gear Score** | **1,200** | A typical end-of-story hero (Star weapon and Mail at +6, Lava-shop gear, Epic Companion gear) scores about 1,218. A kid who skipped extras scores about 970 and needs a few enhances and one or two shop pieces. |
| 4 | **Net Worth** | **150,000** | A typical end-of-story hero has about 125,000 to 135,000. Adults need about 1 to 2 hours after the cap (rematches, the Arena, Titans). Kids need a few more sessions. |

Recommendation: keep stamp 1 a hard requirement. Without it a younger sibling who is carried along at level 40
would meet level 100 monsters. The level check only shows when the hero is under 100.

The numbers live in one table, `LANDS.halcyra.req = { story: true, level: 100, coins: 60000, fee: 20000, gs: 1200, nw: 150000 }`,
so they can be tuned without touching code. Future continents add their own row (for example GS 1,600 and NW 400,000).

### 2.3 Gear Score (GS)

The game has no gear score today, so this defines one. It is simple enough to explain to a kid as "every piece adds
points, and enhancing adds more":

```
item power  IP(e) = L + 6·R + 4·E
  L = level needed to wear it (it.lvl); for Companion gear 2 × its companion level (it.plvl), so a level 40 collar counts like level 80
  R = rarity 0 Common .. 4 Legendary (5 Mythic, new on Halcyra)
  E = enhancement (+0..+10; +11..+15 Echo Polish on Halcyra gear)
Gear Score = 2·IP(weapon) + 2·IP(armour)
           + IP(charm) + IP(wings) + IP(helmet) + IP(mask) + IP(boots)
           + IP(Companion collar) + IP(Companion vest) + IP(Companion charm)
  (empty slot = 0; only what is worn counts)
```

Per-slot effect a kid can understand: **+1 on the weapon or armour = +8 GS; +1 on Companion gear = +4 GS; filling an
empty slot = +70 to +120 GS.**

Reference loadouts (Leo), computed from the real items:

| Loadout | GS | Gear value (for net worth) |
|---|---|---|
| Kid at the story's end: Star weapon +4, Star Mail +3, Band of Fury, Zephyr Wings, Frost helmet and boots, Seer's Visor, Rare Companion gear | **970** | 21,900 |
| Typical at the story's end: Star +6 / +6, Aurora Wings, Magmaward / Starseer / Emberwalk, Epic Companion gear +2 | **1,218** | 53,800 |
| Adult about 1 h after the cap: Malgrath's guardian weapon +8, Mail +8, Heart of the Storm, Celestial Wings, Companion gear +5 | **1,330** | 76,800 |
| Today's maximum: everything +10, Arena 150 pieces, Legendary Companion gear +10 | **1,630** | 170,300 |
| Halcyra maximum (phase 3): Crownforged Mythic +15 weapon and armour, Mythic sets, Mythic Companion gear +15 | about **2,150** | — |

GS is also shown in the Bag (next to the hero's attack and health). Each region on Halcyra shows a **recommended GS**,
the way the home dimensions show a level warning.

### 2.4 Net worth (NW)

"Everything you own, in coins." It is computed on the client from the save, like `calcStats`:

```
NW = coins
   + Σ gear owned (worn, Bag, Storage)  : weapon, armour, charm, helmet, mask, boots, Companion gear
                                          → full shop price  it.price  + coins spent enhancing it (rpg enhSpent / petsyn enh cost)
   + wings                               → coins paid at the Wingwright so far (Zephyr 3,200; Aurora +7,500; Celestial +14,000);
                                           the free Glimmer / Angel wings count 0
   + mounts owned                        → their price (Strider 260, Frostwolf 1,800, Drake 6,000)
   + fishing rods owned                  → the price of every rod tier up to the current one (250 + 1,200 + 3,000)
   + Companion                           → 150 × companion level (max 7,500)
   + everything else stackable           → sell price × count  (materials, potions, brews, food, fish, seeds: 40%)
   + Arena Medals                        → 100 coins each
```

Why gear counts at **full price** but materials and potions at **sell price**:

- Buying gear never lowers net worth: coins turn into gear of the same value. A kid is never punished for shopping.
- Buying potions does lower it a little (60%), so stockpiling a thousand potions cannot inflate net worth.
- Selling never raises it. Selling gear turns it from 100% value into 40% coins, so the tips must **never** say "sell
  your gear". (Selling *drops* such as Mini Boss Trophies turns sell value into the same coins, so it is neutral.)
- No loop can raise net worth: the economy has no buy/sell or enhance/sell profit (`docs/BALANCE.md`), and enhancing counts
  at exactly what it costs.

Typical net worth at the story's end: about 53,000 coins + 54,000 gear + 8,000 mounts + 6,000 Companion + about 5,000 in
materials and rods ≈ **125,000 to 135,000**.

### 2.5 "How to raise it" (the tips under each meter)

The tips are worked out from the hero's own save, so they are always true. At most three per meter, the biggest gain
first:

- **Gear Score:** the emptiest or weakest slot ("Your mask slot is empty. A Starseer Mask (Rift Landing, 7,000) adds
  +98."); the next enhance ("Brenna can make your weapon +7 for 1,120 coins and 4 Void Ore: +8."); the Companion
  ("Keeper Fen's Royal Star Collar (90 Arena Medals) adds +40.").
- **Net Worth:** "Beat guardians again (2.5 min rest): about 2,600 coins each at level 100." "Titans drop rare
  materials worth 1,000+." "Enhancing counts in full: a +1 never lowers your net worth." "The Arena pays coins
  and medals, and both count."
- **Coins:** "Monsters in the Shadow pay about 76 coins each." "Daily bounties, the Storm Rift chest and Catch of the
  Day all pay coins." "Sell spare materials (not gear) at any merchant."

Each tip has a **Show me** button that sets the quest marker on the place (the existing `questWay` target).

### 2.6 Kid-friendliness of the gate

- The Harbourmaster speaks first ("A charter is a promise you can take care of yourself out there"). The passport is a
  goal, not a wall.
- After the ending, the quest box shows **"Next: earn your Voyage Charter (2 of 4 stamps)"** instead of a blank.
- Each stamp lights up with a fanfare the moment it is met, wherever the hero is (one toast, no pop-up).
- Quill the coach (`js/lessons.js`) gets one lesson, `charter`, that walks through the first tip.
- The meters never go backwards from spending at a shop (see 2.4). Only the coins stamp can drop, if coins are spent
  before the charter is signed.
- A rough "about how long" is **not** shown, because it would be wrong for both kids and adults. A percentage and
  "N more to go" are shown instead.

## 3. The continent

### 3.1 Size and building it cheaply

- **A world of its own**, 768 × 768 blocks (the home map is 1280). It is smaller so phones generate it fast and the
  map stays readable. Same block set, same mesher, same chunk system: `new World(scene, { land: 'halcyra' })`, with its
  own site list, and `calcColumn` picks the land's height and biome functions. Edits are saved per land
  (`edits` / `editsHal`).
- **Zone ids 30 to 36.** This avoids 10 (Keeper Fen's shop is `SHOP_EXTRA[10]`) and 20 (`ARENA_Z`). Arrays indexed by
  zone (`ZONE_LVL`, `ZONE_ELEM`, `BOSS_SHORT`, `SHOP_EXTRA`) get entries at 30 to 36, or `zoneInfo(z)` looks them up
  in a `HAL_ZONES` table. `ZONE_COUNT` and `STORY` keep meaning the home continent, so no home loop changes.
- **Echo look, one shared effect:** an Echo creature is an existing species with a glassy cyan rim and a faint
  afterimage (one transparent clone lagging 0.15 s behind). It costs one extra mesh per mob, and only for Echoes.
  Echo places use existing blocks plus two new ones: `ECHOGLASS` (see-through teal grass and leaves) and `CROWNSHARD`
  (a glowing pickup and decoration block).

### 3.2 Layout

The Dawnstrider docks on the east coast. Regions open in story order, and each has a town with an inn, merchant,
bounty board, stash and waystone, like the home camps.

| Map | Region (zone) | Echo of | Town / keeper | Might | Rec. GS | Mini bosses | Guardian |
|---|---|---|---|---|---|---|---|
| E | **Lanternwharf** (30): harbour hub, the Beacon lighthouse | — | Lamplighter Cosima (story keeper) | safe | — | — | — |
| centre-E | **Echo Meadows** (31) | Valley + Woods | Thistledown / Shepherd Oriel | I (×1.5) | 1,200 | Mirrorhog (boar) · Queen Thimble (wasp) | **Bramblecrown, the Echo Treant** (treant, glass bark) |
| S | **Mirror Coast** (32) | Water + Sand | Saltglass Cove / Diver Maelis | II (×2) | 1,300 | Captain Hollowsail (sailor) · Glimmerclaw (crab) | **Mawdeep, the Crown-Touched** (titan returns) |
| N | **Thunderspire Highlands** (33) | Mountains + Frost | Gale's End / Stormwatcher Brann | III (×2.5) | 1,400 | Rimehorn (ram) · Skyreaver (harpy) | **Stormcrown, the Crown-Touched** (titan returns) |
| SW | **Emberdeep** (34) | Lava + Caves | Slagfoot / Smelter Kova | IV (×3) | 1,450 | Gorrak the Furnace Beetle (beetle) · Ashveil Matron (wraith) | **Pyrrhus, the Crown-Touched** (titan returns) |
| NW | **Prismfall Wastes** (35) | Crystal | Lenswatch / Lensmaker Ysolde | IV (×3.5) | 1,500 | Splinter (shard golem) · Twinlight (mirror knight) | **Aurelion, the Mirror Stag** (new model) |
| centre-W, floating | **The Shattered Crown** (36) | Shadow | Last Light Camp / Warden Sol | V (×4) | 1,550 | The Hollow Herald (shadow hero) · Nullgaze (gazer) | **Gloamcrown, the Shattered King** (new model) |

Each region also has the home features, reused: two mini boss lairs, a Storm Rift, a Twin Seal vault, 5 to 8 chests,
ore (new **Echo Ore** veins) and one terrain mechanic borrowed from home, but "echoed":

| Region | Mechanic (reused code) | Echo twist |
|---|---|---|
| Echo Meadows | bounce mushrooms (`BOUNCE`) | the mushrooms are glass bells that ring when you bounce |
| Mirror Coast | quicksand + water-walk | tide pools whose water hangs in the air (swim *up* into them) |
| Thunderspire | wind vents (`VENT`) + ice | vents blow sideways along the cliff faces |
| Emberdeep | geysers + caves (`caveFloor`) | lava runs uphill in some channels (a visual flip of existing lava) |
| Prismfall | warp prisms (`world.warps`) | prism pairs swap every 30 s (shown by a colour change) |
| The Shattered Crown | low gravity (`lowGravity`) | floating islands joined by bridges of light that form as each anchor breaks |

**Might** scales Halcyra's monsters like the Arena's power multiplier: every Halcyra monster is level 100, and HP and damage
are multiplied by the region's Might. The Arena's caps also apply here: one hit takes at most 35% of a hero's health,
and a warned ability at most 60% (`HIT_CAP`, `ABILITY_CAP`). That cap is what keeps a kid with a low GS alive: they
take long fights, not instant knock-outs.

### 3.3 Monsters (cheap: recolours of existing species)

Four per region, the fourth at night, all existing `model` keys with Echo colours. There are new names but no new
models.

| Region | Species (model) |
|---|---|
| Echo Meadows | Glass Slime (`slime`) · Echo Wolf (`wolf`) · Lantern Sprite (`sprite`) · Hush Wisp (`wisp`, night) |
| Mirror Coast | Tidemirror Crab (`crab`) · Skyjelly (`jelly`, floats in the air) · Saltglass Sailor (`sailor`) · Lure-of-Echoes (`anglerfish`, night) |
| Thunderspire | Rime Ram (`ram`) · Echo Harpy (`harpy`) · Squall (`stormcloud`) · Hollow Yeti (`yeti`, night) |
| Emberdeep | Cinder Slug (`cinderslug`) · Slagshell (`tortoise`) · Furnace Beetle (`beetle`) · Ash Echo (`wraith`, night) |
| Prismfall | Lens Eye (`prism`) · Splinterling (`shardgolem`) · Facet Knight (`mirrorknight`) · Glasswidow Brood (`glassspider`, night) |
| The Shattered Crown | Crownguard (`voidknight`) · Gloamshade (`shade`) · Crown Gazer (`gazer`) · Shardspawn (`voidspawn`, night) |

**New models (4 in total):** Aurelion (a stag with crystal antlers), Gloamcrown (a hollow knight of floating crown
shards, three phase bodies like Malgrath), the Dawnstrider ship (seen from the dock and in the voyage scene), and a
small "Crown Fragment" pickup. Everything else is a recolour, a giant variant (`def.mini`) or the Echo effect.

### 3.4 The three unused bosses become story guardians

Mawdeep, Stormcrown and Pyrrhus are today the **titans** of the potion-only side areas (`SPECIAL` in `data.js`: the
Sunken Abyss, the Sky Isles and the Magma Heart side quests `abyss1`, `sky1`, `magma1`). They are not in the main story.
On Halcyra a crown shard has lodged in each of them: they are **Crown-Touched**. They are the guardians of regions 2 to 4,
with their existing kits (`docs/BOSSES.md`) plus one crown move each:

- **Mawdeep: Crown Undertow.** A ring of whirlpools walks inward. Swim *out* through the gap that glows gold.
  Arena: the Drowned Crown Trench (needs water breathing: Diving Goggles or Bubble Brew, as at home).
- **Stormcrown: Crownstorm.** Eight lightning columns light up in order around the spire top, and each warns before
  it strikes (the existing `rain` warning). Arena: the top of Thunderspire (wings or a Cloudwalk Draught to reach it).
- **Pyrrhus: Molten Crown.** Lava rises in the arena. Stand on the four basalt pillars as they rise (`safezone` from
  the Arena). Arena: the Crown Forge (heat shield: Magmaward Helm or an Ember Ward Tonic).

Each region's arena uses the same ritual kinds as home (touch, light, break, waves), so `world.arenas` and the ritual code
are reused.

## 4. The Shattered Crown: story chapters

A second quest chain, `buildEchoQuest()`, with its own save (`P.echo = { step, kc, stepT }`). It **does not touch** the
main quest or its `qv` save migrations. The quest box, hints (`applyHints`), stuck hints, compass and Quill all read
whichever chain is active (`P.ended ? echo : main`). Each chapter keeps the home rhythm: keeper, hunt, keeper, mini
boss, guardian. Each guardian gives a **Crown Fragment** (6 in all, shown in a new six-slot shards row; the home row
has 8 slots).

| Ch | Where | Steps (short) | New idea |
|---|---|---|---|
| 11 · *A Crack in the Crown* (prologue, home continent) | Void Throne → Valley City → Port Coral | Warden Sol finds the crown cracked and the shards gone west · Elder Rowan's star chart · Captain Marlo has seen "ghost ships of light" · meet Harbourmaster Odalys · **earn your Voyage Charter** (the four stamps are four steps, each a progress step) · board the Dawnstrider | the gate *is* a chapter, so it reads as story |
| 12 · *Glass in the Grass* | Lanternwharf, Echo Meadows | Lamplighter Cosima · Shepherd Oriel: the sheep went glassy · hunt 8 · Mirrorhog · ring the Glass Bell, Bramblecrown | the first Echo: Thistledown is a copy of Valley Village with its plaza mirrored |
| 13 · *The Tide That Runs Uphill* | Mirror Coast | Diver Maelis · hunt · Captain Hollowsail (an echo of Captain Brine's crew) · beat 2 waves, then **Mawdeep** | the first Crown-Touched titan |
| 14 · *Storm Over the Spire* | Thunderspire | Stormwatcher Brann · hunt · Skyreaver · climb the Spire (vents) and touch the Storm Cairn, then **Stormcrown** | flight and vents |
| 15 · *The Forge Below* | Emberdeep | Smelter Kova · hunt in the deep tunnels · Gorrak · light the 3 Forge Lanterns, then **Pyrrhus** | heat and caves |
| 16 · *A Thousand Reflections* | Prismfall | Lensmaker Ysolde · hunt · Twinlight · align 4 prisms, then **Aurelion** (a new guardian, it splits into reflections) | mirrors |
| 17 · *The Shattered King* | The Shattered Crown | Warden Sol is here, at Last Light Camp · hunt · The Hollow Herald · break the 6 Crown Anchors (one per fragment), then **Gloamcrown** · carry the mended crown to the Beacon | finale: Gloamcrown uses one signature from each guardian the hero beat, in his cycling element (Malgrath-style) |

Ending: the crown is sealed in the Beacon's lamp, and the Beacon turns gold across the sea. Back home, the jewel on
the twins' windowsill (from the first ending) now has a tiny crown-shaped sparkle inside. That last image points
to Ascension.

## 5. Heroic rematches: the Hall of Echoes

A hall in Lanternwharf with ten tall mirrors, one for each home guardian. Each mirror holds an *echo* of a guardian the hero
already beat, stronger and with one new move. Fights happen on a **sealed stage** like the Battle Arena (`SP_AR` in
`world.js`), so no new world work is needed per guardian. It reuses `arena.js`'s fight loop, party HP scaling, hit caps
and reward shape.

Numbers (from `arena.js`, reused):

- **Heroic Might ×6** HP and damage of the guardian at level 100. Hit caps 35% / 60%. Party: +60% HP per extra hero.
- **Rec. GS** shown on the mirror: 1,250 (Gloop) up to 1,600 (Malgrath).
- **Rest:** 150 s between wins, as for home guardians.
- **Weekly first win** per guardian: a guaranteed Heroic chest. Later wins that week: normal drops only. This stops the
  "ring it again" coin farm the launch review found (S1).

New moves (one each, all built from existing `KITS` primitives, so they are cheap):

| Guardian | New move | Built from | How to dodge |
|---|---|---|---|
| King Gloop | **Royal Split**: splits into three small kings that belly-flop in turn | `summon` + `leapquake` ×3 | watch the shadows, step out of each |
| Mossback | **Bramble Maze**: root lines stay up as walls for 6 s | `star` + `field` | walk the gaps, don't get boxed in |
| Sandscourge | **Eclipse Storm**: the arena dims, then 4 sand twisters | `whirl` + screen tint | follow the lit path strips |
| Captain Brine | **Ghost Fleet**: cannon lines walk in from three sides | `walk` ×3 | stand where no line points |
| Granitus | **Mountainfall**: a huge nova, safe only under the stone arch | `nova` + `safezone` (Arena) | run under the arch |
| Gloomfang | **Collapse**: 4 chained burrows, each one leaves a rock pillar | `rush` + `spikes` | keep moving, use the pillars as cover |
| Frostmaw | **Glacier Prison**: an ice ring closes in, then shatters | `quake` (r ring) | jump the ring as it passes |
| Prisma | **Hall of Mirrors**: 3 decoys, and only the real Prisma casts | `decoy` (Arena) | hit the one with the glowing halo |
| Ignarok | **Skyfire Dive**: flies up, rains flame lines, then dives | `rain` + `leapquake` | lines first, then out of the circle |
| Malgrath | **Echo of Eight**: chains three other guardians' signatures in his current element | kits of others | switch element to his weakness |

### 5.1 Heroic rewards: the best gear in the game

| Drop | Chance | Notes |
|---|---|---|
| **Crownforged weapon** of that guardian (tier 11, **Mythic**, lvl 100) | weekly chest 25%, then 4% per win | same stat pattern as guardian weapons (`w_h_tg`), ×1.25, plus the guardian's new move as a +10 finisher look |
| **Mythic Companion gear**: Gloop's Jelly Collar, Mossback's Bark Vest, Prisma's Halo Charm and so on (one piece per guardian) | weekly chest 20% | `pst` about 1.3× the Legendary pieces; plvl 45 |
| **Heroic cosmetic** (a helmet look: Gloop Crown, Brine's Tricorn, Granitus Horns…) | weekly chest 10% | looks only, so it is safe for balance and something kids chase |
| **Echo Shards** (currency) | 20 weekly chest, 3 per win | spent at the Echo Smith and the Shard Merchant |
| Renown | 300 weekly, 40 per win | see 6.2 |

Protection against bad luck: every weekly chest without a Crownforged weapon adds +5% to the next chest's chance (stored
per guardian).

## 6. Progression at the cap

The hero's level stays at 100. Power grows through gear and the Companion, and status through Renown and titles.

### 6.1 Gear tiers, enhancement, sets

- **Tier 10, Echoforged** (Legendary, lvl 100): sold in Lanternwharf. Weapon about 6,000, armour about 5,000. A small upgrade over
  Star (+10% attack and health). It gives a kid who just arrived a clear first purchase.
- **Tier 11, Crownforged** (Mythic, a new rarity 5 with a teal-gold colour): heroic drops (5.1), or crafted at the Echo
  Smith from 60 Echo Shards, 10 Crown Ore and 25,000 coins. Crafting is slow but certain, so kids are not stuck on luck.
- **Echo Polish +11 to +15**, only on tier 10 and 11: about 10k, 14k, 19k, 25k and 32k coins plus Echo Ore and Echo Shards
  (about 100k per item). This is the big coin sink. Each level adds +8% to every number (same `ENH_STEP`) and +8 GS
  on the weapon or armour.
- **Echo sets** (helmet, mask, boots, charm), one per region from phase 2. 2-piece and 4-piece bonuses, for example
  *Tidecaller set*: 2 = +10% water damage, 4 = your dodge roll leaves a healing puddle. They drop from that region's
  mini bosses and guardian, so every region stays worth replaying.
- `TIERS` gets 'Echoforged' and 'Crownforged' appended, but `TIER_COUNT` stays 10 (it means story tiers).
  `tierLevel(10 | 11) = 100`. `ENH_ORE` gets 'ore_echo' for tiers 10 and 11. `models.js` weapon and armour looks
  for wTier / aTier 10 and 11 are a recolour of the Star look with the Echo shimmer.

### 6.2 Renown (the bar that replaces XP at the cap)

At level 100 XP is wasted today. Once the hero holds the charter, **XP earned at level 100 fills Renown** instead
(anywhere, home or Halcyra). There are 20 Renown levels, and the bar sits where the XP bar was, in gold. Renown gives
**no combat stats**, so the cap stays meaningful. It unlocks:

- Lanternwharf shop stock (Echo sets at Renown 5, 10 and 15), Echo Polish +13 at Renown 8 and +15 at Renown 14;
- titles under the name tag ("Charter Captain", "Echo Breaker", "Crownmender");
- cosmetics: ship flags, pet hats and Harbour Cottage furniture (6.3);
- Renown 20 is the step towards Ascension (phase 4).

### 6.3 Coin sinks (adults pile up coins)

| Sink | Cost | Who it is for |
|---|---|---|
| Voyage Charter (once) | 20,000 | everyone |
| Echoforged gear | 5,000 to 6,000 a piece | the first purchase on arrival |
| Echo Polish +11 to +15 | about 100,000 per item | adults |
| Crownforged crafting | 25,000 + shards | steady players |
| Reforge a set piece's bonus line | 5,000 | min-maxers |
| **Harbour Cottage** in Lanternwharf, plus furniture | 50,000 + 500 to 8,000 a piece | families, kids love it (an open idea from `docs/REVIEW.md`) |
| Pet hats and dyes, ship flags | 1,000 to 10,000 | kids |
| **Beacon donations** (6.5) | 1,000 coins = 1 spark, max 10 a day | turns coins into the shared goal |

### 6.4 Weekly personal goals: the Beacon Board

There is a board in Lanternwharf and a copy in every Halcyra town. Each week (ISO week, server time, the same idea as
the existing calendar-day keys) the hero gets **3 goals** from a pool, chosen for the regions they have unlocked:

- Defeat 3 heroic guardians (any). Defeat 60 Echo creatures in Mirror Coast. Beat 4 Halcyra mini bosses.
- Close a Storm Rift on Halcyra (party). Open 2 Twin Seal vaults on Halcyra (party). Revive friends 3 times.
- Catch 5 Halcyra fish. Cook 3 meals with Halcyra fish. Open 8 Echo chests.

Each goal pays 6 Echo Shards and 150 Renown. **All three** also pay a Weekly Chest (Echo Polish materials and a 10% Mythic
Companion gear chance). Goals have a kid version: the counts shown are 2/3 of the full count when the hero's GS is below
the region's recommendation, so a slower player can still finish a week. One free **re-roll** per week.

### 6.5 The shared server goal: Light the Great Beacon

All players together fill one meter a week: **Beacon Sparks**.

- Sparks: 1 per Halcyra monster, 10 per mini boss, 25 per guardian, 50 per heroic win, 1 per 1,000 coins donated (max 10
  a day). **One player counts for at most 1,500 sparks a week**, so a few adults cannot fill it alone and every kid's
  sparks matter.
- Target: 1,000 × the number of heroes who held a charter last week, minimum 20,000. This is set by the server at the
  week's start.
- Tiers at 25 / 50 / 75 / 100%. Everyone who added **at least one** spark gets every tier's reward: 25% = 5 Echo Shards;
  50% = a weekend +10% coins buff; 75% = Beacon fireworks over Lanternwharf and every home camp; 100% = a choice of
  pet hat or a 20 Echo Shards chest, and the Beacon's colour for next week is picked by vote.
- Shown as a lighthouse filling with light, with a "You added 37 sparks!" line.

Server: a tiny addition to `api.php`. Clients send batched increments in their normal poll (`bc: n`, at most 60 per poll,
throttled server-side). The server keeps `data/beacon-<isoWeek>.json` (`{ target, total, per: { pid: n } }`) and returns
`{ total, target, mine }` every ~30 s. Nothing else on the server changes.

## 7. Multiplayer: realms and parties

- **Same realms.** Players on both continents share realms. To keep the relay's "near" filter (150 blocks) from mixing
  them, a hero on Halcyra sends network positions offset by +100,000 in x (`netX = x + land * 100000`), and the client
  subtracts it again. **No server change.** The roster shows "on Halcyra" next to the zone.
- **Party travel:** when the party leader boards, every party member who holds a charter and stands on the pier is
  asked "Sail together?". Members without a charter get a card: "Your friend sailed to Halcyra. Here is your passport"
  (their stamps). The party stays a party across continents; members far away show as "away".
- **Guest pass (open question):** a hero who has finished the story and is level 100 but has not met the coins, GS or NW
  targets may sail as a **guest** with a chartered party member. They can fight, but cannot do Echo story steps. Never
  for heroes below 100.
- **Story sync:** the Echo chain does **not** adopt a host's steps (unlike the home chain, see launch review R2).
  Kills count for each member's own step only.
- **Heroic fights:** the party leader touches the mirror, and everyone within 30 blocks is moved onto the sealed stage
  (the Arena flow). Each player rolls their own loot. The weekly first-win chest is per player.
- **Party-only content:** each region's Storm Rift and Twin Seal vault give Echo Shards, and the party quests get two
  Halcyra entries (*Crossing Together*: sail as a party; *Crown Breakers*: beat 3 Halcyra guardians as a party).

## 8. Phased build plan

### Phase 1: smallest playable slice ("Set Sail")

1. `js/halcyra.js` (new, pure, testable in node like `arena.js`): `LANDS`, `gearScore(P)`, `netWorth(P)`,
   `charterProgress(P)`, `charterTips(P)`, Might table, heroic defs for 3 guardians, Echo Meadows data.
2. Bag shows **GS** and **NW**. The **Voyage Passport** panel (ui.js) with the 4 stamps, the meters and Show-me tips.
3. Chapter 11 (prologue) and Harbourmaster Odalys and Skipper Juniper at a new **Port Coral pier** (world.js: a pier site).
4. The **voyage scene** (`scenes.js` slides, the existing skippable cutscene style) and travel between lands. The
   continent switches world instances, and the minimap and map read the active land.
5. **Lanternwharf** (inn, merchant with Echoforged tier 10 gear, Echo Smith without Polish yet, stash, waystone) and
   **Echo Meadows** (one chapter: keeper, hunt, mini, Bramblecrown), the Echo look, Echo Ore and Echo Shards.
6. **Hall of Echoes** with 3 heroic guardians: King Gloop, Mossback, Sandscourge (new moves, weekly chest, Mythic drops).
7. Save fields (section 9). Net offset for positions.

Size: about 1 land site list, 1 chapter, 1 new guardian (a recolour), 3 heroic kits. No new models except the ship
(it can be a stand-in boat for phase 1).

### Phase 2: "Tides and Storms"

Mirror Coast and Thunderspire (chapters 13 and 14, Mawdeep and Stormcrown Crown-Touched), heroic Brine, Granitus,
Gloomfang and Frostmaw, **weekly personal goals**, **Renown**, Echo Polish +11 to +13, the first two Echo sets.

### Phase 3: "The Shattered King"

Emberdeep, Prismfall and the Shattered Crown (chapters 15 to 17, Pyrrhus, Aurelion, Gloamcrown), heroic Prisma, Ignarok
and Malgrath, the **shared Beacon goal**, Crownforged crafting, Polish +14 and +15, Harbour Cottage, all sets.

### Phase 4 (later, after the owner's "cap it first"): Ascension

After Gloamcrown and Renown 20: **star levels ★1 to ★50**. The hero stays level 100, and star XP comes from the Renown bar
overflow. Each star gives 1 Star Point for small account-wide perks (+0.5% to one stat, capped), and a star badge
by the name. Designed separately once phases 1 to 3 have shown how far adults push.

## 9. Data model and save fields

All new fields are optional and fixed on load (`fixState` style), so old saves load unchanged.

```js
P.land     = 'home' | 'halcyra'                 // where the hero is
P.lands    = { halcyra: { pos:[x,y,z], ways:['wharf'], chests:{}, fog:'' } } // per-land position, waystones, chests, map fog
P.charter  = 0 | timestamp                      // Voyage Charter signed (requirements are never re-checked)
P.echo     = { step:0, kc:0, stepT:0, frags:[] } // The Shattered Crown chain (separate from P.step / qv)
P.renown   = { xp:0, lvl:0 }
P.heroic   = { [zone]: { w:0, wk:'', pity:0 } } // wins, ISO week of the last weekly chest, bad-luck counter
P.weekly   = { wk:'', goals:[{ id, have }], done:[], chest:0, reroll:0 }
P.beacon   = { wk:'', sent:0 }                  // sparks sent this week (server is the source of truth)
// save root: editsHal (world edits on Halcyra), like `edits`
```

Items (data.js, appended so `GEAR_NET` order stays valid): `w_<hero>_10`, `w_<hero>_11` (and `…_11g` per guardian),
`a_10_m/g`, `a_11_m/g`, Mythic Companion gear `pc_/pv_/pm_heroic_<zone>`, Echo set pieces, `ore_echo`, `m_echoshard`,
`m_crownfrag_1..6` (story, cannot be sold). `RARITY[5] = { name: 'Mythic', css: '#5ff0d0' }`.

## 10. Systems reused (and what is new)

| Need | Reuse | New |
|---|---|---|
| Continent terrain | `World`, mesher, sites, roads, arenas, lairs, rifts, vaults, waystones | a land parameter, the Halcyra site list, 2 blocks |
| Monsters | species models, `mobStats`, abilities, Echo recolours | Echo rim / afterimage, Might multiplier |
| Guardians | `KITS`, ritual kinds, phases, the titans' kits | 2 new models (Aurelion, Gloamcrown), crown moves |
| Heroic fights | `arena.js` sealed stage, party HP, hit caps, rewards | 10 heroic moves, weekly chest |
| Story | quest box, `applyHints`, stuck hints, compass, Quill | `buildEchoQuest()`, 6-slot fragment row |
| Economy | shops, `enhCost`, `sellPrice`, bounties, chests | GS, NW, tier 10/11, Polish, Mythic, sinks |
| Weekly | calendar-day keys | week keys, Beacon Board, `api.php` counter |
| Multiplayer | realms, party, near filter | position offset, party sail prompt |

## 11. Test plan

- **`tools/continentcheck.mjs`** (node, like `questcheck`): `gearScore` and `netWorth` against hand-computed saves
  (empty, kid, typical, max); NW never rises from a buy/sell or enhance/sell sequence (fuzz 1,000 random shop actions);
  buying gear never lowers NW; the charter targets against `tools/balance.mjs` (the typical player at the story's end
  must be within 1 to 2 hours of each target); every Echo step's NPC, lair, arena and waystone exists and is reachable on foot on
  Halcyra (flood fill, as `questcheck` does); zone ids 30 to 36 collide with nothing.
- **`tools/balance.mjs`** gains a `halcyra` section: guardian times and potions per region at the recommended GS
  (target 60 to 120 s solo, 0 to 4 potions); heroic times (90 to 180 s solo at the recommended GS, about 60 s for a party of
  3); coins per hour at the cap against the sinks.
- **Playwright** (`tools/questplay.mjs` style): get the charter with a GM-filled save, sail, check the land switch, kill,
  relog on Halcyra (position, edits, fog kept), sail home, heroic win and the weekly chest once only, week rollover,
  two players on different continents in one realm never see each other, a party sails together.
- **Phone check** at 844 × 390: the passport panel, map and hall fit with no scrolling past the fold, and frame time on
  arrival (world generation behind the voyage scene).
- **Save migration:** old saves get no `P.land` (they load as home), and a phase 1 save loads into phase 2.

## 12. Open questions for the owner

1. **Targets:** are 60,000 coins (20,000 fee), GS 1,200 and NW 150,000 right? They put a typical end-of-story player
   close to or at each target. Should adults be pushed further (for example NW 250,000)?
2. **Charter fee:** should the coins stay a holding requirement plus a one-time 20,000 fee (as here), or be holding only?
3. **Level 100 and story required?** Recommended, so no low-level sibling is carried into level 100 monsters.
4. **Guest pass** for level 100 story finishers who have not met the targets yet: allow it?
5. **Net worth includes the Companion and Arena Medals?** As proposed; remove them if it should be "stuff and coins" only.
6. **Weekly reset day and time:** Monday 00:00 server time?
7. **Shared goal fairness:** is a 1,500-spark weekly cap per player right? Should the 50% tier's coin buff exist, given
   adults already pile up coins?
8. **Names:** Halcyra, Lanternwharf, Dawnstrider and Gloamcrown are working names. ("Echo" also appears in the Crystal outpost
   *Echo Terrace*. That is harmless, but it could be renamed.)
9. **Heroic in phase 1:** start with three guardians, or all ten at once (each is mostly data plus one kit move)?
10. **Ascension later:** should Renown count from the moment of the charter, so long-time players arrive at Ascension
    with progress already banked?
