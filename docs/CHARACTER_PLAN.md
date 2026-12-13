# Character rebuild: growth stages + expressive faces (options 3 and 4)

Decided by the owner after the Luna mock-ups (canvas "Luna: 6 character directions"): **option 3 (five growth stages) plus option 4 (expressive faces and poses), for every hero and every companion.**

## What the player sees
- **Heroes** change look with level: Adventurer 1-19, Explorer 20-39, Champion 40-59, Ascended 60-79, Mythic 80-100. Same face, hair and signature (Luna's halo, Leo's crystal...), a clearer step up in silhouette at each stage.
- **Companions** already have three stages (`petStage`: Hatchling < 10, Young < 25, Grown). They get the same treatment: a distinct look per stage, a distinct silhouette, and the same expressions. Whether to add two more stages is an open question (see below).
- **Expressive:** happy / worried / determined faces, hair and cape that follow motion, on top of the 2.16 idles, victory pose and low-health stance. Companions mirror the hero's mood (worried when health is low, cheering on a victory).

## How it fits the code (read first)
- `heroModel(key, look)` in js/models.js already layers `look.aTier` (armour tier 0..9), `look.wTier`, `look.gear` (wings, halo) and the Wardrobe `look.style`. **The stage is a new, separate layer** (`look.stage`, derived from level), so a Mythic hero still shows the armour and weapon the player bought. Stage changes the body kit (cloth, trim, back piece, floating parts); gear changes what is equipped.
- Everything stays blocks with the 2.17 surface look (bevels, rim light). No change to hit boxes or animation rigs: parts are added, never removed from `userData.parts`.
- Face swaps: eyes and mouth as small swappable block groups on the head part, driven by one `mood` value (calm, happy, worried, determined). Cheap: no extra draw calls beyond the existing baked head.
- Cloth that follows motion: short chains of parts with a lagged rotation (hair, cape, mantle), updated only for the hero and for peers within 25 blocks.

## Budget (per hero, from the mock-ups)
| Stage | Triangles | Draw calls |
|---|---|---|
| Adventurer | ~3.2k | ~11 |
| Explorer | ~3.7k | ~15 |
| Champion | ~4.6k | ~16 |
| Ascended | ~5.2k | ~20 |
| Mythic | ~10.6k | ~31 |
Rules: a **far-away version** (beyond ~20 blocks, or on quality 0) drops floating parts and cloth chains and falls back to the Champion kit; Mythic only gets its full form for the local hero and the nearest 3 peers. Check a party of four Mythic heroes on a phone before release.

## Order of work
1. **Pilot: Luna and her companion Nimbus**, all five stages plus the mood system. Measure on a phone. Show the owner screenshots of every stage before going on.
2. Fix the pilot's weak spots from the mock-up (the wind-blown cape looked lacy).
3. The other seven heroes and companions, in parallel (one agent each), using the pilot's helpers (`stageKit`, `mood`, `cloth chain`).
4. Level-up moment: when a hero crosses a stage boundary, a short transformation scene (flash, new look) so kids notice.
5. Wardrobe, Companion page and Bag previews show the right stage; peers see it too (the stage derives from level, which peers already receive).

## Decisions (owner)
- Companions keep **3 stages** (Hatchling, Young, Grown); each gets a distinct look and silhouette per stage.
- The hero's look is **fixed by level**: no choosing an earlier look in the Wardrobe (skin, hair, outfit colours stay the Wardrobe's job).
- The stage-change **level-up scene cannot be skipped**, so keep it short (about 3 seconds) and never start it during a fight or while a menu is open: it waits for a calm moment.

Release plan: ships after Living blocks (2.18) as 2.19 (Luna pilot) and 2.20+ (the rest).
