# Game Director's Review: where it stands

The status of each recommendation in the Game Director's Review (December 2026), and the open items ranked by how much
they would improve the game for its players: children playing together, mostly on phones. The look itself is in
docs/ART_DIRECTION.md.

## Done

| Review item | What we built | Version |
|---|---|---|
| Unique hero mechanics | A trait per hero: Leo's Ground Cracks, Kael's Stone, Rokh's Hunter's Mark, Ignis's Heat, Luna's Starlight, Nerissa's Tide, Zia's Crystals, Yuki's Frost Marks | 2.12 |
| Ultimates as story moments | New ultimates for all eight, with beats (Heart of the Mountain and the rest) | 2.12 |
| Leo's kit (Boulder Forge, Seismic Charge, Mountain Breaker) | Boulder Roll, Seismic Charge, Heart of the Mountain, all leaving Ground Cracks | 2.12 |
| Every skill fits its hero and element | New non-ultimate skills for all heroes, each with its own shape and icon | 2.13 |
| Earlier unlocks and less waiting | Skills open earlier; every player now has enough SP to max all skills and talents | 2.12, 2.14 |
| Hero tutorials | Quill explains each hero's power the first time it happens, then points at the skill that uses it | 2.14 |
| Combos between friends ("dimensional fusion") | Six hero combos: Steam Burst, Deep Freeze, Shatter Quake, Wildfire, Spotlight, Sky Slam | 2.14 |
| Companion that travels with you | Companions fly with their hero on small wings, get a bubble underwater, and turn in 3D on the Companion page | 2.14 |
| Art Direction Bible | docs/ART_DIRECTION.md | 2.14 |

## Partly done

| Review item | Where it stands | What is missing |
|---|---|---|
| Hero select as a showcase | Portraits, roles and traits | A large animated 3D hero with its trait shown |
| Living city | Districts, townsfolk and animals in Barron City (2.12) | Districts with their own purpose and look |
| Visual growth | Gear tiers change the look; wings by tier | The five stages and hero-specific ascended wings |

## Open, ranked by impact

Impact is how much a child would notice and enjoy it. Effort is rough: S is a day or two, M about a week, L more.

| # | Item | Why it matters | Effort |
|---|---|---|---|
| 1 | **Combat HUD mode**: hide quest text and announcements during fights; bring health, skills, warnings and the boss bar forward | The screen is busiest exactly when kids need to read it. Phones are small. | S |
| 2 | **Hero silhouettes**: one oversized signature piece per hero (Leo's backpack and goggles, Ignis's furnace, Luna's halo, Zia's orbiting crystals) | Kids choose heroes by how they look. Today several read alike as shapes. | M |
| 3 | **Guardian encounters as a full story**: foreshadowing on the way, a shaped arena, a fight that changes the arena, a place that heals afterwards. Start with Slime Hollow and King Gloop. | Guardians are the moments kids remember and talk about. | M per guardian |
| 4 | **Hero personality animations**: long idles, victory poses, low-health poses | Cheap charm; makes heroes feel like characters, not skins. | S to M |
| 5 | **Hero-specific ascended wings** (Leo's floating plates, Luna's celestial feathers and the rest) | A visible long-term goal for every hero. | M |
| 6 | **Dimension identities**: landmarks, palette accents and small environmental stories per dimension (section 3.4 of the Bible) | Places feel handcrafted instead of generated. | L, one dimension at a time |
| 7 | **Hero select showcase** | First impression for every new player. | S |
| 8 | **Skill specialisations**: at a rank, choose one of two upgrades for a skill | Makes two players of the same hero different; adds choice. Now that SP is unlimited, choice is where depth comes from. | M |
| 9 | **Lighting pass**: glow on magic only, grass and leaves that move near the player, light shafts | Atmosphere, on quality 1 and 2 only. | M |
| 10 | **Narrative mystery**: what is breaking the dimensions, told in small pieces; each hero's own story | Gives older kids a reason to explore. Needs writing more than code. | L |
| 11 | **The world remembers**: places you saved look saved; townsfolk mention what you did | Makes progress visible to the family playing together. | M |
| 12 | **Five visual stages for heroes** | Big art job; items 2 and 5 cover most of the feeling first. | L |
| 13 | **Dimension Shift** mechanic | A large new system; worth it only after 3 and 6. | L |
| 14 | **Render profiles and a glTF pipeline** | Tools for making art faster. Only worth it if we start making many bespoke models. | L |

## Not doing

- **Commercial items** (paid cosmetics, battle passes, loot boxes): this is a family game for children. Everything is
  earned by playing.

## Suggested next step

Items 1 and 4 together are a small, very visible update. Then item 3 with Slime Hollow as the first guardian rebuilt as
a full encounter, which also tests the "place that heals" idea from item 11.
