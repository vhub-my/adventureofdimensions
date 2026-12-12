# Adventure of Dimensions — the main story

The story is built by `buildQuest()` in `js/data.js` (65 steps, ten chapters in `STORY` order:
Valley, Woods, Sand, Water, Mountains, Caves, Frost, Crystal, Lava, Shadow). `applyHints()` in
`js/hints.js` then gives every step:

- `hint` — what to do, where and how, in words a young player can follow. It is built from the real
  world positions (so "south-west of Fernhollow Camp" is always true). It shows in the quest box for
  the first 30 seconds of a step and always in the quest book (J), next to a `where` line.
- `stuck` — two "Stuck?" hints. The first appears (toast + quest box + quest book) after a while on the
  same step (70 s for the tutorial steps, 150 s for talking / the Rift Gate / the jewel, 240 s for fights),
  the second, more explicit one later (170 / 330 / 540 s) and is repeated every 4 minutes. The time on a
  step (`stepT`) is saved, so it carries over a relog.

The quest box also has a compass line: an arrow that turns with the camera, the distance and direction
and the name of what it points at. The minimap dot and the gold circle on the map use the same target
(`questWay()` in `js/main.js`):

| Step type | Marker points to |
|---|---|
| talk | the NPC |
| practice | the training yard |
| do (skill, roll, equip, map) | nothing — they can be done anywhere |
| kill, Valley | the nearest city gate while inside the walls; nothing once outside |
| kill, other dimensions | the dimension's town until the hero is out in its lands, then nothing |
| trial | the temple altar |
| mini | the mini boss's lair |
| boss | the guardian's arena |
| portal | the Rift Gate |
| jewel | the Void Throne |
| any target down in the Caves (or a surface target seen from inside them) | the best cave mouth first, then the target |

Travel tips (`TravelTips` in `js/hints.js`) are short toasts, at most one every 28 s, never during a fight,
a dialog or the city tutorial: a dimension 5+ levels above the hero (after its banner), a potion-only place
just ahead (Sunken Abyss, Sky Isles, Magma Heart: which potion, how many you carry, where to buy one), an
untouched or still sleeping waystone close by, and now and then while walking the distance and direction
to the objective (with "travel by waystone" when a known waystone is much closer).

## Checking the chain

    node tools/questcheck.mjs          # static checks + a walk test over the whole voxel world (a few s)
    node tools/questcheck.mjs --table  # also prints the table below
    AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .
    node tools/questplay.mjs           # headless browser play-test of the critical transitions

`questcheck` loads `js/data.js`, `js/world.js` and `js/hints.js` in Node and checks that every step's NPC,
lair, temple, arena (and its ritual kind and nodes), Rift Gate and jewel altar exist; the chapter order
(keeper, hunt, keeper, mini boss, guardian); skill slot unlocks; that an immune guardian comes after a
temple trial and every starting element learns a new one at the Temple of Earth; that every step has a
hint and two stuck hints; that the step layout still matches the save version `qv` (so a change without a
`migrateSave` rule fails); the beginner coach (`js/lessons.js`: lesson ids, story step keys, events, button
targets, line lengths, topic coverage, a scripted chapter 1 run, the game master skip and the qv 6 → 7 save
migration); and, with a flood fill over standing places from the city (1-block steps, any
drop, swimming, no lava), that every target can be reached on foot.

`questplay` boots the game, completes all 67 steps in order and checks the ending starts, and checks the
quest box arrow and hint, the meadow hunt gate marker, the cave-mouth routing in and out of the Caves, the
stuck hints (now said by Quill, the coach), the waves ritual recovery, relog, save migration from pre-v4 and v5 saves, a mini boss beaten
early, and the level and potion travel tips.

## The chain

| # | Ch | Goal | Where | Hint |
|---|---|---|---|---|
| 0 | 1 | Find Elder Rowan in his hall in the north of the walled city | Valley City, north part of the city | Elder Rowan is in the north part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 1 | 1 | Visit Trainer Hale at the training yard in the north-east quarter of the city | Valley City, north-east part of the city | Trainer Hale is in the north-east part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 2 | 1 | Defeat Trainer Hale's practice monsters with help from your new skill | Training yard, Valley City | Practice monsters wait in the training yard next to Trainer Hale. Hit them with your new skill: press 1, or tap the skill button at the bottom of the screen. |
| 3 | 1 | Open Skills and spend a skill point | Anywhere | Open Skills (K, or Menu then Skills) and press + next to your skill to make it stronger with a skill point. |
| 4 | 1 | Practise your dodge roll three times (the ROLL button, or C) | Anywhere | Press C (or tap the ROLL button) three times. Rolling dodges big attacks. |
| 5 | 1 | Return to Elder Rowan in his hall | Valley City, north part of the city | Elder Rowan is in the north part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 6 | 1 | Open your Bag and put on your new armour and weapon | Anywhere | Open your Bag (B, or the Bag button). Tap the armour slot on your hero, tap the new armour, then Equip. Do the same for the sharpened weapon. |
| 7 | 1 | Open your map (tap the round minimap, or press M) to see where you have been | Anywhere | Open the map: press M, or tap the round minimap in the top right corner. |
| 8 | 1 | The city gates are open for you! Defeat monsters in the meadows outside the walls | Meadows outside Valley City | Walk out of any city gate into the green meadows. Monsters appear around you out there: defeat 4 of them. No monsters come inside the city walls. |
| 9 | 1 | Return to Elder Rowan | Valley City, north part of the city | Elder Rowan is in the north part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 10 | 1 | Visit Tilly the Trader at the market: buy a potion, sell something you don't need | The market, Valley City | Tilly the Trader has a stall at the market. Press E (or tap TALK), buy a potion, then sell a monster drop you don't need. |
| 11 | 1 | Ask Brenna the Smith to make your weapon stronger | The smithy, Valley City | Brenna the Smith works at the smithy. Press E (or tap TALK), then tap Enhance on your weapon. |
| 12 | 1 | Speak with Elder Rowan about the guardians | Valley City, north part of the city | Elder Rowan is in the north part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 13 | 1 | Defeat Big Bertha at her hog wallow in the meadows (marked on your map) | a trampled hog wallow, south-east of Valley City | Big Bertha lives in a trampled hog wallow, south-east of the city. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 14 | 1 | Ring the Old Bell in Slime Hollow and defeat King Gloop, the Great Slime | Slime Hollow, north-west of Valley City | Slime Hollow is north-west of the city (the purple ▲ on your map). Walk up to the Old Bell and press E (or tap the action button) to call the guardian. Then defeat King Gloop. |
| 15 | 1 | Tell Elder Rowan that King Gloop is beaten | Valley City, north part of the city | Elder Rowan is in the north part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 16 | 1 | Climb the castle to the Throne Room and meet King Aldric | Throne Room, top of the castle | The castle stands in the middle of the city. Go in through the big doors and climb the stairs all the way to the top. King Aldric sits on his throne: walk up and press E (or tap TALK). |
| 17 | 1 | Visit Keeper Fen at the Companion Grove and meet your Companion | Valley City, north-west part of the city | Keeper Fen is in the north-west part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 18 | 2 | Travel to Fernhollow Camp in the Dimension of Woods and speak with Ranger Fern | Fernhollow Camp, Dimension of Woods | Ranger Fern waits in the town of Fernhollow Camp. The Dimension of Woods is east of Valley City: leave by the east gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 19 | 2 | Defeat monsters in the Dimension of Woods | Around Fernhollow Camp, Dimension of Woods | Monsters of the Dimension of Woods roam all around Fernhollow Camp. Walk out of the town and defeat 6 of them. |
| 20 | 2 | Return to Ranger Fern at Fernhollow Camp | Fernhollow Camp, Dimension of Woods | Ranger Fern waits in the town of Fernhollow Camp. The Dimension of Woods is east of Valley City: leave by the east gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 21 | 2 | Find the Temple of Earth in the Woods and pass its trial (touch the temple altar) | Temple of Earth, north-east of Fernhollow Camp | The Temple of Earth is north-east of Fernhollow Camp (a diamond on your map). Touch its altar, then beat the Avatar of Earth to learn a new element. |
| 22 | 2 | Defeat the mini boss Old Grimfang at a den under a fallen giant tree (marked on your map) | a den under a fallen giant tree, south of Fernhollow Camp | Old Grimfang lives in a den under a fallen giant tree, south of Fernhollow Camp. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 23 | 2 | Destroy the Corrupted Roots in the Heart Grove, then defeat Mossback, the Elder Treant | Heart Grove, south-east of Fernhollow Camp | Heart Grove is south-east of Fernhollow Camp (the purple ▲ on your map). When you step into the arena, 3 Corrupted Roots rise up. Hit them until every one breaks. Then defeat Mossback. Mossback is Earth: Wind hits it hardest. |
| 24 | 3 | Travel to Dune Rest in the Dimension of Sand and speak with Nomad Zahra | Dune Rest, Dimension of Sand | Nomad Zahra waits in the town of Dune Rest. The Dimension of Sand is west of Valley City: leave by the west gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 25 | 3 | Defeat monsters in the Dimension of Sand | Around Dune Rest, Dimension of Sand | Monsters of the Dimension of Sand roam all around Dune Rest. Walk out of the town and defeat 6 of them. |
| 26 | 3 | Return to Nomad Zahra at Dune Rest | Dune Rest, Dimension of Sand | Nomad Zahra waits in the town of Dune Rest. The Dimension of Sand is west of Valley City: leave by the west gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 27 | 3 | Defeat the mini boss Queen Sting at a nest of bones in the dunes (marked on your map) | a nest of bones in the dunes, north-west of Dune Rest | Queen Sting lives in a nest of bones in the dunes, north-west of Dune Rest. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 28 | 3 | Light the Sun Braziers around the Sunken Colosseum, then defeat Sandscourge, the Scorpion King | Sunken Colosseum, north-west of Dune Rest | Sunken Colosseum is north-west of Dune Rest (the purple ▲ on your map). Light all 4 Sun Braziers: stand next to each one and press E (or tap the action button). Then defeat Sandscourge. Sandscourge is Fire: Water hits it hardest. |
| 29 | 4 | Travel to Port Coral in the Dimension of Water and speak with Captain Marlo | Port Coral, Dimension of Water | Captain Marlo waits in the town of Port Coral. The Dimension of Water is south of Valley City: leave by the south gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 30 | 4 | Defeat monsters in the Dimension of Water | Around Port Coral, Dimension of Water | Monsters of the Dimension of Water roam all around Port Coral. Walk out of the town and defeat 6 of them. |
| 31 | 4 | Return to Captain Marlo at Port Coral | Port Coral, Dimension of Water | Captain Marlo waits in the town of Port Coral. The Dimension of Water is south of Valley City: leave by the south gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 32 | 4 | Defeat the mini boss The Kraken's Claw at a churning tide pool (marked on your map) | a churning tide pool, west of Port Coral | The Kraken's Claw lives in a churning tide pool, west of Port Coral. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 33 | 4 | Ring the Ship's Bell in Shipwreck Cove and beat back his crew, then defeat Captain Brine, the Drowned Tyrant | Shipwreck Cove, south of Port Coral | Shipwreck Cove is south of Port Coral (the purple ▲ on your map). Strike the Ship's Bell (E, or the action button), then beat two waves of monsters. Then defeat Captain Brine. Captain Brine is Water: Earth hits it hardest. |
| 34 | 5 | Travel to Highpass Lodge in the Dimension of Mountains and speak with Climber Bjorn | Highpass Lodge, Dimension of Mountains | Climber Bjorn waits in the town of Highpass Lodge. The Dimension of Mountains is north of Valley City: leave by the north gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 35 | 5 | Defeat monsters in the Dimension of Mountains | Around Highpass Lodge, Dimension of Mountains | Monsters of the Dimension of Mountains roam all around Highpass Lodge. Walk out of the town and defeat 6 of them. |
| 36 | 5 | Return to Climber Bjorn at Highpass Lodge | Highpass Lodge, Dimension of Mountains | Climber Bjorn waits in the town of Highpass Lodge. The Dimension of Mountains is north of Valley City: leave by the north gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 37 | 5 | Defeat the mini boss Stormfeather at a great nest on a crag (marked on your map) | a great nest on a crag, north-west of Highpass Lodge | Stormfeather lives in a great nest on a crag, north-west of Highpass Lodge. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 38 | 5 | Climb to the Summit Crown and touch the Summit Cairn, then defeat Granitus, the Stone Colossus | Summit Crown, north of Highpass Lodge | Summit Crown is north of Highpass Lodge (the purple ▲ on your map). Walk up to the Summit Cairn and press E (or tap the action button) to call the guardian. Then defeat Granitus. Granitus is Earth: Wind hits it hardest. |
| 39 | 6 | Travel to Lantern Rest in the Dimension of Caves and speak with Lampwright Ossie | Lantern Rest, Dimension of Caves | Lampwright Ossie waits in the town of Lantern Rest. The Caves are under the ground. Look for a cave mouth with lantern posts (north-west of Highpass Lodge in the Mountains; or north of Dune Rest in the Sand) and walk down the tunnel. Look for the gold ! above their head and press E (or tap TALK). |
| 40 | 6 | Defeat monsters in the Dimension of Caves | Around Lantern Rest, Dimension of Caves | Monsters of the Dimension of Caves roam all around Lantern Rest. Walk out of the town and defeat 6 of them. They hide in the dark tunnels. |
| 41 | 6 | Return to Lampwright Ossie at Lantern Rest | Lantern Rest, Dimension of Caves | Lampwright Ossie waits in the town of Lantern Rest. The Caves are under the ground. Look for a cave mouth with lantern posts (north-west of Highpass Lodge in the Mountains; or north of Dune Rest in the Sand) and walk down the tunnel. Look for the gold ! above their head and press E (or tap TALK). |
| 42 | 6 | Defeat the mini boss Morel at a cavern of giant mushrooms (marked on your map) | a cavern of giant mushrooms, west of Lantern Rest | Morel lives in a cavern of giant mushrooms, west of Lantern Rest. It is the red ✖ on your map. Follow the tunnels from Lantern Rest. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 43 | 6 | Light the Great Lanterns of the Deep Hall, then defeat Gloomfang, the Cavern Wyrm | The Deep Hall, west of Lantern Rest | The Deep Hall is west of Lantern Rest (the purple ▲ on your map). Light all 3 Great Lanterns: stand next to each one and press E (or tap the action button). Then defeat Gloomfang. Gloomfang is Earth: Wind hits it hardest. |
| 44 | 7 | Travel to Snowdrift Haven in the Dimension of Frost and speak with Trapper Odo | Snowdrift Haven, Dimension of Frost | Trapper Odo waits in the town of Snowdrift Haven. The Dimension of Frost is north of Valley City: leave by the north gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 45 | 7 | Defeat monsters in the Dimension of Frost | Around Snowdrift Haven, Dimension of Frost | Monsters of the Dimension of Frost roam all around Snowdrift Haven. Walk out of the town and defeat 6 of them. |
| 46 | 7 | Return to Trapper Odo at Snowdrift Haven | Snowdrift Haven, Dimension of Frost | Trapper Odo waits in the town of Snowdrift Haven. The Dimension of Frost is north of Valley City: leave by the north gate and follow the road. Look for the gold ! above their head and press E (or tap TALK). |
| 47 | 7 | Defeat the mini boss Whiteout at a snow cave behind a frozen falls (marked on your map) | a snow cave behind a frozen falls, north-east of Snowdrift Haven | Whiteout lives in a snow cave behind a frozen falls, north-east of Snowdrift Haven. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 48 | 7 | Shatter the Ice Seals around the Frozen Lake, then defeat Frostmaw, the Yeti King | Frozen Lake, north-east of Snowdrift Haven | Frozen Lake is north-east of Snowdrift Haven (the purple ▲ on your map). When you step into the arena, 3 Ice Seals rise up. Hit them until every one breaks. Then defeat Frostmaw. Frostmaw is Water: Earth hits it hardest. |
| 49 | 8 | Travel to Prism Hollow in the Dimension of Crystal and speak with Sage Lumi | Prism Hollow, Dimension of Crystal | Sage Lumi waits in the town of Prism Hollow. The Dimension of Crystal is north-east of Valley City: leave the city and follow the road north-east. Look for the gold ! above their head and press E (or tap TALK). |
| 50 | 8 | Defeat monsters in the Dimension of Crystal | Around Prism Hollow, Dimension of Crystal | Monsters of the Dimension of Crystal roam all around Prism Hollow. Walk out of the town and defeat 6 of them. |
| 51 | 8 | Return to Sage Lumi at Prism Hollow | Prism Hollow, Dimension of Crystal | Sage Lumi waits in the town of Prism Hollow. The Dimension of Crystal is north-east of Valley City: leave the city and follow the road north-east. Look for the gold ! above their head and press E (or tap TALK). |
| 52 | 8 | Defeat the mini boss The Glass Widow at a cavern of glass threads (marked on your map) | a cavern of glass threads, north of Prism Hollow | The Glass Widow lives in a cavern of glass threads, north of Prism Hollow. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 53 | 8 | Align the Prism Pylons of the Prism Spire, then defeat Prisma, the Shard Seraph | Prism Spire, north-east of Prism Hollow | Prism Spire is north-east of Prism Hollow (the purple ▲ on your map). Light all 4 Prism Pylons: stand next to each one and press E (or tap the action button). Then defeat Prisma. Prisma is Wind: Fire hits it hardest. |
| 54 | 9 | Travel to Cinder Outpost in the Dimension of Lava and speak with Forgemaster Ash | Cinder Outpost, Dimension of Lava | Forgemaster Ash waits in the town of Cinder Outpost. The Dimension of Lava is south-west of Valley City: leave the city and follow the road south-west. Look for the gold ! above their head and press E (or tap TALK). |
| 55 | 9 | Defeat monsters in the Dimension of Lava | Around Cinder Outpost, Dimension of Lava | Monsters of the Dimension of Lava roam all around Cinder Outpost. Walk out of the town and defeat 6 of them. |
| 56 | 9 | Return to Forgemaster Ash at Cinder Outpost | Cinder Outpost, Dimension of Lava | Forgemaster Ash waits in the town of Cinder Outpost. The Dimension of Lava is south-west of Valley City: leave the city and follow the road south-west. Look for the gold ! above their head and press E (or tap TALK). |
| 57 | 9 | Defeat the mini boss Cinderjaw at a scorched den (marked on your map) | a scorched den, north-west of Cinder Outpost | Cinderjaw lives in a scorched den, north-west of Cinder Outpost. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 58 | 9 | Strike the War Gong in the Caldera and survive the onslaught, then defeat Ignarok, the Magma Drake | The Caldera, south-west of Cinder Outpost | The Caldera is south-west of Cinder Outpost (the purple ▲ on your map). Strike the War Gong (E, or the action button), then beat two waves of monsters. Then defeat Ignarok. It cannot be hurt by Fire: switch your element first (Tab, or the round element button). Ignarok is Fire: Water hits it hardest. |
| 59 | 10 | Bring the eight shards to Elder Rowan in Valley Village | Valley City, north part of the city | Elder Rowan is in the north part of the city. Look for the gold ! above their head, walk up close and press E (or tap TALK). |
| 60 | 10 | Step through the Rift Gate in the village plaza | Rift Gate, Valley City | The Rift Gate is in the north-east part of the city, near Elder Rowan's hall. Walk into the glowing gate and press E (or tap RIFT). |
| 61 | 10 | Find Warden Sol at Rift Landing | Rift Landing, Dimension of Shadow | Warden Sol waits in the town of Rift Landing. The Dimension of Shadow is reached through the Rift Gate in Valley City. Look for the gold ! above their head and press E (or tap TALK). |
| 62 | 10 | Defeat the creatures of the Void | Around Rift Landing, Dimension of Shadow | Monsters of the Dimension of Shadow roam all around Rift Landing. Walk out of the town and defeat 6 of them. |
| 63 | 10 | Return to Warden Sol | Rift Landing, Dimension of Shadow | Warden Sol waits in the town of Rift Landing. The Dimension of Shadow is reached through the Rift Gate in Valley City. Look for the gold ! above their head and press E (or tap TALK). |
| 64 | 10 | Defeat The Hollow Twin at a broken mirror of the village plaza | a broken mirror of the village plaza, east of Rift Landing | The Hollow Twin lives in a broken mirror of the village plaza, east of Rift Landing. It is the red ✖ on your map. Drink a potion (Q) when you are hurt and roll away from red marks. |
| 65 | 10 | Break the Void Anchors around the Void Throne, then defeat Malgrath, the Void King | Void Throne, south-east of Rift Landing | Void Throne is south-east of Rift Landing (the purple ▲ on your map). When you step into the arena, 4 Void Anchors rise up. Hit them until every one breaks. Then defeat Malgrath. It keeps changing its element: look at the element shown beside its name and switch to the one that beats it. |
| 66 | 10 | Claim the Jewel of Dimension | Void Throne, Dimension of Shadow | The Jewel of Dimension floats above the Void Throne where Malgrath fell. Walk up to it and press E (or tap JEWEL). |


## Issues found and fixed

1. **Waves ritual soft-lock** (Shipwreck Cove, The Caldera). Once the Ship's Bell / War Gong was struck the
   node stayed hidden until the guardian was beaten. If the wave monsters disappeared without being killed
   (the hero fell and woke at home, ran away, or a monster fell into the sea or lava) no next wave and no
   guardian ever came, and the bell could not be rung again until the page was reloaded. Now a lost wave
   is followed by the next one while the hero is still in the arena, and the ritual is put back after
   10 s once the hero has left.
2. **No marker for the first hunt.** The Valley hunt step had no target at all, so the minimap dot and map
   circle vanished right when new players first leave the city. It now points to the nearest gate while the
   hero is inside the walls.
3. **Caves objectives pointed at solid rock.** Lantern Rest, Morel's lair and the Deep Hall are far below
   the Mountains' surface; the marker led players onto the hills above them with no way down. Targets down
   in the Caves (and surface targets seen from inside them) now lead to the best cave mouth first
   (`world.caveMouths`, recorded by `buildMouth`).
4. **The hunt marker pointed at the town even while hunting**, where no monsters spawn. Once the hero is in
   the dimension's lands and outside the town, the marker is cleared.
5. **A mini boss beaten before its step** (common: the lairs are on the way) had to be found again after a
   4-minute respawn wait. The step now completes at once if that mini boss was already beaten.
6. **Wrong directions in text.** Elder Rowan's hall is in the north of the city, not the north-west
   (step 0 and the wake-up dialog).
7. **Fragile save migration.** The pre-v4 rule computed the old King Gloop step from the current layout
   (`index - 4`), which is only right while nothing is added before King Gloop. It is now the fixed old
   index (8). `questcheck` also records the qv 6 layout, so a future insert without a new `qv` fails.
8. **No hints anywhere but the step text**; nothing helped a stuck player. See above.

Checked and found fine: every NPC, lair, temple, arena node and the Rift Gate exists and is reachable on
foot from the city; guardians are sealed until their own step (the seal also lifts for a party member who
is there); the Earth trial in chapter 2 always gives a second element before Ignarok (immune to Fire);
waystones only matter for comfort (the Rift Gate takes heroes to Rift Landing, and death sends them home
or to their inn); the jewel is the last step and starts the ending; relogging keeps the step, the kill
count and now the time on the step.

## Notes

- **Chapter 1 is the Beginner's Road** (docs/BEGINNER_COACH.md). Quill the coach teaches every button as the story
  reaches it. Two errands were added after Rowan's "ready" talk (step 9): buy from Tilly the Trader (step 10) and
  have Brenna the Smith enhance the weapon (step 11). Rowan's armour gift also brings a +1 weapon (`W:0+1`) and his
  "ready" talk gives 60 coins and 2 copper ore to pay for the errands; the first potion and the first enhance are
  free for a hero who cannot pay. Saves before qv 7 at step 10 or later move on by two (`migrateSave`).

- The Dimension of Shadow can also be reached on foot before the Rift Gate opens. Nothing breaks (Warden
  Sol only talks story once the step comes), and the level warning tells young heroes it is level 90+.
- The walk test does not model bounce mushrooms, wind vents, warp prisms or digging, so it is a lower bound
  on what players can reach; it does not need them for any story step.
