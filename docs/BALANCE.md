# Balance

This file records how the game's numbers were checked and tuned, and how to check them again.
The players are kids (about 8 to 12), so the goals are fair, rewarding and never grindy or punishing:

| goal | target |
|---|---|
| ordinary monsters | 2 to 6 basic hits for an on-level hero |
| dimension guardian (boss), solo, on level | 45 to 120 s, a handful of potions at most |
| mini bosses / temple avatars | about 15 to 60 s |
| titans (potion-only areas) | hard but doable solo with potions, easy with friends |
| difficulty between zones | no spikes; the hero should arrive at each zone at about its level |
| economy | the right-grade potions, brews and armour are affordable from normal play; no buy/sell or enhance/sell loops |
| defeat | a small, predictable cost |

## How to rerun

```
node tools/balance.mjs                  # full report
node tools/balance.mjs combat           # one section: xp prog combat heroes perks titans players economy potions gear exploit flags
node tools/balance.mjs --hero rokh      # follow another hero through the progression sim
node tools/balance.mjs --json           # machine-readable output
node tools/balance.mjs --why zia 7      # damage/defence breakdown for one hero at one chapter's guardian
```

The script imports the real `js/data.js` and `js/rpg.js`, so it always reflects the current numbers. Nothing in
the game imports it. It ends with a **Flags** list: every place a number falls outside the targets above.

## Method

`tools/balance.mjs` is an expected-value model of a typical player, not a random simulation.

1. **Progression.** Walks `buildQuest()` chapter by chapter in story order (`STORY`). Per chapter the player kills
   a set number of monsters (22 in the Valley, 40-60 after), the minis the quest asks for, the guardian, the temple
   trials, side quests, about 4 chests and 1 bounty. XP comes from the same functions the game uses (`mobStats`,
   quest rewards, `gainXp`, plus the new `catchUpXp`). The player buys the chapter's armour, enhances gear to +3,
   buys the right potions, stays at the inn about twice and is defeated about once every two chapters. Skill points
   are spent as a kid would: unlock skills, raise them evenly, then passives.
2. **Combat.** For each hero, the hero's state *just before* the guardian fight (level, gear, skills, passives,
   pet) fights the zone's monsters, minis, guardian, temple avatars and titans. Damage uses `calcStats`,
   `skillInfo`, `skillCd`, element multipliers, crit and armour rules mirrored from `main.js` (crit ×1.7, armour
   ×0.55 on basic non-weakness hits, boss attack cooldown ×0.7, guardian moves every 4.4/3.5/2.6 s by phase).
   Skill area effects are scored by geometry (a fan only hits a big target with the arrows that fit its width).
   Assumptions for a kid: lands about 85% of basic swings on monsters and 70% on bosses, uses skills about 60% of
   the time they are ready, dodges about half of the telegraphed big attacks. The kid fights with the hero's home
   element and switches only if the target resists or is immune to it.
3. **Economy.** Income per chapter (kills, quests, chests, bounties, sold materials) against the price of the
   right heal potion, brews, armour and shop accessories, all shown as "monsters' worth of coins".
4. **Exploits.** Every shop item is checked for buy-then-sell profit, every enhancement step for
   enhance-then-sell profit, farm seeds for crop profit, and duplicate mount rewards.
5. **Sensitivity.** The same progression is rerun for a player who skips side quests, a story-only player
   (no extras, 60% of the monsters) and an explorer (50% more monsters, all extras).

All assumptions sit in the `A` object at the top of the script and the goals in `TARGET`, so they are easy to change.

## Findings before tuning

From the original numbers (77 flags):

- **Far too much XP.** Each chapter gave about 2.2 times the XP needed to reach the next zone's level. Guardian
  XP alone (×40) was 20-50% of it. The typical player left the Valley at level 16 (Woods is level 8), was level 100
  by the Lava zone, and fought everything after chapter 2 heavily over-levelled.
- **Chapter 1 was a wall.** King Gloop was level 11 against a level-8 hero: 113 s and about 42 potions solo on
  average, 57 for the slowest hero. After that, guardians died in 10-30 s, minis in 2-5 s, monsters in 1-2 hits.
- **Titans and the Rift Horror were trivial**, because of the over-levelling: titans 9-27 s with no potions,
  the Rift Horror 3-8 s.
- **Heroes were unequal.** Single-target damage relative to the average hero: Rokh 1.4-2.4x, Zia 0.5x.
- **Enhance-then-sell loop.** `sellPrice` gave +25% of the item's price per enhancement level, more than the
  smith charges at many steps: 92 profitable enhance-then-sell steps.
- **Defeat cost 10% of coins with no cap.** Coins pile up, so by the end one defeat cost 4,418 coins, the value
  of 58 monsters.
- **Legendary brews cost 14-21 monsters' worth**, against 4-6 for Minor ones, because brew prices grew faster
  than income.
- **Duplicate item.** `acc_locket` was defined twice in `data.js`; the first definition (a shop accessory) was
  silently replaced by the royal quest's Queen's Locket, so Port Coral sold a quest reward.

## Before / after

Typical player (Leo), level when entering each chapter, at its guardian and when leaving it:

| chapter | guardian L | before in / at boss / out | after in / at boss / out |
|---|---|---|---|
| 1 Valley | 11 → 8 | 1 / 8 / 16 | 1 / 6 / 11 |
| 2 Woods | 18 | 16 / 23 / 28 | 11 / 17 / 21 |
| 3 Sand | 28 | 28 / 35 / 41 | 21 / 28 / 31 |
| 4 Water | 38 | 41 / 48 / 53 | 31 / 38 / 42 |
| 5 Mountains | 48 | 53 / 62 / 67 | 42 / 50 / 54 |
| 6 Caves | 58 | 67 / 72 / 77 | 54 / 59 / 63 |
| 7 Frost | 68 | 77 / 83 / 88 | 63 / 69 / 73 |
| 8 Crystal | 78 | 88 / 94 / 99 | 73 / 78 / 82 |
| 9 Lava | 88 | 99 / 100 / 100 | 82 / 87 / 92 |
| 10 Shadow | 100 | 100 / 100 / 100 | 92 / 97 / 100 |

Combat, average over all eight heroes, solo, on-level hero from the progression sim:

| | ch1 | ch2 | ch3 | ch4 | ch5 | ch6 | ch7 | ch8 | ch9 | ch10 |
|---|---|---|---|---|---|---|---|---|---|---|
| guardian seconds, before | 113 | 39 | 31 | 27 | 19 | 12 | 13 | 12 | 10 | 15 |
| guardian seconds, after | 70 | 58 | 69 | 78 | 71 | 56 | 64 | 70 | 68 | 99 |
| guardian potions, before | 42.1 | 2.9 | 1.8 | 0 | 0.3 | 0 | 0.1 | 0 | 0.1 | 0 |
| guardian potions, after | 3.6 | 0.6 | 0.6 | 0.1 | 1.1 | 0.8 | 0.5 | 0.1 | 0.9 | 0.9 |
| basic hits per monster, before | 1.3 | 1.1 | 1.8 | 2 | 2 | 1.6 | 1.6 | 1.9 | 1.8 | 2.6 |
| basic hits per monster, after | 2.5 | 1.8 | 2.9 | 3.3 | 3.2 | 2.7 | 2.6 | 3.3 | 3.2 | 4.4 |

Temple avatars went from 2-23 s to 15-68 s.

Titans, solo, hero at the guardian of that chapter:

| titan | before: time / potions avg (max) | after: time / potions avg (max) | after, party of 3 |
|---|---|---|---|
| Mawdeep (Water, L42) | 27 s / 0.8 (3) | 110 s / 6.5 (16) | 73 s / 0.4 each |
| Stormcrown (Mountains, L52) | 19 s / 0 | 90 s / 0.6 (3) | 60 s / 0 |
| Pyrrhus (Lava, L92) | 11 s / 0 | 96 s / 3.3 (8) | 64 s / 0.5 each |
| Rift Horror (party of 2) | 3-8 s | 33-44 s | - |

At the end of the titan's chapter the solo times drop to 53-79 s and 0.3-2.6 potions.

Hero single-target damage relative to the average hero (neutral guardian, same level and gear):

| hero | before (ch2-ch10) | after (ch2-ch10) |
|---|---|---|
| Leo | 1.2-1.5 | 1.2-1.3 |
| Kael | 0.6-0.8 | 0.7-0.9 |
| Rokh | 1.4-2.4 | 1.2-1.5 |
| Ignis | 0.9-1.2 | 1.0-1.2 |
| Luna | 0.6-1.0 | 0.7-1.0 |
| Nerissa | 0.7-0.8 | 0.7-0.9 |
| Zia | 0.5-0.7 | 0.7-0.9 |
| Yuki | 1.1-1.3 | 1.1-1.3 |

The slower heroes (Kael, Luna, Nerissa, Zia) are also the ones that almost never go down (tank, healer, shields),
so their guardian fights are longer but safer.

Economy and exploits:

| | before | after |
|---|---|---|
| enhance-then-sell profitable steps | 92 | 0 |
| buy-then-sell profit | none | none |
| defeat cost at ch5 / ch10 | 1,098 / 4,418 coins (32 / 58 monsters) | 167 / 305 coins (5 / 4 monsters) |
| Legendary brew price (monsters' worth) | 11.5-19.1 | 5.3-8.8 |
| Superior brew price (monsters' worth) | 8.1-13.5 | 5.2-8.7 |
| right-grade heal potion | 1.3-4.8 monsters | unchanged |
| flags | 77 | 8 |

## What changed and why

All changes are numbers in `js/data.js` and `js/rpg.js`, plus one line in `js/main.js`. No item ids or save
fields were renamed, so old saves load as before (an old save keeps its level and its XP towards the next level;
the next level just needs a bit more XP).

### XP and pacing
- `xpNeed(l)`: `40 + 16l + 0.3l²` → `50 + 22l + 0.45l²`. About 40% more XP per level, so the same play no longer
  overshoots each zone.
- Monster XP `5 + 3L` → `5 + 2.6L`. Mini XP ×10 → ×6, guardian ×40 → ×15. The guardian was handing out a whole
  zone's worth of levels at once.
- Story quest XP (`buildQuest`, `part`) ×1.15. Story quests are now the backbone of levelling (30-45% of a
  chapter's XP), which helps the players who skip extras.
- New `catchUpXp(P, zone)` in `rpg.js`, applied to kill XP in `creditKill` (the one-line change in `main.js`):
  kills give +12% XP for each level the hero is below the zone's level + 2, up to 2.5x. A hero at or above the zone's
  level gets nothing extra. This pulls players who skip content back towards the zone level without
  pushing the typical player ahead.

### Monsters (`mobStats`, `mobLevel`)
- Base HP `16 + 7L + 0.12L²` → `(26 + 7L + 0.12L²) × (1.3 + L/250)`. The hero's power grows faster than a plain
  level curve (skill ranks, passives, gear enhancement, pets), so monster HP needs a growing factor to stay at 2-6 hits.
- Monster damage `3 + L + 0.006L²` is unchanged; the multipliers below changed.
- Guardian: level = zone + 10 (zone + 7 below level 5, so King Gloop is level 8, not 11). HP ×52 → ×(10 + 2·min(L, 90)), so the
  fight length stays about the same at every level instead of shrinking. Damage ×2.5 → ×(0.6 + 0.0085L). Guardians
  hit very often (cooldown ×0.7 plus specials), so the old ×2.5 is what made chapter 1 cost 42 potions.
- Minis: HP ×9 → ×(12 + 0.6L), damage ×1.5 → ×1.25.
- Temple avatars: HP ×10 → ×(12 + 0.6L), damage ×1.6 → ×1.3.
- Titans: HP ×45 → ×(16 + 2.1L), damage ×2.4 → ×(1.3 + 0.01L). Hard solo with potions, easy with friends.
- Rift Horror (party only): HP ×14 → ×(20 + L), damage ×1.6.
- Party HP scaling in `main.js` is untouched (boss ×(1 + 0.6(n−1)), minis and titans ×(1 + 0.5(n−1))).

### Heroes (skills in `HEROES`)
- Rokh was too strong: Arrow Storm R(1.1,1.6) → R(0.8,1.1); Blast Arrow fan [1,1,1,2,3] → [1,1,1,1,2] (damage
  R(2.4,4) → R(2.6,4)); Hunter's Focus R(0.25,0.5) → R(0.2,0.4); Rain of Arrows R(1.6,2.6) → R(1.4,1.9).
- Zia was too weak: base attack 0.8 → 0.88; Prism Ray R(3,5) → R(4.5,8); Chain Spark R(1.6,2.6) → R(2.2,3.6);
  Prismatic Storm beam R(4,6.5) → R(6,10).
- Kael: base attack 0.95 → 1; Shield Bash R(2,3.4) → R(2.4,4.2); Blade Cyclone R(0.6,1) → R(0.7,1.2).
- Leo: Boulder Toss boulders [1,1,2,2,3] → [1,1,2,2,2], damage R(2.2,3.4) → R(2.4,3.6).
- Yuki: Winter's Edge R(0.3,0.6) → R(0.25,0.45).

### Economy
- `sellPrice`: an enhanced item now sells for 40% (the normal sell rate) of its price **plus the coins spent on its
  enhancement**, instead of +25% of its price per level. Enhancing is never profitable to sell, but you still get
  some of the money back.
- `deathCost`: 10% of coins, now capped at `5 + 3 × level` (305 coins at level 100).
- `GRADE_PRICE` (brew price multiplier per grade) `[1,3,7,14,26]` → `[1,3,6,9,12]`, so brews cost about the same
  number of monsters at every grade.
- Removed the dead first definition of `acc_locket` (the shop "Mending Locket" that the Queen's Locket replaced)
  and took `acc_locket` out of the Port Coral shop list, so a quest reward is no longer for sale. The id and the
  quest reward are unchanged.

## Weapon perks

The basic attack grows with the weapon's enhancement (`PERK_STEPS`, `WPERK`, `WEAPON_PERKS_BY_STYLE`,
`WEAPON_FINISHER` in `data.js`; `rpg.weaponPerks`; used by `doAttack` in `main.js`). The perks are mostly reach,
area and looks, so the extra damage is small:

| | melee (Leo, Kael, Nerissa, Yuki) | arrow (Rokh) / bolt (Luna) | shard (Zia) | bomb (Ignis) |
|---|---|---|---|---|
| +3 | reach ×1.15, swing trail | shots 15% faster and 15% longer (≈30% range), glowing trail | same | same |
| +5 | wider swing (min dot 0.2 → −0.3) and 30% splash within 2 m of a struck monster (max 4) | pierce one monster | shards hit +0.35 m off their line | blast radius 3.2 → 4 |
| +7 | every 4th attack: element strike, 25% atk (fire/water burst r 2.2, wind zaps 2 more, earth heavy knockback) | same | same | same |
| +10 | every 3rd attack in a row (gaps ≤ 1.6 s): Leo/Kael/Yuki shockwave r 3.2-3.6, Nerissa wave 8 m, 35% atk | Rokh 2 side arrows at 50%; Luna chains to 3 more at 40% | 2 side shards at 50% | 3 bomblets at 20% (r 1.8) |

Weapon tier only changes how bright the trails are. `node tools/balance.mjs perks` shows the expected single-target
gain per basic attack (+6% at +7, +6% to +18% at +10) and the share of the hero's whole damage: 2-6% at +10, against
about 25-32% for the +3 → +10 enhancement itself. The typical player of the model enhances to +3, where the perks add
no damage, so the tables above are unchanged; the playerOffense model includes the perk damage when a weapon is above +3.
The `perks` flag fires if the perks ever add more than 12% to a hero's damage.

## Charged attack

Holding ATTACK (weapon slot only) fills a ring around the hero: half at 0.55 s, full at 1.1 s (`D.CHARGE`). Letting go at
half or full unleashes the hero's power attack (`D.CHARGE_MOVE`: Power Smash/Cleave, Tide Sweep, Blade Rush dash,
Power Shot piercing arrow, Star Burst big bursting bolt, Prism Lance giant piercing shard, Big Bomb) for ×1.4 / ×2 a
basic hit; melee at full charge hits all the way round with a shockwave. Normal attacks keep repeating while the button is
held (as with auto-aim), so the power attack is extra damage; it costs one attack cooldown of recovery. Weapon perks ride
along (element strike at +7, finisher at +10 on a full charge, fan / chain / bomblets).

The model gives the kid full charges for 30% of the attacking time (`A.chargeUse`). Cycling full charges all the time
gives (1.1 + 2·cd) / (1.1 + cd) of the tapping basic damage: +18% (Yuki, fastest) to +42% (Ignis, slowest); at the
typical 30% use +5% to +13% basic damage (see `node tools/balance.mjs perks`). Flags went from 8 to 7 (the ch3 guardian
time spread closed a little); everything else stays inside the targets.

## Melee feel (contact timing, hit-stop, stagger, knockback)

`main.js` FEEL. A melee swing now lands at its contact frame instead of on the press: the wind-up is the hero's attack
cooldown × 0.22, kept between 50 and 100 ms (Leo 92 ms, Kael / Nerissa 100 ms, Yuki 53 ms; the power attack 70 ms, its
charge being the wind-up). The cooldown still starts at the press, so damage per hit and hits per second are unchanged;
the only change is that the hit set is taken ~0.1 s later (the hero steps up to 0.45 blocks toward the target meanwhile,
never into blocks or off a ledge, so nothing that was in reach drops out). `tools/balance.mjs` output is identical.

Looks only (no gameplay effect): hit-stop freezes the swinging hero's pose and the struck monster's pose for 55 ms
(crit 85 ms, power attack 110 / 140 ms, close skill hits 40 ms; big monsters 60% of that). Cooldowns, the clock and big
monsters' AI keep running, so a boss is never held by it.

Gameplay effects (owner side, `damageMob`):
- **Stagger**: a melee blow pauses a *small* monster's AI for 0.2 s (power attack 0.3 s), at most once per 1.2 s per
  monster (power attack always). A bite being wound up waits during that time, so small monsters attack at most ~15%
  slower while a melee hero is hitting them (~25% under constant power attacks, which cost recovery). Bosses, mini bosses,
  avatars, titans, totems and rooted monsters never stagger.
- **Knockback by weight** (all hits that already knocked back): light monsters (radius ≤ 0.55) ×1.2 with a hop, normal ×1,
  heavy (radius ≥ 0.95) ×0.65 with a small hop; big and rooted ones still 0 (they only flinch). A basic hit moves a slime
  about half a block, well inside every melee reach (2.9+), so the next swing still connects.

## Visible gear and wings

`node tools/balance.mjs gear` prints the table below (prices against the leo model's income in the chapter whose shop
sells the item) and flags shop gear above 60% of a chapter's income or a wing upgrade above 1.5 chapters. No flags.
Stats are modest on purpose (a helmet is worth roughly half a charm); the powers are the point.

| slot | item | lvl | price | sold | stats | powers |
|---|---|---|---|---|---|---|
| helmet | Lantern Cap | 10 | 260 | Valley | +20 HP, +2 def | lamp |
| helmet | Stormguard Helm | 36 | 1400 | Highpass | +90 HP, +6 def, −10% wind dmg | no knockback / pull |
| helmet | Deepdelver Helm | 46 | 1700 | Caves | +110 HP, +7 def | bright lamp, dig ×1.5 |
| helmet | Frostfang Helm | 56 | 2200 | Frost | +150 HP, +9 def, −10% water dmg | no freeze |
| helmet | Magmaward Helm | 74 | 6500 | Lava | +240 HP, +14 def, −15% fire dmg | heat shield (no heat, lava safe) |
| mask | Leafweave Mask | 8 | 200 | Woods | +25 HP | no poison |
| mask | Diving Goggles | 26 | 900 | Port Coral | +40 HP, −8% water dmg | breathe underwater, swim fast |
| mask | Seer's Visor | 44 | 1500 | Caves | +4% crit | see sneaking monsters, chests sparkle |
| mask | Starseer Mask | 80 | 7000 | Rift Landing | +120 HP, +8% crit | seer + treasure + no poison |
| boots | Springheel Boots | 6 | 150 | Valley | +3% speed | jump ×1.18 |
| boots | Dune Striders | 16 | 420 | Sand | +4% speed | no quicksand |
| boots | Tide Treaders | 30 | 1300 | Port Coral | +50 HP, +3% speed | walk on water, swim fast |
| boots | Frostgrip Boots | 54 | 2000 | Frost | +5 def, +4% speed | grip on ice |
| boots | Emberwalk Boots | 76 | 6000 | Lava | +6% speed, −10% fire dmg | walk on lava |
| wings | Glimmer Wings (gift) | 30 | — | level 30 | +3% speed | double jump, float |
| wings | Angel Wings (Luna) | 1 | — | Luna's start | +3% speed | double jump, float |
| wings | Zephyr Wings | 50 | 3200 + 12 Storm Feather + 3 Skystone | Wingwright | +60 HP, +5% speed | + glide |
| wings | Aurora Wings | 70 | 7500 + 10 Raw Gem + 5 Skystone | Wingwright | +150 HP, +4% crit, +7% speed | + fly (25 s meter) |
| wings | Celestial Wings | 90 | 14000 + 8 Ember Heart + 8 Void Dust + 8 Skystone | Wingwright | +260 HP, +6% crit, +9% speed | + endless, ×1.6 flight speed |

Shares of a chapter's income: shop gear 10-27% (52-57% for the three late fire/rift pieces); wing upgrades 44% (ch6),
72% (ch8) and 120% (ch10, but level 90 is post-story where coins pile up). Wings cannot be sold (`nosell`) and are not
enhanced (`enhCost` is weapon/armour only); a replaced pair is used up by the upgrade. The survival potions stay useful:
the Cloudwalk Draught is the only way up before level 70 (and Skystones for every wing upgrade come from the Sky Isles),
and goggles / the Magmaward Helm cost a gear slot.

## Known limits and open points

- It is a model. Kill counts, hit and dodge rates and skill use are guesses about a typical kid; the in-game feel
  should still be playtested, especially the chapter 1 guardian (1-6 potions now depending on the hero, the most in the game; it is the
  tutorial boss and the Valley sells cheap potions).
- Remaining flags (8): Woods monsters take 1.8 hits (the player is still a little over level after the Valley);
  guardian time varies 3-4x between heroes in some chapters because of element matchups and support heroes being
  slower but much safer; Rokh is 1.5x the average at chapter 10.
- Stormcrown is the easiest titan (0.6 potions); Mawdeep is the hardest (up to 16 potions for an unlucky solo
  player at the guardian's level, 2.6 at the chapter's end).
- A story-only player (no extras, 60% of the monsters) now meets every guardian 2-3 levels under its level, thanks to
  story catch-up XP (see "Launch review"). Their guardian fights from chapter 5 are still long (105-150 s, 4-9
  potions) because they skip the optional temples (no Awakening, no Emblem of Four). Skipping only side quests is fine.
- Coins are still plentiful later (about 50k left at the end); prices for late shop items could rise if gold
  should matter more. Every crop now sells for a little more than its seed (wheat about 770 coins an hour with all
  8 plots tended non-stop, the others about 400); see `node tools/balance.mjs exploit`. The SP every 8th harvest
  (24 SP an hour when tended non-stop) is the bigger draw; see docs/LAUNCH_BALANCE.md.
- Guardians are tuned for solo play; parties rely on the existing HP scaling in `main.js`.

## Launch review (December 2026)

A pre-launch pass (full report: `docs/LAUNCH_BALANCE.md`) changed these numbers. The balance model is unchanged and
still ends with 7 flags (the same ones as before).

| what | before | after | where |
|---|---|---|---|
| reward potions (King Gloop, camp keepers, Warden Sol, the Elder in chapter 10, supply quests, Treasure Legend, Royal Feast, two party quests) | fixed grades: Potions (level 20) for level-6 to 17 heroes, Grand Potions (level 40) for level 60-95 heroes at 47-70% strength | token `HEAL`: the heal potion graded for the hero's level when the reward is handed out | `data.js` rewards, `rpg.resolveReward` |
| bounty SP | 1 / 1 / 2 SP for every hunt, any hero level | no SP when the hero is more than 15 levels above the dimension (`rpg.BOUNTY_SP_GAP`); coins and XP unchanged | `rpg.bounties(zone, day, heroLevel)`, bounty board |
| guardian rematch | could be called again at once | rests 150 s after a defeat (`BOSS_REMATCH_CD`); the first fight is never blocked | `main.js` `ritualBlock`, `creditKill` |
| titan quest offered at | Abyss 30, Sky Isles 40, Magma Heart 75 (titans 42 / 52 / 92) | 36 / 46 / 84 | `SIDE` `abyss1`, `sky1`, `magma1` |
| harvest XP | `6 + grow/12 + 2·level` for every crop: wheat tended non-stop gave 7,500 XP/h at level 10, 23,000 at 50 (more than hunting) | `6 + grow/12 + 2·level·min(1, grow/600)`: about 4,000-4,600 XP/h at level 10 and 7,500-8,500 at 50 for every crop; starfruit unchanged | `rpg.harvest` |
| story catch-up XP | none (catch-up only on kill XP, up to zone level + 2) | every main-quest step from chapter 2 has a target level `lv` (zone + 3 for the keeper and the hunt, + 4 back at the keeper, + 4 trial, + 6 mini boss, + 10 guardian); a hero below it gets +50% story XP per level short, up to x6 (`rpg.storyXp`, `STORY_CATCH`) | `data.js` `buildQuest`, `rpg.storyXp`, `main.js` `advance` |
| Old Diggory hunt reward | Miner's Lantern (also Ossie's quest reward) | Vampire Tooth | `MINI_ACC[9]` |

Why the rematch rest: a guardian gives 15 monsters' XP and 35 monsters' coins, plus ore, potions, brews, a 25%
guardian weapon and a 15% Phoenix Feather. At chapter 9 that is about 3,500 XP and 2,500 coins every 90 s or so of
ringing the gong, three to four times the XP of hunting and by far the best coins. Mini bosses (240 s) and titans
(180 s) already rested.

Story catch-up, level at each guardian (hero / guardian; `node tools/balance.mjs players`):

| player | ch5 Granitus | ch6 Gloomfang | ch7 Frostmaw | ch8 Prisma | ch9 Ignarok | ch10 Malgrath |
|---|---|---|---|---|---|---|
| story only, before | 42 / 48 (145 s, 9 potions) | 51 / 58 | 60 / 68 | 69 / 78 (137 s) | 78 / 88 (157 s, 12 potions) | 88 / 100 |
| story only, after | 45 / 48 (142 s, 8) | 55 / 58 | 65 / 68 | 74 / 78 (121 s) | 85 / 88 (149 s, 9) | 97 / 100 |
| skips side quests, before | 47 / 48 | 56 / 58 | 65 / 68 | 73 / 78 | 82 / 88 | 92 / 100 |
| skips side quests, after | 48 / 48 | 57 / 58 | 66 / 68 | 76 / 78 | 85 / 88 | 97 / 100 |
| typical | 50 / 48 | 59 / 58 | 69 / 68 | 78 / 78 | 87 / 88 | 97 / 100 (unchanged) |

The typical and explorer players are unchanged (they are at or above each step's target). Raising the kill catch-up
margin above zone + 2 was tried and moved the story-only player less than a level while pushing the typical player up
in chapters 1-2, so it stays at + 2. A hero who joins a party far ahead now also gets the catch-up on the adopted
steps (a fresh hero adopting up to chapter 9 lands at about level 89 instead of 60). The out-of-combat regeneration
(about 3%/s after 6 s calm, never near a guardian) is not in the model: it lowers potions between fights, not in
guardian fights.

