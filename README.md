# Adventure of Dimensions

A 3D voxel adventure for the browser. Leo and Luna find a dusty scroll under a loose floorboard
and are pulled into a world shattered into nine dimensions. Pick one of eight heroes, explore from
Valley Village outward, defeat the seven guardians, gather their shards, open the Rift Gate and
take the Jewel of Dimension from Malgrath, the Void King.

- Solo or co-op for up to 4 players (host a party, share the 4-letter code). Solo play opens with
  the twins' bedroom story; a party gets its own opening.
- Eight heroes (four boys, four girls), each with a weapon line, three skills and an ultimate.
  Skills unlock along the story and rank up with skill points (SP).
- Four elements — Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water. Every
  hero starts with one; temple trials teach the rest, and mastering all four Awakens the hero.
- Weapons, armour and accessories from quests, monsters, chests and merchants; a smith enhances
  gear (+1 to +10) with ore and coins, and better gear looks better.
- Coins, merchants in every dimension, a bag and a shared storage chest, farm plots, bounty
  boards, elite monsters, mounts, waystones for fast travel, rest spots in every camp.
- Day and night: more (and different) monsters prowl at night, for bonus XP.
- A full soundtrack synthesised in the browser: a village theme for the title screen, a theme for
  every dimension, a different battle theme for every guardian, and scored story scenes.
- Plays on desktop (keyboard + mouse) and on phones in landscape (touch controls).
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
- `js/world.js` – terrain generation, structures, chunk meshing
- `js/models.js`, `js/scenes.js` – character and creature models, portraits, cutscene set
- `js/fx.js` – particles and skill effects
- `js/music.js` – soundtrack (Web Audio synthesis, no audio files)
- `js/ui.js` – bag, skills, shop, smith, storage, quest and guide panels
- `js/net.js`, `api.php` – co-op networking
- `js/vendor/` – three.js (MIT)
- `docs/DESIGN.md` – design notes and module contracts
