# Bestiary — bosses and their abilities

Every **guardian** (zone boss), **mini boss**, **temple avatar**, **titan** and the **Rift Horror** has a kit of
three to five named *signature abilities* on top of the `moves` it already rotates through (`data.js`). Kits live in
`js/main.js` (`KITS`, `MINI_KITS`, `AVATAR_KITS`, search for "boss signature abilities"); the effects are in `js/fx.js`
(`mobFx` kinds `windup`, `ringWarn`, `shockwave`, `spikes`, `strike`, `whirl`, `nova`, `vortex`, `phase`, `meteorHit`);
the transformations are in `js/models.js` (`mkRegalia`). Balance numbers stay in `data.js` / `rpg.js`; abilities only scale
the boss's own `dmg` (see the multipliers below).

## How an ability reads (built for kids to dodge)

1. **Wind-up, 0.7–1.6 s.** The boss stops, crouches (squash pose) and raises its cast orb. A spinning rune circle grows
   under it and pulls in motes, a rising whine plays, and a callout appears under the boss bar:
   **ability name** in the boss's colour with the boss's name below.
2. **Telegraph.** Every hit area is drawn on the ground the moment the wind-up starts and fills up until it lands:
   circles, lines, cones, a pulsing outer band for shockwaves, and a path strip for whirlwinds.
3. **Payoff.** Particle bursts, shock rings, spikes, a sky pillar for big blasts, a rumble or thunder sound, and
   screen shake scaled to the ability and to how close you are (≤ 0.85, decays in about half a second). Novas and phase
   changes also tint the screen briefly.
4. **Rest.** Signature abilities come every 8.5 / 7 / 5.6 s for guardians, titans and the Rift Horror (phase 1 / 2 / 3)
   and every 10 / 8.5 / 7 s for mini bosses and avatars, with the old moves in between.

Reduced motion: with the system setting *prefers-reduced-motion* shake drops to 30% and flashes to 40%; on the Low
graphics setting shake drops to 65%. FX already halves particles on phones (`Fx({ low })`).

## Ability types

| type | what happens | how to dodge | damage (× boss dmg) |
|---|---|---|---|
| `quake` | slam around the boss, then 2–4 shockwave rings roll outward | step out of the circle, **jump** each ring as it passes (or roll) | slam 1.3, each ring 0.7 |
| `leapquake` | the boss leaps onto your spot (shadow + target), then shockwave rings from the landing | run out of the target circle, jump the rings | landing 1.4, ring 0.7 |
| `star` | lines of spikes (roots, rock, ice, crystal, flame) erupt outward from the boss, a second volley in the gaps | stand between the lines, then move into the gap the first volley left | 1.1 per line |
| `rain` | 6–12 meteors / rocks / hail / lightning bolts / lobbed goo, some aimed where you are running | keep moving; every impact has its own filling circle | 0.9 each (+ pools for goo) |
| `whirl` | 2–4 whirlwinds (sand, snow, water, fire) travel in a fan across the arena | side-step out of the path strip | 0.35 every 0.5 s inside (+ slow / burn) |
| `sweep` | a beam sweeps across a wide cone, left-to-right or right-to-left | get behind the boss or outside the cone | 0.6 per beam step |
| `nova` | long 1.6 s charge, then a huge blast around the boss | run out of the big circle | 1.7 |
| `vortex` | everyone inside a wide ring is pulled to the boss, then a blast at its feet | roll (dodges the pull) or leave the ring, then run | pull 0.3, blast 1.4 |
| `walk` | a row of cannon shots walks from the boss toward you | step sideways off the line | 1.0 each |
| `barrage` | 2–4 rings of projectiles, each ring offset into the gaps of the last | weave through the gaps, or hide behind something | 0.45 per shot |
| `field` | pools of gel, poison, spores or lava land around the arena and stay for 8 s (arena hazard) | don't stand in them; fight around them | 0.4 + pool ticks / slow |
| `summon` | portal rings, then 2–3 of the zone's monsters | deal with the adds | — |
| `rush` | 2–4 chained charges, burrows or blinks, each with its own line / mound telegraph | sidestep each line | as charge / burrow |

All hit areas are ordinary networked hazards (`t:'hz'`), so every client draws the warning and checks only its own
hero. Two new hazard shapes: `r` (a ring front travelling outward at `sp`; it only hits heroes standing on the ground
where the front passes) and `w` (a circle travelling along `dx,dz` at `sp` for `lf` seconds, ticking every 0.5 s).

## Phases

At **66%** and **33%** health every champion changes phase (computed from health on every client, so party members
see it too):

- big banner *"&lt;Boss&gt; transforms! — Phase 2: &lt;title&gt;"*, a roar, an implosion of motes, then a sky pillar,
  shock dome and a spinning element crown; a knock-back shock ring (0.4×) rolls out;
- **phase 2:** a rune circle glows under it, three shards orbit it and glowing horns sprout from its head;
- **phase 3 (enraged):** a blazing crest, a second ring of red-hot shards, the enrage aura, 20% faster movement,
  shorter cooldowns, extra rings / lines / meteors in its abilities and its last abilities unlocked;
- Malgrath also swaps to his phase body (`phase` in `mobModel`).

## Guardians

| zone | boss | phase titles | abilities |
|---|---|---|---|
| 0 Valley | King Gloop, the Great Slime | Wobbling Wrath · Royal Tantrum | Royal Belly Flop (leapquake) · Gloop Rain (lobbed gel, sticky pools) · Jelly Quake (3 rings) · Sticky Floor (gel field, phase 2+) |
| 1 Woods | Mossback, the Elder Treant | Thornbark Awakens · Wildwood Fury | Root Eruption (6 root lines × 2) · Thornquake · Call of the Grove (summon) · Spore Bloom (spore field, 2+) · Falling Timber (rock rain, 3) |
| 2 Sand | Sandscourge, the Scorpion King | Molten Carapace · Sunscorch Frenzy | Sand Twisters (whirl) · Venom Volley (poison goo rain) · Tail Sweep (sweep) · Dune Ambush (double burrow, 2+) |
| 3 Water | Captain Brine, the Drowned Tyrant | Storm on the Deck · Drowned Fury | Broadside (walking cannon line) · Maelstrom (vortex) · Waterspouts (whirl) · Anchor Drop (leapquake, 2+) |
| 4 Mountains | Granitus, the Stone Colossus | Cracked Core · Molten Heart | Earthshatter (3 rings) · Avalanche (12 rocks) · Titan Leap · Fault Lines (4 lines × 3, 2+) |
| 9 Caves | Gloomfang, the Cavern Wyrm | Deep Hunger · The Cavern Wakes | Stalactite Fall (rock rain) · Tunnel Ambush (triple burrow) · Choking Spores (poison field) · Tremor (2+) |
| 5 Frost | Frostmaw, the Yeti King | Frostbitten Rage · Eternal Winter | Glacier Spikes (8 ice lines) · Blizzard (slowing whirls) · Avalanche Slam (leapquake) · Hailstorm (freezing hail, 2+) |
| 6 Crystal | Prisma, the Shard Seraph | Refraction · Shattered Halo | Prism Sweep (3 rad sweep) · Shard Nova (barrage) · Lightfall (light bolts) · Crystal Burst (nova, 2+) |
| 7 Lava | Ignarok, the Magma Drake | Molten Wings · Heart of the Volcano | Meteor Storm (12 burning meteors) · Inferno Dive (leapquake) · Flame Lines · Firestorm (burning whirls, 2+) |
| 8 Shadow | Malgrath, the Void King | The Crown Cracks · Void Ascendant | Void Collapse (vortex) · Elemental Cataclysm (rain in his current element) · Dark Star (barrage) · Shatter Realm (2+) · Oblivion Nova (3) |
| party | Rift Horror | The Tear Widens · Storm Unbound | Rift Tear (vortex) · Storm Lances (bolts) · Rift Barrage |

## Mini bosses

| zone | mini boss | abilities |
|---|---|---|
| 0 | Big Bertha | Stampede (3 charges) · Hog Wallop (quake) · Mud Wallow (gel field) |
| 0 | Queen Buzz | Stinger Storm (barrage) · Swarm Call (summon) · Honey Bombs (gel rain) |
| 1 | Old Grimfang | Feral Pounce (leapquake) · Pack Hunt (summon) · Thorn Howl (quake) |
| 1 | Mother Weaver | Silk Lines (web lines) · Brood Call (summon) · Web Rain |
| 2 | Queen Sting | Sting Rush (2 charges) · Venom Rain · Tail Sweep |
| 2 | Pharaoh Dustwrap | Sand Curse (whirl) · Tomb Guard (summon) · Sun Ray (sweep) |
| 3 | The Kraken's Claw | Tentacle Lash (lines) · Whirlpool (vortex) · Ink Rain |
| 3 | Bosun Barnacle | Cannon Walk · Keelhaul (vortex) · Deck Swab (waterspouts) |
| 4 | Stormfeather | Gale Feathers (barrage) · Tempest (whirl) · Thunder Call (bolts) |
| 4 | Boulderback | Boulder Roll (2 charges) · Rockslide · Quake Stomp |
| 9 | Morel, the Fungus King | Spore Field · Puffball Rain · Mycelium Lines |
| 9 | Old Diggory | Tunnel Rush (2 burrows) · Rock Toss · Cave-in |
| 5 | Whiteout | Frost Pounce · Whiteout Squall (slowing whirls) · Ice Claws |
| 5 | Jack Rime | Icicle Rain (freezing) · Frost Lines · Blizzard |
| 6 | The Glass Widow | Glass Web · Shard Rain · Prism Ray (sweep) |
| 6 | Facet, the Twin Mirror | Mirror Dash (blink + charge ×2) · Blade Nova · Refracted Lines |
| 7 | Cinderjaw | Inferno Rush (3 charges) · Firestorm · Lava Trail (lava field) |
| 7 | Slag, the Forge Titan | Forge Slam (3 rings) · Slag Rain (lava pools) · Molten Floor |
| 8 | The Hollow Twin | Shadow Dash · Dark Volley · Void Lines |
| 8 | Oculon, the Dread Gazer | Dread Sweep · Gaze of the Void (vortex) · Eye Rain |

Mini bosses use phase titles *Riled Up* / *Cornered Fury*.

## Temple avatars (element trials)

Each avatar now wears its element: rock pauldrons, a crystal back and stone fists (earth); a flickering flame crown,
ember plumes and molten chest cracks (fire); a tide crest, shell pauldrons and a water shimmer (water); storm blades on
its back, a feather crest and a spinning sash (wind). Phase titles *Elemental Surge* / *Elemental Fury*.

| avatar | abilities |
|---|---|
| Earth | Tremor Rings (3 rings) · Stone Spikes · Boulder Rain |
| Fire | Flame Ring (nova) · Fire Lines · Meteor Rain (burn) |
| Water | Tidal Rings · Waterspouts · Frost Rain (freeze) |
| Wind | Cyclones · Gale Blades (barrage) · Thunderclap (bolts) |

## Titans (survival-potion areas)

| titan | phase titles | abilities |
|---|---|---|
| Mawdeep, the Trench Leviathan (Sunken Abyss) | Crushing Depths · Trench Fury | Abyssal Maw (vortex) · Bubble Barrage · Trench Beam (sweep) · Pressure Burst (nova, 2+) |
| Stormcrown, the Thunder Roc (Sky Isles) | Gathering Storm · Crown of Thunder | Thunderstorm (12 bolts) · Cyclone Wings · Static Nova · Gale Feathers (2+) |
| Pyrrhus, the Molten Colossus (Magma Heart) | Magma Rising · Core Meltdown | Eruption (meteors) · Magma Rings · Molten Beam (sweep) · Lava Lake (lava field, 2+) |

Swimmers and flyers never use `leapquake` / `rush`; ground shockwaves from a flyer start on the ground under it.

## Monster body language (all monsters)

`mobModel` wraps every species animation with shared body language: slow breathing at rest, a squash while an attack
winds up and a stretch as it lands; champions crouch and lean back while charging a signature ability and spring up
when it fires (`state.sig`), and grow the phase regalia above (`state.phase`).

## Multiplayer

The monster's owner runs the AI. Everything a party member needs is sent: hazards (`hz`, including the new `r` / `w`
shapes with `sp` / `lf`), the ability callout (`bca`), the wind-up rune and phase burst (`bfx`), the phase banner
(`boss`) and projectiles (`proj`). Health is already synced, so the phase regalia appear on every screen; the wind-up
pose follows the synced cast bit. Older clients ignore the new events and shapes.

## Performance

Regalia add about five merged meshes per champion and nothing to ordinary monsters. Effects use the pooled FX shapes
and instanced particles: the largest abilities (Avalanche / Meteor Storm / Shatter Realm) peak around 80–100 pooled
shapes, telegraphs keep their priority reserve on phones, and spikes / garnish are the first to be dropped over budget.
Counts are capped (≤ 12 rain impacts, ≤ 8 lines × 2 volleys).

Measured in headless Chromium (SwiftShader, so CPU-rendered and slower than any real phone GPU) at the 844×390 touch
viewport with low quality, in the Lava arena facing the same way each time:

| Scene | Draw calls | Triangles | Median frame |
|---|---|---|---|
| Arena, no boss | 281 | 97k | 22 ms |
| Ignarok idle | 307 | 98k | 23 ms |
| Phase-3 transformation burst | 376 | 104k | 35 ms |
| Meteor Storm (largest) | 366 | 103k | 37 ms |
| Flame Lines / Firestorm / Inferno Dive | 330–400 | 100–103k | 28–32 ms |

A boss model is 10–21 merged meshes and about 0.9k–1.4k triangles. Ability effects add 25–90 short-lived draw calls,
which are gone within about two seconds. No console errors appeared in any run: all 10 guardians × 4 abilities, every mini,
avatar, titan and the Rift Horror, and a two-player session.

## Testing hooks

`window.AODB = { kitOf(m), startSig(m, ability, target), phaseShift(m, phase), KITS, MINI_KITS, AVATAR_KITS, removeMob }`.
For example, in the console next to a boss:
`const m = AOD.mobs.find((m) => m.big); AODB.startSig(m, AODB.kitOf(m).ab[0], { me: true, pos: AOD.P.pos })`.
Screenshots of the redesigned bosses mid-ability are in `docs/shots/` (844×390 touch viewport, downscaled to 640×296).
`boss-*` show guardians, `mini-*` mini bosses, `avatar-*` element avatars, `titan-*` titans and `phase-*` the phase
transformation. `peer-view-granitus-phase.png` is the second player's view of another player's boss changing phase
while it casts Earthshatter.
