# Review brief: World v6 release (for an outside code reviewer)

You are reviewing a kids' browser game. **Report findings only. Do not change code, push commits or open pull
requests.** The lead developer checks every finding and makes the fixes.

## The game in one paragraph

Adventure of Dimensions is a 3D voxel RPG for children, played mostly on iPhones in landscape (844 x 390 and
667 x 375 CSS pixels), also on desktop. Front end: plain ES modules on three.js r170, **no build step**
(`index.html` has an import map; `?v=dev` is replaced by the commit hash on deploy). Back end: PHP 8.3 + SQLite
(`api.php`, `auth.php`, `server/`). The whole world (2000 x 2000 blocks) is generated on the device from code;
there are no map files. Multiplayer is a simple realm state sync through `api.php`.

Branch: `claude/exciting-volta-8ylz72`. The live version is 2.11; this release adds the work below.

## What changed in this release

| Area | Main files | Design notes |
|---|---|---|
| Camera pulled back, Near/Normal/Far setting, wings fade when close | `js/main.js` `updateCamera`, `js/wings.js`, `js/gamemenu.js` | — |
| Open forest, wide caves, wayfinding in every dimension | `js/world/flora.js`, `js/world/caves.js`, `js/world/sites.js`, `js/world/terrain.js` | `docs/WORLD_V6.md` §2, §16 |
| Monsters stop chasing (leash) | `js/mobai.js`, call sites in `js/main.js` (`updateMob`, `spawnMobs`, `damageMob`) | §9, §16.3 |
| Valley City 4x bigger, Heroes' Hall replaces homes, carriage, townsfolk, animals | `js/world/city.js`, `js/world/city/lots.js`, `js/townsfolk.js`, `js/animals.js`, `js/citymap.js` | §6, §17 |
| Castle Fair: Ferris wheel, carousel, 5 booth games, Fair Tickets, Prize Booth, emotes | `js/fair.js`, `js/fairdata.js`, `js/world/fairground.js`, `js/minigames/*.js`, `js/rpg.js` (PERSIST) | §7, §18 |
| Lava dimension: 95% lava, falling volcanic rocks, lava bounce | `js/hazards/eruption.js`, `js/hazards/lava.js`, `js/world/layout.js`, `js/world/terrain.js` | §4, §20 |
| Water dimension fully underwater, air bar, rescue bubble (if merged) | `js/survival.js`, `js/world/*` zone 3 | §3, §19 |
| Save migration (world version 6 to 7, world patch 2) | `js/main.js` `applySave` / migration, `server/gm.php` | §10, §15.3, §16.5, §17 |

`docs/WORLD_V6.md` is the full design and as-built record; `docs/COACH_UI_MAP.md` lists every screen element the
in-game coach points at.

## Please focus on

1. **Bugs that a child would hit**: crashes, softlocks (stuck on a ride, in a booth game, in lava, underwater),
   lost items or progress, quests that can no longer be finished.
2. **Save migration**: an old save (homes, placed blocks, a hero standing where there is now lava, water, a tree or a
   cave wall) must load safely and lose nothing important.
3. **Fairness for kids**: falling rocks (`js/hazards/eruption.js`: safe zones, warning time, damage), lava bounce,
   drowning and the rescue bubble (once per 3 minutes), the monster leash, ticket rules (cap 30 a day, no gambling,
   no random rewards, coins never buy tickets).
4. **Phone performance**: per-frame allocations, work done every frame that could be cached, draw calls, anything
   that scales with the 2000 x 2000 world.
5. **Multiplayer**: other players' rides, emotes and positions; cheating the ticket economy or prizes through the
   API (`api.php`, `server/lib.php`).
6. **Security** of the PHP endpoints touched by this release.

Out of scope: art style and game design choices (owner decisions are recorded in `docs/WORLD_V6.md`, "Owner
decisions"), the parked expansion `docs/EXPANSION_CONTINENT.md`.

## How to run it (optional)

```bash
php -S 127.0.0.1:8080 -t .
```

Open http://127.0.0.1:8080/ and register a test hero. Tests (Node 20+, Playwright with Chromium):

```bash
node tools/questcheck.mjs --fast
```

```bash
node tools/eruptcheck.mjs
```

```bash
node tools/navcheck.mjs --strict
```

```bash
AOD_URL=http://127.0.0.1:8080 node tools/controlscheck.mjs
```

```bash
AOD_URL=http://127.0.0.1:8080 node tools/faircheck.mjs
```

The public test site is https://stunning-snow-albatross-21.hostingersite.com/ (use a normal player account; never
the game master account). Do not upload anything to the hosting.

## How to report

One numbered list. For each finding:

- **Where**: `path/to/file.js:line` (and the function name).
- **Severity**: crash / data loss / gameplay bug / performance / security / minor.
- **What happens**: one or two sentences.
- **How to reproduce**: steps or the exact input/state.
- **Suggested fix**: short; no full patches needed.
- **Confidence**: sure / likely / unsure.

Please say "unsure" rather than guessing, and do not report style preferences as bugs.
