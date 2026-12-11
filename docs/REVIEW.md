# Adventure of Dimensions: developer review (December 2026)

A review of the whole game from a developer's point of view, with the players in mind: children of about 8 to 12, mostly
on phones in landscape, with a parent as game master. It covers gaps, rough edges, bugs, phone UX and ideas, ranked by
value and effort. The last section lists what this pass added (fishing, cooking, the Journal and the Star Hunt).

## What is already strong

- A huge amount of content for a no-build, no-asset browser game: ten dimensions with their own terrain mechanics, 40
  monster species, mini bosses and guardians with rituals, eight heroes, elements, companions, mounts, survival potion
  areas, crafting through the smith, farming, a castle with a royal side story, a PvP arena and a seasonal city.
- Party play is designed in from the start (Storm Rifts, Twin Seal vaults, combos, revives) and the realm model (16
  heroes, nearby players only) suits a family or classroom.
- Systems are separated well: `rpg.js` is pure rules, `data.js` content, `ui.js` panels. New activities could be added
  in a new module with only a few hook lines in `main.js`.
- Saves are forgiving: `fixState` fills missing fields, so old saves keep loading after updates.

## Bugs and correctness issues

| # | Issue | Where | Fix |
|---|---|---|---|
| B1 | "Daily" things reset every **12 minutes**. Bounty offers, `bountyDone` and the Storm Rift full reward (`riftDay`) are keyed on `dayKey()`, which counts game days of `DAY_LEN = 720` s. Rift loot can be farmed every 12 min, and the bounty board text ("new hunts every morning") is misleading. | `main.js` `dayKey`, `openRift`; `rpg.bounties` | Use a real-date key (the new `activities.realDay()`) for rewards that should be daily; keep game days for the sky. |
| B2 | Death costs 10% of all coins with no cap. A child saving for the 6000-coin drake can lose hundreds to one bad fall. | `rpg.deathCost` | Cap it (for example `min(10%, 50 + 5 × level)`) or lose nothing below level 10. |
| B3 | Saves grow without bound: every dug or placed block is kept in `edits`, and the whole save (edits + fog) is serialised to localStorage every 5 s. Past 1 MB the server refuses it (`err: big`) and the player only sees a message. | `saveGame`, `World.exportEdits`, `server/lib.php` `AOD_SAVE_MAX` | Drop edits that restore the generated block, cap edits per chunk, compress, and save less often when nothing changed. |
| B4 | `interactables()` runs every frame and loops over all NPCs, waystones, chests, rest spots, homes, stashes and boards. | `main.js` `updateHud` | Throttle to about 10 Hz, or use a spatial grid. It is cheap now, but it grows with every new interactable. |
| B5 | Network polling runs at 5 Hz per player even when nobody is near. 16 players means about 80 PHP requests per second, which strains shared hosting. | `net.js`, `main.js` `setInterval(... net.tick, 200)` | Poll every 0.5 to 1 s when no peer is within 150 blocks. |
| B6 | Two keyboard handlers decide what Escape does: `main.js` and `ui.js`. Any new modal state needs care. (The fishing overlay takes the keys first in its capture handler.) | `main.js` keydown | One shared modal stack would make new screens safer. |
| B7 | The quest box and toasts on phones sit at 42% of the screen height, over the middle of the action. Long toasts wrap to two lines and pile up during busy fights. | `index.html` `body.touch #toasts` | Shorter toasts on touch, at most 2 at a time, or move them to a top-centre band. |

## Phone UX (landscape, about 844 × 390)

1. **Text size**: about 44 CSS rules use 10 or 11 px text (notes, sub-titles, chips). That is hard to read for an
   8-year-old on a phone. Raise the floor to 12 px on touch. *High value, low effort.*
2. **Reading load**: dialogs are long, and younger players skip them, then do not know where to go. Add an optional
   read-aloud button using `speechSynthesis` (no assets needed), and keep each line to one short sentence.
   *High value, low effort.*
3. **Bag pressure**: 30 slots fill quickly with 36 monster materials, 5 ores, herbs, crops and now fish. Ideas: a
   "Sell all materials" button at merchants, auto-send materials to storage when the bag is full, or a separate
   material pouch. *High value, medium effort.*
4. **Top buttons** on touch are a 2 × 2 grid of 46 × 40 px. They are usable, but there is no room for more. The
   Journal therefore lives in the Menu (with a red dot on Menu when a sticker is ready). A long-press radial menu or a
   "More" drawer would scale better.
5. **Hotbar on touch** scrolls sideways at the top. Kids rarely discover that. Show a small arrow when it overflows.
6. **The desktop key hint line** is one long line of shortcuts. A "?" overlay that lists the keys would be clearer.
7. **Panels** fit the screen well. Lists scroll and the close button is large. The tab rows (Bag, Skills, Quests,
   Monsters, Companion, Guide) are close to their width limit at 844 px.

## Gaps in the game design

- **Downtime activities** were the biggest gap. Everything rewarded fighting or digging. *(Addressed in this pass: see
  below.)*
- **No daily or weekly rhythm** outside the 12-minute bounties. The Star Hunt and the Catch of the Day now use real
  days. A weekly party goal ("this week the realm defeats 500 Woods monsters") would bring friends together.
- **Parent tools**: the game master can approve accounts and change heroes, but cannot set play-time limits, see
  what a child did today, or send a message to everyone ("dinner in 10 minutes!"). A GM broadcast and an optional
  bedtime reminder would be cheap and valuable.
- **One hero per account**. Siblings need separate accounts and approvals. A second hero slot per account would help
  families.
- **Economy sinks** are thin late in the game (enhancing, mounts). Cosmetics (pet hats, house decorations, dyes)
  would give coins meaning without power creep.
- **House**: every hero has a cottage, but nothing to put in it. Trophies from guardians, fish mounts from the Fish
  Book, and furniture bought with coins would be a natural next step. The home cooking pot is the first piece.
- **Co-op without combat**: party play is all fighting. Fishing next to a friend now speeds up bites, and friends see
  the same Star Hunt stars. Shared cooking ("party feast" buff for everyone nearby) would be a next step.

## Improvement ideas ranked by value / effort

| Rank | Idea | Value | Effort |
|---|---|---|---|
| 1 | Real-date keys for daily rewards (B1) | High: fixes exploits and misleading text | Low |
| 2 | 12 px minimum text on touch, read-aloud dialogs | High for the youngest players | Low |
| 3 | Death cost cap (B2) | High: avoids tears | Low |
| 4 | Save size control (B3) | High: protects progress | Medium |
| 5 | "Sell all materials" and auto-storage | High: less bag management | Low to medium |
| 6 | GM broadcast and bedtime reminder | Medium-high for parents | Low |
| 7 | Adaptive network polling (B5) | Medium: hosting cost and stability | Low |
| 8 | House decorating with trophies and fish mounts | Medium-high: long-term goals | Medium |
| 9 | Weekly realm goals | Medium: brings friends together | Medium |
| 10 | Throttled `interactables()` (B4) | Low now, grows later | Low |

## Added in this pass

All new code is in `js/activities.js`, with small hooks in the shared files:

- `index.html`: an import-map entry.
- `js/main.js`: one import, the host object, and one-line calls in `interactables`, `talk`, `frame`, `openPause` and at
  start-up. `window.AOD.ACT` gives tests access.
- `js/ui.js`: `UI.addPanel(name, render, title)` and `UI.addSprites(map)`, so other modules can add panels and pixel
  icons.
- `js/rpg.js`: four fields in `newState` and `PERSIST` (`fish`, `cook`, `journal`, `stars`). `fixActs()` repairs their
  inner fields, so old saves load.

The four activities:

1. **Fishing.** Angler Gilly stands on the moat bank outside the south gate of Valley City. Talking to her gives the
   Willow Rod and worms. Anywhere by water a FISH button appears. The bite is a reaction tap; the catch is a timing game
   (tap while the marker is in the green zone; three misses snap the line), built for one thumb. There are 31 fish across
   all ten dimensions, some only by day or at night, some caught through the Frost ice, three in lava (with the Ember
   Rod), plus junk catches (Old Boot, Soggy Coin Pouch). Rarer fish need better rods (Sturdy, Ember, Starlight; the
   Starlight Rod needs 15 kinds in the Fish Book). Bait makes bites quicker and rare fish likelier. The Fish Book records
   counts and best sizes, and gives where and when hints for fish not yet caught. Gilly asks for one Catch of the Day
   each real day and pays coins, XP and Glow Bait for it. Fishing next to a party member makes fish bite faster.
2. **Cooking.** There is a pot in Baker Suli's bakery and one in every hero's cottage. Ten recipes turn fish and farm
   crops into meals that heal and give the existing buffs (speed, attack, guard, crit, coins, XP). The first time you
   cook a recipe you get bonus XP. This gives farming and fishing a purpose beyond selling.
3. **Adventurer's Journal.** 48 stickers in 8 groups: Explorer, Hero, Farm and home, Angler, Chef, Star Hunt,
   Friends and Sticker book. Each sticker has coins and XP, and the big ones give an SP or items as well. Progress
   is worked out from the existing save state, so old heroes get credit at once. A toast and a red dot on the Menu
   button show when a sticker is ready. Open the Journal from the Menu, or with L on a keyboard.
4. **Star Hunt.** Little Pip hides five glowing stars in Valley City every real day. Each star sits at street level and
   has a soft light beam above it. Walk into a star to pick it up: each star gives coins, and all five give a Star Jar
   reward. Pip gives compass hints. The star positions come from the date, so friends hunt the same stars together.
