# Battle Arena — Boss Bestiary (design proposal)

A design document for the **Battle Arena**: a separate arena dimension with a huge circular stage where bosses spawn one
stage at a time, stages 1–150. Every boss here is original, built from the engine's box models and boss moves.
Nothing in this file is implemented yet. Numbers are proposals that engineers can tune with `tools/balance.mjs`.

Contents: 1. Engine building blocks · 2. Roster (61 bosses) · 3. Stage plan 1–150 · 4. Numbers · 5. Rewards

Conventions: colours are written as in code (`0xRRGGBB`). **Build** says how to make the model:
**reuse + recolour** (an existing `D('key')` species with new `color` / `accent` / `scale`), **extend existing** (copy a
species builder and add parts), or **new model needed** (a new `D()` builder, with a rough box list). *Moves* are data.js
`moves` (the boss's normal rotation). *Kit* is the boss's `KITS` entry in `js/main.js` (named signature abilities). Every
move and kit primitive below already exists unless it is marked **NEW** (six NEW moves in total, specified in §1.5).

---

## 1. Engine building blocks (what the designs map to)

### 1.1 Generic chassis (`const MOB = {…}`, js/models.js ~1335)
`blob`, `quad`, `biped`, `flyer`, `spider`, `serpent`, `golem`, `wisp`, `treant`, `drake` (= `drakeBody`, `wings:false`
makes a wingless lizard), `elemental` (has its own armour for each element: rock pauldrons, flame crown, tide fin, storm blades).

### 1.2 Builder helpers (js/models.js)
| helper | what it gives |
|---|---|
| `quadC(X, w, h, l, y, lw, o)` + `gait()` | four-legged body with `head` and `tail` pivots, leg swing |
| `bugC(X, n, o)` + `scuttle()` | many-legged body (n legs a side, tripod stepping) |
| `bipC(X, o)` + `bipMove(P,…, mode)` | two-legged body with arms and a head. Modes: 0 two-hand smash, 1 throw, 2 arms forward, 3 cast |
| `rocC(X, o)` + `rocMove()` | big bird body (beak, talons, wings) used by `stormroc` / `thunderroc` |
| `drakeBody(X, {wings})`, `mkWing()` | dragon body, wing builder |
| `yetiBody(X, king)` | shaggy ape-like biped (yeti / yetiking) |
| `gel(opacity, …boxes)` | see-through jelly material (slime, jelly) |
| `glow(w,h,d,c,…)`, `E()` (emissive box), `eyes()` | glowing shells, lit boxes, eye pairs |
| `addCrown(top, gem, royal)` | the crown worn by `def.crown` / `def.elite` monsters |
| `mkRegalia()` | the boss rune ring, orbiting shards and the phase changes at 66% / 33% HP (every boss/mini/champion gets it) |
| `mkMound()`, `mkBubble()` | burrow mound, swimming bubble |

Animation: each model returns `anim(t, moving, atk, state)` with `state = {burrow, stealth, shield, charge, cast}`.
The shared wrapper adds breathing, a squash on wind-up, a stretch on the strike and the boss crouch for signatures.
(The `pounce / spit / flap / glow` poses at ~3890 belong to `animatePet`, i.e. pets, not monsters.)

### 1.3 Special models (67 `D('key', …)` species) worth reusing
- Valley/Woods: `slime`, `kingslime` (boss), `boar`, `wasp`, `bat`, `wolf`, `sprite`, `spider`, `wisp`, `treant` (boss)
- Sand: `scorpion`, `mummy`, `sandworm`, `cactus`, `scorpionking` (boss)
- Water: `crab`, `jelly`, `sailor`, `seaserpent`, `tentacle` (mini), `captain` (boss); titans `anglerfish`, `volteel`, `leviathan` (swim)
- Mountains: `golem`, `harpy`, `ram`, `stormcloud`, `colossus` (boss); sky titans `stormroc`, `thunderroc`, `puffsprite`
- Caves: `beetle`, `cavebat`, `shroom`, `lurker`, `mole`, `wyrm` (boss)
- Frost: `sabrecat`, `yeti`, `icicle`, `mammoth`, `snowmage`, `yetiking` (boss)
- Crystal: `gembeetle`, `prism`, `shardgolem`, `mirrorknight`, `glassspider`, `seraph` (boss)
- Lava: `imp`, `hound`, `tortoise`, `wraith`, `forgetitan`, `drake` (boss); titan area `cinderslug`, `emberdrake`, `moltencolossus`
- Shadow: `voidknight`, `shade`, `gazer`, `voidspawn`, `shadowhero`, `voidking` (boss, has `def.phase` 0–2), `totem` (variants root / iceseal / anchor), `rifthorror`

Species options (`D(…, {…})`): `s` base scale, `boss`, `mini`, `fly: 'fly' | 'float'`, `swim`, `pitch`.
Def options read by `mobModel(def)`: `model, color, accent, elem ('random' ok), scale, small, crown, elite, champ, mini, phase, variant, wings`.

### 1.4 Supported boss moves (`startAct` in js/main.js ~2323)
| move | what it does |
|---|---|
| `bite` | close melee hit |
| `charge` | telegraphed line, then a fast rush (×1.3 dmg) |
| `leap` | jump onto the hero's spot (circle, ×1.3); drops a pool if `pool` is set |
| `slam` | circle around the boss (×1.5); freezes if `hit: 'freeze'` |
| `spin` | 1.5 s spinning chase, ticks ×0.45 |
| `swoop` | flying dive at the hero (×1.1) |
| `shot` / `spread` | one projectile / a fan of 7 (ring of 8 with `ring: true`) |
| `lob` | 3 arcing blobs with circles (+pools with `pool`) |
| `rockfall` / `meteor` | 6 falling rocks / fireballs (meteor burns) |
| `beam` | long telegraphed line laser (×1.4) |
| `breath` | three-pulse cone; status by element (earth/poison → poison, water → freeze, fire → burn) |
| `pull` | chain/line that drags the hero in (`st: 'pull'`) |
| `burrow` | dives under, tracks the hero, bursts out |
| `blink` | teleports behind the hero |
| `howl` | buffs nearby monsters (×1.3 dmg for 7 s) |
| `heal` | heals itself 8% and allies 25% |
| `shield` | 7 s damage shield (broken by weakness hits) |
| `summon` | 3 adds from the `summon` codes (cap 4 + 2 per extra party member) |

**Signature kit primitives** (`startSig`, ~2640): `quake` (slam + rolling rings to jump), `leapquake`, `star` (radial
spike lines, `lines`, `volleys`), `rain` (looks: `meteor`, `ice`, `bolt`, `rock`, `lob`, `elem`; `n2` count; `pk` pools),
`whirl` (travelling whirlwinds), `sweep` (rotating beam, `arc`), `nova` (big circle), `vortex` (pull-in then blast),
`walk` (line of shots marching at the hero), `barrage` (rings of shots, `waves`), `field` (lingering pools), `summon`,
`rush` (a chain of moves, e.g. `['burrow','burrow']`, `['blink','charge']`). Each can carry `st`, `el`, `col`, `ph`
(unlocks at phase 1 / 2). Phase names come from `ph: [phase2, phase3]`.

**Data flags:** `hit` (`web`, `freeze`, `poison`, `burn`, `leech`), `pool` (`gel`, `poison`, `spore`, `burn`, `lava`),
`splitAt: [0.66, 0.33]` (spawns 40% HP copies), `summon: [codes]`, `immune: [elem]`, `armor` (×0.55 from non-weak basic hits),
`shield`, `stealth`, `cycle` (changes element every 10 s), `volley`, `ring`, `bolt`, `death: 'explode' | 'split'`, `fly`,
`swim`, `still`, `hp`, `spd`, `atk` / `alt` / `altCd`.

**Statuses on heroes** (`applyStatus`): slow (web), freeze (slow + 0.8 s root), root, poison (damage over time), burn,
pull. Gear counters already exist: `poison` filter (Leafweave, Starseer), `warm` (Frostfang Helm), `steady` (no pull or
knock-back), `grip` (webs barely slow), `seer` (sees stealthed monsters). Several arena bosses are designed so these
pieces of gear shine.

**Elements:** water > fire > wind > earth > water (+ none). Wind hits set `exposeT` (+15% damage taken); earth hits can stun.

### 1.5 NEW moves proposed (6 total)
| NEW move | one-line spec |
|---|---|
| **`dive`** (flyers) | Boss climbs out of reach (untargetable 1.6 s); its shadow circle follows a hero, locks 0.6 s before impact, then crashes (circle r 3.5·√sc, ×1.6) + one `quake` ring. Built from the `leap` math and existing `s:'c'` / `s:'r'` hazards. |
| **`grid`** | 4 parallel `s:'l'` lines across the whole stage, then 4 crossing lines 0.8 s later; the safe squares in between are the answer. Lasers, roots or ice walls by `col`. |
| **`safezone`** | The whole stage is telegraphed except 2–3 safe circles (r 3); after 2.5 s everything outside is hit (×1.2). Needs one new hazard shape `s:'safe'` (an inverted circle). Teaches "find the safe spot" without memorising. |
| **`tailwhip`** | 140° cone *behind* the boss (r 5·sc, 0.7 s wind-up, knock-back). Stops "always stand behind it" with big quadrupeds. It is a `breath` cone with dx/dz reversed. |
| **`decoy`** | Blinks and leaves 2–3 copies (`hpMul 0.05`, dmg ×0.3, no summons). The real one keeps its crown gem glowing. Reuses the `splitAt` child spawn + `blink`. |
| **`dizzy`** | After a big move the boss is worn out: 3 s stun (`stunT`), a glowing weak spot opens and it takes ×1.5 damage (reuse `exposeT` with a stronger multiplier). Gives kids a clear "hit it now!" moment and shortens long fights. |

---

## 2. Roster

61 bosses: 60 in 11 families plus the grand final boss. Stage bands are first appearances (they come back later as rematches, see §3).
Scale is the model scale before the boss factor (`sc` 1.8). Arena adds (`summon`) use a small arena mob table, see §3.4.

### 2.1 Dragons

**A01 · Sparkscale, the Pocket Dragon** — fire · stages 1–20
- *Pitch:* A cheeky young dragon who sneezes sparks and thinks it is the biggest dragon ever.
- *Look:* scale 2.0, stubby and round-bellied. Body `0xe0502a`, belly `0xffd27a`, wing membranes `0xff8a3c`, glowing yellow eyes and a glowing ember tail tip `0xffe060`.
- *Build:* reuse + recolour `emberdrake`.
- *Moves:* `breath`, `leap`, `spread`, `bite` · `hit: 'burn'`
- *Kit:* Sneeze Sparks (`rain` look meteor, n2 6) · Tiny Tantrum (`quake` rings 1)
- *Signature:* After every `breath` it hiccups: a short `dizzy` (**NEW**) window. A gentle first dragon that teaches the punish window.

**A02 · Glacivern, the Frostwing Dragon** — water · stages 31–50 (champion 40)
- *Pitch:* A sleek ice dragon whose wingbeats freeze the air into falling icicles.
- *Look:* scale 2.6, long neck, tall back spines. Body `0x7ec8f0`, belly `0xe8f8ff`, spines and claws `0xbfeaff` (emissive), wing membranes translucent ice (`gel` 0.5, `0x9fe0ff`).
- *Build:* extend existing `drake`: replace back plates with 5 icicle boxes (0.1×0.4×0.1) and add `gel` panes to the wings.
- *Moves:* `breath`, `swoop`, `slam`, `lob` · `hit: 'freeze'`
- *Kit:* Hailstorm (`rain` look ice, st freeze) · Glacier Spikes (`star` lines 8) · Frozen Floor (`field` pk gel, ph 1)
- *Signature:* Phase 2 "Whiteout": it takes off and uses `dive` (**NEW**). The Frostfang Helm (`warm`) cancels most of its threat.

**A03 · Mossmantle, the Bloom Dragon** — earth · stages 41–60
- *Pitch:* An ancient garden dragon whose back is a flower meadow; the flowers bite.
- *Look:* scale 2.8, wingless and heavy. Body `0x4a7a3a`, belly `0xc8b878`, moss on the back `0x5cbf4a`, flowers `0xff7ab8` / `0xffe060` (emissive), amber eyes.
- *Build:* extend existing `drake` with `wings:false`; add ~14 small flower and moss boxes on the back (copy the `treant` leaf style).
- *Moves:* `breath` (poison), `charge`, `summon`, `heal` · `pool: 'spore'`
- *Kit:* Root Eruption (`star` lines 6, volleys 2) · Pollen Storm (`field` pk spore) · Thornquake (`quake` rings 2)
- *Signature:* Its back flowers are **adds** (arena Snapbuds). While 2 or more live, it heals. Clear the garden, then hit the dragon.

**A04 · Galequill, the Feathered Dragon** — wind · stages 61–80
- *Pitch:* Half dragon, half eagle: covered in storm-blue feathers that it fires like darts.
- *Look:* scale 2.6. Body `0x5a78c8`, chest `0xe8f0ff`, feather tips `0xfff6a0` (emissive), beak-like snout, three crest feathers.
- *Build:* extend existing `drake`: swap the wing membranes for `rocC`-style feather rows and add a crest of 3 feathers on the head pivot.
- *Moves:* `swoop`, `spread`, `blink`, `beam`
- *Kit:* Feather Storm (`barrage` waves 3) · Cyclone Wings (`whirl` n2 3) · Sky Lance (`sweep` arc 2.6, ph 1)
- *Signature:* Flies the whole fight (`fly: 'fly'`). Every third `swoop` it lands for 4 s (`dizzy` **NEW**), the moment for melee heroes.

**A05 · Twinmaw, the Two-Headed Tempest Dragon** — cycles fire ⇄ water · **mega boss, stage 50**
- *Pitch:* Two heads that never agree: the red head breathes fire, the blue head breathes rain, and the body swaps between them.
- *Look:* scale 3.2, two necks from one huge body. Left head `0xd8401c` with `0xffb040` horns, right head `0x1c6ac8` with `0x7ad8ff` horns, body split down the middle, glowing heart gem in the chest whose colour tracks the element.
- *Build:* extend existing `drake`: duplicate the head pivot at ±0.3 x; tint each half with box colours (~10 extra boxes).
- *Moves:* `breath`, `charge`, `meteor`, `lob`, `summon` · `cycle: true` (fire/water only)
- *Kit:* Steam Clash (`sweep` arc 3) · Fire-and-Flood (`rain` look elem) · Twin Roar (`quake` rings 3) · Boiling Sea (`field` pk burn, ph 1)
- *Signature:* The banner tells kids which element beats the current head. Phase 3: both heads at once, `safezone` (**NEW**).

**A06 · Solmagnus, the Sunforge Dragon** — fire · **mega boss, stage 100**
- *Pitch:* A golden dragon wearing a ring of sunlight, said to have forged the arena's first trophy.
- *Look:* scale 3.6. Gold body `0xffc93c`, dark bronze plates `0x8a5a1e`, white-hot chest core `0xfff4e0` (emissive + `glow`), a halo of 12 sun-ray boxes behind the head that spins.
- *Build:* extend existing `drake` (largest variant) + a halo pivot (12 boxes 0.08×0.5×0.08 in a ring) + chest core.
- *Moves:* `breath`, `meteor`, `dive` (**NEW**), `beam`, `shield` · `immune: ['fire']`
- *Kit:* Solar Flare (`nova` r 9) · Sunfall (`rain` look meteor, n2 12, st burn) · Corona Lines (`star` lines 8, volleys 2) · Eclipse (`safezone` **NEW**, ph 2)
- *Signature:* Three **Sun Mirrors** (totems) around the stage feed its shield; breaking them makes the shield drop for 8 s.

**A07 · Nebulith, the Star Dragon** — wind (cosmic) · stages 131–140 (champion 140)
- *Pitch:* A serpent dragon made of night sky, with real little stars twinkling under its scales.
- *Look:* scale 3.0, very long body. Body `0x1a1c48`, star flecks `0xffffff` / `0x9ff4ff` (emissive dots), nebula fins `0xb48cff` (`gel` 0.6), glowing comet tail.
- *Build:* extend existing `seaserpent` (segmented body) with two small `mkWing` wings, star-fleck boxes and `fly: 'float'`.
- *Moves:* `beam`, `blink`, `pull`, `spread`, `summon`
- *Kit:* Starfall (`rain` look bolt, n2 12, col 0x9ff4ff) · Constellation (`grid` **NEW**) · Black Hole Coil (`vortex`, ph 1)
- *Signature:* Summons 3 **Star Sparks**. Each one popped makes its next beam shorter.

### 2.2 Dinosaurs & prehistoric

**A08 · Stompjaw, the Thunder Lizard** — earth · stages 11–20 (champion 20)
- *Pitch:* A huge meat-eating dinosaur with a booming roar and tiny, angry arms.
- *Look:* scale 2.8, leaning forward. Body `0x5a6a3a`, belly `0xd8c890`, back stripes `0x3a4a24`, teeth `0xf4f0e0`, orange eyes.
- *Build:* **new model needed** (`bipC`): legs lh 0.9, lw 0.32; torso 1.0×0.9×1.6 tilted 0.3 rad; head pivot 0.8×0.6×0.9 + jaw pivot 0.7×0.18×0.8 with 6 tooth boxes; arms 0.12×0.3; tail of 3 chained pivots (0.6→0.25 wide, like `seaserpent`). About 30 boxes.
- *Moves:* `bite`, `charge`, `slam`, `howl` (roar)
- *Kit:* Stomp Stomp Stomp (`rush` q charge×3) · Thunder Roar (`quake` rings 2) · Tail Swipe (`tailwhip` **NEW**)
- *Signature:* Its roar (`howl`) buffs adds and shakes the screen. Teaches "spread out, don't stand behind it".

**A09 · Skyneck, the Mountain-Tall Longneck** — earth · **mega boss, stage 25**
- *Pitch:* A gentle giant that was woken up from a nap, and every stomp is an earthquake.
- *Look:* scale 4.0 (the biggest early boss), neck rising 3× body height. Body `0x7a8a6a`, belly `0xc8c8a8`, back spots `0x5a6a4a`, small kind face with sleepy eyes that open red in phase 3.
- *Build:* **new model needed** (`quadC` w 1.6, h 1.2, l 2.6, leg 0.5) + neck of 5 chained pivots (0.4 wide) + head 0.5×0.4×0.6 + tail of 4 pivots. About 26 boxes.
- *Moves:* `slam`, `rockfall`, `charge`, `tailwhip` (**NEW**)
- *Kit:* Earthshaker (`quake` rings 3) · Treetop Toss (`rain` look rock, n2 10) · Long Reach (`sweep` arc 2.2: the neck sweeps)
- *Signature:* Too tall to reach its head: hit its **legs** (it kneels after taking enough leg damage → `dizzy` **NEW**, head in reach, ×1.5).

**A10 · Shieldhorn, the Three-Horn Titan** — earth · stages 41–50
- *Pitch:* A frilled, three-horned charger whose giant neck frill works like a shield.
- *Look:* scale 2.8. Body `0x8a5a3a`, frill `0xd8a048` with `0xff6a2c` rim, horns `0xf4f0e0`.
- *Build:* extend existing `mammoth` (heavy quad): remove trunk/tusks, add a frill plate 1.2×1.0×0.12 + 3 horn boxes.
- *Moves:* `charge`, `shield`, `slam`, `bite` · `armor: true`
- *Kit:* Horn Rush (`rush` q charge×3) · Frill Bash (`quake` rings 2) · Stampede Dust (`whirl` n2 2)
- *Signature:* **Frontal shield:** hits from the front do half damage; after a `charge` it gets stuck in the arena wall for 2 s (`dizzy` **NEW**).

**A11 · Clubtail, the Armoured Rumbler** — earth · stages 71–80
- *Pitch:* A walking boulder of a dinosaur with a wrecking-ball tail.
- *Look:* scale 2.8, low and wide. Back armour `0x6a6458` with spike studs `0xd8d0b8`, skin `0x9a8a5a`, tail club `0x4a4038`.
- *Build:* **new model needed** (`quadC` w 1.4, h 0.7, l 2.0, leg 0.36) + 12 armour studs + tail of 3 pivots ending in a club 0.6×0.5×0.6. About 24 boxes.
- *Moves:* `tailwhip` (**NEW**), `spin`, `charge`, `rockfall` · `armor: true`
- *Kit:* Wrecking Spin (`whirl` n2 2) · Club Quake (`quake` rings 3) · Pebble Storm (`rain` look rock)
- *Signature:* Armoured everywhere except the **belly**. It rolls over (`dizzy` **NEW**) after a `spin`: that is the moment to hit.

**A12 · Snapdash and the Quickfeet** — wind · stages 81–90
- *Pitch:* A clever feathered raptor leader with a crest, who never hunts alone.
- *Look:* scale 1.8 (small but fast). Body `0x3a8a8a`, feathers `0xfff6a0`, crest `0xff5a3c`, sickle claws `0xf4f0e0`.
- *Build:* **new model needed** (`bipC` lh 0.6, torso 0.5×0.45×0.9 tilted, head 0.35×0.3×0.5, tail 2 pivots, crest 3 boxes). About 20 boxes. Quickfeet adds are the same model at `small`.
- *Moves:* `leap`, `blink`, `bite`, `summon`, `howl` · `spd: 1.2`
- *Kit:* Pack Pounce (`rush` q blink, leap, blink, leap) · Pack Call (`summon`) · Claw Lines (`star` lines 4, volleys 2)
- *Signature:* Always has 2 Quickfeet. If they are alive, Snapdash `decoy`s (**NEW**) between them.

**A13 · Tuskquake, the Ice Age Mammoth** — water · stages 111–120 (champion 120)
- *Pitch:* The oldest mammoth in all the dimensions, with tusks so long they plough the ground.
- *Look:* scale 3.2. Shaggy fur `0x6a4a38`, tusks `0xf4f0e0`, frost on the back `0xbfeaff`, icicles hanging from the fur.
- *Build:* reuse + recolour `mammoth` (bigger scale) + a few icicle boxes.
- *Moves:* `charge`, `slam`, `breath` (freeze), `rockfall` · `hit: 'freeze'`
- *Kit:* Glacier Plough (`walk`, ice look) · Avalanche (`rain` look ice, n2 12) · Tusk Toss (`leapquake` rings 2)
- *Signature:* Each `charge` leaves a line of ice (`field` pk gel), so the stage gets slippery; Frostgrip Boots (`grip`) help.

### 2.3 Sky beasts

**A14 · Hootmoon, the Midnight Owl** — wind · stages 11–20
- *Pitch:* A huge silent owl that vanishes into the dark and swoops from nowhere.
- *Look:* scale 2.4. Feathers `0x4a3a6a`, face disc `0xd8c8e8`, huge eyes `0xffe060` (emissive), ear tufts.
- *Build:* reuse + recolour `stormroc` (`rocC`), add 2 ear-tuft boxes and big eye boxes.
- *Moves:* `swoop`, `spread`, `blink`, `pull` · `stealth: true`, `fly: 'fly'`
- *Kit:* Moon Feathers (`barrage` waves 2) · Night Gale (`whirl` n2 2)
- *Signature:* **Stealth.** Its glowing eyes are always visible: kids learn to look for them. The Seer's Visor shows it fully.

**A15 · Cliffbeak, the Crested Pterosaur** — wind · stages 21–30
- *Pitch:* A leathery-winged sky reptile with a crest like a ship's sail.
- *Look:* scale 2.6, wingspan very wide. Skin `0xb87848`, wing membranes `0xd89a68` (`gel` 0.8), crest `0xff6a3c`, long beak `0xe8d8b8`.
- *Build:* extend existing `stormroc` (`rocC`): swap feather wings for 2 thin membrane planes and add a crest plate 0.08×0.5×0.6.
- *Moves:* `swoop`, `dive` (**NEW**), `pull` (grabs and drops), `spread`
- *Kit:* Cliff Gust (`whirl` n2 3) · Pebble Drop (`rain` look rock, n2 8)
- *Signature:* Its `pull` grabs a hero; teammates (or the grabbed hero) break free by hitting it 5 times. With `steady` gear the grab misses.

**A16 · Nimbus Grand, the Cloud Whale** — wind · stages 71–80
- *Pitch:* A whale that swims through the sky, carrying its own little thunderstorm.
- *Look:* scale 3.6. Body `0xc8d8f0`, belly `0xffffff`, cloud puffs on the back (`gel` 0.7, white), lightning crackles `0xfff26a` (emissive).
- *Build:* extend existing `leviathan` with `fly: 'float'` instead of `swim`, add 6 cloud puffs on the back.
- *Moves:* `beam`, `rockfall` (hail), `summon`, `pull`
- *Kit:* Thunder Shower (`rain` look bolt, n2 12) · Wind Song (`vortex`) · Spout Gale (`whirl` n2 3)
- *Signature:* Floats too high for melee most of the time and comes down to "breathe" every 20 s (`dizzy` **NEW**). Ranged heroes shine; it summons Puffsprites (reuse `puffsprite`).

**A17 · Emberplume, the Rebirth Bird** — fire · stages 111–120
- *Pitch:* A flaming bird that turns to ash when beaten, and then tries again.
- *Look:* scale 2.6. Feathers `0xff6a10`, tips `0xffe060`, inner glow `0xfff4e0`, tail of 5 long streamers (emissive).
- *Build:* reuse + recolour `thunderroc` (`rocC`), swap the lightning parts for flame boxes like the `emberdrake` tail.
- *Moves:* `swoop`, `meteor`, `breath`, `heal` · `hit: 'burn'`, `immune: ['fire']`
- *Kit:* Flame Wings (`whirl` n2 3, st burn) · Sunburst (`nova`) · Ember Rain (`rain` look meteor)
- *Signature:* **Rebirth:** the first time it reaches 0 HP it becomes an ash egg (still, 10 s). Break the egg fast or it hatches at 40% HP. Water heroes are the heroes of this fight.

**A18 · Skyray, the Gliding Manta** — water · stages 51–60
- *Pitch:* A giant manta ray that glides above the arena and drops bubbles like bombs.
- *Look:* scale 2.8, flat diamond body. Top `0x2a4a6a`, belly `0xe8f4ff`, glowing spots `0x6ff7ff`, long whip tail.
- *Build:* **new model needed**: body 2.4×0.25×1.6 + 2 wing-tip pivots (flap) + head lobes 2 boxes + tail 3 thin pivots. About 14 boxes, `fly: 'float'`.
- *Moves:* `swoop`, `lob` (bubbles), `beam`, `spread` · `pool: 'gel'`
- *Kit:* Bubble Bombs (`rain` look lob, pk gel, st web) · Tide Ripple (`quake` rings 2) · Glide Line (`sweep` arc 2.4)
- *Signature:* Its shadow shows where it will land after `swoop`. Bubble pools slow heroes, so the fight is about footwork.

### 2.4 Sea beasts
(The stage is dry, so sea beasts "swim" through the sand with `burrow`, float, or bring their own water pools.)

**A19 · Boulderclaw, the King Crab** — water · stages 1–10
- *Pitch:* A crab as big as a house, with one claw much bigger than the other.
- *Look:* scale 2.6. Shell `0xd9573c`, claw tips `0xf4d8b8`, barnacles `0xc8c0b0`, eyes on stalks `0x3cb8ff`.
- *Build:* reuse + recolour `crab`, plus one oversized claw (scale the right claw box ×1.6).
- *Moves:* `bite`, `charge` (sideways), `slam`, `spread` (bubbles) · `armor: true`
- *Kit:* Claw Crunch (`quake` rings 1) · Bubble Burst (`barrage` waves 1)
- *Signature:* After a `slam` its claw gets stuck in the ground (`dizzy` **NEW**). Learning boss for "armour: use your element or skills".

**A20 · Finstorm, the Sand Shark** — water · stages 21–30
- *Pitch:* A shark that swims through sand; all you see is its fin coming at you.
- *Look:* scale 2.6. Back `0x4a6a8a`, belly `0xe8e8e8`, fin `0x2a4a6a`, teeth `0xffffff`, little gold eyes.
- *Build:* extend existing `sandworm` (burrow-ready body) with a shark head, a tall back fin and a tail fin. About 16 extra boxes.
- *Moves:* `burrow`, `bite`, `charge`, `leap`
- *Kit:* Fin Rush (`rush` q burrow×3) · Splash Down (`leapquake` rings 2) · Sand Spray (`star` lines 6)
- *Signature:* Only hittable when surfaced. The fin moves fast; the mound telegraph (`mkMound`) tells kids where it will pop up.

**A21 · Inkwell, the Giant Octopus** — water · stages 41–50
- *Pitch:* A big-headed octopus that writes ink scribbles all over the arena floor.
- *Look:* scale 2.8. Body `0x8a3a6a`, suckers `0xf0b8c8`, eyes `0xffe060`, ink `0x2a1a3a`.
- *Build:* **new model needed**: head dome (3 stacked boxes 1.2→0.8 wide) + 8 `tentacle`-style arms (3 pivots each, reuse the `tentacle` segment code). About 30 boxes.
- *Moves:* `pull`, `slam`, `lob` (ink), `spin`, `summon` · `pool: 'poison'` (ink)
- *Kit:* Ink Rain (`rain` look lob, pk poison) · Tentacle Lash (`star` lines 8) · Whirlpool (`vortex`)
- *Signature:* **Tentacle adds:** 4 tentacles (still, `tentacle` model) rise around the stage; each one cut off weakens its `star`.

**A22 · Shellfort, the Island Turtle** — water · stages 61–70 (champion 70)
- *Pitch:* A turtle so old it has an island with palm trees and a lighthouse on its shell.
- *Look:* scale 3.4. Skin `0x5a8a6a`, shell `0x6a5a3a`, sand top `0xe8d090`, palm trees `0x4a9a4a`, lighthouse lamp `0xffe060` (emissive).
- *Build:* extend existing `tortoise`: replace the lava top with sand, 2 palm trees (trunk + 4 leaves) and a lighthouse (3 boxes + glow).
- *Moves:* `slam`, `lob` (coconuts), `shield` (hides in shell), `beam` (lighthouse), `summon` (crabs) · `armor: true`
- *Kit:* Coconut Barrage (`rain` look lob, n2 10) · Lighthouse Sweep (`sweep` arc 3, col 0xffe060) · Tidal Rings (`quake` rings 3)
- *Signature:* When it hides (`shield`), heroes can **jump onto its back** and hit the lighthouse lamp weak spot (×2).

**A23 · Glimmerjelly Matriarch** — water · stages 121–130
- *Pitch:* A glittering jellyfish queen that splits into smaller jellies when hit hard.
- *Look:* scale 3.0, see-through. Bell `0xd8a0ff` (`gel` 0.55), frills `0xff8ad0`, glowing heart `0xffffff`, 10 trailing ribbons.
- *Build:* reuse + recolour `jelly` at big scale (it is already a `gel` model).
- *Moves:* `slam`, `spread`, `pull`, `heal` · `splitAt: [0.66, 0.33]`, `hit: 'freeze'`, `fly: 'float'`
- *Kit:* Sting Rain (`rain` look ice) · Glimmer Nova (`nova`) · Ribbon Lines (`star` lines 8, volleys 2)
- *Signature:* Splits into two at 66% and 33%. The copies have 40% HP: the party must split up or get swarmed.

**A24 · Coralcrag, the Reef Kaiju** — water/earth · stages 101–110 (champion 110)
- *Pitch:* A city-sized walking coral reef with a crab's claws, a turtle's shell and fish living in its holes.
- *Look:* scale 4.0. Coral `0xff7a6a`, `0xffb04a`, `0xb48cff` branches, rock base `0x5a5a6a`, glowing sea anemones `0x6ff7ff`, tiny fish boxes that orbit.
- *Build:* **new model needed**: `bipC` (lh 1.0, torso 1.8×1.6×1.4) + 2 crab claws (3 boxes each) + ~20 coral branch boxes + an orbit pivot of 6 fish. About 45 boxes.
- *Moves:* `slam`, `charge`, `lob`, `summon`, `safezone` (**NEW**: high tide)
- *Kit:* Reef Quake (`quake` rings 3) · Coral Spikes (`star` lines 8, volleys 2) · Riptide (`vortex`) · Tide Pools (`field` pk gel, ph 1)
- *Signature:* "High tide": the whole stage floods except 3 sandbars (`safezone`). Water Walker boots (`waterwalk`) let heroes keep fighting.

### 2.5 Land giants

**A25 · Grizzlord, the Mountain Bear** — earth · stages 31–40
- *Pitch:* A bear as big as a hill who just wants the arena's honey trophy.
- *Look:* scale 3.0. Fur `0x6a4a2a`, muzzle `0xc8a070`, claws `0xf4f0e0`, a pot of glowing honey `0xffc93c` on its belt.
- *Build:* **new model needed** (`quadC` w 1.2, h 1.0, l 1.6) + head 0.7×0.6×0.6 with round ears + stands up on hind legs for slams (reuse the `yetiBody` rear-up idea). About 20 boxes.
- *Moves:* `charge`, `slam`, `bite`, `lob` (honey) · `pool: 'gel'`
- *Kit:* Bear Hug Quake (`leapquake` rings 2) · Honey Rain (`rain` look lob, pk gel, st web) · Rockslide (`rain` look rock)
- *Signature:* If it walks into a honey pool it stops to eat for 3 s (`dizzy` **NEW**), so kids can trick it.

**A26 · Rhinorok, the Iron Rhino** — earth · stages 51–60
- *Pitch:* A rhino with natural iron armour plates and a horn like a battering ram.
- *Look:* scale 2.8. Hide `0x7a7a80`, iron plates `0x4a4a54` with rivets `0xc6ced9`, glowing horn tip `0xffa040`.
- *Build:* **new model needed** (`quadC` w 1.2, h 0.9, l 1.9) + 6 plate boxes + horn 2 boxes. About 18 boxes.
- *Moves:* `charge`, `tailwhip` (**NEW**), `slam`, `shield` · `armor: true`
- *Kit:* Iron Stampede (`rush` q charge×4) · Horn Quake (`quake` rings 2) · Scrap Rain (`rain` look rock)
- *Signature:* Charges into the stage's edge pillars; each pillar hit breaks one plate (armour off for 6 s).

**A27 · Sunmane, the Golden Lion** — fire · stages 101–110
- *Pitch:* A proud lion whose mane is a ring of living sunlight.
- *Look:* scale 2.8. Fur `0xe8b048`, mane `0xff8a2c` / `0xffe060` (emissive spikes), eyes `0xffffff`.
- *Build:* reuse `sabrecat` body, recolour, add a mane ring of 10 flame boxes around the head.
- *Moves:* `leap`, `howl`, `charge`, `breath` · `hit: 'burn'`
- *Kit:* Sun Roar (`nova`) · Mane Flare (`star` lines 6) · Pride Call (`summon`: 2 lion cubs)
- *Signature:* Its `howl` makes the mane blaze: 6 s of ×1.3 damage. Splash it with water to put the mane out early.

### 2.6 Robots & machines

**A28 · Captain Clockspring, the Wind-Up Soldier** — none · stages 11–20
- *Pitch:* A giant tin toy soldier with a big wind-up key in its back that is slowly running down.
- *Look:* scale 2.4. Coat `0xc8323c`, trousers `0x2a3a6a`, brass `0xffc93c`, tall hat, painted smile, turning key on the back.
- *Build:* reuse the `biped` chassis via `bipC` + a hat (`helm` style) and a key pivot (3 boxes) that spins.
- *Moves:* `charge` (marches), `shot` (cork gun), `spin`, `summon` (toy soldiers)
- *Kit:* March Step (`walk`) · Drum Roll (`barrage` waves 2)
- *Signature:* Every 25 s the key runs out: it freezes, ticking (`dizzy` **NEW**) until it winds itself up again.

**A29 · Rustbucket, the Junkyard Giant** — earth · stages 21–30 (champion 30)
- *Pitch:* A grumpy robot made of old pans, bikes and a washing machine for a belly.
- *Look:* scale 2.8. Rust `0x8a5a3a`, metals `0x6a6a74` / `0xa8b0bc`, a round window belly `0x9fe8f4` with a spinning sock inside, one big headlight `0xffe060`.
- *Build:* extend existing `forgetitan`: swap parts for a box belly with window, mismatched arms (one pan, one clamp), headlight `glow`.
- *Moves:* `slam`, `lob` (junk), `spin`, `summon` (Gear Drones), `shield` · `armor: true`
- *Kit:* Junk Rain (`rain` look rock, n2 10) · Spin Cycle (`vortex`) · Bolt Lines (`star` lines 6)
- *Signature:* Bits fall off: at 66% and 33% it drops an arm (`splitAt` style, but the bits become small Junk Crawler adds).

**A30 · Drillmole MK-II** — earth · stages 61–70
- *Pitch:* A mining machine shaped like a mole, with a drill nose and headlights for eyes.
- *Look:* scale 2.6. Body `0xffc030` (safety yellow), stripes `0x2a2a2a`, drill `0xc6ced9`, eyes `0xfff6a0` (emissive).
- *Build:* extend existing `mole`: add a drill cone (4 stacked shrinking boxes that spin) and caterpillar tracks in place of feet.
- *Moves:* `burrow`, `charge`, `rockfall`, `spread`
- *Kit:* Tunnel Rush (`rush` q burrow×3) · Ore Blast (`star` lines 8) · Cave-in (`rain` look rock, n2 12)
- *Signature:* Every time it surfaces it leaves a **drill hole** that later erupts (`field` pk lava). Kids learn to remember where it dug.

**A31 · Ampletron, the Storm Engine** — wind · **mega boss, stage 75**
- *Pitch:* A colossal robot powered by a captured thunderstorm in its glass chest.
- *Look:* scale 3.6. Armour `0x3a4a6a` / `0xc6ced9`, glass chest dome with a swirling storm `0xfff26a` (emissive + `glow`), visor `0x7ae0ff`, shoulder tesla coils.
- *Build:* **new model needed** (`bipC`: lh 1.1, torso 1.6×1.4×1.0, arms 0.5×1.3, head 0.6×0.5×0.6) + chest dome + 2 coils (3 boxes each) + visor. About 35 boxes.
- *Moves:* `beam`, `slam`, `charge`, `grid` (**NEW**), `summon` (drones), `shield`
- *Kit:* Lightning Grid (`grid` **NEW**) · Thunder Strike (`rain` look bolt, n2 12) · Overload (`nova` r 9, ph 1) · Rocket Stomp (`leapquake` rings 3, ph 2)
- *Signature:* **Power cores:** two coils on its shoulders keep the shield up; knock them out (ranged heroes) to open the chest weak spot.

**A32 · Tockwarden, the Clocktower Knight** — none · stages 101–110
- *Pitch:* A knight built inside a clock tower; it can stop time for a heartbeat.
- *Look:* scale 2.8. Stone-and-brass `0x8a8c94` / `0xc89a3c`, clock face chest `0xf4f0e0` with moving hands `0x2a2424`, pendulum sword.
- *Build:* reuse + extend `mirrorknight` (knight biped) with a clock-face chest (2 boxes + 2 hand pivots) and a pendulum.
- *Moves:* `blink`, `charge`, `spin`, `decoy` (**NEW**), `beam`
- *Kit:* Tick-Tock Lines (`star` lines 12 like clock marks, volleys 2) · Pendulum Sweep (`sweep` arc 3) · Midnight Toll (`nova`)
- *Signature:* "Time Stop": every 30 s heroes are slowed for 2 s (web status) while it moves; Frostgrip `grip` shortens it.

### 2.7 Aliens & cosmic

**A33 · Zorbleflux, the Saucer Squid** — wind · stages 31–40
- *Pitch:* A friendly-looking alien in a flying saucer who wants to "borrow" heroes with a tractor beam.
- *Look:* scale 2.4. Saucer `0xc6ced9` with lights `0x7affc8` / `0xff7ae0` around the rim, glass dome `0x9fe8f4` (`gel`), squid pilot `0x7ac858` waving 4 tentacles below.
- *Build:* **new model needed**: saucer (3 stacked discs 2.2/1.6/0.8 wide) + dome + 8 rim lights + 4 tentacle pivots. About 22 boxes, `fly: 'float'`.
- *Moves:* `pull` (tractor beam), `beam`, `spread`, `summon` (Blip Drones)
- *Kit:* Probe Rain (`rain` look bolt, col 0x7affc8) · Crop Circles (`star` lines 8) · Gravity Lift (`vortex`)
- *Signature:* A hero caught in the tractor beam floats up; teammates free them by shooting the saucer's rim lights.

**A34 · Blipblorp, the Brain in a Jar** — none · stages 51–60 (champion 60)
- *Pitch:* A giant thinking brain in a glass jar on robot legs; it is very smart and very rude.
- *Look:* scale 2.6. Jar `0x9fe8f4` (`gel` 0.4), brain `0xff8ad0`, robot legs `0x6a6a74`, antenna `0xfff26a`.
- *Build:* **new model needed**: jar (box + lid) with a brain inside (3 lumpy boxes) on `bugC` with 3 legs a side.
- *Moves:* `beam`, `blink`, `shield`, `pull`, `decoy` (**NEW**)
- *Kit:* Brain Wave (`quake` rings 3) · Mind Bolts (`barrage` waves 3) · Think Tank (`grid` **NEW**, ph 1)
- *Signature:* Its shield shows a coloured symbol: hit it with the matching element to crack it (`shield` + elemental weakness).

**A35 · Kometa, the Comet Hound** — fire · stages 81–90
- *Pitch:* A space dog made of a comet, with a blazing tail that never stops wagging.
- *Look:* scale 2.4. Rocky body `0x5a4a5a`, cracks `0xff6a10` (emissive), comet tail of 8 boxes fading `0xffe060` → `0xff4010`.
- *Build:* extend existing `hound` with a long comet-tail pivot chain.
- *Moves:* `charge`, `meteor`, `leap`, `spread` · `hit: 'burn'`
- *Kit:* Comet Dash (`rush` q charge×3) · Space Rocks (`rain` look meteor, n2 12) · Burning Trail (`field` pk burn)
- *Signature:* Its tail leaves burning trails after every `charge`, slowly shrinking the safe ground until phase 3 ends.

**A36 · Orbicus, the Gravity Eye** — none · stages 121–130 (champion 130)
- *Pitch:* A floating eye inside rings of stone that bends gravity around it.
- *Look:* scale 2.8. Eye `0xf0f0f0` with iris `0xb44cff`, 3 orbiting stone rings `0x4a3e7a` with rune slots `0x7ae0ff`.
- *Build:* extend existing `gazer` + 3 ring pivots of 10 boxes each, rotating on different axes.
- *Moves:* `beam`, `pull`, `blink`, `summon` · `fly: 'float'`
- *Kit:* Event Horizon (`vortex`) · Gravity Wells (`field` pk gel, st web) · Orbit Sweep (`sweep` arc 3.4) · Star Grid (`grid` **NEW**, ph 1)
- *Signature:* While its rings spin fast, hits bounce off. Stopping each ring needs a hit on its glowing rune slot.

**A37 · Umbrawhal, the Eclipse Whale** — cycles all four elements · **mega boss, stage 125**
- *Pitch:* A whale as big as a moon that swims through space and swallows the light.
- *Look:* scale 4.2. Body `0x14121c`, star belly `0x241a3a` with white star dots, eclipse ring around the eye `0xffe060`, fins glowing in the current element colour.
- *Build:* extend existing `leviathan` with `fly: 'float'`, star dots and an eclipse eye ring.
- *Moves:* `beam`, `pull`, `summon`, `meteor`, `safezone` (**NEW**) · `cycle: true`
- *Kit:* Swallow the Sun (`vortex`) · Elemental Cataclysm (`rain` look elem) · Dark Song (`barrage` waves 3) · Total Eclipse (`safezone` **NEW**, ph 2)
- *Signature:* "Total Eclipse": the stage goes dark except safe circles of light. Lamp helmets show the circles earlier.

**A38 · Nullmaw, the Hungry Black Hole** — none · stages 141–149
- *Pitch:* A grinning black hole with a hundred teeth made of starlight. It eats projectiles.
- *Look:* scale 3.0. Core `0x000000` with a spinning accretion disc `0xff8a2c` / `0xb44cff` / `0xffffff`, star teeth around its "mouth".
- *Build:* **new model needed**: core cube + accretion disc pivot of 16 boxes + 12 tooth boxes + `glow` shell. About 32 boxes, `fly: 'float'`.
- *Moves:* `pull`, `beam`, `spread`, `blink`
- *Kit:* Event Horizon (`vortex`) · Spaghetti Lines (`star` lines 8, volleys 2) · Star Spit (`barrage` waves 3)
- *Signature:* Every 20 s it "eats" all player projectiles for 4 s (ranged heroes stop, melee push in), then spits them back as a `barrage`.

### 2.8 Bugs

**A39 · Hornbuster, the Rhino Beetle** — earth · stages 1–10 (champion 10)
- *Pitch:* A shiny beetle with a horn it uses to flip anything over, including heroes.
- *Look:* scale 2.4. Shell `0x2a6a3a` with shine `0x8fd14f`, horn `0x3a2a1a`, glowing gold eyes.
- *Build:* reuse + extend `gembeetle` (or `beetle`): bigger horn (2 boxes), no gems.
- *Moves:* `charge`, `bite`, `slam`, `shield` · `armor: true`
- *Kit:* Horn Flip (`quake` rings 1) · Beetle Rush (`rush` q charge×2)
- *Signature:* Gets flipped on its back when it charges into a wall (`dizzy` **NEW**, belly ×1.5). The first "make the boss hit the wall" lesson.

**A40 · Colonel Crumbs, the Army Ant General** — earth · stages 21–30
- *Pitch:* A giant ant in a tiny general's hat who commands an army of marching ants.
- *Look:* scale 2.2. Body `0x8a2a1a`, legs `0x3a1a10`, general's hat `0x2a3a6a` with gold `0xffc93c`, little medal.
- *Build:* `bugC` (3 legs a side) + 3-part body (head, thorax, abdomen boxes) + hat (`captain` hat style). About 20 boxes.
- *Moves:* `summon` (ant soldiers), `howl` (rally), `lob` (crumbs), `bite`, `charge`
- *Kit:* March! (`walk`) · Ant Wave (`summon`) · Sticky Crumbs (`field` pk gel)
- *Signature:* Ants march in a line toward heroes; the Colonel takes ×2 damage while no ants are alive.

**A41 · Scythara, the Orchid Mantis** — wind · stages 41–50
- *Pitch:* A mantis that looks exactly like a pink flower until it strikes.
- *Look:* scale 2.6. Petal-shaped body `0xffb0d8` / `0xffffff`, green eyes `0x9aff5a`, blade arms `0xff7ab8`.
- *Build:* **new model needed**: `bipC` (thin legs, upright torso) + 2 folding blade arms (2 pivots each) + 6 petal plates. About 24 boxes.
- *Moves:* `blink`, `charge`, `spin`, `spread` (petals) · `stealth: true`
- *Kit:* Petal Storm (`whirl` n2 3) · Blade Lines (`star` lines 4, volleys 3) · Bloom Trap (`field` pk spore, ph 1)
- *Signature:* Hides among 4 decoy flowers on the stage (`decoy` **NEW**); the real one twitches its antennae.

**A42 · Moonmoth Lumina** — wind · stages 51–60
- *Pitch:* A huge, soft moth with glowing moon wings and sleepy-dust powder.
- *Look:* scale 2.8. Fluffy body `0xe8e0d0`, wings `0xb8c8ff` with moon circles `0xfff6a0` (emissive), feather antennae.
- *Build:* **new model needed**: flyer body + 4 wing planes (2 pivots a side) with emissive eye spots + 2 antenna boxes. About 18 boxes, `fly: 'fly'`.
- *Moves:* `swoop`, `spread`, `blink`, `heal` · `pool: 'spore'`, `hit: 'poison'`
- *Kit:* Moon Dust (`field` pk spore) · Wing Gale (`whirl` n2 2) · Moonbeams (`rain` look bolt, col 0xfff6a0)
- *Signature:* Light pylons around the stage attract it. While it circles a lit pylon it can't attack (turn off pylons = it hunts you).

**A43 · The Hundred-Step Harrow** — earth · stages 91–100
- *Pitch:* A centipede so long it wraps around the whole arena.
- *Look:* scale 2.6, 12 segments. Segments `0x6a2a1a` with yellow bands `0xffc93c`, legs `0x3a1a10`, head pincers `0xf4f0e0`.
- *Build:* extend existing `wyrm` (segmented, burrowing) with a pair of `bugC`-style legs on each segment.
- *Moves:* `burrow`, `charge`, `breath` (poison), `spin` (coils) · `hit: 'poison'`
- *Kit:* Coil Trap (`vortex`) · Tunnel Ambush (`rush` q burrow×3) · Venom Rain (`rain` look lob, pk poison)
- *Signature:* "Coil": it rings the stage edge; the only safe place is the middle. Leaf/Starseer masks (`poison`) block the venom.

**A44 · Starmite Queen** — wind · stages 111–120
- *Pitch:* An alien crystal bug queen from a falling star, laying glowing eggs.
- *Look:* scale 2.8. Crystal shell `0x7ae0ff` / `0xb48cff`, abdomen egg sac `0xff7ae0` (emissive), six glass legs.
- *Build:* extend existing `glassspider` + an egg sac and crown of crystals.
- *Moves:* `summon` (starmites), `beam`, `spread`, `shield`, `heal` · `hit: 'web'`
- *Kit:* Crystal Web (`star` lines 6, st web) · Egg Rain (`rain` look lob, pk gel) · Prism Sweep (`sweep` arc 2.8)
- *Signature:* Eggs (still adds) hatch after 8 s. Every egg broken in time gives heroes a small heal.

### 2.9 Mythic & fantasy

**A45 · Talonmane, the Griffin Lord** — wind · stages 61–70
- *Pitch:* The king of griffins: an eagle's front, a lion's back, and a very loud screech.
- *Look:* scale 2.8. Head and wings `0xf4f0e0` / `0xc8a070`, lion body `0xd8a048`, beak `0xffc93c`, blue eyes `0x3cb8ff`.
- *Build:* **new model needed**: `quadC` lion body + `rocC` head and wings grafted on (reuse parts). About 28 boxes.
- *Moves:* `swoop`, `charge`, `dive` (**NEW**), `howl`
- *Kit:* Sky Screech (`quake` rings 2) · Feather Volley (`barrage` waves 2) · Gale Pounce (`leapquake` rings 2)
- *Signature:* Switches between ground mode (melee heroes' turn) and air mode (ranged heroes' turn) every phase.

**A46 · Grumble, Rumble & Tumble, the Three-Headed Hound** — fire · stages 71–80 (champion 80)
- *Pitch:* Three heads with three moods: a grumpy one, a hungry one and a sleepy one.
- *Look:* scale 2.8. Fur `0x3a2622`, lava cracks `0xff6a2c`, three heads with different eyes: red, gold, sleepy half-closed blue.
- *Build:* extend existing `hound`: 3 head pivots at ±0.35 x.
- *Moves:* `breath`, `bite`, `charge`, `howl` · `hit: 'burn'`
- *Kit:* Triple Fire (`star` lines 3, volleys 3) · Fire Snore (`field` pk burn) · Puppy Rush (`rush` q charge×3)
- *Signature:* Each head has its own HP bar slice: beat a head and its move stops; the sleepy head sometimes naps (`dizzy` **NEW**).

**A47 · Riddlepaw, the Sky Sphinx** — earth · stages 81–90 (champion 90)
- *Pitch:* A winged lion-cat with a stone face who asks riddles by lighting up rune tiles.
- *Look:* scale 3.0. Sandstone body `0xd8b878`, headdress stripes `0x2a5a9a` / `0xffc93c`, wings `0xe8d8a8`, glowing eyes `0x7ae0ff`.
- *Build:* **new model needed**: `quadC` lying-lion body + headdress head (5 boxes) + folded wings (`mkWing`). About 24 boxes.
- *Moves:* `beam`, `slam`, `rockfall`, `shield`, `summon` (stone cats)
- *Kit:* Sand Riddle (`grid` **NEW**) · Pyramid Lines (`star` lines 4, volleys 3) · Sandstorm (`whirl` n2 3)
- *Signature:* **Rune tiles:** 4 tiles glow a sequence of colours; stepping on them in order breaks its shield. Easy pattern, solo-friendly.

**A48 · Prismhorn, the Rainbow Unicorn** — cycles all four elements · stages 91–100
- *Pitch:* A crystal unicorn whose horn shoots rainbows, and the rainbows hurt.
- *Look:* scale 2.6. Body `0xf4f8ff`, mane in 6 rainbow boxes (`0xff5a5a`, `0xffb040`, `0xffe060`, `0x7dff8a`, `0x3cb8ff`, `0xb48cff`), crystal horn `0xffffff` (emissive).
- *Build:* reuse `ram` body (quad with a head) recoloured + long horn + mane boxes + tail.
- *Moves:* `charge`, `beam`, `leap`, `heal` · `cycle: true`
- *Kit:* Rainbow Sweep (`sweep` arc 3.2) · Prism Rain (`rain` look elem) · Hoof Quake (`quake` rings 2)
- *Signature:* Element cycling every 10 s with a banner ("Strike with Water!"); great practice for switching elements.

**A49 · Mazehorn, the Labyrinth Bull** — earth · stages 131–140
- *Pitch:* A giant bull-headed warrior that raises stone walls to build a maze around you.
- *Look:* scale 3.0. Fur `0x5a3a2a`, horns `0xf4f0e0`, bronze armour `0xc8823c`, glowing nose ring `0xffe060`.
- *Build:* **new model needed**: `bipC` (heavy legs, wide torso) + bull head (5 boxes) + horns + axe (`halberd` weapon). About 26 boxes. Maze walls reuse `totem` (variant root, recoloured stone).
- *Moves:* `charge`, `slam`, `spin`, `summon` (maze walls: still adds)
- *Kit:* Maze Walls (`grid` **NEW**) · Horn Charge (`rush` q charge×3) · Stone Quake (`quake` rings 3)
- *Signature:* Its charges smash through its own walls: lure it into a wall to stun it (`dizzy` **NEW**).

### 2.10 Elementals

**A50 · Blazeheart, the Living Bonfire** — fire · stages 71–80
- *Pitch:* A walking bonfire with a happy face that gets angrier and bigger the longer it burns.
- *Look:* scale 3.0. Coals `0x3a2a28`, flames `0xff6a10` / `0xffe060`, white core `0xfff4e0`.
- *Build:* reuse + recolour `elemental` (fire crown), scale 3.0.
- *Moves:* `breath`, `meteor`, `spread`, `charge` · `immune: ['fire']`, `hit: 'burn'`
- *Kit:* Flame Ring (`nova`) · Fire Lines (`star` lines 6, volleys 2) · Lava Floor (`field` pk lava, ph 1)
- *Signature:* Grows 10% bigger (and stronger) every 30 s; water hits shrink it back.

**A51 · Tidecrown, the Wave Giant** — water · stages 81–90
- *Pitch:* A giant made of a crashing wave, wearing a crown of foam.
- *Look:* scale 3.0. Water `0x1c6ac8` / `0x7ad8ff`, foam `0xffffff`.
- *Build:* reuse + recolour `elemental` (tide fin), scale 3.0.
- *Moves:* `slam`, `lob`, `pull`, `beam` · `hit: 'freeze'`
- *Kit:* Tidal Rings (`quake` rings 3) · Waterspouts (`whirl` n2 3) · Big Wave (`safezone` **NEW**, ph 1)
- *Signature:* Big Wave sweeps the stage; only the raised rocks are safe.

**A52 · Galeheart, the Whirlwind Lord** — wind · stages 91–100
- *Pitch:* A storm with arms; the wind around it pushes arrows and spells off course.
- *Look:* scale 3.0. Body `0x9a8ad8`, wind blades `0xe8f8ff`, sash `0xffffff`.
- *Build:* reuse + recolour `elemental` (storm blades), scale 3.0.
- *Moves:* `blink`, `spread`, `charge`, `pull`
- *Kit:* Cyclones (`whirl` n2 4) · Gale Blades (`barrage` waves 3) · Thunderclap (`rain` look bolt)
- *Signature:* A wind wall around it (shield) blocks projectiles; melee heroes or a Fire hit break it.

**A53 · Mountainheart, the Walking Peak** — earth · stages 101–110
- *Pitch:* A mountain that stood up. Snow on its shoulders, a cave for a mouth.
- *Look:* scale 3.6. Rock `0x6a6c74`, snow caps `0xf4f8ff`, moss `0x5cbf4a`, crystal veins `0x8fd14f`.
- *Build:* reuse + recolour `colossus`, add snow caps and crystal veins.
- *Moves:* `slam`, `rockfall`, `leap`, `charge` · `armor: true`
- *Kit:* Earthshatter (`quake` rings 4) · Avalanche (`rain` look rock, n2 12) · Fault Lines (`star` lines 4, volleys 3)
- *Signature:* Its slow moves are huge. Crystal veins are weak spots that light up after each `slam`.

**A54 · Quadrael, the Four-Fold Elemental** — cycles all four · stages 141–149
- *Pitch:* All four elemental giants fused into one being with four arms, one for each element.
- *Look:* scale 3.4. Quarters coloured by element (earth `0x6a8a3a`, fire `0xc8401c`, water `0x1c6ac8`, wind `0x9a8ad8`), a white core `0xffffff`.
- *Build:* extend existing `elemental`: 4 arms (2 extra arm pivots), each half of the body tinted, all four crown pieces.
- *Moves:* `slam`, `breath`, `beam`, `charge`, `summon` (mini avatars) · `cycle: true`
- *Kit:* Elemental Cataclysm (`rain` look elem) · Four Winds (`whirl` n2 4) · Element Grid (`grid` **NEW**) · Prime Nova (`nova` r 10, ph 2)
- *Signature:* Its current element arm glows. Beat 4 arms (one per element) in phase 3 to stop the cycling.

### 2.11 Wildcards (candy, toys, plants, haunted)

**A55 · Gummaroo, the Gummy Bear Giant** — none · stages 1–10
- *Pitch:* A wobbly, see-through gummy bear that bounces and splits into smaller gummies.
- *Look:* scale 2.6, jelly. Red `0xff4a5a` (`gel` 0.65) or any candy colour per stage, sugar sparkles `0xffffff`.
- *Build:* extend existing `kingslime` (it is a `gel` blob): add ears, arms and legs as gel boxes.
- *Moves:* `leap`, `lob`, `slam` · `pool: 'gel'`, `splitAt: [0.5]`, `summon`
- *Kit:* Belly Bounce (`leapquake` rings 1) · Gummy Rain (`rain` look lob, pk gel)
- *Signature:* Splits once into two gummies of different colours. Super friendly first fight.

**A56 · Chompetal, the Giant Flytrap** — earth · stages 11–20
- *Pitch:* A plant with a mouth bigger than a car that spits seeds and snaps at anyone close.
- *Look:* scale 2.8. Stem `0x3f9a3a`, jaws `0x7ac858` with pink inside `0xff6a8a`, spikes `0xf4f0e0`.
- *Build:* **new model needed**: stem 3 pivots + jaw pivots (top/bottom, 2 boxes + 6 spikes each) + leaves on the ground. About 22 boxes, `still: true`.
- *Moves:* `bite`, `spread` (seeds), `pull` (vine), `summon` (Snapbuds)
- *Kit:* Seed Spray (`barrage` waves 2) · Root Lines (`star` lines 6) · Pollen Puff (`field` pk spore)
- *Signature:* Can't move, so it pulls heroes in with vines. Ranged heroes stay back, melee heroes dodge the snap.

**A57 · Pumpkrin, the Harvest Lantern** — fire · stages 31–40
- *Pitch:* A giant pumpkin scarecrow with a candle inside and a cheeky carved grin.
- *Look:* scale 2.6. Pumpkin head `0xff8a1c` with a glowing grin `0xffe060`, straw body `0xd8c070`, patched coat `0x6a4a8a`, vine arms `0x3f9a3a`.
- *Build:* extend existing `treant` (vine arms) with a pumpkin head (3 boxes) + carved glowing face boxes + straw hat (`straw` hat).
- *Moves:* `lob` (pumpkin bombs), `summon` (Pumpkin Pals), `charge`, `breath` · `pool: 'burn'`
- *Kit:* Pumpkin Patch (`field` pk burn) · Candle Flare (`nova`) · Seed Rain (`rain` look lob)
- *Signature:* Pumpkin Pals are mini pumpkins that `death: 'explode'`; lure them next to the boss to damage it.

**A58 · Sir Clanksalot, the Haunted Armour** — none · stages 51–60
- *Pitch:* An empty suit of armour that is haunted by a very polite, very clumsy ghost.
- *Look:* scale 2.6. Armour `0xc6ced9`, ghost glow inside `0x9affd0` (emissive through visor and joints), purple plume `0xb44cff`.
- *Build:* reuse + recolour `voidknight` (armoured biped), glow boxes in the joints, `plume` helmet.
- *Moves:* `charge`, `spin`, `blink`, `shield`, `slam` · `stealth` in phase 2
- *Kit:* Clatter Quake (`quake` rings 2) · Armour Toss (`rain` look rock, n2 8) · Spirit Lines (`star` lines 6)
- *Signature:* At 33% the ghost leaves the armour: two targets (the armour keeps swinging, the ghost casts). Funny, a bit spooky.

**Bonus — A59 · Phantom Calliope, the Haunted Carousel** — none · stages 121–130
- *Pitch:* A ghostly carousel whose wooden horses come alive and gallop around the stage.
- *Look:* scale 3.4. Canopy `0xff7ab8` / `0xffffff` stripes, poles `0xffc93c`, ghost horses `0x9fe8f4` (`gel` 0.6), lights around the rim.
- *Build:* **new model needed**: canopy (stacked discs) + 6 poles + centre column + rim lights; horses are adds built on `quad` recoloured. About 30 boxes, `still: true`.
- *Moves:* `spin`, `summon` (horses), `spread`, `beam`
- *Kit:* Merry-Go-Round (`whirl` n2 4) · Music Box Barrage (`barrage` waves 3) · Carousel Grid (`grid` **NEW**)
- *Signature:* Its music speeds up each phase, and so does everything else. Break the music box (weak spot) to slow it again.

**A60 · Jack-in-the-Boxer** — wind · stages 121–130
- *Pitch:* A giant toy box with a boxing-glove clown on a spring that pops out of anywhere.
- *Look:* scale 2.6. Box `0x3a5ad8` with `0xffc93c` corners, spring `0xc6ced9`, clown `0xffffff` with a red nose `0xff4a4a`, red gloves.
- *Build:* **new model needed**: box cube + lid pivot + spring (4 stacked thin boxes that stretch) + clown head and 2 glove arms. About 20 boxes.
- *Moves:* `burrow` (hides in box), `leap`, `bite` (punch), `decoy` (**NEW**: 3 boxes)
- *Kit:* Pop Goes the Punch (`rush` q burrow, leap, burrow, leap) · Confetti Barrage (`barrage` waves 2) · Spring Quake (`quake` rings 2)
- *Signature:* Three boxes appear; guess the box (the real one rattles). Hit the clown when it pops out.

### 2.12 Final grand boss

**A61 · Kaleidrax, the Thousand-Form Titan** — cycles all four · **stage 150 only**
- *Pitch:* The spirit of the arena itself, made of every boss you have beaten, shifting forms like a kaleidoscope.
- *Look:* scale 4.5. A crystal titan with a mirror-glass body `0xd8e4f0` showing coloured shards that cycle through `0xff5a5a`, `0xffe060`, `0x3cb8ff`, `0x7dff8a`; 4 arms, dragon wings of glass panes, a crown of arena banners, a spinning kaleidoscope core `0xffffff` (emissive).
- *Build:* **new model needed**, assembled from existing builders: `bipC` titan body (lh 1.3, torso 2.0×1.8×1.2) + 2 extra arm pivots + `mkWing` glass wings (`gel`) + kaleidoscope core (3 rotating rings of 8 boxes) + banner crown. About 60 boxes; the `def.phase` swap (like `voidking`) shows a different "form" per phase.
- *Phases (3 forms + finale):*
  1. **Beast Form** (100–66%): `charge`, `leap`, `tailwhip` (**NEW**), `breath` · Kit: Stampede (`rush` q charge×3), Earthshatter (`quake` rings 3)
  2. **Machine Form** (66–33%): `beam`, `grid` (**NEW**), `summon`, `shield` · Kit: Laser Grid, Rocket Barrage (`barrage` waves 3), Power Cores (shield fed by 2 cores)
  3. **Cosmic Form** (33–0%): `dive` (**NEW**), `meteor`, `pull`, `safezone` (**NEW**) · Kit: Kaleido Cataclysm (`rain` look elem), Event Horizon (`vortex`), Final Light (`nova` r 10)
- *Signature:* `cycle: true` the whole fight. At 10% HP it uses **Kaleido Shatter** (a `safezone` with one safe circle per hero); survive it and Kaleidrax kneels (`dizzy` **NEW**, 6 s) for the finishing blows.

---

## 3. Stage plan (1–150)

### 3.1 Rules
- **Regular stages:** the next boss from the band's pool (a fixed shuffle per band, so a band never repeats a boss twice in a row).
- **Every 10th stage = Champion:** the listed boss with `crown: true`, scale ×1.2, starts with its phase-1 kit unlocked, +15% HP, a gold banner ("CHAMPION!").
- **Showcase mega-bosses at 25, 50, 75, 100, 125:** unique bosses with an intro (camera pan, name banner, music sting), +30% HP. They replace the champion at 50 and 100.
- **Stage 150:** Kaleidrax, the grand final.
- **Rematches:** from band 6 onward, 1 stage in every band brings back an earlier boss from a *different family*, at that band's power.

### 3.2 Bands
| band | stages | name | regular pool (families mixed on purpose) | champion | showcase |
|---|---|---|---|---|---|
| 1 | 1–9 | Rookie Ring | Gummaroo, Boulderclaw, Sparkscale, Hornbuster | 10 Hornbuster the Mighty | — |
| 2 | 11–19 | Bronze Bout | Stompjaw, Hootmoon, Captain Clockspring, Chompetal, Sparkscale | 20 Stompjaw | — |
| 3 | 21–29 | Dust Bowl | Cliffbeak, Finstorm, Colonel Crumbs, Rustbucket | 30 Rustbucket Royale | **25 Skyneck** |
| 4 | 31–39 | Frost Pit | Glacivern, Grizzlord, Zorbleflux, Pumpkrin | 40 Glacivern | — |
| 5 | 41–49 | Bloom Court | Shieldhorn, Inkwell, Scythara, Mossmantle | — | **50 Twinmaw** |
| 6 | 51–59 | Iron Yard | Rhinorok, Blipblorp, Moonmoth Lumina, Sir Clanksalot, Skyray | 60 Blipblorp the Big-Brained | — |
| 7 | 61–69 | High Winds | Galequill, Shellfort, Drillmole MK-II, Talonmane | 70 Shellfort | — |
| 8 | 71–79 | Storm Ring | Nimbus Grand, Clubtail, Grumble-Rumble-Tumble, Blazeheart | 80 Grumble, Rumble & Tumble | **75 Ampletron** |
| 9 | 81–89 | Sun Court | Tidecrown, Snapdash & Quickfeet, Kometa, Riddlepaw | 90 Riddlepaw | — |
| 10 | 91–99 | Rainbow Rise | Galeheart, Hundred-Step Harrow, Prismhorn + 1 rematch | — | **100 Solmagnus** |
| 11 | 101–109 | Titan Steps | Mountainheart, Coralcrag, Sunmane, Tockwarden | 110 Coralcrag | — |
| 12 | 111–119 | Ember Sky | Emberplume, Starmite Queen, Tuskquake + 1 rematch | 120 Tuskquake | — |
| 13 | 121–129 | Moonlit Fair | Orbicus, Glimmerjelly Matriarch, Phantom Calliope, Jack-in-the-Boxer | 130 Orbicus | **125 Umbrawhal** |
| 14 | 131–139 | Starfall | Nebulith, Mazehorn + 2 rematches (champion forms of earlier bands) | 140 Nebulith | — |
| 15 | 141–149 | Hall of Legends | Quadrael, Nullmaw + rematches of all five showcase bosses (one each) | — | **150 Kaleidrax** |

Danger rises through each band: band pools open with the gentlest boss and end with the trickiest (the order above).
Dragons are spread out (bands 1–2, 4–5, 7, 10, 14 and the finale) and every band mixes at least three families, so no band is "all dragons".

### 3.3 Arena stage
Circular stage, radius ~36 blocks, flat with 8 low edge pillars (used by Rhinorok, Hornbuster, Mazehorn), 3 raised rocks
(Tidecrown), a ring of light pylons (Moonmoth Lumina) and spectator stands outside a fence. Bosses rise from a central
gate. Totem-based props (Sun Mirrors, maze walls, rune tiles, eggs) reuse `totem` with new variants.

### 3.4 Arena adds (summon table)
The engine summons by `summon: [codes]` from the zone's mob list (`mobDef(zone, code)`), so the arena needs its own small list:

| code | add | build |
|---|---|---|
| 0 | Arena Gummy | `slime`, candy recolour |
| 1 | Gear Drone | `prism` recoloured metal `0x8a8c94` |
| 2 | Snapbud | `cactus` recoloured green/pink, `still` |
| 3 | Quickfoot | Snapdash raptor model, `small` |
| 4 | Ant Soldier | `scorpion` recolour without the stinger |
| 5 | Junk Crawler | `beetle` recoloured rust, `death: 'explode'` |
| 6 | Star Spark / Starmite | `wisp` recoloured `0x9ff4ff` |
| 7 | Pumpkin Pal | `slime` orange, `death: 'explode'` |

---

## 4. Suggested numbers

### 4.1 The two dials
- **Power multiplier M(s)** (shown to players as "Power ×M"): `M(s) = 5 + 15 · ((s − 1) / 149)^1.2`
  It rises gently early and faster late: ×5 at stage 1, ×20 at stage 150.
- **Boss level B(s)** (the "matching level" M is measured against): `B(s) = round(4 + 66 · ((s − 1) / 149)^0.9)`
  Stage 1 → level 4, stage 150 → level 70. **No stage ever needs a level above `MAX_LEVEL` (100):** stages 101–150 grow through
  M (×14 → ×20), extra phase abilities and faster ability cadence, not through level. This keeps `mobStats` unchanged
  (no extrapolation past 100), and heroes at the level cap still have a reason to enhance gear and team up.
- **Recommended hero level E(s)** (shown on the stage card): `E(s) = min(100, round(10 + 0.9 · s))`.
  The nameplate shows "Stage N · Power ×M · Recommended Lv E", not B, so a stage-150 boss never *looks* weaker than the hero.

Stats: `mobStats(B(s), def, 'boss')`, then `maxHp × M(s)`, damage per §4.2, then party scaling (§4.3).
Champion ×1.15 HP, showcase ×1.3 HP.

### 4.2 Damage: why a fairness clamp
Applying the full ×20 to *damage* would knock a hero out in one hit at the top (story boss base hit at B 70 ≈ 122,
×20 ≈ 2,400, a level-100 hero has roughly 1,500–2,700 HP with gear). Proposal: damage uses M(s) as the owner asked,
**but** clamped per hit to the hero's HP at the recommended level:
- basic hits and `bite`/`charge`: at most **35%** of E(s) hero HP,
- telegraphed moves and kit abilities: at most **60%** (they can be dodged and come with clear warnings).
Abilities also scale through the existing knobs instead of raw damage: +1 `rings` / `lines` / `waves` / `n2` at stages
50 and 100; kit cadence ×(1 − 0.25 · (s − 1)/149) (about 25% faster at 150); add caps +1 per 50 stages.

### 4.3 Party size
Arena HP scaling `hp × (1 + 0.6 · (n − 1))` (story guardians use 0.8, titans 0.7): ×1 / 1.6 / 2.2 / 2.8 / 3.4 for 1–5 heroes.
A slightly lower factor makes teaming up feel rewarding, because dodging and adds are harder to manage alone. Party stage = the
lowest unlocked stage among members (or the host's, if everyone has reached it).

### 4.4 Time to beat (model: on-level hero beats a story boss in ~70 s, from docs/BALANCE.md)
| stage | M | B | rec. Lv | boss HP (solo) | solo | party 3 | party 5 |
|---|---|---|---|---|---|---|---|
| 1 | 5.0 | 4 | 11 | 6.6k | 1.5 min | 1.1 min | 1.0 min |
| 10 | 5.5 | 9 | 19 | 20k | 1.8 min | 1.3 min | 1.2 min |
| 25 | 6.7 | 17 | 33 | 72k | 2.0 min | 1.5 min | 1.4 min |
| 50 | 9.0 | 28 | 55 | 264k | 2.2 min | 1.6 min | 1.5 min |
| 75 | 11.5 | 39 | 78 | 708k | 2.4 min | 1.7 min | 1.6 min |
| 100 | 14.2 | 50 | 100 | 1.58M | 3.0 min | 2.2 min | 2.0 min |
| 125 | 17.0 | 60 | 100 | 2.99M | 5.6 min | 4.1 min | 3.8 min |
| 150 | 20.0 | 70 | 100 | 5.23M | 9.8 min | 7.2 min | 6.7 min |

(Showcase +30% and champion +15% on top. `dizzy` windows cut roughly 10–15% off.) Targets for kids: **≤ 2 min**
in stages 1–30, **2–3 min** to 100, **4–6 min** to 140 in a party, and a 7–10 minute grand finale for a party. Stages past
100 are where +7/+10 gear, Arena Fervor (§5.2) and teammates matter.

### 4.5 Safety
Losing costs nothing (as in the PvP arena): you retry the stage. A "Practice" toggle lets kids replay any cleared stage
at its band's first-stage power for fun, with no rewards.

---

## 5. Rewards (proposal)

### 5.1 Per stage
Every first clear: coins (`mobStats` boss coins × 0.5 × M(s)/5), XP as a story boss of level B(s), and ore:

| stages | ore (smith `ENH_ORE` tiers) | ore per clear | champion / showcase |
|---|---|---|---|
| 1–20 | Copper Ore | 2–3 | ×2 / ×3 + a brew |
| 21–45 | Iron Ore | 3–4 | ×2 / ×3 + brew |
| 46–75 | Silver Ore | 3–5 | ×2 / ×3 + brew |
| 76–110 | Gold Ore | 4–5 | ×2 / ×3 + brew |
| 111–150 | Void Ore | 4–6 | ×2 / ×3 + brew |

Repeat clears give 30% of this. New material **Arena Medal** (`mat_medal`, 1 per clear, 3 per champion, 10 per showcase)
buys arena gear from an **Arena Quartermaster** NPC.

### 5.2 Streaks
- **Arena Fervor:** each stage cleared in one visit without the whole party being downed gives +3% damage (max +30%),
  lost on leaving the arena. Makes long runs feel powerful and shortens late fights.
- 5 in a row: Streak Chest (potions + 1 ore of the band's tier). 10 in a row: Hot Streak Chest (brew + 2 ore + 3 medals).

### 5.3 Milestone gear (first clear of the stage)
Uses the existing slots (`helmet`, `mask`, `boots` in `GEAR_SLOTS`, charm = `accessory`) and existing `GEAR_FN` functions.
Levels follow E(s).

| stage | item | slot | lvl | stats / function | theme |
|---|---|---|---|---|---|
| 10 | Rookie Ring Charm | charm | 15 | hp 60, atk 6 | a bronze ring with a tiny trophy |
| 20 | Stompjaw Sandals | boots | 28 | speed 4, `jump` | dinosaur-toe boots |
| 25 | Longneck Crest | helmet | 32 | def 4, hp 60, `steady` | leafy crest, Skyneck colours |
| 30 | Junkyard Goggles | mask | 37 | crit 4, `treasure` | mismatched lenses with a headlamp |
| 40 | Frostwing Hood | helmet | 46 | def 7, hp 120, `warm` | Glacivern scale hood |
| 50 | Twinmaw Fang | charm | 55 | elemDmg fire 0.12, water 0.12, hp 100 | a red-and-blue fang |
| 60 | Big-Brain Visor | mask | 64 | crit 6, cdr 4, `seer` | glass dome visor |
| 70 | Lighthouse Lamp Helm | helmet | 73 | def 10, hp 180, `lamp2` | Shellfort's lighthouse on a helm |
| 75 | Storm Engine Greaves | boots | 78 | speed 6, def 6, `steady` | Ampletron metal boots with sparks |
| 90 | Riddle Mask | mask | 91 | crit 8, xp 10, `seer`, `treasure` | sphinx face mask |
| 100 | Sunforge Crown | helmet | 100 | def 14, hp 260, res fire 0.15, `heat` | gold crown with sun rays (rarity 4) |
| 110 | Reefrunner Boots | boots | 100 | speed 7, hp 120, `waterwalk`, `grip` | coral boots |
| 125 | Eclipse Pearl | charm | 100 | elemDmg all 0.15, cdr 8, hp 200 | black pearl with a golden ring |
| 140 | Starscale Visage | mask | 100 | crit 10, hp 160, `seer`, `poison` | Nebulith star mask |
| 150 | Kaleido Heart | charm | 100 | elemDmg all 0.2, atk 50, hp 350, lifesteal 4 (rarity 5) | a living kaleidoscope gem |
| 150 | Crown of the Arena | helmet | 100 | cosmetic + def 16, hp 300 | banner crown, title **Arena Legend** |

Medal shop extras (repeatable): ore bundles, brews, rerolls of a missed milestone item, and colour variants of arena
gear (Champion Gold, Starlight Silver) for kids who like collecting looks.

### 5.4 Open points for engineering
- Arena dimension id, its `ZONE_INFO` entry (mobs = §3.4 adds, no keeper quest chain) and a save field `arenaBest`.
- `mobLevel` gets an arena branch returning B(s); `makeMob` takes `o.hpMul = M(s) × champion/showcase × party`.
- The six NEW moves (§1.5) and new model builders: Stompjaw, Skyneck, Clubtail, Snapdash, Skyray, Inkwell, Coralcrag,
  Grizzlord, Rhinorok, Ampletron, Zorbleflux, Blipblorp, Nullmaw, Colonel Crumbs, Scythara, Moonmoth Lumina, Talonmane,
  Riddlepaw, Mazehorn, Chompetal, Phantom Calliope, Jack-in-the-Boxer, Kaleidrax (23 new; the other 38 are reuse or extend).
- Rerun `tools/balance.mjs` with an arena section to check the §4.4 times per hero.
