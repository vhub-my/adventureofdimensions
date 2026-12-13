// Adventure of Dimensions — game version, "What's new" popup after login, and the changelog (Menu → What's new).
// To release an update: add a new entry at the TOP of CHANGELOG. Everyone sees it once, the next time they log in.

export const CHANGELOG = [
  {
    v: '2.19', date: '13 Dec 2026', title: 'Smoother on your phone',
    items: [
      'New Sharpness setting (Menu > Settings): on Auto, the picture gets a little softer for a moment when your phone cannot keep up, so the game stays smooth, then sharpens again. Choose Full to always keep it sharp.',
      'New Speed test (Menu > Settings): stand still where the game feels slow and it measures what costs the most, so we can make it faster.',
      'The FPS number shows the sharpness when Auto has lowered it.',
    ],
  },
  {
    v: '2.18', date: '13 Dec 2026', title: 'A living world',
    items: [
      'The world looks more alive! Blocks have soft rounded edges and bright tops, grass and flowers sway in the meadows, butterflies flutter by, and water ripples with foam along the shore.',
      'Sunshine and glow: light shafts through the sky, a soft glow on bright things, and every dimension has its own colour mood. Turn Graphics down in Settings if your phone gets warm.',
      'New Travel button next to the chat button: go home or to any waystone you have woken, from anywhere (not during a fight).',
      'The Synergy button now hides when you are not in a fight, so the screen is tidier.',
      'The emote button moved next to the chat buttons, so it no longer sits on top of your skills.',
      'On phones with rounded screen corners, the top buttons now sit a little lower so the corners do not cut them. The FPS number sits beside the Bag button.',
    ],
  },
  {
    v: '2.17', date: '13 Dec 2026', title: 'Save your battery',
    items: [
      'New Frame rate setting (Menu > Settings): 30 saves battery and keeps the phone cool, 60 is normal, Max is the smoothest.',
      'On phones with a notch, the buttons and bars now reach nearly to the left and right edges of the screen, so there is more room for the game.',
      'New Show FPS switch puts a small frames-per-second number at the top right of the screen. It turns amber or red when the game is struggling.',
    ],
  },
  {
    v: '2.16', date: '13 Dec 2026', title: 'Calmer fights, heroes with personality',
    items: [
      'Fights are easier to read! When monsters attack, the quest panel, minimap and top buttons fade back. Your health, skills and the guardian\'s health bar stay bright, and the health bars glow a little.',
      'Messages that are not about the fight (loot, new places, news) wait until the fight is over, then show one by one. Level ups and revives still show right away.',
      'Every hero has a personal idle now. Stand still for a few seconds and Leo studies a crystal, Kael plants his shield, Rokh scans the horizon, Ignis juggles bombs, Luna twirls, Nerissa sways with water, Zia plays with crystals and Yuki flips a dagger.',
      'When a guardian falls, every hero nearby celebrates with their own victory pose, and your friends see it too.',
      'When your health is very low, your hero hunches over and breathes hard.',
    ],
  },
  {
    v: '2.15', date: '13 Dec 2026', title: 'Busier fields',
    items: [
      'More monsters out in the fields! They now appear a little closer, notice you from further away, and wander over to find you, so you do not have to hunt for them.',
      'When you walk around, new monsters appear ahead of you instead of behind you.',
      'Running away still works: after a monster gives up the chase, the others leave you alone for a few seconds.',
    ],
  },
  {
    v: '2.14', date: '13 Dec 2026', title: 'Friends, combos and flying companions',
    items: [
      'Hero combos! Some skills leave a monster Soaked, Frosted, Marked, Burning or Launched for a few seconds. When a friend hits it with the right skill, BOOM: Steam Burst, Deep Freeze, Shatter Quake, Wildfire, Spotlight or Sky Slam. Look in Guide > Playing as a party to see who goes with who.',
      'Everyone now has enough skill points to make every skill and every talent as strong as it can be. Higher skill ranks still open as your level goes up.',
      'Your companion grows little wings and flies with you when you fly, and gets its own bubble when you swim under water. The wings go away on the ground and when you ride.',
      'Your own wings now open only when you jump, glide or fly. They fold away when you walk, ride or swim under water. You can still see them in your Bag.',
      'No more name floating over your companion. Open the Companion page to see it in 3D: drag to turn it around!',
      'Quill now tells you about your hero\'s special power the first time it happens, and which skill uses it.',
      'Fixed: the Rank up button for skills is back on the Skills screen.',
    ],
  },
  {
    v: '2.13', date: '13 Dec 2026', title: 'Every hero is one of a kind',
    items: [
      'Every hero now has a special power that is always on. Leo cracks the ground, Kael stores Stone Charge, Rokh marks his prey, Ignis heats up, Luna\'s stars heal, Nerissa rides the tide, Zia leaves crystals and Yuki stacks frost. Look at the Skills screen to see yours.',
      'All eight heroes have brand new skills that fit who they are: roll a boulder, throw your shield, set a fire trap, rocket jump, dive like a comet, trap a monster in a bubble, plant crystal seeds, or step through the shadows behind a monster.',
      'Every hero has a new Ultimate too, like Leo\'s Heart of the Mountain and Nerissa\'s Leviathan\'s Awakening.',
      'You learn skills sooner: your first from Trainer Hale, the second after your first hunt outside the walls, the third when King Gloop falls, and your Ultimate when the Woods guardian falls.',
    ],
  },
  {
    v: '2.12', date: '12 Dec 2026', title: 'Big City, Fun Fair, Sea and Fire',
    items: [
      'Barron City is four times bigger! New streets, a market, parks, a pond, and townsfolk, dogs, cats and chickens walking around. Tap PET to say hi to an animal. Everyone now wakes up at the fountain.',
      'Your home is now the Heroes\' Hall: sleep in the bunks, change your style at the mirror and see your trophies. Ride the free city carriage between the gates.',
      'The Castle Fair is open, just north of the castle! Ride the Starwheel and the carousel, play five booth games for Fair Tickets (up to 30 a day) and swap them for prizes at the Prize Booth. Try the new emotes with your friends.',
      'The Dimension of Water is now a deep sunken sea. Drink a Bubble Brew before you dive, and follow the bubble trails to the air domes and bells. Captain Marlo gives you three, and the Bubble Tap gives one free brew every day.',
      'The Dimension of Lava is almost all lava now. Walk the stone causeways and watch the ground: when a red ring appears, move away before the rock lands!',
      'The forest has taller trees with more space between them, the caves are wider, and monsters stop chasing you when you run far away.',
      'The camera sits a bit further back so you can see more. Change it in Menu > Settings > Camera (Near, Normal or Far).',
    ],
  },
  {
    v: '2.11', date: '12 Dec 2026', title: 'A bigger world',
    items: [
      'The world has grown! The land is much bigger now, with real coastlines instead of square edges.',
      'Barron City now sits in the middle of the Valley, with farms, a windmill and lantern roads all around it. Signposts at the crossroads point the way.',
      'Look out for big landmarks far away, and watch for the name of each new place when you walk in. Zoom in on the World map to see every landmark\'s name.',
      'If you were out exploring, your hero wakes up in the nearest town of that dimension.',
    ],
  },
  {
    v: '2.10', date: '12 Dec 2026', title: 'Real sound effects',
    items: [
      'Swords swish, arrows twang, fire crackles and water splashes: the sound effects are real recordings now.',
      'Big skills and Ultimates sound as long as they look, right up to the last meteor, so you hear every boom.',
      'Drinking potions, eating, opening chests, buying, fishing, cooking and putting on gear all have their own sounds too. Turn them up or down in Settings.',
    ],
  },
  {
    v: '2.9', date: '12 Dec 2026', title: 'Item Catalogue',
    items: [
      'New: Item Catalogue in the Menu (key I on a computer). See every item in the game and exactly where to find it: which shop and person sells it, which monsters and bosses drop it, and which map to go to.',
      'Search by name or place, pick one map to see what you can find there, and look for the green tick on things you already have.',
      'Scout Vex now waits at a new outpost in the Dimension of Shadow, so the hunt for Oculon can finally begin.',
    ],
  },
  {
    v: '2.8', date: '12 Dec 2026', title: 'Quill, your coach',
    items: [
      'New heroes now meet Quill, a little coach who walks you down the Beginner\'s Road. Quill points right at the button or the monster you need, says one short thing, and waits for you to try it.',
      'No more tip cards popping up over the middle of the screen. Hints come from Quill\'s speech bubble instead, and only when you need them.',
      'Rowan, Tilly, Brenna and Keeper Fen help Quill teach: look for their faces in the bubble.',
      'Two new steps before you leave Barron City: buy a potion from Tilly at the shop, and have Brenna the Smith make your weapon stronger. Rowan gives you coins and copper ore to pay for them.',
      'Missed something? Open Guide and tap Coach notes to read every lesson again, or tap Show me to see it once more. You can even replay the whole Beginner\'s Road.',
      'Finish the Beginner\'s Road (adopt your Companion) to earn the Coach Medal sticker and two small potions.',
      'Menu > Settings > Coach Quill: Full help, Quick hints or Off. You can also have tips read aloud and turn on Calm effects.',
    ],
  },
  {
    v: '2.7', date: '11 Dec 2026', title: 'Pet Synergy',
    items: [
      'Your Companion has a Synergy bar now, under your health. It fills when monsters hit you and when you hit them.',
      'When it is full, tap the round Companion button and your Companion grows into a hero form for a little while! It fights by itself, can\'t be hurt, and has two big skills of its own.',
      'Companion gear: Collars, Vests and Charms. Keeper Fen sells some, bosses drop better ones, and the Arena Medal shop has the best. Brenna the Smith can make them stronger, and your hero gets a share of their power too.',
      'Pet Skill Points: your Companion earns one every level. Spend them on the new Skills tab of the Companion page.',
      'Companions now glow with an aura in their element colour, and it gets fancier at levels 5, 15, 25, 35, 45 and 50.',
      'Visit Keeper Fen in the Companion Grove for three short lessons, with Synergy training in the ring.',
    ],
  },
  {
    v: '2.6', date: '11 Dec 2026', title: 'Clearer boss fights',
    items: [
      'In a boss fight the camera now steps back and looks down at the whole boss, so even the tallest boss fits on screen and you can see its big moves coming.',
      'Hits on a boss add up into one number beside it instead of piling up on its face. Critical hits still pop big.',
      'Bosses glow softly when hit instead of flashing white, so you can always see what they are doing.',
    ],
  },
  {
    v: '2.5', date: '11 Dec 2026', title: 'More heroes, new boss looks',
    items: [
      'One account, many heroes! After you log in, pick which of your characters to play, and see each one\'s level, journal stickers and coins. Tap + New character to start another adventure with a hero you have not played yet.',
      'Change character any time from Menu > Account. Every character keeps its own progress.',
      '23 Battle Arena bosses now have their own bodies instead of borrowed ones: a longneck as tall as a tower, a reef kaiju, a brain in a jar, a haunted carousel, a jack-in-the-box boxer, the Thousand-Form Titan and more.',
      'New boss moves: some fly up and crash down on a marked spot, big tails swing at heroes hiding behind, and look-alike copies pop up (the real one wears the glowing boss ring).',
      'Laser Grid: red lines cross the stage twice. Stand in a gap between the lines.',
      'Find a safe spot! When the whole stage glows red, run into a green circle of light before it goes off.',
      'Some bosses get dizzy after a big move. When you see "Dizzy! Hit it now!" they take extra damage for a few seconds.',
      'The music now plays real recorded instruments (harp, flute, violin, trumpet, choir and more) instead of beeps. They load in while the game starts.',
    ],
  },
  {
    v: '2.4', date: '11 Dec 2026', title: 'The Battle Arena',
    items: [
      'The Valley City arena is now the gate to the Battle Arena, a great round stage in a dimension of its own. Talk to Arena Master Brutus (level 30 and up).',
      'Go alone or with your party (now up to 5 heroes). The party leader starts, and everyone goes in together.',
      '150 stages of bosses, one after another, each stronger than the last: dragons, dinosaurs, robots, aliens, candy monsters and more, up to a grand final boss at stage 150.',
      'One hit never takes more than about a third of your health. Watch the red warning circles and roll!',
      'Every win gives coins, XP, smith ores and Arena Medals. Every 10th stage is a Champion with bigger prizes and special gear. Wins in a row give your party up to +30% damage.',
      'If everyone falls, you all wake up in the city. You never lose coins in the arena. Spend your medals in the Medal shop, and next time start right after stage 10, 20, 30…',
      'Heroes no longer fight each other in the city arena.',
    ],
  },
  {
    v: '2.3', date: '11 Dec 2026', title: 'Fairer parties',
    items: [
      'Phone went to sleep? You now keep your place in the party for over two minutes (friends see you as "away"), instead of dropping out after a few seconds.',
      'If the party leader goes away, the lead passes to a friend who is still playing, and a Storm Rift or lit braziers no longer get stuck when the hero who started them leaves.',
      'Fairer XP in a party: monster XP is shared between the friends nearby (bosses and mini bosses still give everyone full XP), so the whole party grows at a steady pace together.',
      'The big catch-up bonus for heroes who are behind now pays in full only for monsters you hit yourself, so join in the fight!',
      'Party quest rewards now grow with your level, and helper rewards are shared when you help several friends.',
      'Bosses, mini bosses and monsters are a little tougher when friends fight together, so everyone gets a turn.',
      'Skip ahead to your party\'s story and a card now shows everything you gained. Story progress from a friend only reaches you when you are near them.',
      'A calmer coach: its card shows only in Valley City and the camps, once per visit, and tucks itself away after a little while. Tips you have seen a few times stop coming back, and experienced heroes see fewer and shorter tips.',
      'New heroes get a friendly gold arrow that shows exactly where to tap next: Skills, ROLL, the Bag and Wardrobe, the map (City, World and Me), the Menu and the Journal with your first sticker.',
      'Once you have enough coins, the arrow takes you to the merchant to buy a potion and your first charm, and shows you how to wear it. When you have the ore and coins, it takes you to Brenna the Smith to make your weapon and armour stronger.',
      'Your first hunt outside the city walls is now a guided lesson with gentle monsters: try the POWER attack, ROLL to dodge, drink a HEAL potion, and pick up the coins and items monsters drop. After that, the monsters are back to normal.',
      'New players now start with Easy controls and auto-aim on (change them any time in Menu > Controls).',
      'Menus no longer jump back to the top when you tap something, and no longer close by themselves right after opening.',
      'The stronger-gear message only pops up in Valley City and the camps, and the Leave castle button now sits under the map.',
    ],
  },
  {
    v: '2.2', date: '11 Dec 2026', title: 'City map and handy hints',
    items: [
      'A detailed map of Valley City: open the map inside the city to see every shop, the smith, the inn, the castle, the gates and your own home. Switch between City and World with the tabs.',
      'Got stronger gear? A green ▲ on the Bag button tells you, and ★ Equip best glows inside the bag.',
      'Boss fights: the boss bar now says which element works best, and your element button flashes "Use …!" until you switch.',
      'Inside the castle, a "Leave castle" button takes you straight out of the great door.',
      'Beat a dimension\'s guardian, then talk to the keeper at the next dimension\'s camp: they wake that camp\'s waystone for you, so you can travel straight there from any waystone.',
      'Fall in battle out in a dimension and you now wake at that dimension\'s camp inn, not all the way back in Valley City. Every dimension has a camp with an inn, a merchant and a waystone.',
      'A coach card under your quest shows you, once each, every way to grow stronger: new gear, skills and talents, charms, the smith, your Companion, switching element, riding, your wings (double jump, glide, fly) and waystone travel. Tap "Show me" and it opens the page or points the arrow to the right place.',
    ],
  },
  {
    v: '2.1', date: '11 Dec 2026', title: 'Story together in a party',
    items: [
      'In a party, everyone now follows the story of the friend who is furthest behind, so nobody is left out. Your quest box, compass and map point to their quest.',
      'Friends who are further along earn helper rewards (XP and coins for their own level) when the quest is done, and new Helper stickers in the Journal.',
      'The party leader can choose whose story the party follows in the Party panel. Tap "My own quest" in your quest box to go your own way.',
      'Luna\'s wings now wake at level 30, the same as every other hero.',
      'A tidier Bag: your gear stays on your hero, and the bag is sorted into Potions, Food, Materials, Spare gear and Mount & pet. Tap a gear slot on your hero to see only the gear that fits it (▲ stronger, ▼ weaker), or tap ★ Equip best to put on your strongest weapon, armour, charm and wings in one go.',
      'The land heals every night: holes you dig and blocks you place go back to how they were the next day. The blocks you collected stay in your pocket.',
      'A bigger bag as you grow: 10 more bag slots at every 10 levels (40 at level 10, up to 130 at level 100). Heroes who are already past level 10 get theirs right away.',
      'A quest guide: a golden arrow floats over your hero and points the way to your next quest, and a beam of light shines over the place you are heading for. It steps aside while you fight. Prefer a ring around your feet, or none? Menu > Settings > Quest guide.',
      'Friend markers: party friends who are far away or off screen show at the edge of your screen with their face, name and distance, so you can always find each other (Menu > Settings > Friend markers).',
      'Dug too deep? If you dig a hole you cannot climb out of, a "Go home" button pops up to take you home.',
    ],
  },
  {
    v: '2.0', date: '11 Dec 2026', title: 'Wings, gear with powers and a cleaner screen',
    items: [
      'Wings! Every hero gets glowing wings at level 30: double jump and float. Aeris the Wingwright in Valley City makes them grow: glide at 50, fly at 70, fly forever at 90.',
      'Four new gear slots you can see on your hero: helmet, mask, boots and wings. Gear has powers — a lamp for caves, Diving Goggles to breathe underwater, a heat-shield helmet for the volcano, boots that walk on water or lava, and more. Camp merchants sell gear that suits their land.',
      'Rings and amulets are now called Charms.',
      'A smaller hero bar and a one-line quest compass on phones. Tap the quest to see the whole card.',
      'Health slowly comes back when you are out of a fight.',
      'Joining friends who are further in the story? You can now choose to skip ahead or keep your own story.',
      'Story quests give extra XP if you fall behind, rewards give potions that fit your level, and many fixes to hints and the Guide.',
      'Your progress is safer: a daily backup of every hero, and an old phone left open can no longer overwrite newer progress.',
      'The Bag and other windows no longer flash when you tap an item.',
      'Sound effects for every hero, attack, skill, power attack and boss. Set the volume in Menu, Settings, Sound effects.',
      'Hits feel stronger: your blow lands when the weapon reaches the monster, which flinches, flashes and gets knocked back, with sparks.',
      'Damage numbers above monsters, with big gold CRITICAL hits.',
      'Help a friend: in a party, tap your quest box and then Help to follow a friend\'s earlier quest. Beating a story boss together counts for everyone nearby.',
      'Bosses stay in their own area and no longer get stuck in the hills.',
      'Messages now show at the edge of the screen instead of the middle.',
      'When a new version comes out, an Update button appears in your game. Tap it to save and update.',
    ],
  },
  {
    v: '1.9', date: '11 Dec 2026', title: 'POWER button, quick slots and colourful auras',
    items: [
      'New gold POWER button above ATTACK (right mouse button on a computer): hold it to charge your power attack, let go to strike. Holding ATTACK now always does fast quick attacks.',
      'Two quick slots next to your skills: pin any elixir, food, meal or Waystone Scroll from the Bag (Quick slot 1 or 2) and use it with one tap — or keys 5 and 6.',
      'The level aura is redesigned: every element has its own colours, with a turning rune circle, spinning stars, ribbons of light, a halo, floating glyphs and, at level 100, a crown and rainbow light.',
      'The HEAL button moved a little up to make room for POWER.',
    ],
  },
  {
    v: '1.8', date: '11 Dec 2026', title: 'Weapon powers, glowing auras and easy controls',
    items: [
      'Hold ATTACK to charge a power attack! A ring fills at your feet — let go at half or full for a huge hit. Every hero has their own move.',
      'Upgrading your weapon at the smith now unlocks perks at +3, +5, +7 and +10: longer reach, wide sweeps, piercing shots, element strikes and a mighty finisher.',
      'A new glowing aura grows as you level up: a glimmer at level 10, a star circle at 25, a pillar of light at 45, a halo at 65, element wisps at 85 — and something very special at level 100.',
      'New controls in Menu → Controls: Classic, Easy (the camera follows you) or Tap to go, plus auto-aim when you hold ATTACK.',
      'A brand new hero frame and game menu.',
      'You can now see far across the land instead of a white wall of fog.',
      'Coins and loot fly to you from much further away — even under water, on slopes or in the sky.',
      'Smarter monsters: walkers stay out of deep water and lava, flyers stay above water.',
      'Change your style in the Wardrobe at home (there is a mirror in every cottage).',
    ],
  },
  {
    v: '1.7', date: '11 Dec 2026', title: 'Fishing, cooking and smarter bosses',
    items: [
      'Fishing! Visit Angler Gilly by the moat outside the south gate for your first rod. 31 fish to catch, by day and by night — even through ice and in lava.',
      'Cooking: ten tasty meals at Baker Suli\'s pot or at home. Each one heals and gives a boost.',
      'The Adventurer\'s Journal (press L or open it from the Menu): 48 stickers to collect, each with a reward.',
      'Daily Star Hunt: five lucky stars hide around the city every day. Little Pip has hints.',
      'Every boss now has 3 or more special attacks with warnings to dodge, and transforms when its health runs low.',
      'Quest hints for every step, an arrow to your goal, "Stuck?" tips and travel tips.',
      'Fairer levels, prices and boss fights. Heroes who fall behind get bonus XP.',
      'Bounties and the Storm Rift reward now reset once per real day.',
    ],
  },
  {
    v: '1.6', date: '11 Dec 2026', title: 'A fresh start for Christmas',
    items: [
      'Christmas login screen with snow, trees and fairy lights.',
      'A new app icon for your home screen.',
      'No more accidental zooming while you play (the map still zooms).',
      'All accounts were reset for a fresh start.',
    ],
  },
  {
    v: '1.5', date: '11 Dec 2026', title: 'Potions galore and Christmas in the city',
    items: [
      'Five grades of healing potions and ten brew families (might, iron, swift, focus, lucky and more), plus the Thunder Flask and Phoenix Feather.',
      'Active potions glow around your hero and blink when they are about to run out.',
      'Valley City is decorated for Christmas and five carols play there until the end of the year.',
    ],
  },
  {
    v: '1.4', date: '11 Dec 2026', title: 'Potion-only places',
    items: [
      'Flying, water breathing and heat ward potions with timers.',
      'Three secret places: the Sunken Abyss, the Sky Isles and the Magma Heart, each with its own monsters and a titan.',
      'Wardrobe: change your hero\'s colours and style.',
      'New players are approved by the game master.',
    ],
  },
  {
    v: '1.3', date: '11 Dec 2026', title: 'Training, maps and friends',
    items: [
      'Trainer Hale teaches your first skill in the city.',
      'The world map reveals as you explore, with waystones, your own home and inns.',
      'Accounts, realms, parties and chat to play with friends.',
    ],
  },
  {
    v: '1.2', date: '11 Dec 2026', title: 'Mini bosses and pets',
    items: [
      'Mini bosses, monster abilities and arena rituals.',
      'Companion pets that grow up with you.',
      'A brand new title screen with music.',
    ],
  },
  {
    v: '1.1', date: '10 Dec 2026', title: 'A bigger world',
    items: ['A huge new map with camps, outposts, temples, lairs, farms and shops.'],
  },
  {
    v: '1.0', date: '10 Dec 2026', title: 'The adventure begins',
    items: ['Eight heroes, ten dimensions, the story of the Jewel, and a day and night cycle.'],
  },
];
export const VERSION = CHANGELOG[0].v;

const SEEN = 'aod_news_seen';
const get = () => { try { return localStorage.getItem(SEEN); } catch (e) { return null; } };
const set = (v) => { try { localStorage.setItem(SEEN, v); } catch (e) { /* storage blocked */ } };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function entryHtml(e, open) {
  return `<details class="news-v"${open ? ' open' : ''}><summary><b>Version ${esc(e.v)}</b> · ${esc(e.title)} <span>${esc(e.date)}</span></summary><ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></details>`;
}

// the changelog panel (Menu → What's new); all versions, the newest open
export function renderNews(body) {
  body.innerHTML = `<div class="news">${CHANGELOG.map((e, i) => entryHtml(e, i === 0)).join('')}<p class="credits">Music instruments: FluidR3 GM sound set by Frank Wen, via midi-js-soundfonts by Benjamin Gleitzman, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>. Sound effects: <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0</a> recordings from OpenGameArt.org by Kenney, rubberduck, StarNinjas, lentikula, artisticdude, Ogrebane, Vehicle and others (full list in docs/CREDITS.md).</p></div>`;
}

// popup the first time a player is in the world after an update. Returns true when shown.
// A brand-new player (no version seen on this device and a fresh hero) just gets marked as seen.
export function maybeShowNews(fresh) {
  const seen = get();
  if (seen === VERSION) return false;
  set(VERSION);
  if (fresh && !seen) return false;
  const e = CHANGELOG[0], wrap = document.createElement('div');
  wrap.id = 'newsPop';
  wrap.innerHTML = `<div class="news-card frame"><div class="news-top">✨ What's new · Version ${esc(e.v)}</div><h2>${esc(e.title)}</h2><ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul><button class="big">Let's go!</button></div>`;
  const close = () => wrap.remove();
  wrap.querySelector('button').addEventListener('click', close);
  wrap.addEventListener('click', (ev) => { if (ev.target === wrap) close(); });
  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel', 'keydown']) wrap.addEventListener(ev, (x) => x.stopPropagation(), { passive: true });
  document.body.append(wrap);
  return true;
}
export const newsOpen = () => !!document.getElementById('newsPop');
// a hero still learning with Quill skips this version's popup (main.js newsCheck)
export const markNewsSeen = () => set(VERSION);
