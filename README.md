# Adventure of Dimensions

A 3D voxel adventure for the browser. Abigail and Austin find a dusty scroll under a loose
floorboard and are pulled into a world shattered into nine dimensions. Pick one of eight heroes,
explore from Valley Village outward, defeat the seven guardians, gather their shards, open the
Rift Gate and take the Jewel of Dimension from Malgrath, the Void King.

- Solo or co-op for up to 4 players (host a party, share the 4-letter code).
- Plays on desktop (keyboard + mouse) and on phones in landscape (touch controls).
- Progress saves automatically in the browser every few seconds and whenever you leave.

## Running

No build step. Serve the folder with PHP (needed for co-op; solo works on any static host):

    php -S 127.0.0.1:8123

then open http://127.0.0.1:8123/. `api.php` is the co-op room relay; it stores short-lived room
state in `rooms/`.

## Layout

- `index.html` – page, HUD and styles
- `js/world.js` – terrain generation, structures, chunk meshing
- `js/main.js` – game loop, heroes, combat, monsters, quests, co-op sync, UI
- `js/data.js` – heroes, dimensions, monsters, story and quest text
- `js/models.js`, `js/scenes.js` – character models, portraits and cutscene set
- `js/net.js`, `api.php` – co-op networking
- `js/vendor/` – three.js (MIT)
