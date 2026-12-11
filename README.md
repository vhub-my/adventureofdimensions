# Adventure of Dimensions

A 3D voxel adventure for the browser. Leo and Luna find a dusty scroll under a loose floorboard
and are pulled into a world shattered into ten dimensions — Valley, Woods, Sand, Water, Mountains,
Caves, Frost, Crystal, Lava and Shadow. Pick one of eight heroes, explore outward from Valley City, defeat each dimension's mini bosses and guardian, gather eight shards, open the Rift Gate
and take the Jewel of Dimension from Malgrath, the Void King. Heroes grow to level 100.

- An online world: every player makes an account (hero name and password) and their hero is
  saved on the server. Up to 16 heroes share a realm; you see the heroes near you, chat
  (Nearby, Party and World channels, with a word filter), invite up to three others into a party
  that shares quests, kills and rewards, and talk with your party by voice. "Start over" in the
  Account panel (needs your password) erases the hero and begins the story again.
- New heroes wake up in their own cottage on Heroes' Row in Valley City, where they can sleep for
  free; every other dimension has a walled town, free of monsters, with an inn that charges a fee.
- Waystones in a dimension only wake once its guardian is beaten, and the map stays dark until
  you explore it (Valley City is always shown); the map pans and pinch-zooms.
- Guardians are built for parties: much stronger than before, and best fought together.
- New heroes learn the basics inside the city first (a skill and practice fight with Trainer Hale,
  spending skill points, rolling, armour, the map); the guards keep the gates shut until then.
- The Valley Arena in the city: heroes of level 30+ on the sand can fight each other. A defeated
  hero wakes at the gate with full health and loses nothing; wins and losses are kept.
- The Bag shows your hero in 3D wearing their gear; tap or point at a weapon or armour to try it on
  and compare stats.
- Game master (server/lib.php, AOD_ADMINS): only the game master account gets the Game Master
  tools (approve or reject new players, play as any hero, levels, skills, gear, elements, coins,
  potions, waystones, no damage, jumps to the potion areas) and the "Skip training" button.
- New accounts wait for the game master's approval (AOD_APPROVAL) before they can log in; existing
  accounts stay approved. The game master is told in game when someone new is waiting.
- Game master player panel (Menu → Game master tools → Players; `js/gm.js`, `server/gm.php`):
  - Overview: accounts, playing now (active in the last 3 minutes), active in the last 24 hours and
    this week, waiting for approval, suspended, new this week, average session length.
  - Players: a sortable, searchable list (name, status, hero, level, story chapter and step, coins,
    net worth = coins + bag + storage + equipment at shop prices plus smith costs for +N gear, monsters
    beaten, defeats, play time, last active, joined, realm when online). Filters: online, 24 h, week,
    pending, suspended.
  - Each player: progress, time online and sessions (last 60 days), minutes and sessions per day for
    the last 14 days, and controls: approve / reject, suspend / unsuspend (a suspended account cannot
    log in and is signed out at once; the realm drops it within a minute), reset password (type one or
    leave it empty for an easy word-and-number password, shown only once), sign out everywhere, and
    delete (type the name to confirm). Game master accounts cannot be suspended, deleted or reset.
  - Game master powers on a player's page: bring here, go to them, send to a map spot / waystone /
    another player, heal / revive, give coins and skill points, and reset the hero to level 1 (a backup
    is kept for Restore). Commands reach a playing child through their realm: `server/gm.php` checks
    the game master session and writes the event into the realm itself (marked `g:1`); `api.php` drops
    any player-sent event whose type starts with `gm`. For a child who is not playing, teleports and
    gifts are written into the saved hero. `tools/gmcheck.mjs` tests it with two browsers.
  - Game master tools also has: teleport by tapping the world map (plus players, waystones, dimensions
    and "back"), the Item catalogue (`js/gmtools.js`: every item and block, by kind, with amount and
    +N), a 160-slot bag for the game master only (`GM_BAG_SIZE`), set any level, skip to a chapter,
    invisible to monsters, fly mode, time of day, and reset my own hero to level 1.
  - Analytics: players per level band, the most common current story steps (where players get stuck),
    players and minutes played per day.
  - Every change is written to an audit log (`gm_log`, last 3000 entries) shown in the panel.
  - Activity tracking is cheap: `users.seen` and the daily `activity` table (seconds played and
    sessions per player per UTC day, kept 60 days) are written at most once a minute per player when
    the game saves, the realm re-checks the session, or the player logs in. A session ends after 5
    minutes without activity. `users.summ` keeps a small summary of each save for the list.
  - The database upgrades itself on first use (`PRAGMA user_version` 1 adds `users.seen`,
    `users.summ`, `activity` and `gm_log`; 2 adds `users.save_rev` / `users.save_own`, so only the newest game
    window can write a hero, and `save_bak`, the daily hero backups the game master can restore).
  - Backups: a copy of every hero per day (14 days), before "Start over" and before a restore; and a daily copy of
    the whole database in `data/backups/` (7 kept). See `docs/LAUNCH_CHECKLIST.md`.
- Survival potions open three places you cannot otherwise reach: Bubble Brew (breathe underwater,
  2 minutes) for the Sunken Abyss deep under the Water dimension, Cloudwalk Draught (fly, 1 minute:
  jump to rise, Shift / DOWN to sink, a gentle float down when it ends) for the Sky Isles above
  the Mountains, and Ember Ward Tonic (no heat or lava burns, 2 minutes) for the Magma Heart inside
  the volcano. Without water breathing your air runs out after 15 seconds underwater: surface or
  find a bubble vent. Heat builds up in the Magma Heart. Each place has its own monsters and a
  titan boss for a party; the camp keepers of the Water, Mountains and Lava dimensions give quests
  and starter potions, merchants there sell more, and the
  timers, air bubbles and heat meter show on the HUD with a quick potion belt.
- Potions and brews in five grades (made for levels 1, 20, 40, 60 and 80; a grade works at full
  strength until the next one unlocks, then fades): healing potions, Mending Brew, Might,
  Ironskin, Swiftness, Focus (faster skills), Keen Eye (crits), Lifeblood, Rune Oil, Scholar's Tea,
  Lucky Clover Tea, the Thunder Flask and the rare Phoenix Feather. Each shows its own aura on the
  hero, blinking and fading in its last ten seconds; monsters drop them and merchants buy and sell
  them at the grade for their land.
- Wardrobe: choose skin, hair colour, hair style, outfit, trim and eye colours for your hero (at
  hero select, or at home: the mirror in your cottage, or the menu or Bag while there; elsewhere it
  shows the way home and the nearest waystone; the game master can use it anywhere); other players
  see your style.
- Christmas season (December): Valley City is decorated with a great tree, lights, wreaths and
  snow, and five classic carols play in the city (preview any time with ?xmas=1).
- Eight heroes (four boys, four girls), each with a weapon line, three skills and an ultimate.
  Trainer Hale teaches each hero their first skill and lets them try it on practice monsters in the training yard; the rest unlock along the story and rank up with skill points (SP).
- Valley City: a walled, safe city (no monsters, no digging) with four gates and bridges over a
  moat, and a tall castle with a Great Hall, kitchen, library, royal chambers and a Throne Room.
  King Aldric, Queen Maren and their court give the story of the kidnapped Princess Elara and a
  chain of royal side quests that ends with her rescue from a cell deep in the Caves.
- Companions: after King Gloop falls, each hero adopts their own magical pet at the Companion
  Grove (eight kinds, one per hero). Companions fight beside you with four abilities that suit
  their hero, level up to 50, grow through three stages, and train with you at the training ring.
- Monsters drop coins and items on the ground; each player sees and picks up only their own loot.
  Monsters you fight show their name, level and health; the Monster Book (N) records every
  monster you meet: health, attacks, near or far range, weakness and drops.
- Four elements — Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water. Every
  hero starts with one; temple trials teach the rest, and mastering all four Awakens the hero.
- Weapons, armour and accessories from quests, monsters, chests and merchants; a smith enhances
  gear (+1 to +10) with ore and coins, and better gear looks better.
- Every dimension has its own monsters (four species, two mini bosses, a guardian), each with
  its own melee or ranged attacks — charges, leaps, slams, swoops, lobbed bombs, beams, breath,
  burrowing, stealth, shields, webs, poison — shown by ground warnings before they land.
- Every guardian lives in its own arena and is woken by its own ritual: ring a bell, light the
  braziers, break the corrupted totems or survive waves of its servants.
- Each map plays differently: bounce mushrooms and webs in the Woods, quicksand in the Sand, wind
  vents on the Mountains, a real underground Caves dimension, slippery ice, warp prisms, lava
  geysers and low gravity in the Shadow.
- Quest book with story quests (one chapter per dimension), side quests, party quests and
  bounties; track one quest on the HUD. The quest box shows an arrow and the distance to the goal, a
  hint for every step and "Stuck?" hints after a while; short travel tips warn about strong lands and
  potion-only places (see `docs/STORY.md`; `node tools/questcheck.mjs` checks the whole story).
- Party-only activities: Storm Rifts (waves, then a Rift Horror, rewards for everyone), Twin Seal
  vaults (two heroes on two rune plates), element combos and reviving friends.
- Things to do between fights: **fishing** (Angler Gilly by the south bridge of Valley City gives you a rod; 31 fish
  across every dimension, by day or night, through the Frost ice and even in lava, a tap-timing reel game, rods and
  bait, a Fish Book and a Catch of the Day), **cooking** (ten meals from fish and farm crops at Baker Suli's pot or in
  your own cottage, each healing and giving a buff), the **Adventurer's Journal** (48 stickers with rewards for
  exploring, fighting, farming, fishing, cooking and playing with friends; Menu or L), and Little Pip's daily
  **Star Hunt** (five lucky stars hidden around the city each day, the same for friends).
- Coins, merchants in every dimension, a bag and a shared storage chest, farm plots, bounty
  boards, mounts, waystones for fast travel, free rest in your own home and paid inns in every town.
- Sunlight with real-time shadows, soft ambient occlusion, dark caves lit by lanterns and lava;
  Graphics setting (Auto / High / Medium / Low) so phones stay smooth.
- Day and night: more (and different) monsters prowl at night, for bonus XP.
- A full soundtrack synthesised in the browser: a village theme for the title screen, castle and
  Companion Grove themes, a theme for every dimension, a different battle theme for every guardian, and scored story scenes.
- Plays on desktop (keyboard + mouse) and on phones in landscape (touch controls with icons; skills
  along the bottom of the screen).
- Progress saves automatically in the browser every few seconds and whenever you leave.

## Running

No build step. Serve the folder with PHP (needed for co-op; solo works on any static host):

    php -S 127.0.0.1:8123

then open http://127.0.0.1:8123/. `api.php` is the co-op room relay; it stores short-lived room
state in `rooms/`.

## Layout

- `index.html` – page, HUD and styles
- `js/main.js` – game loop, heroes, combat, monsters, quests, co-op sync
- `js/data.js` – heroes, skills, items, dimensions, monsters, story and quest text
- `js/rpg.js` – rules: stats, gear, inventory, shops, elements, skills, farming, bounties
- `js/world.js` – terrain generation, structures, arenas and party sites, lit chunk meshing
- `js/sky.js` – sky, sun and moon, sunlight, shadows and graphics quality
- `js/models.js`, `js/scenes.js` – character and creature models, portraits, cutscene set
- `js/fx.js` – particles and skill effects
- `js/music.js` – soundtrack (Web Audio synthesis, no audio files)
- `js/activities.js` – fishing, cooking, the Adventurer's Journal and the Star Hunt (content, rules, the reel game and the Journal panel)
- `js/ui.js` – bag, skills, shop, smith, storage, quest, Monster Book, Companion and guide panels
- `js/icons.js` – icons for skills, weapons, controls, elements, companions and monsters
- `js/net.js`, `api.php` – co-op networking
- `auth.php`, `server/lib.php` – accounts, saves, sessions; `server/gm.php` + `js/gm.js` – the game master's player panel
- `js/vendor/` – three.js (MIT)
- `js/hints.js` – quest hints, stuck hints and travel tips
- `js/gamemenu.js` – the game menu (sections board) and the HUD quick-button icons
- `tools/questcheck.mjs`, `tools/questplay.mjs` – story chain checks (static + headless play-test)
- `docs/DESIGN.md` – design notes and module contracts; `docs/STORY.md` – the story chain
- `docs/REVIEW.md` – developer review: gaps, bugs, phone UX and ranked ideas
