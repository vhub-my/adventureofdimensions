# Launch balance and gaps review (December 2026)

A pre-launch pass over progression, economy, combat, story and kid-friendliness, for a family launch (kids about 8 to
12, mostly on phones). Numbers come from `node tools/balance.mjs` (an expected-value model, not a playtest),
`node tools/questcheck.mjs` (0 failures) and `tools/questplay.mjs` (all passed after the changes), plus reading
`data.js`, `rpg.js`, `activities.js`, `hints.js` and `main.js`. Gear slots, flight, heat and underwater code were left
alone (another branch). Robustness, saves and security are covered by a separate review.

**Overall:** the core curve is in good shape. A typical player arrives at every guardian at about its level, guardian
fights take 30-80 s with 0-3 potions, defeat costs a few monsters' worth of coins and never items, and there are no
buy/sell or enhance/sell loops. The biggest risks for kids are a few reward and grind leaks (fixed below), players who
only follow the quest box falling behind from chapter 5, and a younger sibling's story jumping ahead when they join
an older sibling's party.

## Findings, by impact on a kid's experience

### Critical (fixed)

| # | Finding | Fix |
|---|---|---|
| C1 | **Reward potions a kid could not drink or that had gone weak.** King Gloop (hero level ~6) and the Woods keeper (~12) gave Potions that need level 20; the Valley/Woods/Sand supply quests, the Royal Feast and "Better Together" did the same. From the Frost on, keepers, the Elder, Warden Sol and several quests gave Grand Potions that are only 47-70% as strong for a level 60-95 hero. The HUD potion count included them, so a kid could see "5 potions" and have none that worked. | New reward token `HEAL` = the heal potion graded for the hero's level when the reward is handed out (`rpg.resolveReward`). Used by all those rewards. |
| C2 | **Guide and tips described healing that no longer exists.** "Every camp and outpost ... rest for free. Waystones heal you too", "you wake at your last waystone", the Waystone tip and the Waystone Scroll text all predate homes and paid inns. A hurt kid would walk to a waystone and get nothing. | Texts now match the game: free bed at home, paid camp inns, free half-heal bedrolls at outposts, levelling heals, you wake at home or your last inn, items are never lost. |
| C3 | **Titan quests offered far below the titan.** The Abyss quest appeared at level 30 for a level-42 titan, the Sky Isles at 40 for 52, the Magma Heart at 75 for 92. Even at the guardian's level the model has Mawdeep at 6 potions on average (16 unlucky) solo. | Offered at 36 / 46 / 84. The places stay open to explore. |

### Should (fixed)

| # | Finding | Fix |
|---|---|---|
| S1 | **Guardian rematch farm.** No rest after a guardian falls: ring again at once. A guardian pays 15 monsters' XP, 35 monsters' coins, ore, potions, brews, 25% guardian weapon, 15% Phoenix Feather: about 3-4x hunting's XP per minute and by far the best coins. | Guardians rest 150 s before a rematch (mini bosses 240 s and titans 180 s already did); the ritual says how long. The first fight is never blocked. |
| S2 | **Bounty SP farm.** 3 hunts a day per board, 4 SP each board, any level: a strong hero cleared the Valley and Woods boards in minutes for 8 SP a day (40 across all boards), enough to max every skill and talent. | No SP when the hero is more than 15 levels above the dimension; coins and XP unchanged. |
| S3 | **Farming XP beat hunting.** Every harvest gave `6 + grow/12 + 2·level` XP, so wheat (150 s) tended non-stop on 8 plots gave 7,500 XP/h at level 10 (ten levels in an hour) and 23,000 at 50. | The level part scales with growing time: every crop now gives about the same XP per hour (about hunting's rate at 10, under half from 50). Starfruit unchanged. |
| S4 | **Ignarok's hint** said "cannot be hurt by Fire: switch" but not which element beats him. | Both the immunity and "Water hits it hardest" show. |
| S5 | **Unexplained features.** Companions, mounts, potion-only places, titans, guardian rematches, the level-30 arena, weapon tricks at +3/+5/+7/+10, and "joining a host moves your story" had no Guide text. | Two short Guide pages and two added lines. |
| S6 | **Nothing on screen after the ending** ("Explore freely!"). | The quest box lists what is left: side quests, Journal, titans, rematches, fishing. |

### Should (recommended, not done)

| # | Finding | Recommendation | Effort |
|---|---|---|---|
| R1 | **Quest-box-only players fall behind from chapter 5.** The model's "story only" player (no side quests, no optional temples or bounties, 60% of the monsters) is 6 levels under Granitus (145 s, 9 potions) and 10 under Ignarok (157 s, 12 potions) and Malgrath. Two reasons: the Fire, Water and Wind temples are optional (so no Awakening: -10% health and power, no Emblem of Four), and catch-up XP only counts up to zone level + 2 while guardians are zone + 10. Raising the catch-up target or adding catch-up to story XP moved them only 1-2 levels in the model. | Make the three remaining temple trials story steps in chapters 3-5 (each needs a `qv` bump and a `migrateSave` rule; questcheck guards the layout), or have each keeper point at the temple as a marked "optional" step. | Medium (half a day with tests) |
| R2 | **Joining an older sibling's party fast-forwards the story.** A fresh hero who joins a host at chapter 9 silently completes 57 steps (rewards included) and lands at about level 60 among level-78 monsters, without having seen the story. | Ask before adopting more than a few steps ("Jump to your friend's chapter?"), or share only the current step's kills and let the joiner keep their own chapter. | Small to medium |
| R3 | **No healing outside fights.** HP only comes back from potions, meals, skills, levelling, beds and bedrolls. A melee kid often walks around at 30% after a skirmish; the balance model assumes half the damage is healed some other way. | A gentle regen after ~6 s without taking damage (e.g. 1.5% of max HP per second), off while a guardian, mini boss or titan is fighting you and in the arena. One line in the player update plus a timestamp in `hurtPlayer`; check the model's `potHealShare` afterwards. | Small |
| R4 | **Farming SP.** 1 SP per 8 harvests is uncapped (24 SP an hour of non-stop wheat). Harmless for a kid who plants a field per session, but a grinder maxes their hero. | Count SP only for crops that grow 5 minutes or more, or cap farm SP per real day. Update the Farming guide line. | Small |
| R5 | **Hero spread on guardians.** The model flags 4x guardian-time differences (e.g. Zia 122 s vs Rokh 33 s at Prisma). Much of it is the model's kid, who never switches to the element a guardian is weak to; the slow heroes also almost never go down. | First teach the model to switch to a known weakness (the hints now name it), then re-check before touching hero numbers. | Small (model) |
| R6 | **Mini boss and titan rests reset on relog** (they live in memory), and so does the new guardian rest. Relogging is slow enough that this is minor. | Keep the rest times in the save (`P.minis` already counts kills). | Small |
| R7 | **Coins pile up late** (about 50,000 unspent at the end; the drake costs 6,000). | Cosmetic sinks (pet hats, house furniture, dyes), as REVIEW.md suggests. | Medium |

### Nice

- **Woods monsters die in 1.8 hits** (target 2-6): the player leaves the Valley at level 11 for a level-8 zone. Harmless for kids.
- **Mini boss side-quest rewards** for Water and Mountains are 300-coin shop accessories (Tide Pearl, Gale Feather): flat after a mini boss.
- **Caves have one treasure chest** (other dimensions 5-10).
- **After level 100** XP is wasted and there is no new goal besides stickers and fish. A post-game ladder (harder rematches, a weekly realm goal) would keep older kids playing.
- **Ultimate unlocks at the Mountains guardian** (about level 48, many hours in). Fine, but worth a teaser line earlier.
- Reading level is mostly good (dialog lines average 16 words, short sentences). One tricky phrase ("half again as hard") was rewritten.

## What was fine

- **Pacing (typical player):** levels at each guardian 6, 17, 28, 38, 50, 59, 69, 78, 87, 97 against guardians 8-100; story quests give 27-46% of a chapter's XP; 13-25 kills per level. Rough play time: about 45 minutes for the Valley, 1-1.5 hours per later chapter, 12-15 hours for the story (an estimate from kill counts, not measured).
- **Level gates** (gear tier = dimension level - 4, accessories, rods 8/30/40, arena 30) all open before or as the story needs them. Skill ranks open every 10 levels up to 80.
- **Economy:** right-grade heal potions cost 1-5 monsters' worth of coins, brews 4-9 (Minor ones 6-12), the chapter's armour 8-28; mounts are 0.2-0.5 of a chapter's income; no buy/sell, enhance/sell or crop loss loops; a second strider pays 104 coins.
- **Defeat:** at most `5 + 3 × level` coins (a few monsters), no items, no XP; in a party friends have 30 s to revive. The arena costs nothing.
- **Combat:** guardian fights 30-80 s for most heroes with 0-3 potions; King Gloop (the first) takes 1-5 potions, and the city sells them cheaply. The charged POWER attack adds +5 to +13% at typical use (+18 to +42% if used all the time); weapon perks add 2-6% of damage at +10. Neither needs tuning.
- **Daily resets** (bounties, Storm Rift full reward, Star Hunt, Catch of the Day) all use calendar days now (REVIEW.md B1 is fixed), and the defeat cost is capped (B2 is fixed).
- **Story chain:** 65 steps, every NPC, lair, arena, temple and target reachable on foot; immune guardian comes after the Earth trial; hints and two stuck hints on every step.

## Earlier review (docs/REVIEW.md): status of the balance-related items

| Item | Status |
|---|---|
| B1 daily things every 12 minutes | fixed (calendar-day keys) |
| B2 uncapped defeat cost | fixed (`5 + 3 × level`) |
| B3-B6 saves, polling, Escape handling | out of scope here (robustness review) |
| B7 toasts over the action on phones | not checked here |
| Read-aloud dialogs | open (no `speechSynthesis` yet) |
| "Sell all materials" / auto-storage | partly: "Sell all N" per stack exists; no one-tap sell of every material |
| GM broadcast, bedtime reminder | open |
| Weekly realm goals, house decorating, second hero slot | open |

## Commits in this pass

1. Reward potions match the hero's level (new `HEAL` reward token).
2. Bounties far below the hero's level give no SP.
3. Guardian rematches wait 2.5 minutes after a win.
4. Guide, tip and scroll texts match how resting and waking up work.
5. Titan quests are offered closer to the titan's level.
6. After the ending the quest box lists what is left to do.
7. Old Diggory's hunt no longer repeats the Miner's Lantern.
8. Ignarok's hint names the element that beats him (and STORY.md's table is regenerated).
9. Guide pages for companions, mounts, the potion places, titans and the arena.
10. Trainer Hale: plainer words for the element weakness bonus.
11. Harvest XP no longer beats hunting when wheat is farmed non-stop.

`node tools/balance.mjs` still ends with the same 7 flags; `node tools/questcheck.mjs` 0 failures; `tools/questplay.mjs`
all passed; a browser check confirmed the rematch rest message, the bounty SP gate and the `HEAL` token.
The changed numbers are also listed in docs/BALANCE.md ("Launch review").
