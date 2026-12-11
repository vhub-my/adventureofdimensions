# Pet Synergy, pet gear, Pet SP and pet auras (design, v1 draft)

Status: design + mockup (`tools/mockups/pet-synergy.html`). Not built into the game yet. Numbers are first guesses, to be
tuned with `tools/balance.mjs` once built.

## 1. Synergy bar

- Every hero with a Companion has a **Synergy bar** (0-100) under the health bar, with the Companion's face on it.
- It fills when:
  - **you take damage from a monster:** +60 × (damage ÷ your max health). A hit worth 10% of your health gives +6.
  - **you hit a monster:** +0.5 per hit; skill and power hits give +1.5. This fills about a third as fast as taking damage.
- Gear (Charm slot) and Pet SP (Synergy Surge) make it fill faster.
- **Nothing ever empties it but a transformation.** It is saved with the character and carries over after battles, logout
  and realm changes, so a player can save a full bar for the next boss.
- When it is full, the Synergy button (Companion portrait, beside the attack button) glows and pulses. **One tap
  transforms.**
  - It can be used in any fight out in the world, the arena and castles.
  - It can't be used in towns or while riding, since there is nothing to fight there.

## 2. Synergy form

- The Companion grows into a **hero form**, a little taller than the player's hero, with a pillar of light and its aura
  flaring.
- **Duration:** 12 s + 0.4 s per Companion level (12.4 s at level 1, 22 s at 25, 32 s at 50). Long Bond adds 1.5 s per rank,
  and some charms add more.
- **Behaviour:**
  - **Attacks:** auto-attacks your target, or the nearest foe if you have none, about once a second.
  - **Can't be hurt**, so the timer is the only limit.
  - **Damage:** about 80% of your own hit at the same level, so it roughly doubles your damage while it lasts without
    taking over the fight.
- **Two skills:** two new buttons appear above your skill bar while the form lasts. Skill 1 has a short cooldown (7-8 s),
  skill 2 a long one (15-24 s, usually support). Ranks from Pet SP make them stronger.
- When the timer ends the form shrinks back into the Companion. The bar starts filling from 0 again.
- Other players in the party see your form and its skills (sent like skill effects).

| Companion | Form | Element | Skill 1 (attack) | Skill 2 (support) |
|---|---|---|---|---|
| Pebbles (Stone Armadillo) | Bastion, the Stone Knight | earth | Quake Slam: the ground cracks and foes near the target are stunned | Stone Wall: you and friends take 40% less damage for 5 s |
| Skye (Griffin Chick) | Skye, the Griffin Paladin | earth | Sky Lance Charge: a lance charge that knocks foes back | Dawn Wings: heals you and friends by 20% |
| Cinder (Ember Fox) | Cinder, the Nine-Tail Ranger | fire | Flame Volley: burning arrows, one from each of nine tails | Nine-Tail Blaze: the target takes 25% more damage for 8 s |
| Fizzle (Spark Salamander) | Fizzle, the Magma Brawler | fire | Magma Fists: a flurry of burning punches | Eruption Roar: fire erupts and burns every foe nearby |
| Nimbus (Cloud Owl) | Nimbus, the Storm Sage | wind | Thunderhead: lightning that leaps between 5 foes | Gale Ward: pushes foes back, heals you and friends 25% over 5 s |
| Shelly (Tide Turtle) | Shelly, the Tide Guardian | water | Tidal Surge: a ring of waves crashes into foes and slows them | Shell Fortress: shields worth 25% health for you and friends |
| Glint (Crystal Moth) | Glint, the Prism Mage | wind | Prism Beam: a rainbow beam that hits 3 times | Dazzle Burst: dazzles foes and refreshes your skill cooldowns |
| Sleet (Frost Wolf Cub) | Sleet, the Frost Wolf Warrior | water | Blizzard Fangs: ice-blade strikes that freeze the target for 2 s | Howl of Winter: ice spikes and a snowstorm slow every foe nearby |

Models: `js/petforms.js` (`formModel(kind)`, not wired in yet); preview with `tools/petview.html`.

## 3. Companion gear

- **Three slots:**
  - **Collar:** attack, crit.
  - **Vest:** health, defence.
  - **Charm:** Synergy fill, form time, form skill power.
- **Grades:** Common, Uncommon, Rare, Epic and Legendary, with the same colours as hero gear.
- **What gear affects:**
  - the Companion's normal abilities and its Synergy form;
  - a small part (25%) of Collar and Vest stats is also added to the hero (shown as "Bond bonus").
- **Looks:** gear shows on the pet (collar colour, a charm hanging from it) and on the form (trim colours).
- **Where to get it:**
  - Keeper Fen's Grove shop sells Common to Rare for coins.
  - Bosses drop Rare and Epic.
  - The Arena Medal shop sells Epic and Legendary.
  - Grove side quests give set pieces.
- **Smith:** the smith can enhance pet gear like hero gear (+1 to +10).

## 4. Pet SP (separate from the hero's SP)

- **Earning:** +1 Pet SP per Companion level, plus +2 at Young (10), Grown (25) and level 50. That makes 55 in total.
- **Ranks:** each costs 1 SP for ranks 1-3 and 2 SP for ranks 4-5. Maxing everything costs 59, so players choose. Keeper
  Fen resets Pet SP for coins.
- **Spend on:**
  - **The 4 Companion abilities:** ranks 1-5, each rank +12% power and -5% cooldown. An ability unlocks at its level as now.
  - **The 2 Synergy skills:** ranks 1-5, each rank +15% power.
  - **Bond passives:**
    - Synergy Surge (+8% fill per rank, 5 ranks);
    - Long Bond (+1.5 s form time per rank, 5 ranks);
    - Kindred Aura (+25% Companion aura bonus per rank, 3 ranks).

## 5. Companion aura

The Companion gets its own aura, like the hero's level aura, in its element colour. It grows with the Companion's level
(level 50 is the Companion's maximum):

| Level | Aura | Look |
|---|---|---|
| 5 | Spark | a soft ring under its feet |
| 15 | Glow | the ring glows, and motes of light rise |
| 25 (Grown) | Crest | its element sigil turns under it |
| 35 | Halo | a small halo floats above it |
| 45 | Radiance | twin rings turn in opposite directions, and sparkles appear |
| 50 | Bond Star | prismatic rings, and a star shines above it |

- In Synergy form the aura grows with the form and flares while the transformation happens.
- The aura's stat bonus is today's Companion aura (for example +3 defence), raised by Kindred Aura.

## 6. Training (the Companion's beginner lessons)

The Companion arrives from Keeper Fen after King Gloop, after Trainer Hale's beginner training. Its first lessons teach
everything new, with the coach arrow on each button:

1. **Meet your Companion** (as now).
2. **Dress your Companion:**
   - Fen gives a **Sprout Collar**;
   - open Companion > Gear and put it on.
3. **Spend Pet SP:** the Companion arrives with 1 Pet SP; open Companion > Skills and rank up its first ability.
4. **Synergy training** in the Grove's training ring:
   - the dummy hits back softly, and training fills the bar fast;
   - transform for the first time and use both form skills.
5. **First Lessons** (2 training sessions, as now).

The tutorial tip cards explain the Synergy bar the first time it reaches 50% and 100%.

## 7. Save data (for later)

`P.pet` gains:

- `syn` (0-100);
- `sp` and `ranks` (`{ a0..a3, f1, f2, surge, long, kin }`);
- `gear` (`{ collar, vest, charm }` as item entries with `l` for enhancement).

Old saves start with `syn` 0, Pet SP equal to the levels they already have, and empty gear.
