# Adventure of Dimensions: Art Direction Bible

The rules that every model, effect, icon, screen and place in the game follows, from a wooden barrel to Malgrath. Use it
before making anything new, and when a review says something "does not look like the game". Where a rule is already in
the code, the file is named. Where it is a direction we have not built yet, it is marked **(target)**.

Players: children of about 8 to 12, mostly on phones in landscape (about 844 × 390), playing with family and friends.
Everything has to read on a small screen, in a busy fight, at a glance.

## 1. The look in one line

**An animated storybook built from miniature blocks.** Toy-like voxel heroes and creatures, handcrafted places, warm
light, and magic that is calm while you explore and spectacular when it matters.

| Pillar | What it means in practice |
|---|---|
| Readable first | Big shapes and clear colour before detail. If it does not read at 40 px on a phone, it is wrong. |
| Miniatures | Heroes and creatures look like collectible painted figures: chunky, slightly big-headed, with a few crisp details. |
| Places with a story | Every dimension shows who lives there and what happened, before any text says it. |
| Calm, then spectacular | Ordinary play is restrained. Skills grow with rank; ultimates and guardians are the big moments. |
| Friendship | Co-op moments (revives, combos, shared bosses) get the warmest effects and sounds. |
| Dimensions | The one motif that is ours: fractures, floating fragments, ancient runes, light leaking between worlds. |

## 2. Shape language

Three scales, in this order of importance:

1. **Large:** the silhouette. A hero, monster or building must be recognisable as a black shape. Give each hero one
   oversized signature piece (section 5).
2. **Medium:** costume and architecture blocks: belts, plates, roofs, arches. One or two per part, not ten.
3. **Fine:** small accents (rivets, gems, stitches, runes), only around what matters: faces, weapons, doors, altars.

Rules:

- Calm surfaces next to busy ones. A plain wall makes a decorated door stand out; a plain cloak makes a gem clasp shine.
- Round and soft for friends (slimes, companions, townsfolk); sharp and angular for danger (Shadow, Malgrath, spikes).
- Guardians are at least twice a hero's height and have one feature you can see from across the arena (a crown, a
  glowing core, a sail of crystal).

## 3. Colour

### 3.1 Elements (js/data.js `ELEMENTS`)

These colours mean the element everywhere: damage numbers, auras, icons, element marks, skill effects.

| Element | Colour | Motifs |
|---|---|---|
| Earth | `#8fd14f` | rock chunks, moss, golden cracks (Leo's Ground Cracks are gold `FAULT_GOLD`) |
| Fire | `#ff7a3c` | embers, flame tongues, heat shimmer, dark crust with bright cores |
| Water | `#4cc0ff` | ribbons, bubbles, foam rings, droplets |
| Wind | `#cfe8ff` | feathers, speed streaks, soft white swirls |
| Neutral | `#dddddd` | plain white sparks |

Crystal and frost are not elements but have their own looks: crystal is violet `#b48cff` with cyan `#8ff2ff` and pink
`#ff8ab8` facets; frost is pale blue `#bfe8ff` with white shards.

### 3.2 Who an effect belongs to

The most important colour rule in combat:

- **Red and orange rings on the ground are monster danger.** Only monster telegraphs use them (hazards, eruptions).
- **Player targets and ground marks are gold or the hero's element colour,** never red (main.js new ultimates).
- **Healing is green, shields are pale blue and gold,** whoever casts them.
- Status on monsters (hero combos, js/main.js `PRIME_LOOK`): Soaked `#7fd4ff`, Frosted `#bfeaff`, Marked `#ffb03c`,
  Burning `#ff7a3c`, Launched `#c8e88a`.

### 3.3 Interface (index.html `:root`)

| Token | Value | Use |
|---|---|---|
| `--gold` | `#ffd75e` | the one accent: selection, rewards, primary buttons, focus rings |
| `--gold2` | `#c8922a` | gold's shadow and inner borders |
| `--ink` | `#f6f2e4` | text on dark |
| `--mute` | `#b3bbd8` | secondary text |
| panels | navy gradient `#232b55` to `#141a36` | every card and page |
| outline | `#10131f` | icon and figure outlines |

One accent colour on a screen. If everything is gold, nothing is.

### 3.4 Dimensions

Each dimension owns a palette: a sky, a ground, an accent and a light. The sky colours below are in js/data.js
`ZONE_INFO`. The proposed names come from the review and are **(target)** subtitles; the current names stay until we
decide to rename.

| Dimension | Proposed name | Sky | Palette direction | Accent |
|---|---|---|---|---|
| Valley | Aurevale | bright blue | golden grass, warm stone, royal blue banners | gold |
| Woods | Elderbloom | green teal | deep greens, giant trunks, glowing fungi | luminous teal |
| Sand | Sah'Ruun | warm sand | ochre, buried sandstone, turquoise tiles | turquoise |
| Water | Thalassara | sea blue | coral pinks, sunken white temples | coral |
| Mountains | Stonecrown | cool blue | grey granite, snow caps, iron chains | banner red |
| Caves | The Hollow Deep | near black | brown rock, lantern light, mineral glints | amber |
| Frost | Everfrost | pale blue | white, ice blue, aurora green at night | aurora green |
| Crystal | Prismara | lilac | violet, cyan and pink facets, impossible floating shapes | prism white |
| Lava | The Emberfall | dark red | black crust, molten orange, ash grey | molten orange |
| Shadow | The Unmaking | deep violet | fragments of every other dimension, drained of colour | void purple |

Rule: the dimension accent appears on its landmarks, its guardian and its loot, so a player knows where an item came
from.

## 4. Materials

Our blocks are flat-coloured with baked light (js/world/mesher.js: voxel ambient occlusion and sky light). Materials
are told apart by colour, value and a little pattern, not by texture noise.

| Material | How to show it |
|---|---|
| Stone | two or three close greys, a darker block in cracks, lighter top edges |
| Wood | warm browns, stripes along the grain, a lighter end-cut on beams |
| Metal | cool light grey with one bright highlight block; dark bevel lines |
| Leather | darker warm brown, a stitch line of lighter blocks |
| Cloth | the hero's colour; folds as one shade darker, never noise |
| Crystal | emissive core, lighter faceted edges, a little transparency |
| Ice | white edges, pale blue inside, an inner crack line |
| Lava | dark crust blocks over an emissive orange interior that pulses |
| Shadow | desaturated blocks, violet emissive seams, small drifting fragments |

Never put maximum noise everywhere: calm materials are what make the special ones read.

Block look rules (js/world/mesher.js, DESIGN.md "Living blocks"): every cube gets a quiet shade shift of its own (never more than about
10%, no hue jumps); tops get a bright rim and walls a lit top edge, a darker foot and soft rounded corners; ground-fill blocks (grass, dirt,
sand, snow) are bevelled only where the surface ends, so a meadow stays calm. Water has gentle ripples, a soft sun glint and white foam where
it meets land. Quality 0 keeps only the cheap parts (shade, rims, foot); never add per-cube detail that needs geometry.

## 5. Characters

### 5.1 Proportions

Keep the current toy-figure proportions (js/models.js `heroModel`): a large head, short sturdy body, readable hands
and weapon. Faces are simple: two clear eyes with a shine, no fine features. Companions (js/models.js `petModel`) are
rounder and bigger-headed again, babies more than grown-ups.

### 5.2 Hero identity

Every hero gets one signature silhouette piece that no other hero shares, a palette, and a way of standing.

| Hero | Element | Signature silhouette **(target where not built)** | Stance and personality |
|---|---|---|---|
| Leo | earth | oversized pickaxe, expedition backpack, amber goggles | eager, leans forward, curious |
| Kael | earth | broad shoulders, tower shield, heavy stone plates | planted, protective, still |
| Rokh | fire | lean, long scarf, curved bow, layered desert cloth | low and watchful, a hunter |
| Ignis | fire | heavy gauntlets, furnace on the back, bomb canisters | bouncy, reckless, grinning |
| Luna | wind | halo fragments, feathered mantle, floating ornaments | light, floats a little, kind |
| Nerissa | water | flowing robes, water ribbons, coral crown | calm, graceful, swaying |
| Zia | wind (crystal) | orbiting crystals, asymmetric cloak, geometric staff | precise, thoughtful |
| Yuki | water (frost) | compact, twin daggers, split scarf, fox motifs | crouched, quick, quiet |

Test: hide colour and gear. If two heroes look the same as black shapes, one of them needs a stronger signature piece.

### 5.3 Growing stronger

Gear tiers already change the look (js/data.js `TIERS`, Copper to Star). The direction **(target)** is five stages
that each change the silhouette a little more:

| Stage | Levels | Look |
|---|---|---|
| Adventurer | 1 to 19 | handmade gear, simple clothes |
| Explorer | 20 to 39 | proper adventuring kit |
| Champion | 40 to 59 | guardian-inspired pieces |
| Ascended | 60 to 79 | dimensional materials, small animated parts |
| Mythic | 80 to 100 | the hero's own legendary form |

Wings (js/wings.js) are soft, translucent and faint near the body so they never hide the hero. In the world they open
only in the air and fold away on the ground, while riding and under water; menus always show them. **(target)** The
high-level form should become hero-specific: Leo floating excavation plates, Luna celestial feathers, Kael floating
stone shields, Rokh sandstorm falcon wings, Ignis magma thrusters, Nerissa water fins, Zia orbiting prisms, Yuki ice
ribbons. Companions get small aura wings only while flying with their hero (main.js `petSkyWater`).

## 6. Effects

Effects are where the review found the game "samey", and where kids look most. The rules:

1. **Escalation.** Basic attack < skill < ultimate. A skill's look grows with its rank (js/data.js `skillTier`, 1 to 5).
   Ultimates are the only effects allowed to shake the screen hard or fill the view.
2. **Every effect has a shape of its own.** No two heroes share a skill shape (docs/DESIGN.md "Every skill fits the
   hero"): a rolling boulder, a bouncing shield, a buried trap, a cone of fire, a tornado, a bubble, crystal seeds, a
   shadow step. A new skill needs a new silhouette, not a recoloured old one.
3. **Never hide danger.** Player effects stay under monster telegraphs (render order and opacity). Big player effects
   fade their centre so the hero and the monster stay visible.
4. **Anticipation, impact, recovery.** A wind-up the player can see (0.1 to 0.3 s), a sharp impact (flash, hit-stop,
   shake, sound), then a short settle (dust, debris, fading glow).
5. **Element motifs** (section 3.1) carry the identity: rock and gold cracks, embers, bubbles and ribbons, feathers and
   streaks, prisms, frost shards.
6. **Ultimates are short stories** with beats a player can name. Heart of the Mountain: Leo plants the pickaxe, stones
   float, golden cracks spread, the mountain rises at 1.1 s and crashes at 2 s, then dust and fading cracks (main.js
   `MOUNTAIN`, fx.js `SK.mountain`). Every ultimate should be recognisable from a silent clip.
7. **Co-op is gold.** Revives, element combos and hero combos use warm gold light and their own sound (`stinger('combo')`).

## 7. Icons (js/icons.js)

- 48 × 48 grid, bold dark outline `#10131f` at 2.6, flat fills, one white highlight shape, element tint.
- Readable at 40 px: one subject, at most two supporting shapes (sparkles, speed lines, ground strip).
- A skill icon shows **what the skill does**, not the hero (a boulder rolling, a shield bouncing, a bubble with a
  monster inside).

## 8. Interface

- **Hierarchy.** Exploration shows: health, the hero's power chip, the minimap, the current objective and the action
  button. Everything else waits until it is needed. **(target)** In combat, quest text and announcements step back;
  health, skills, monster warnings and the boss bar step forward.
- **Type.** The system sans-serif, bold for headings and numbers. The serif italic is only for ribbon flourishes.
- **Words** (js/lessons.js copy rules): a touch line is at most 60 characters and two sentences; button words in
  capitals only when that word is on screen (ATTACK, POWER, HEAL); no "click" on phones.
- **Buttons.** One gold primary action per card. Disabled buttons say why underneath.
- **3D where it shows the thing itself:** the Bag shows the hero wearing the gear, the Companion page shows the companion
  (js/ui.js `PV`, `PP`). **(target)** Hero select as a large animated showcase.

## 9. Animation

- Idle: breathing and a small look-around for every hero, monster and companion (js/models.js `animatePet`,
  `animateHumanoid`). **(target)** A personal long idle per hero (Leo studies a crystal, Ignis juggles a bomb, Yuki
  spins a dagger).
- Moving: bounce in the body and the loose parts (backpack, scarf, ribbons).
- Hits: monsters flinch away from the blow and light ones pop back further (main.js `damageMob` knockback by weight).
- **(target)** Victory, low-health and boss-encounter poses per hero.

## 10. Lighting and atmosphere

- Three quality levels already exist (Settings, `aod_gfx`: 0, 1, 2 and auto; js/sky.js). Every look must work on 0.
- Strong but soft contrast: warm sun, cool shade, baked AO in corners (mesher.js).
- Each dimension's fog takes the sky colour so far shapes melt into the palette (atmospheric perspective).
- Night is for lanterns and windows, never pitch black for kids.
- Block edges, per-block shade and water foam are shader-only (4); they degrade by quality level, never by geometry.
- **(target)** Selective glow for magic and emissive materials only, animated grass and leaves near the player,
  light shafts in the Woods and Water.

- **(target)** Selective glow for magic and emissive materials only, light shafts in the Woods and Water.
- Living blocks (`js/life.js`, built): swaying grass tufts and flowers near the hero, per-dimension drifting motes (pollen,
  leaves, dust, bubbles, snow, embers, sparkles, wisps, fireflies) and day butterflies in the Valley and Woods. Tufts stay below
  the knee and shrink around the hero's feet and in fights so monsters and red telegraphs are never hidden. Quality 0 keeps a tiny
  grass ring and a few motes; see docs/DESIGN.md "Living blocks: living things".

- Night is for lanterns and windows, never pitch black for kids: the night grade cools the picture and lifts it about 16%.
- **Colour grade per dimension** (quality 1 and 2, js/post.js final pass, table `GRADE` in js/sky.js): Valley warm gold, Woods
  teal-green, Sand ochre, Water sea-blue, Mountains cool grey-blue, Caves near-black with warm lantern light, Frost cold
  white-blue, Crystal violet, Lava red-orange, Shadow desaturated violet. The grade stays gentle (tints under about 12%) so
  the element colours of 3.1 survive; dusk adds gold, night adds blue.
- **Bloom** (quality 2 only) on bright emissive things: ore glints, crystals, lava, torches, magic skill effects. Nothing else
  should glow, so keep non-emissive surfaces below the threshold.
- **Sun shafts and golden haze**: radial light shafts toward a low sun on quality 2, a soft haze on quality 1, strongest at
  sunrise and sunset, none at night, underground, in the Shadow dimension or under water.
- Quality 0 renders straight to the screen: no grade, no bloom, no shafts. Auto sheds bloom first, then shafts, then the grade, then shadows.
- **(target)** Animated grass and leaves near the player (js/life.js); light shafts through Woods canopies.

## 11. Places

Every dimension and every guardian arena tells its story before the fight **(target for most arenas)**:

1. Foreshadowing on the way: traces of the guardian (slime-covered trees and carts on the way to Slime Hollow).
2. A shaped arena, not a clearing: a ruin, a pit, a frozen lake.
3. The fight changes the arena.
4. After the fight the place visibly heals, and something new opens.

Barron City is the place players come home to. It already has districts, townsfolk and animals (version 2.12). New
city work should follow the review's district idea: each district a clear purpose and look.

## 12. Budgets

| Thing | Budget |
|---|---|
| A big set piece (fair ride) | under 2000 triangles; a whole attraction in 5 draw calls or fewer (tools/faircheck.mjs) |
| Aura sprites per model | 80 (js/auras.js `CAP`) |
| Wings | 2 draw calls per pair, plus 1 point cloud from tier 3 (js/wings.js) |
| Shared geometry and materials | cache and share by key; never build per frame |
| Phones | quality 0 must hold about 30 frames a second in a busy fight |

## 13. Checklist for anything new

- [ ] Reads as a silhouette, and at 40 px on a phone.
- [ ] Uses its element's colour and motif; danger is red only if it is a monster's.
- [ ] Has its own shape: not a recolour of something that already exists.
- [ ] Calm in ordinary play; big only if it is an ultimate, a guardian or a co-op moment.
- [ ] Never hides a monster's warning or the hero.
- [ ] Works on quality 0 and inside the budgets above.
- [ ] Has a test and a screenshot in its tools/*check.mjs.
