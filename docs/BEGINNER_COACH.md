# Beginner coaching: Quill and the Beginner's Road (map 1)

Status: **built** (December 2026, version 2.8): `js/lessons.js` (lessons + engine), `js/coachui.js` (the view), wired in
`js/main.js`; checked by `tools/questcheck.mjs` section 6. Build notes and deviations are in section 15. Interactive mockup: `tools/mockups/beginner-coach.html` (open it in a browser; it
replays the coach on a 844x390 phone HUD replica, with touch/desktop, combat, boss bar, reduced motion, "ignore it" and
the Coach notes page).

This replaces the three beginner helpers we have today (the gold-arrow tour, the coach card and the tip cards) with
**one** coaching system, and rebuilds chapter 1 (the Dimension of Valley) as a guided course that teaches every
button and every system a new player needs: moving, the camera, fighting, the HUD, the Bag, weapon and armour, skills,
levels, the smith, the merchant, potions, quests, elements, the map and waystones, dying, the first guardian, and the
hand-off to Keeper Fen and the Companion.

The request, in short: *no fixed popups on the main screen; coach a newbie through the whole first map, show every
button, explain what is going on; the game master can skip it.*

Contents

1. What is wrong today (with screenshots)
2. How good games teach (the rules we follow)
3. The coach: Quill
4. How the coach looks and where it goes (phone and desktop)
5. Pacing, combat, ignoring, replaying
6. The Beginner's Road: chapter 1 rebuilt, lesson by lesson
7. Later lessons (after map 1) and the Companion hand-off
8. Game master skip, the Tips setting, and migrating existing heroes
9. Data model
10. Code architecture: what to add, replace and remove
11. Event hooks in main.js
12. Testing: questcheck.mjs, questplay.mjs
13. Removal and conversion list
14. Build order

---

## 1. What is wrong today

Screenshots taken on the local server at 844x390 (iPhone landscape, touch) with a brand-new account, in
`/tmp/claude-0/s/843726532231/scratchpad/coach/` (`c06_tip_move2.png`, `c13_outside.png`, `c11_bag_tour2.png`,
`b07_skills_step.png`, `b15_near_mob.png`).

What a new player gets now:

| Helper | Where it lives | Problem seen |
|---|---|---|
| **Tip card** `#tipCard` (`UI.tip(key)`, texts in `data.js TIPS`) | Fixed, top middle of the screen, 7 s, tap to close | This is the fixed popup the user dislikes. It covers the middle of the view, between the hotbar and the Bag button. It says "Use ATTACK" while nothing points at ATTACK (and the attack button of the Miner shows a pickaxe, not the word ATTACK). 25 different cards fire from anywhere in the game, one after the other (`tipQ`). A child cannot read 2 lines of small text while a bat attacks. |
| **Tour** `#tour` (`js/tour.js` CHAINS) | Gold arrow + yellow bubble next to a button | The right idea, but: it stays on a stale step ("Tap Bag" stayed while the hero was outside fighting, `c13_outside.png`); it draws **over** the What's-new popup (`b07_skills_step.png`: "Tap Skills" on top of the news card, z-order bug); there is no dimming, so the arrow competes with red badge dots on Bag, Skills and Menu at the same time; nothing explains *why* (what Armour or SP mean). |
| **Coach card** `#coach` (`js/coach.js` LESSONS) | Fixed card under the quest box, "Show me" / ✕ | Another fixed box on the main screen. It shows a title and a sentence, and "Show me" only opens a page or toasts "Follow the gold arrow". |
| **Toasts** (`toast()`, 150 calls in main.js) | Slim feed at the top | Mix real news ("Quest complete!") with instructions ("💡 Stuck? ...", travel tips, "Follow the gold arrow to ..."). Instructions in a feed that fades after 3 s are missed. |
| **Banners** (`banner()`, 36 calls) | Big centre text | Fine for celebrations ("New skill: Quake Smash"), but some carry instructions ("Tap its button to use it"). |
| **Narrator dialog** at wake-up | Bottom dialog, 4 long lines | A wall of text before the child has moved once (`02_wake_dialog.png`). |
| **What's new** popup | Full-screen card | Appeared for a brand-new hero during the first minutes in our test run, on top of the training (worth checking `maybeShowNews(fresh)`). New heroes should not see it until they finish the beginner road. |

On one screen at the start of the first hunt (`c13_outside.png`) the player sees **at the same time**: the "Monsters!"
tip card, the "Tap Bag" tour bubble, the quest box hint text, three red badge dots, a zone banner, and the quest
arrow. That is five voices talking at once. The fix is one voice, one thing at a time, pointing at the real thing.

## 2. How good games teach

Patterns that work in mobile action RPGs and children's games (the big gacha action RPGs, monster-collecting games,
mobile brawlers, and Nintendo-style "learn by doing" level design):

1. **One thing at a time, in the moment you need it.** Teach the Bag when the hero has something to put on, not in a
   list of 10 buttons on minute one. Teach HEAL when health is low.
2. **Point at the real button.** A ring on the actual button, not a picture of it in a card.
3. **Dim the rest** (spotlight) for menu lessons, so there is only one bright thing to tap. Do **not** dim during a
   fight; there, only a small pulse on the button.
4. **Wait for the player to do it.** The lesson ends when the game sees the action, not when "OK" is pressed. Doing
   it once teaches more than reading about it.
5. **A friendly character speaks in short lines.** 3 to 9 words, verb first, button name in the same capitals as on
   screen. A face makes it feel like a friend helping, not a manual.
6. **Never a wall of text.** At most 2 short lines in a bubble. Longer explanations live in a "re-read" place.
7. **Never block play.** No popup the player must close before moving. If the player ignores a tip, it gets smaller,
   not louder.
8. **Celebrate.** A tick, a sound, a little reward after each lesson. Kids keep going for the next star.
9. **Replayable.** A "Coach notes" page lists every lesson learned, with "Show me again".
10. **Teach through the world.** Labels on the actual monster ("Wind!"), on the waystone, on the loot, rather than on
    the screen edge.
11. **For kids who can't read well yet**: optional read-aloud of the coach line, icons in the bubble (the button's own
    icon), and a finger animation that shows the gesture (tap / hold / drag).

## 3. The coach: Quill

**Quill** is a small living map-scroll with two ink-dot eyes and a feather-quill tuft. It is the dusty scroll from the
intro cutscene that carried the twins into the world of dimensions, so it has a story reason to know everything and to
follow the hero around. (Original character; no existing game's mascot.)

- Speaks in short, warm, plain lines: "Tap your Bag!", "Hold POWER... let go!", "Ouch! Tap HEAL."
- Never says "click"/"tap" wrong: touch lines say **Tap**, computer lines say **Press B** / **Click**.
- Other speakers can use the same bubble with their own face: **Trainer Hale** (fight lessons in the yard), **Tilly
  the Trader** (shop), **Brenna the Smith** (upgrade), **Keeper Fen** (Companion lessons). Same system, different
  portrait, so the coach feels like the people of the city helping, and Quill links them together.
- After the beginner road, Quill stays as the helper for later lessons (wings, mounts, elements...) and lives in the
  quest box (a small Quill face at its right edge, see 4.4).

Art: a 48x48 SVG (rolled parchment body, darker roll ends, two eyes, small blush, a feather on top). Expressions: happy,
wow (eyes big), worried (for low health), wink (after a lesson). Drawn in the same flat style as `gamemenu.js`
MENU_ICONS. The mockup has a first version.

## 4. How the coach looks and where it goes

### 4.1 The four ways the coach shows a lesson

| Mode | What you see | Used for | Blocks input? |
|---|---|---|---|
| **Spotlight** (`spot`) | The screen dims (45% dark), a bright hole around the target, a pulsing gold ring on it, a hand icon doing the gesture (tap / hold / drag), Quill's bubble beside it | HUD buttons and panel buttons in calm moments: Bag, Skills, Equip, Buy, Enhance, map tabs | **No.** The dim layer has `pointer-events: none`. Taps elsewhere still work (soft spotlight); they only count as "ignored". |
| **Nudge** (`nudge`) | No dim. The target button pulses (ring), a small 1-line bubble next to it ("Tap HEAL!") | During fights and on the move: HEAL, ROLL, POWER, skill buttons, JUMP | No |
| **World label** (`world`) | A small speech tag attached to a thing in the 3D world, follows it on screen: above a monster ("Wind ◆  Fire beats it!"), on a waystone ("Touch me!"), on loot ("Walk over it"), on the city gate | Monsters, element marks, loot, waystones, the bell, NPCs, gates | No |
| **Note** (`note`) | Nothing pops up. The lesson is added to Coach notes and Quill's face in the quest box gets a small dot | Facts that do not need an action now (night, "bag full", party features) | No |

There is **no** fixed popup mode. Every on-screen coach element is attached to the thing it talks about.

### 4.2 The bubble

- Quill (or the speaker) face on the left, 36 px (phone) / 44 px (desktop).
- Text: **max 2 lines**, max ~32 characters per line on phone (≈ 60 characters total), 15 px bold on phone, 16 px on
  desktop. Button names in CAPITALS exactly as written on the button (`ATTACK`, `POWER`, `ROLL`, `HEAL`, `JUMP`,
  `Bag`, `Skills`, `Menu`, `MAP`).
- An inline **key cap** on desktop: `[B]`, `[Space]`, `[Right mouse: hold]`. On touch, the button's own icon (from
  `IC.CONTROL_ICONS` / `MENU_ICONS`) as a 18 px chip.
- Progress dots for multi-step lessons (`● ● ○`), tiny, under the text.
- Only "look here" beats have a button: **OK!** (44x32 px min). Action beats have no button: doing the action is the
  answer.
- A small **✕** in the corner (24 px visual, 44 px hit area) = "not now" (see 5.3).
- Colours: cream bubble (`#fff6dc`) with dark text (`#1d1a2e`), gold 3 px border (`--gold`), soft shadow. Distinct from
  the yellow tour bubble and from the blue game panels, so it reads as "Quill is talking".
- `role="status"`, `aria-live="polite"`.
- Arrow: a 14 px triangle from the bubble edge toward the ring.

### 4.3 The ring and the spotlight

- Ring: target rect + 6 px, 3 px gold border, round when the target is round (`border-radius >= 40%` measured with
  `getComputedStyle`), otherwise the target's radius + 6 px. Pulse: scale 1 → 1.12 and glow, 1.2 s loop.
- Hand icon: a small cartoon hand that **taps** (press-down loop), **holds** (presses, a ring fills, lifts: for POWER),
  or **drags** (for the look/camera lesson, slides across the right half of the screen). On desktop: a key cap that
  presses down instead.
- Spotlight hole: one element positioned on the target rect with `box-shadow: 0 0 0 200vmax rgba(8,10,24,.45)` (cheap,
  no canvas). For two targets at once (rare: "XP bar and level badge") use an SVG mask with two holes.
- The target keeps its own look; we never clone it (so badges, cooldowns and disabled states stay true).

### 4.4 Quill's home: the quest box

When nothing is being taught, the only coach thing on the main screen is a 26 px Quill face at the **top-right corner
of the quest box** (`#quest`), the place the player already looks for "what now". States:

- quiet: plain face (tap = repeat the current quest hint as a Quill nudge pointing at the quest arrow / minimap dot);
- **dot**: a lesson is waiting, collapsed (tap = show it again);
- happy bounce: just finished a lesson.

On touch the quest box shrinks to a pill (`.qmin`); the face stays at the pill's right end.

### 4.5 Placement rules (phone landscape 844x390)

Measured on the live HUD at 844x390 (CSS px, no notch insets):

| Element | Rect (x, y, w x h) | Rule |
|---|---|---|
| `#stats` (portrait, `#hpBar`, `#xpBar`, `#lvl`, `#coins`, `#spText`) | 8,6 196x59 | **Never cover** (HP is critical) unless it is the target |
| `#quest` | 8,76 196x89 | Avoid (cost), allowed during menu lessons |
| `#hotbar` | 216,6 352x40 | Avoid |
| `#bBag` `#bSkills` `#bPause` | 580/637/694,6 50x50 | Avoid unless target |
| `#mini` | 752,6 84x84 | Avoid unless target |
| `#banner` (zone name) | 306,56 233x39 | Avoid while showing |
| `#bossbar` (touch) | ~296,49 252x46 | **Never cover** while `body.boss-on`; also `#bossCall` (y 80..120) |
| `#joy` | 20,252 120x120 | **Never cover** (thumb is there) |
| right thumb cluster `#tAct` `#tPow` `#tDodge` `#tJump` `#tPot` `#tUse` | x 625..840, y 176..380 | **Never cover** during combat; during calm, only the target is exempt |
| skill bar `#sk0..#sk3` | 417..665, 316..380 | Avoid unless target |
| quick slots `#potBelt` | 198,268 82x38 | Avoid |
| the hero | ellipse centre (422, 235), rx 110, ry 95 | **Never cover during combat**, avoid otherwise |

Algorithm: keep `Tour.show()`'s idea (try the 4 sides of the target, score by overlap, stick to the chosen side while
still good) and add:

1. Hard keep-outs (cost 1e6): the "never cover" rects above for the current state (combat, boss).
2. Soft keep-outs (cost = overlap area x 20): the "avoid" rects.
3. Free spots (used when the target is a world thing or there is no target): in calm, **under the hotbar, left of
   centre** (x 216..470, y 52..110); in combat, **beside the target button** only (nudges always have a target).
4. Safe-area insets (`--sl --sr --st --sb`) shrink the usable box.
5. Re-measure the target each frame it moves (panels scroll), but move the bubble only if the target moved > 8 px
   (no jitter). Hide if the target is not visible (`vis()` from tour.js).
6. Clamp the bubble to the screen; if it still overlaps a hard keep-out, shrink it to the 1-line short text
   (`line.short`), then to Quill's face alone with the ring.

Desktop (≥ 1000 px wide, mouse): same rules with the desktop HUD rects; bubbles may be 360 px wide; the hand becomes a
key cap.

### 4.6 Reduced motion and comfort

- `prefers-reduced-motion` (and a new Settings switch "Calm effects"): no pulse, no hop, no typewriter; the ring is a
  static double ring with higher contrast; the dim fades in 0 ms.
- Text appears all at once (no typewriter) for screen readers; the typewriter (30 ms/char, tap to finish) is only a
  flourish when motion is allowed.
- **Read aloud** (Settings → Coach → "Read tips aloud", off by default; suggested on by default for accounts under a
  parent's "young child" flag if we add one): `speechSynthesis.speak()` of the coach line, rate 0.95, one line at a
  time, stops when the lesson ends. Works in iOS Safari.
- Colour is never the only signal (the ring also has the hand icon; element marks also have their name).

## 5. Pacing, combat, ignoring, replaying

### 5.1 One voice

Only one lesson beat shows at a time. Priority when several want to show:

1. `boss` lessons (only while the boss fight is on);
2. `combat` lessons (HEAL when hurt, ROLL from a red mark) — only these may show while fighting;
3. the current **story** lesson (attached to the current quest step);
4. **world** labels for things within reach (waystone, loot, first monster of a kind);
5. later lessons (wings, mount...), only in safe places (city, camps), as before in coach.js.

While a lesson is showing: red badge dots on other buttons are hidden (`body.coach-spot .qb .dot { visibility:
hidden }`), the quest box hint line is shortened, and TravelTips / stuck toasts stay silent.

### 5.2 When the coach stays quiet

Never during: a dialog (`modal === 'dialog'`), a cutscene, the controls chooser, `#newsPop`, `#catchPop`, the Menu
board (except Menu lessons), being down, the first 1.5 s after a teleport / scene change / dialog close, the 3 s
zone-name banner.

Breathing room: after **3 spotlights in a row**, the coach waits until the player has had **20 s of free play** before
the next non-required spotlight.

Combat (`time - arFightT < 2.5`, or `body.boss-on`): no spotlight, no dim, no bubble over the hero; only `combat` and
`boss` lessons, as nudges with 1-3 word lines.

### 5.3 When the player ignores it

The lesson never times out into nothing, and it never shouts. Escalation per beat:

| Time ignored | What happens |
|---|---|
| 0 s | Beat shows (spotlight or nudge) |
| 8 s, or 2 taps elsewhere | Quill hops once, the hand animates again, the line switches to the more explicit variant (`line.more`) |
| 20 s, or 4 taps elsewhere, or the player walks > 12 m away | **Collapse**: dim and bubble go away; only the ring stays on the target (spotlight lessons) and Quill's face in the quest box gets a dot. Tapping the face brings it back. |
| Player leaves the context (closes the panel the beat lives in, leaves the area) | The beat pauses; it resumes at the first beat whose condition still holds the next time the context is there (like tour.js `done()` reading live state, so "closed the Bag too early" just points at Bag again) |
| ✕ pressed | "Not now": collapsed for 3 minutes. Pressed 3 times on the same lesson → that lesson is marked **skipped** (`coach.skip[id]`): it goes into Coach notes as "not tried yet", and its story step (if any) can still be done from the quest box text alone. |

Story-gate lessons (the ones that *are* a quest step, e.g. `do equip`) can be collapsed but never skipped by ✕: the quest
box keeps saying what to do. Everything else can be skipped.

### 5.4 Coach notes (re-read place)

Panel `notes` added with `UI.addPanel('notes', render, title)` and shown as the first section of the **Guide** tab
(Guide gets a two-button switch at the top: **Coach notes | Guide**). Also opened by tapping and holding Quill's face,
and from Menu → Adventure → Guide.

- Groups: Moving · Fighting · Your hero (HUD) · Bag and gear · Skills · Shops and smith · Quests and map · Travel ·
  Bosses · Companion · Later (wings, mounts...).
- Each row: the button's icon, Quill's line, a one-sentence "why" (the `note` text, ≤ 140 characters), a status
  (learned ✓ / not tried yet), and **Show me** (replays the lesson's beats right now if possible: e.g. "Show me" on the
  Bag lesson closes the Guide and spotlights `#bBag`; for a world lesson it explains where to go and points the quest
  arrow there for 60 s).
- At the bottom: "Replay the Beginner's Road lessons" (marks the chapter-1 lessons not-done so they show again; the
  story is not rewound) and the Tips setting (8.2).

## 6. The Beginner's Road: chapter 1 rebuilt

### 6.1 Story steps (data.js `buildQuest`, chapter 1)

Two new story steps (merchant and smith) and two changed ones. **S** = story step index in the new layout (qv 7).

| S | Step (type) | Change | Rewards |
|---|---|---|---|
| 0 | talk elder | text same; the wake-up narrator dialog is replaced by Quill (A1) | xp 15 |
| 1 | talk trainer (`trainer`) | lines shortened to 4 (the element and red-mark lines move into lessons B6/B9 where they are shown, not told) | xp 25, unlock skill 1 |
| 2 | practice (`practice`) | one of the three practice monsters is a **Practice Ram** that winds up a red-mark slam every 6 s (for B9) | xp 20, sp 2 |
| 3 | do skill | same | xp 10 |
| 4 | do roll | done by **rolling out of a red mark once** (the Ram) **or** 3 rolls (fallback, as today) | xp 10 |
| 5 | talk elder (`armour`) | Rowan now gives armour **and a weapon**: `A:0`, `W:0+1` (new token: tier 0 weapon at +1, "Rowan's old pickaxe/blade/..., sharpened"), `potion_s*3` | xp 30 |
| 6 | do equip | text: "Open your Bag and put on your new armour and weapon"; done when armour is worn **and** the weapon is the +1 one (or better) | xp 15 |
| 7 | do map | same | xp 10 |
| 8 | kill zone 0 n 4 (`firstHunt`) | same (gentle monsters, every monster drops something) | xp 25 |
| 9 | talk elder (`ready`) | gives `coins: 60` and `ore_copper*2`; new lines: "Before the real danger: buy potions from Tilly, and let Brenna sharpen your weapon." | xp 30 |
| 10 | **do shop** (`shop`) **NEW** | "Visit Tilly the Trader at the market: buy a potion, sell something you don't need" | xp 20, coins 10 |
| 11 | **do smith** (`smith`) **NEW** | "Ask Brenna the Smith to make your weapon stronger" | xp 20 |
| 12 | talk elder (`guardians`) | same lines, shorter | xp 30, `scroll_home` |
| 13 | mini zone 0 (Big Bertha) | same | as today |
| 14 | boss zone 0 (King Gloop) | same | as today (`WG:0`, `HEAL*3`, sp 3, unlock skill 2) |
| 15 | talk elder | same | as today |
| 16 | talk king (`king1`) | same | as today |
| 17 | talk petkeeper (`adopt`) | same; **graduation** happens when this step completes (H2) | as today + "Coach Medal" sticker |

New `do.what` values: `shop`, `smith` (and `equip` now means armour + weapon). `checkStep()` completes:

- `shop`: `coach.did('buy')` (any purchase) **and** (`coach.did('sell')` or the bag had nothing sellable when the step
  began);
- `smith`: `coach.did('enhance')` (any hero gear enhanced by the smith).

Fallbacks so no child is stuck:

- Not enough coins at Tilly (spent them all): Tilly says "First one's a gift!" and the Buy button for one Small
  Potion costs 0 for this step only (`rpg.buy(P, id, 1, { free: true })`).
- Not enough coins/ore at Brenna: "This one's on me, little hero!": the first enhance of the step is free
  (`rpg.enhance(P, slot, { free: true })`).
- Weapon from Rowan sold or lost: `do equip` also completes with any weapon of power ≥ the starting one plus armour.

### 6.2 How to read the lesson tables

- **ID**: lesson id (`A2`...). Also its key in `P.coach.done`.
- **Trigger**: when the lesson may start (plus the global rules of 5.2).
- **Lines**: `touch` / `desk` text. `·` separates beats (one bubble each). Lines are final copy; keep them short.
- **Target**: what is spotlighted / ringed. Real ids from `index.html`, or panel selectors from `ui.js` (classes
  `.best-btn`, `.pn-x`, `.wd-open`, `.lrow`, `.pcell`, `.seg`), or a world anchor.
- **Mode**: spot / nudge / world / note.
- **Done when**: the coach event (section 11) or live state that finishes it.
- **Reward**: small; most lessons give a Quill star sound + tick only. Story steps keep their own rewards.
- **Fallback**: what happens if it can't happen or the player won't.

### 6.3 Act A — Wake up (the fountain → Elder Rowan, step 0)

| ID | Trigger | Lines (touch / desk) | Target | Mode | Done when | Fallback |
|---|---|---|---|---|---|---|
| A1 hello | fresh hero, after the controls chooser closes | "Hi! I'm Quill, your map. I'll help you!" · "Elder Rowan is waiting. Let's go!" (OK) | none (bubble in the free calm spot, Quill big) | spot (no hole) | OK tapped, or 6 s | — |
| A2 move | after A1 | T: "Push the stick to walk." · "Push it all the way to run!" / D: "Walk with [W][A][S][D]." · "Hold [Shift] to run!" | `#joy` (touch) / key caps (desk) | nudge, hand = drag | `move` ≥ 4 m; beat 2: `sprint` 1 s | Tap-to-go scheme: "Tap the ground to walk there." (target: none, hand taps the floor) |
| A3 look | after A2, scheme Classic or desktop | T: "Slide here to look around." / D: "Move the mouse to look around." | right half of screen (a soft oval on x 470..740, y 120..300, hand drags) | nudge | `look` (camera yaw changed ≥ 60° by the player) | Easy / Tap schemes: one line "The camera follows you by itself!" (OK) |
| A4 jump | after A3, calm (the fountain rim right by the spawn is the first ledge to hop) | T: "Tap JUMP to hop up!" / D: "Press [Space] to jump!" | `#tJump` / key cap | nudge | `jump` | 30 s without a ledge: teach anyway on flat ground |
| A5 quest | after A4 | "This box says what to do next." · "Follow the gold arrow!" | `#quest` (beat 1), `#questDir` arrow (beat 2) | spot (calm, city) | OK / 4 s each | — |
| A6 minimap | after A5 | "The gold dot on the map is Rowan." | `#mini` | spot | OK / 4 s | — |
| A7 talk | Elder Rowan within 5 m, `#tUse` visible | T: "Tap TALK to talk to Rowan." / D: "Press [E] to talk." | `#tUse` / key cap | nudge | `talk:elder` | — |

### 6.4 Act B — Trainer Hale's yard (steps 1–4)

Speaker for B4–B9: **Trainer Hale** (face in the bubble), Quill chimes in for the HUD.

| ID | Trigger | Lines | Target | Mode | Done when | Fallback |
|---|---|---|---|---|---|---|
| B1 hp | step 1 reached, hero in the yard, calm | "This red bar is your health." · "If it's empty, you fall down!" | `#hpBar` | spot | OK / 4 s | — |
| B2 xp | after B1 | "Beat monsters to fill this green bar." · "Full bar = LEVEL UP!" | `#xpBar` + `#lvl` (two holes) | spot | OK / 4 s | — |
| B3 money | after B2 | "Coins buy things. Stars (SP) make skills strong." | `#coins` + `#spText` | spot | OK / 4 s | — |
| B4 attack | practice monsters spawned (step 2) | T: "Tap ATTACK to hit!" / D: "Click to hit!" | `#tAct` / mouse icon | nudge | `hit` ×3 | — |
| B5 aim | after B4, auto-aim on | T: "Hold ATTACK: you turn to the closest monster." / D: "Hold the mouse button to keep hitting." | `#tAct` (hand = hold) | nudge | `aimLock` or 2 s held | auto-aim off: "Turn to face the monster, then hit." |
| B6 mark | practice monster in view | world label on the monster bar: "Lv 1 = its level" · "◆ = its element" | world: the monster's name bar | world | 4 s each | — |
| B7 skill | skill 0 unlocked (step 1 done), practice on | T: "Your new skill! Tap it." / D: "Press [1] for your skill!" | `#sk0` | nudge | `skillUse:0` | — |
| B8 power | after B7 | T: "Hold POWER... let go!" · (if released too early) "Wait for the ring to fill!" / D: "Hold right mouse... let go!" | `#tPow` (hand = hold) | nudge | `powerRelease` with charge ≥ half | 3 tries early: accept any release |
| B9 roll | the Practice Ram winds up its red mark near the hero (step 2 or 4) | T: "Red mark! Tap ROLL to dodge!" / D: "Red mark! Press [C] to roll!" | `#tDodge` + world ring on the red mark | nudge (combat ok) | `rollDodge` (rolled while inside a telegraph) — also completes step 4 | step 4 fallback: 3 rolls |
| B10 skills page | step 3 (do skill) | "Tap Skills." · "Tap your skill." · "Tap Rank up: stronger!" · "Tap ✕ to close." | `#bSkills` → `#panel .lrow` (skill 0) → button "Rank up" → `#panel .pn-x` | spot | `uiOpen:skills` → `skillRank:0` → `uiClose` | panel scrolled: `qScroll` brings the row into view |
| B11 skill bar | after B10, panel closed | "Your skills live here." · "More wake up later. The big one is your ULTIMATE!" | `#skillbar` (beat 1), `#sk3` (beat 2) | spot | OK / 4 s each | — |
| B12 talents | after B11 **only if** SP ≥ 1 left | "Spare stars? Talents make you tougher, too." | `#bSkills` (no open needed) | note (+ Coach notes) | — | — |

### 6.5 Act C — Rowan's gift: Bag, armour, weapon, stats, potions (steps 5–6)

Lessons C1–C8 run while step 6 (`do equip`) is current. Speaker: Quill.

| ID | Trigger | Lines | Target | Mode | Done when | Fallback |
|---|---|---|---|---|---|---|
| C1 bag | step 6 current, calm | T: "Tap Bag to see your new things." / D: "Press [B] for your Bag." | `#bBag` | spot | `uiOpen:bag` | — |
| C2 item | Bag open | "Tap the new armour." | the bag cell whose item is the armour (`#panel .cell[title="Copper Mail"]` or `Copper Garb`, found by `cellOf('armour')`) | spot | `uiSelect` of that item | item not in bag (already worn): skip to C5 |
| C3 compare | armour selected | "Green ▲ numbers = better!" · "Armour = monsters hurt you less." | the compare lines in the detail card (`#panel .card .chg, .stl.up`) | spot | OK / 5 s | — |
| C4 equip | after C3 | "Tap Equip to put it on!" | button "Equip" in `#panel` (btnText /^Equip$/) | spot | `equip:armor` | — |
| C5 weapon | armour worn, weapon +1 in bag | "Now your new weapon. Tap it, then Equip." | weapon cell → "Equip" | spot | `equip:weapon` with enh ≥ 1 | — |
| C6 stats | both worn | "Attack = how hard you hit. Health = how much you can take." | the hero stats rows in the right column (`#panel` "Hero stats" Attack and Health rows) | spot | OK / 6 s | — |
| C7 best | after C6 | "Next time: ★ Equip best does it all in one tap!" · "A green ▲ on Bag means better gear." | `#panel .best-btn`, then (after close) `#bBag .dot` | spot | OK / 4 s | — |
| C8 close | after C7 | "Tap ✕ to close." | `#panel .pn-x` | spot | `uiClose:bag` | — |
| C9 potion | first time HP < 60% (any time after step 5), **or** right after C8 if never hurt | T: "Hurt? Tap HEAL to drink a potion." / D: "Hurt? Press [Q]." · "This number = potions left." | `#tPot` / key cap, then `#pots` | nudge (combat ok) | `potionUse` | no potions: "Out of potions! Tilly sells them." (note) |
| C10 quick slot | 2+ kinds of usable items in bag, calm, after step 10 | "Pin a favourite here for one-tap use." | `#potBelt .qs` | spot | `quickPin` or OK | — |

### 6.6 Act D — Map, menu, quests (step 7, then before the gate)

| ID | Trigger | Lines | Target | Mode | Done when |
|---|---|---|---|---|---|
| D1 map | step 7 | T: "Tap the map." / D: "Press [M] for the map." · "World = all the lands." · "City = this city." · "Me = find yourself." · "Tap to close." | `#mini` → `#mapTabWorld` → `#mapTabCity` → `#mapCenter` → `#bMapClose` | spot | `mapOpen` → `mapTab:world` → `mapTab:city` → `mapCenter` → `mapClose` |
| D2 map marks | map open in D1, after "Me" | "Gold ! = people to talk to. Red ✖ = big monsters." | `#bigmap`, with two extra small rings on the nearest gold ! and red ✖ markers (main.js gives their screen spots from its map projection) | spot | OK / 5 s |
| D3 quest book | step 8 reached, still in city, calm | T: "Tap the quest box to see all your quests." / D: "Press [J] for quests." · "Tap ✕ to close." | `#quest` → `#panel .pn-x` | spot | `uiOpen:quests` → `uiClose` |
| D4 menu | after D3 | "Menu has your Journal, Guide and Settings." · "Tap Journal." · "Your first sticker! Tap Collect!" · "Tap ✕ to close." | `#bPause` → Journal tile (`tileOf(/Journal/)`) → `#panel .stk.ready button` → `#panel .pn-x` | spot | `menuOpen` → `uiOpen:journal` → `stickerClaim` → close |
| D5 coach notes | right after D4 | "Forgot something? Everything I teach is in Guide → Coach notes." | Guide tile in the menu board (or `#quest` Quill face if the menu is closed) | spot | OK / 4 s |

### 6.7 Act E — The first hunt outside the walls (step 8)

Everything here is nudge or world: the hero is out in the open. Monsters are gentle while the hunt runs (as today,
`huntOn()`), and the step keeps `P.kc` one short until E2–E4 happened (as today with `huntLessons()`).

| ID | Trigger | Lines | Target | Mode | Done when | Fallback |
|---|---|---|---|---|---|---|
| E1 gate | step 8, in the city, > 30 m from a gate | world label on the nearest gate: "Out this way!" | world: gate | world | hero outside the walls | quest arrow already points there |
| E2 first foe | first wild monster within 18 m | label over it: "Lv 2 Slime. Same level as you: OK!" (green if ≤ hero level + 1, orange if +2..+4: "Strong!", red ≥ +5: "Too strong! Run!") | world: monster | world | 4 s or `hit` on it | — |
| E3 element | first monster with an element mark the hero's element beats or loses to (Field Wasp = Wind) | label: "◆ Wind! Fire beats Wind." or "◆ Wind! Your Earth is weak here: keep hitting." | world: monster bar | world | first `weakHit` / `resistHit`, or 5 s | neutral (`none`) monsters only: lesson waits |
| E4 loot | first drop on the ground | label on it: "Walk over it to grab it!" | world: loot | world | `lootPick` | — |
| E5 xp | first kill | "XP! Your green bar grows." | `#xpBar` | nudge (no dim) | 3 s | — |
| E6 heal | HP < 50%, potions > 0, not yet used one | "Ouch! Tap HEAL!" / "Ouch! Press [Q]!" | `#tPot` | nudge (combat) | `potionUse` | — |
| E7 level up | first level-up (from any source), shown when calm | "LEVEL UP! You got a star (SP)." · "Spend it in Skills!" | `#lvl`, then `#bSkills` | spot (calm) | `uiOpen:skills` or OK | in combat: waits until calm |
| E8 bag check | after 4 kills | "See what you found: tap Bag." | `#bBag` | spot (calm) | `uiOpen:bag` | — |
| E9 night | first nightfall | label at the moon dial: "Night: more monsters, more XP!" | `#clock` | note + 3 s nudge | — | — |
| E10 down | the hero is down for the first time | on the downed screen: "Oops! You wake up by the fountain with all your things." · "Tap here to get up." | `#bRespawn` | spot (on `#downed`) | `respawn` | — |

### 6.8 Act F — Errands in town: merchant and smith (steps 9–11)

Speakers: Quill to get there, **Tilly** and **Brenna** inside their pages.

| ID | Trigger | Lines | Target | Mode | Done when | Fallback |
|---|---|---|---|---|---|---|
| F1 go shop | step 10 current | "Tilly's market. Follow the gold arrow!" | quest arrow / world label over Tilly | world | `uiOpen:shop` | — |
| F2 buy | shop open on Buy | (Tilly) "Tap a potion." · "Tap Buy!" · "See? Coins went down, potions went up!" | potion `#panel .pcell .cell` (`cellOf('potion')`) → button "Buy ·" → `#coins` | spot | `uiSelect` potion → `shopBuy` → OK / 3 s | no coins: free first potion (6.1) |
| F3 sell | after F2, bag has a monster material | (Tilly) "I buy things too! Tap Sell." · "Tap a monster drop." · "Tap Sell." | `#panel .seg` Sell → a material cell → button "Sell" | spot | `shopSell` | nothing sellable: one line "Bring me monster drops, I'll buy them!" and done |
| F4 charm | after F3, coins ≥ cheapest charm (Ring of Vigor, 90) | (Tilly) "A charm gives extra power. Want one?" · "Tap Buy!" | charm cell → "Buy ·" | spot | `shopBuy` of an accessory | not enough coins: becomes the later lesson L-charm (7.1) |
| F5 wear charm | after F4 | "Wear it: Bag, then ★ Equip best." | `#bBag` → `#panel .best-btn` | spot | `equip:accessory` | — |
| F6 go smith | step 11 current | "Brenna the Smith. Follow the gold arrow!" | quest arrow / world label over Brenna | world | `uiOpen:smith` | — |
| F7 enhance | smith open | (Brenna) "I make gear stronger with ore and coins." · "Tap Enhance!" · "+2! Your weapon hits harder now." | the weapon card's cost row (`#panel .forge .cost`) → button "Enhance to +2" → the pips | spot | `smithEnhance` | short of ore/coins: free first enhance (6.1) |
| F8 dig | first time the hero stands within 4 m of an ore vein, or holds the dig tool | T: "Ore! Pick your dig tool, then tap ATTACK on the rock." / D: "Ore! Pick the dig tool [2], click the rock." | the dig slot in `#hotbar` (`[data-ic="dig"]`), then world label on the vein | nudge + world | `gather` | — |

### 6.9 Act G — Bertha, the bell, King Gloop (steps 12–14)

| ID | Trigger | Lines | Target | Mode | Done when |
|---|---|---|---|---|---|
| G1 waystone | hero within 14 m of an untouched waystone (the village waystone first) | label: "A waystone! Touch it to remember it." | world: waystone, `#tUse` | world + nudge | `waystoneTouch` |
| G2 map marks | step 13 current, calm | "Bertha is the red ✖ on your map." | `#mini` (ring on the ✖ dot when the map opens) | spot | `mapOpen` or OK |
| G3 mini boss | Big Bertha within 25 m | (Hale's voice, remembered) "Big Bertha! When she lowers her head: ROLL sideways!" | world: Bertha, then `#tDodge` on her first charge wind-up | world + nudge | first `rollDodge` vs Bertha, or her defeat |
| G4 bell | step 14, hero at the arena edge | "This is the Old Bell. Ready? Potions full?" · "Tap RING to wake King Gloop!" | world: bell, `#pots`, `#tUse` | world + nudge | `bossCall:0` |
| G5 boss cam | King Gloop spawns | "He's BIG! The camera steps back so you can see him." | none (1-line bubble in the boss free spot: bottom-left over `#potBelt` row, never top) | nudge (boss) | 3 s |
| G6 boss bar | after G5 | "His health is up here. Make it empty!" | `#bossbar` (ring only, bubble below it, never over it) | nudge (boss) | 3 s |
| G7 split | King Gloop splits (`bossSplit`) | "He split! Keep hitting the big one." | world: King Gloop | world | 3 s |
| G8 boss heal | HP < 40% during the boss | "Tap HEAL!" | `#tPot` | nudge (boss) | `potionUse` |
| G9 down vs boss | hero down during the boss | "Don't worry! Gloop goes back to sleep. Ring the bell again!" | `#bRespawn` | spot | `respawn` |
| G10 new skill | skill 1 unlocked (boss done), calm | "A new skill woke up! Tap it to try." / "Press [2] to try it!" | `#sk1` | nudge | `skillUse:1` |
| G11 boss weapon | `WG:0` in the bag, calm | "Gloop's weapon! Open Bag → ★ Equip best." | `#bBag` → `#panel .best-btn` | spot | `equip:weapon` with the guardian weapon |
| G12 boss SP | SP ≥ 3, calm | "3 new stars! Rank up a skill or a talent." | `#bSkills` → a `.lrow` with `.can` | spot | `skillRank` or `passiveRank` |
| G13 travel | Valley waystones awake (boss beaten) and hero > 80 m from the city | "Tired of walking? Touch it and jump back to the city!" | world: nearest awake waystone | world | `travel` |

### 6.10 Act H — Graduation and hand-off (steps 15–17)

| ID | Trigger | Lines | Target | Mode | Done when |
|---|---|---|---|---|---|
| H1 castle | step 16, inside the castle | "Climb the stairs to the top!" (label on the stairs); after the talk: "Tap here to leave the castle." | world: stairs; `#bLeaveCastle` | world + nudge | `talk:king`, `leaveCastle` |
| H2 graduation | step 17 completes (adopt) | Quill: "You did it! You know all the basics!" · "Keeper Fen will teach you about your Companion." · "I'm in your quest box if you need me!" | Quill face in `#quest` | spot (no hole), OK | OK |

Graduation: `P.coach.grad = 1`; journal sticker **"Coach Medal"** (new sticker in activities.js) + `potion_s*2`; the
What's-new queue may now show; red badge dots come back to normal.

After H2 the Companion lessons (`petgear`, `petsp`, `petsyn`) run with **Keeper Fen** as speaker, see 7.2.

### 6.11 Topic coverage (checked by questcheck)

Every topic the request lists, and the lesson that teaches it:

| Topic | Lessons |
|---|---|
| moving, sprint / camera / jump | A2 / A3 / A4 |
| attack, target, auto-aim | B4, B5, E2 |
| HUD: HP, XP, level, coins, SP, minimap, quest tracker, menu | B1, B2, B3, A6, A5, D4 |
| Bag: open, item details, use a potion | C1, C2, C3, C9, E8 |
| equip weapon and armour, what stats mean | C4, C5, C6, C7, G11 |
| skills: spend SP, the skill bar, use it, POWER, ultimate | B10, B11, B7, B8, B11 (ULT), G10, G12 |
| leveling and upgrades (smith) | E7, F7, F8 |
| merchant: buy, sell, charm | F2, F3, F4, F5 |
| potions / healing | C9, E6, G8 |
| quests / journal | A5, D3, D4 |
| element marks | B6, E3 |
| waystones / map / travel | D1, D2, G1, G2, G13 |
| dying and respawning | E10, G9 |
| first boss, boss camera, boss bar | G4–G9 |
| Companion hand-off | H2 + 7.2 |

## 7. Later lessons (after map 1) and the Companion hand-off

### 7.1 Later lessons (converted from coach.js LESSONS and data.js TIPS)

Same engine, `chapter: 'later'`, shown only in safe places as in coach.js today (city or a camp, after 2 s, once per
visit, never fighting), as a **spotlight on the real button** instead of the coach card. Ids keep the coach.js names so
old `P.tips['c_<id>']` flags migrate 1:1.

| ID | Trigger (from coach.js `ready`) | Line | Target | Done |
|---|---|---|---|---|
| L-equip | `betterGear` non-empty, not expert | "Better gear! Bag → ★ Equip best." | `#bBag` → `.best-btn` | no better gear left |
| L-talent | SP ≥ 1, level ≥ 3 | "Try a talent: Vitality or Power." | `#bSkills` → Talents `.lrow` | any passive ≥ 1 |
| L-charm | level ≥ 2, no charm, coins ≥ 100 | "You can buy a charm at the merchant!" | world: merchant | charm worn |
| L-smith | can enhance | "Brenna can make your gear stronger!" | world: smith | any enh > 0 |
| L-ult | skill 3 unlocked | "Your ULTIMATE is awake! Tap it when it glows." / "Press [4] or [R]." | `#sk3` | `skillUse:3` |
| L-elem | 2+ elements | "New element! Tap here to switch." / "Press [Tab]." | `#elemBtn` | `elemSwitch` |
| L-ride | mount owned | "Tap RIDE to ride: much faster!" / "Press [H]." | `#tMount` | `ride` |
| L-djump, L-wing2, L-glide, L-wing3, L-fly | as coach.js | (short lines from coach.js texts) | `#tJump` / world: Aeris | as coach.js |
| L-travel | 2+ linked waystones | "Touch a waystone to jump to another!" | world: waystone | `travel` |
| L-pet, L-pettrain | as coach.js | | world: Grove / ring | as coach.js |

TIPS conversion (each becomes a world label or a nudge at the moment it happens, plus a Coach notes entry; no card):

| TIPS key | Becomes |
|---|---|
| move, mob, level, loot | replaced by A2, E2, E7, E4 |
| weak, resist, immune, shield | world label on the monster that was hit ("Weak! ×1.5", "Resists you", "Immune: switch element!", "Shield: hit it with its weakness") — first 2 times only |
| telegraph | B9 |
| night | E9 |
| way | G1 |
| bagfull | nudge on `#bBag`: "Bag full! Sell or store things." |
| mount, elem, wings, wingfly | L-ride, L-elem, L-djump, L-fly |
| gather | F8 |
| mini, ritual | G3, G4 (and the same lines for later dimensions' mini bosses/guardians, first time per kind) |
| poison, slow, burrow | world label on the hero ("Poison! Drink an antidote.") — first time |
| rift, vault, combo | world label on the Rift Stone / rune plate; combo as a label on the monster |
| gear | note + label in the Bag when a helmet/mask/boots is first selected |
| syn50, syn100 | nudge on `#synBar` / `#tSyn` (these already sit in the Companion flow) |
| (unknown keys still called: armor, pull, quicksand, bounce, warp) | world label on the hero, one short line each (add copy) |

### 7.2 Keeper Fen's Companion lessons (petgear, petsp, petsyn)

Keep the side quests and their tour chains' **steps and targets exactly** (`#petChip`, `#panel .ptabs
button[data-tab="gear"]`, `Put on`, `.prank +`, the ring goal, `#tUse` TRAIN, `#synBar`, `#tSyn`, `#tFs1`, `#tFs2`),
converted to lessons with `speaker: 'fen'` and the new look:

- `petgear`: spot `#petChip` "Tap your Companion" → spot Gear tab → spot "Put on" → close.
- `petsp`: spot `#petChip` → Skills tab → "+" → close.
- `petsyn`: world label on the ring → nudge `#tUse` "Tap TRAIN" → nudge `#synBar` "Fight! The bar fills." →
  nudge `#tSyn` "Full! Tap your Companion to transform!" → nudge `#tFs1` → `#tFs2` → world label over Fen "Tell
  Fen!".

Their completion stays the side-quest state (`side(id) !== 1`), so `docs/PET_SYNERGY.md` stays true.

## 8. Game master skip, the Tips setting, and migrating existing heroes

### 8.1 Game master (account.test)

**At start**: for a GM with a fresh hero (P.step 0, `!P.coach.grad`), after the controls chooser and before A1, a
Quill card (the one allowed card, because it is a choice, not a tip) with three buttons:

- **Coach me** (default; plays everything);
- **Skip coaching** — lessons only: all chapter-1 lessons marked done, story unchanged (the GM still plays steps
  0–17, without bubbles; `do` steps complete from the quest box text as today);
- **Skip to chapter 2** — skip coaching **and** the map-1 story.

**In the Menu**: the Game master section (`gamemenu.js`, where "Skip training" is today) shows, while
`!P.coach.grad`: "Skip beginner coaching" and "Skip to chapter 2". The old `#bSkipTut` button in the quest box is
removed.

`gmSkipBeginner(kind)` in main.js:

```js
function gmSkipBeginner(kind) {            // kind: 'lessons' | 'map1'
  if (!account.test) return;
  closeModal(); if (UI.isOpen()) UI.close();
  coachEng.skipAll('beginner', 'gm');      // done[id] = 1 for every chapter 'b' lesson, grad = 1, gm = 1
  if (kind === 'map1') {
    const end = questIdx((q) => q.id === 'adopt');
    for (const m of mobs.slice()) if (m.practice) removeMob(m); practice = null;
    while (P.step <= end) advance(true);     // grants every reward: xp, sp, coins, A:0, W:0+1, WG:0, potions, ore,
                                             // scroll, treats, skill unlocks 0 and 1, and adopts the Companion
    P.minis['0-0'] = Math.max(1, P.minis['0-0'] || 0); P.bosses[0] = Math.max(1, P.bosses[0] || 0); // waystones wake
    if (!P.ways.includes('village')) P.ways.push('village');
    R.equipBest(P);
  }
  saveGame(); showSkipSummary(kind);       // one card: "Level 1 → 7, +6 SP, +210 coins, Companion: ..." (like adoptStep)
}
```

The lessons-only skip also completes `do shop` / `do smith` steps if they come up, with their rewards, so a GM can
walk the story without doing errands (`checkStep()`: `P.coach.gm && s.type === 'do' && (s.what === 'shop' || s.what
=== 'smith')`).

### 8.2 Tips setting for every player (recommended)

Menu → Settings → **Coach Quill**: `Full help` (default for new heroes) · `Quick hints` · `Off`.

- **Full help**: everything in this doc.
- **Quick hints**: no spotlights and no dimming; nudges and world labels only, first time each; later lessons only
  as a dot on Quill's face. Default for heroes that migrate (8.3) and for heroes level ≥ 15.
- **Off**: nothing pops up. Story `do` steps still say what to do in the quest box; Coach notes still fill in (as
  "not tried yet") so everything can be read later. Choosing Off during the beginner road asks once: "Quill will stay
  quiet. All lessons are in Guide → Coach notes. OK?"
- Plus **Read tips aloud** (off by default) and **Calm effects** (reduced motion), see 4.6.

Stored per hero in `P.coach.on`, so siblings sharing a tablet with their own heroes each get their own setting.

### 8.3 Migration (existing heroes are never sent back)

On load (`applySave` → `migrateSave`), if `!s.coach`:

1. **Step layout (qv 6 → 7)**: two steps were inserted after old step 9 (Rowan's "ready" talk). Rule:
   `if ((s.qv || 0) < 7 && P.step >= 10) P.step += 2;` (a hero standing on the old step 10, the guardians talk, moves
   to new step 12; the new shop/smith steps are behind them, and become later lessons L-charm / L-smith as today).
2. **Coach state**: `P.coach = newCoach()`, then:
   - hero past step 17 (`adopt`) or `P.level >= 8`: every chapter-1 lesson `done`, `grad = 1`, `legacy = 1`,
     `on = 'quick'`;
   - hero inside chapter 1: lessons tied to steps already passed are `done`; lessons whose state is already true are
     `done` (armour worn → C1–C8; skill rank ≥ 2 → B10; accessory worn → F4/F5; any enh > 0 → F7; journal sticker
     claimed → D4; `P.ways.length > 1` → G1; `P.counts.deaths > 0` → E10); the rest will show when their trigger
     comes. `on = 'full'` if level < 5, else `'quick'`.
3. **Old flags**: `P.tips['c_<id>']` → `done['L-<id>']`; `tr_<chain>` → the matching lessons done (skills → B10, roll
   → B9, bag → C1–C8, map → D1, journal → D4, shop → F2–F5, smith → F7, hunt → E2–E8, petgear/petsp/petsyn → the Fen
   lessons); `d_hpow` → B8, `d_hroll` → B9, `d_hpot` → C9, `d_hloot` → E4, `d_elem` → L-elem, `d_ride` → L-ride,
   `d_djump/glide/fly/travel` → the wing/travel lessons; every `TIPS` key already set → its converted lesson. Then
   delete `tr_*`, `tt_*`, `c_*`, `s_*`, `n_*` and TIPS keys from `P.tips` (keep `P.tips` itself for anything else).
4. Save writes `qv: 7`.

A hero in the middle of the old first hunt keeps going; the new E-lessons it hasn't seen just appear (they are all
gentle nudges).

## 9. Data model

### 9.1 Save fields (per hero, in `R.PERSIST`)

```js
P.coach = {
  v: 1,                 // coach state version
  on: 'full',           // 'full' | 'quick' | 'off'
  say: 0,               // 1 = read tips aloud
  done: {},             // lessonId -> 1   learned (or migrated / skipped by GM)
  skip: {},             // lessonId -> 1   skipped by the player (3x ✕): shows as "not tried yet" in notes
  seen: {},             // lessonId -> n   times started (later lessons retire after 5 / 2 like coach.js)
  did: {},              // eventKey -> 1   "has done it once" facts used by lessons (replaces P.tips d_*)
  grad: 0,              // 1 = Beginner's Road finished (H2), or skipped
  gm: 0,                // 1 = a game master skipped it
  legacy: 0,            // 1 = migrated from before the coach (never shown chapter-1 lessons)
};
```

Add `'coach'` to `R.PERSIST`, a default in `newState()`, and clean-up in `fixState()` (drop unknown lesson ids, clamp
types). Size: ~120 lesson ids × ~8 bytes; fine for the server save.

Not saved (session only): current beat, ignore counters, snoozes ("not now" timers), breathing-room counter.

### 9.2 Lesson definition (js/lessons.js)

```js
// one lesson = a few beats; one beat = one bubble on one target, finished by one event or state
{
  id: 'C4', ch: 'b', topic: 'equip.armour', group: 'gear', speaker: 'quill',
  step: 'equip',                      // quest step id (or a predicate on the step) during which it may run
  after: ['C3'],                      // lessons that must be done first
  when: (c) => c.ui === 'bag' && c.has('armourInBag'),   // live condition (pure: reads ctx only)
  mode: 'spot', prio: 3, combat: false, required: true,  // required = part of a story gate (cannot be ✕-skipped)
  beats: [
    { target: { panelBtn: /^Equip$/ }, hand: 'tap',
      line: { t: 'Tap Equip to put it on!', d: 'Click Equip to put it on!', more: 'The gold Equip button, on the right!', short: 'Tap Equip!' },
      until: { ev: 'equip', slot: 'armor' } },
  ],
  note: 'Equip puts gear on your hero. Armour makes monster hits hurt less.',
  reward: null,
}
```

Target kinds (resolved by coachui.js, never by lessons.js):

- `'#id'` / `'#panel .class'` CSS selector (first visible match; `scroll: true` scrolls it into view);
- `{ panelBtn: /regex/ }` a visible enabled button in `#panel` by text (tour.js `btnText`);
- `{ cell: 'armour' | 'weapon' | 'potion' | 'charm' | 'material' }` a bag/shop cell by item kind (tour.js `cellOf`);
- `{ tile: /Journal/ }` a Menu board tile;
- `{ world: 'mob' | 'loot' | 'waystone' | 'gate' | 'npc:<key>' | 'bell' | 'boss' | 'hero' | 'telegraph' }`
  a world anchor; main.js gives its screen position each frame;
- `{ zone: 'lookArea' }` the right half of the screen (camera lesson);
- `null`: no target (bubble in the free spot).

`until` forms: `{ ev: name, ...match }`, `{ state: (c) => bool }`, `{ ok: true, look: seconds }`.

## 10. Code architecture

### 10.1 New files

**`js/lessons.js`** (pure, no DOM, no three.js; Node loads it like hints.js)

- `LESSONS` (all beginner + later + Fen lessons), `TOPICS` (6.11 list), `EVENTS` (the event names of section 11),
  `GROUPS` (Coach notes groups).
- `newCoach()` default state, `fixCoach(state)`.
- `class CoachEngine`:
  - `constructor(state)`; `state` is `P.coach`.
  - `ev(name, data, now)` — records `did[name...]`, advances the current beat if its `until` matches, marks lessons
    done (`fresh` list for the celebration).
  - `tick(ctx, now)` → `{ view, fresh }`; `view = { id, beat, of, speaker, text, key, target, mode, hand, dim, ok,
    ring, escalated, collapsed } | null`. Implements priorities (5.1), quiet rules (5.2, from `ctx.busy`,
    `ctx.fighting`, `ctx.boss`, `ctx.sinceScene`), escalation and collapse (5.3, from `ctx.ignoredTaps`,
    `ctx.walkedAway`), breathing room, snoozes.
  - `notTap()` (✕), `expand()` (Quill face tap), `replay(id)`, `replayBeginner()`.
  - `skipAll(ch, who)`, `migrate(P, s, questIdx)` (8.3).
  - `notes()` → grouped list for the notes page.
- Text helpers: `lineFor(beat, touch)` picks `t`/`d`/`more`/`short`.

**`js/coachui.js`** (DOM)

- Builds `#coachLayer` at the end of the body with `z-index: 50`: above the HUD, `#dialog` (25), `#menu`/`#mapview`
  (26) and `#panel` (27), so spotlights work inside the Bag, the map and the Menu board; **below** `#newsPop` and
  `#catchPop` (60). (Today `#tour` is `z-index: 200`, which is why "Tap Skills" was drawn on top of the What's-new
  card.) coachui also hides itself while `#dialog`, `#cut`, the controls chooser, `#newsPop` or `#catchPop` is
  visible, or `#menu` is open and the current beat is not a Menu beat.
- Children: `.c-hole` (spotlight), `.c-ring`, `.c-hand`, `.c-bub` (face, text, dots, OK, ✕), `.c-world` pool (world
  labels), and the Quill face element it inserts into `#quest`.
- `render(view, ctx)` places everything (4.5); `worldPos(anchor)` callback from main.js returns `{x, y, onScreen}`.
- Tracks ignored taps (a capture `pointerdown` listener that is not on the target and not on the bubble) and reports
  them in the next ctx.
- Tap on the target is forwarded normally (never `preventDefault`), and a `tap` beat is also completed by the click,
  as tour.js does today.
- Read-aloud (`speechSynthesis`), reduced motion (`matchMedia` + setting).
- `renderNotes(body)` for `UI.addPanel('notes', ...)`.
- CSS lives in a `<style>` it injects (like gmtools.js), so index.html only loses lines.

### 10.2 Replaced / removed

| Today | Decision |
|---|---|
| `js/tour.js` (Tour, CHAINS) | **Remove**. CHAINS become lessons (B10, C1–C8, D1, D4, F2–F7, E-lessons, the Fen lessons). Keep its `vis`, `q`, `qScroll`, `btnText`, `tileOf` helpers and the `show()` placement maths: move them into coachui.js. |
| `js/coach.js` (Coach, LESSONS) | **Remove**. LESSONS become later lessons (7.1); the safe-place / visit / retire logic moves into CoachEngine for `ch: 'later'`. |
| `UI.tip()`, `#tipCard`, `pumpTips`, `hideTip`, `D.TIPS` | **Remove** the card and its queue. Keep `UI.tip(key)` as a one-line shim that forwards to `coach.ev('fact', { key })` so the ~35 call sites in main.js keep working; TIPS texts move into lessons.js (7.1 table). |
| `#coach` card, `coachTick`, `coachShow`, `coachGo`/`coachX` | **Remove**. `coachPlace()` and `coachGoal()` stay (the quest arrow can still point at a lesson's place: renamed `lessonPlace()`/`lessonGoal()`). |
| `js/hints.js` `applyHints` | **Keep** (quest box hint, `where`, `stuck` texts; questcheck needs them). Add hints for `do shop` / `do smith`. |
| `js/hints.js` `TravelTips` | **Keep the logic, change the output**: `say()` calls `coach.ev('travelTip', { key, text, anchor })` instead of `toast()`; the coach shows them as world labels (waystone, special place entrance) or drops them (quest direction: the quest box already shows the distance). |
| stuck toasts in `updateGuide` | **Convert**: at the first stuck time, Quill's face in the quest box hops and a nudge says the first `stuck` line pointing at `#questDir` (or the minimap); the second time, the second line. No toast. |
| `#bSkipTut`, `skipTraining()` | **Remove** the button; `skipTraining` becomes part of `gmSkipBeginner` (8.1); gamemenu.js "Skip training" item → the two new GM items. |
| wake-up `say(...)` 4 lines | **Replace** with A1. The cosy-home story line moves into Coach notes and the first night in the Heroes' Hall (World 7: player homes were retired; every hero starts by the Fountain Plaza in Valley City). |
| Practice banner `'Practice fight!'` | Keep the banner title only; the instruction line moves to B4/B7. |
| New-skill banner | Keep the celebration banner title; drop its second line ("Tap its button..."); G10/B7 point at the button. |
| `maybeShowNews` | Only when `P.coach.grad` (or legacy); otherwise keep it queued. |
| Badge dots (`UI.badges()`) | During a spotlight, hide the other dots (CSS rule in coachui). |

### 10.3 The ctx main.js builds each tick (4 Hz, like `tourTick`)

```js
{
  P, touch: isTouch, scheme: CTL.scheme, aim: CTL.aim,
  step: quest[P.step], stepId, stepIdx: P.step,
  ui: UI.isOpen() ? UI.current : '', panelTab, map: modal === 'map', menu: gmBoardOpen,
  busy: !!modal && !['map', 'ui'].includes(modal) && !gmBoardOpen || newsOpen() || !!$('catchPop') || mode !== 'play',
  down: P.down, fighting: time - arFightT < 2.5, boss: document.body.classList.contains('boss-on'),
  inCity, safe: inSafePlace(), zone: curZone, night,
  hp: P.hp / P.maxHp, pots: potionCount(), coins: P.coins, sp: P.sp, level: P.level,
  has: (k) => ...,            // 'armourInBag', 'weaponPlusInBag', 'materialInBag', 'oreVeinNear', ...
  near: { npc, waystone, gate, loot, mob, telegraph, bell },   // nearest of each within range, or null
  sinceScene,                 // seconds since teleport / dialog close / scene change
  ignoredTaps, walkedAway,    // from coachui
}
```

### 10.4 The frame hook

`frame()` → every frame: `coachUI.place()` (world labels follow, ring follows panels); every 250 ms: `coachTick()`
→ `engine.tick(ctx)` → `coachUI.render(view)`; `fresh` lessons → Quill's tick + `sfx.coin()` + a 1 s "✓ Nice!" on the
bubble (no toast).

## 11. Event hooks in main.js

One function: `const cev = (name, data) => coachEng.ev(name, data || {}, Date.now());`. Calls to add (most sit next to
existing `did(...)`, `UI.tip(...)` or tour flags, so they are one-liners):

| Event | Data | Where (main.js) |
|---|---|---|
| `move` | `{ m }` metres walked (batched each 0.5 s) | player movement update |
| `sprint` | | when sprint speed is applied 1 s |
| `look` | `{ deg }` | camera drag handler (touch right-half drag / mouse look) |
| `jump` / `djump` / `glide` / `fly` | | jump code (next to `did('djump')` etc.) |
| `talk` | `{ npc }` | `talk(n)` |
| `dialogEnd` | `{ npc }` | dialog close |
| `hit` | `{ mob, weak, resist, crit }` | `hitMob` (next to `UI.tip('weak')`) |
| `weakHit` / `resistHit` / `immuneHit` / `shieldHit` | `{ mob }` | `hitMob` (replace the `UI.tip` calls) |
| `aimLock` | | auto-aim target acquired |
| `powerRelease` | `{ charge }` 0..1 | `chargeRelease` (next to `did('hpow')`) |
| `roll` / `rollDodge` | `{ inTelegraph }` | dodge start (next to `did('hroll')`); `rollDodge` when a hazard/telegraph overlapped the hero at roll start |
| `telegraph` | `{ src }` | when a telegraph spawns within 6 m of the hero |
| `skillUse` | `{ i }` | `useSkill` |
| `skillUnlock` | `{ i }` | `advance()` newSkill |
| `skillRank` / `passiveRank` | `{ i }` / `{ k }` | `G.changed('skill')` path from ui.js (`finish(res, 'skill')`) |
| `mobSeen` | `{ mob }` | first time a mob is within 18 m (per kind) |
| `kill` | `{ mob, kind }` | `creditKill` |
| `lootDrop` / `lootPick` | `{ id }` | loot spawn / pickup (next to `did('hloot')`) |
| `gather` | `{ id }` | mining done (next to `UI.tip('gather')`) |
| `xp` / `levelUp` | `{ level }` | `gainXp` / `onLevelUp` |
| `hurt` | `{ frac }` | `hurtPlayer` |
| `potionUse` | `{ id }` | `drinkPotion` / `useItem` (next to `did('hpot')`) |
| `quickPin` | `{ k }` | `G.pinQuick` |
| `uiOpen` / `uiClose` | `{ name }` | `openUI` / UI close callback |
| `uiSelect` | `{ src, id, kind }` | ui.js `pick()` → `G.changed('select')` (new tiny hook) |
| `equip` / `unequip` / `equipBest` | `{ slot, id, enh }` | ui.js `finish(r, 'equip')` → `G.changed('equip', r)` |
| `shopBuy` / `shopSell` | `{ id, n, price }` | ui.js `finish(r, 'shop')` |
| `smithEnhance` | `{ slot, lv }` | ui.js smith `finish` |
| `mapOpen` / `mapTab` / `mapCenter` / `mapClose` | `{ tab }` | `openMap`, map tab buttons, `#mapCenter`, close |
| `menuOpen` / `menuTile` | `{ id }` | `openPause`, gamemenu tile handler |
| `stickerClaim` | `{ id }` | journal collect |
| `questOpen` | | `openUI('quests')` |
| `step` | `{ i, id, type }` | `advance()` |
| `waystoneNear` / `waystoneTouch` / `travel` | `{ id }` | waystone proximity, touch (next to `UI.tip('way')`), travel |
| `gateOut` | | leaving the city walls (`world.inCity` false after true) |
| `down` / `respawn` | | hero downed / `bRespawn` |
| `bossCall` / `bossSpawn` / `bossSplit` / `bossDown` | `{ zone }` | ritual node use, `summonBoss`, King Gloop split, boss defeat |
| `miniSpawn` / `miniDown` | `{ zone, i }` | lair spawn / mini defeat |
| `bossCam` | `{ on }` | `bossCam.k` crosses 0.5 |
| `elemSwitch` | `{ elem }` | element change (next to `did('elem')`) |
| `ride` | | mount (next to `did('ride')`) |
| `night` | `{ on }` | day/night change |
| `zone` | `{ z }` | `curZone` change |
| `leaveCastle` | | `leaveCastle()` |
| `petAdopt` / `petTab` / `petEquip` / `petSp` / `synFull` / `synOn` / `synSkill` | | Companion code (the tour ctx reads these today) |
| `fact` | `{ key }` | the `UI.tip(key)` shim |
| `travelTip` | `{ key, text, anchor }` | TravelTips |

`did(k)` (today `P.tips['d_'+k]`) becomes `coachEng.did(k)` reading `P.coach.did`; the hunt helpers `huntOn()` /
`huntLessons()` read lesson state instead of tour flags (`huntOn = step is firstHunt && !engine.done('E8')`, `huntLessons
= engine.done('E2') && engine.done('E4') && engine.did('hit')`).

## 12. Testing

### 12.1 tools/questcheck.mjs (Node, no browser) — must stay green

1. `DO_WHAT` gains `shop`, `smith`; `KNOWN[7]` records the new layout:

   `telder ttrainer ptrainer dskill droll telder dequip dmap k0 telder dshop dsmith telder m0 b0 telder tking tpetkeeper tkeeper1 k1 ...`
   (same as qv 6 from `tkeeper1` on), and `migrateSave` gets the `< 7` rule (8.3).
2. Reward tokens: allow `W:k+n` in the token regex (`/^(W|WG|A):\d+(\+\d+)?$/`).
3. New section **"6. beginner coach"** (imports `js/lessons.js`):
   - every lesson id unique; every `after` id exists; no cycles;
   - every `step:` names a quest step id/what that exists in the chapter-1 layout;
   - every `until.ev` and trigger event is in `EVENTS`, and every name in `EVENTS` is emitted somewhere in
     `js/main.js` / `js/ui.js` (grep `cev('name'` / `G.changed('...')` mappings) — catches a lesson that can never
     finish;
   - every `#id` target exists in `index.html` (parse `id="..."`), every `#panel .class` target's class appears in
     `js/ui.js`, every `{ panelBtn }` regex matches a button label string in `js/ui.js`;
   - copy rules: each touch line ≤ 60 characters, ≤ 2 sentences; no line says "click" in `t` or "tap" in `d`; button
     words used in a line exist on screen (ATTACK, POWER, ROLL, HEAL, JUMP, Bag, Skills, Menu, MAP, Equip, Buy, Sell,
     Enhance);
   - **coverage**: every topic in `TOPICS` (6.11) is taught by at least one chapter-1 lesson (fail with the missing
     topic name);
   - **simulation**: run `CoachEngine` through a scripted chapter 1 (a list of ctx snapshots + events per story step,
     generated from the quest list, e.g. step 6 → `uiOpen:bag`, `uiSelect armour`, `equip armor`, ...) and assert: each
     story step's required lessons finish, nothing is left "current" when the step advances, `grad === 1` after the
     `adopt` step; a run where the player ignores everything still lets every step complete (required lessons only
     collapse), and a run with `on: 'off'` shows no view at all;
   - **GM skip**: `skipAll('b', 'gm')` marks every chapter-1 lesson done and `grad = 1`;
   - **migration**: for each old step 0..20 at qv 6, `migrate()` gives the expected new step and a coach state where
     no lesson for an already-passed step is pending.
4. `--table` also prints the lesson list (id, step, target, line) so docs can be regenerated.

### 12.2 tools/questplay.mjs (Playwright) additions

- Fresh hero at 844x390 touch: after the chooser, Quill's bubble is visible and **not** over `#hpBar`, `#joy`,
  `#bossbar` (rect checks); no `#tipCard` element exists.
- Step 6: open the Bag → spotlight hole is on the armour cell; tap Equip → next beat; close → step advanced.
- Ignore test: do nothing 21 s → bubble collapsed, ring stays, Quill face in `#quest` has a dot; tap it → back.
- Combat: spawn a mob next to the hero with HP 40% → only a nudge on `#tPot`, no `.c-hole` in the DOM.
- Boss: `summonBoss(0)` → bubble rect never intersects `#bossbar`.
- Settings Off → no coach view for 10 s of scripted play; Coach notes still list lessons.
- GM: `gamemaster` account, fresh hero → the skip card shows; "Skip to chapter 2" → `P.step === idx('adopt') + 1`,
  `P.pet` set, `P.coach.grad === 1`, level/coins/SP match the sum of chapter-1 rewards.
- Old save (qv 6, step 10) → loads at step 12, no chapter-1 spotlight appears.

`tools/controlscheck.mjs` reads `#tipCard`: change that assert to "no coach view while the chooser is open".

## 13. Removal and conversion list (summary)

Remove:

- `index.html`: `#tipCard` element and its CSS (lines ~410, 414, 636, 692–695), `#coach` element and its CSS,
  `#bSkipTut`, the `#tour` CSS block (~420–432), the `./js/coach.js` and `./js/tour.js` import-map entries (add
  `lessons.js`, `coachui.js`).
- `js/ui.js`: tips section (`tipCard`, `tip`, `pumpTips`, `hideTip`, listener) → `tip(key)` shim.
- `js/main.js`: `import { Coach }`, `import { Tour }`, `coach`, `coachCtx`, `coachShow`, `coachTick`, `tour`,
  `tourTick`, `shopReady`, `invCounts`, `ITEM_BY_NAME` (move to coach ctx helpers), `onTap('coachGo'|'coachX'|
  'bSkipTut')`, `skipTraining`, `#bossCall` CSS rule `body.bcall #tipCard`, `show('bSkipTut', ...)` in `updateHud`,
  the wake-up `say()` block (replaced by A1), `toast('💡 Stuck? ...')` and `toast('💡 ' + ...)`, the `'✔ Well done!'`
  toast, the `'Follow the gold arrow to ...'` / `'... Turn on Menu > Settings > Quest guide ...'` toasts, `'New:
  easier controls and auto-aim!'` toast for heroes in the beginner road.
- `js/coach.js`, `js/tour.js` files.
- `js/data.js`: `TIPS` (moved into lessons.js).

Convert (keep the event, change the output):

- 35 `UI.tip(key)` calls → `fact` events (7.1 table).
- `TravelTips` toasts → world labels / dropped.
- `banner(...)` second lines that instruct ("Use ATTACK to fight", "Tap a skill button...", "Tap its button to use
  it") → lessons B4, B7, G10.
- Twin Seal and Rift Stone instruction toasts/dialog → world labels on the plate / stone (first time), dialog kept for
  the Rift Stone as it is an NPC-like object.

Keep as they are (real news, not instructions): "Quest complete!", reward lines, shard obtained, element learned,
level-up effects, party messages, "Bag full" (as a short toast, plus the nudge), "Back online!", night/day toast (one
line, no instruction).

## 14. Build order

1. `js/lessons.js` with the engine and the chapter-1 lessons + questcheck section 6 (all Node; can be built while
   main.js is busy elsewhere).
2. `js/coachui.js` against the mockup (`tools/mockups/beginner-coach.html` is the visual reference).
3. main.js hooks (section 11), ctx, frame hook; remove tour/coach/tip card; `UI.tip` shim.
4. data.js chapter-1 changes (new steps, `W:0+1`, rewards, shorter lines), qv 7, `migrateSave`, hints for the new
   steps, `rpg.grant` token, free first potion / enhance flags.
5. GM skip (gamemenu.js items, start card), Settings → Coach Quill, Coach notes in the Guide tab.
6. Later lessons and the Fen lessons; TravelTips output; stuck hints.
7. questplay additions; screenshots at 844x390 and 1280x720; update `docs/STORY.md` (`node tools/questcheck.mjs
   --table`), `docs/PET_SYNERGY.md` (tour.js → lessons.js), What's new entry.

## 15. Build notes (what changed from this design while building)

- **Files**: `js/lessons.js` (lessons, Coach notes groups, the engine, migration), `js/coachui.js` (the view: bubble,
  ring, spotlight, hand, key caps, world labels, Quill's face in the quest box, Coach notes page, the game master's
  start card). `js/tour.js`, `js/coach.js`, `#tipCard`, `#coach`, `#bSkipTut` and the `#tour` CSS are gone.
- **A5 / A6** (quest box, minimap) run from `wake` until `practice` and wait only for A1, so a kid who walks straight
  to Rowan without trying the stick still meets them on the way to Trainer Hale.
- **Ignored optional lessons are put aside**: a chapter-1 lesson that is not required and stays collapsed for 20 s
  more is marked skipped (Coach notes: "skipped", Show me brings it back), so the lessons after it can come.
  Required lessons never do this. Tapping Quill's face (red dot) brings a collapsed lesson back with a fresh timer.
- **The map step (7) ends when the map is closed** while Quill is on, so the World / City / Me tour (D1) and the map
  marks (D2) happen inside the map. With Quill off (or after graduation) it ends on opening, as before.
- **Practice yard**: Trainer Hale patches a hero up below 40% HP (a kid may be reading Quill while the practice
  monsters hit). The "Good hit! Now finish one with your skill" toast is now a Trainer Hale line in Quill's bubble
  pointing at the skill button (`hale` event, repeatable lesson `hale`).
- **First hunt**: the kill count waits for the first hit and the first loot pick-up (E2-E4) as designed, but only for
  150 s on the step (was 240 s in the old tour).
- **Keeper Fen's Companion toast** ("Open the Companion page...") only shows with Quill off; Quill and Fen show it.
- **G12** (guardian stars) finishes when the stars are spent after King Gloop (`sp < 3`), not on a rank-up count.
- **questcheck section 6** simulates chapter 1 with a generic context (each step's id, NPC, yard / practice flags) and
  a player who does what Quill says, one who ignores Quill and one with Quill off. It checks that nothing throws, that
  required lessons close when their step passes, graduation, Off = no view, the GM skip and the qv 6 migration. It
  does not model every step's real game state; the Playwright play-through covers that.
- Button words allowed in lines (questcheck): the on-screen labels ATTACK, POWER, ROLL, HEAL, JUMP, MAP, TALK,
  RITUAL (the use button at the Old Bell), TRAIN, plus the slot names ARMOUR / WEAPON and ULTIMATE.
- **A lesson whose target is not on screen for 10 s gives way** (snoozed 60 s), so a button hidden on this device can
  never hold up the lessons after it. On phones the moon dial and the potion count are hidden: E9 speaks without a
  target and C9 points at the HEAL button instead.
- **Game master skips** also set Coach Quill to Off on that hero (the skip card says Quill stays quiet; Settings turns
  him back on). "Skip to chapter 2" adopts the Companion too.
- **Skills page**: the ▲ mark and the Rank up button now respect the level a rank needs (rank 3 at level 10), so
  Quill never points at a Rank up that only answers "needs level 10".
- **G12** (guardian stars) runs from the step after King Gloop, not during the bell step.
- **UI review fixes**:
  - Coach notes use the whole Guide page (they sat in the Guide's narrow list column, one word per line). Rows show the
    note, a small "✓ learned / not tried yet / skipped" line and Show me; two or three columns on wider screens.
  - With a page, the Menu board or the map open, toasts go to the spot on it that covers the least (buttons, cells and
    Quill's bubble count most): `placeToasts()` in main.js, re-run when a toast comes or the page changes. They never
    sit on tabs such as the merchant's Buy / Sell any more.
  - The spotlight dims more (56% in the world, 66% over a page: a page is already dark, 45% hardly showed), with a
    150vmax shadow (enough to reach every corner from a round hole in a corner of the screen).
  - A target under an open page, the map or the Menu counts as not on screen (no ring on an empty spot of the page;
    the 10 s give-way rule then lets the next lesson come).
  - The bubble is `width: max-content`, so its size never depends on where it was last (it used to squeeze against
    the right edge and run off the bottom of the screen next to ATTACK).
  - Banners count real seconds (they counted frames: at 20 fps a zone banner, and Quill waiting for it, lasted 8 s).
  - D2 (map marks) is a `chain` lesson: the breathing-room rule does not hold it back, as it goes on inside the map
    from D1.
  - A hero on the Beginner's Road (until the graduation lesson) gets no What's new popup; that version counts as seen.
  - "Skip to chapter 2" clears the level-up / quest toasts and banner it causes (the card lists them).
  - Tap targets: the bubble's OK has a 44 px tap area, the game master card's buttons are 44 px high.
  - Menu board on a 667 px phone: tiles drop their icon so words are not split ("Wardrob/e").
  - When all four sides of a target are blocked (ATTACK in the corner during a fight), the bubble takes the nearest
    clear spot anywhere instead of running off the screen; it also keeps out from under toasts. Falling back to the
    short line keeps the OK button.
  - World labels slide off the hero frame, quest box, minimap and top buttons instead of covering them.
  - While a card is up (What's new, a skip / catch-up card, the game master's start card) toasts are hidden.
