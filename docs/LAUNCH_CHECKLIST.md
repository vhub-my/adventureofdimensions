# Launch checklist (December 2026)

This is the robustness review before the family launch: security, save safety, phones, multiplayer and error screens.
The players are a few children on phones (iPhone Safari and Android Chrome, in landscape) and some desktops. A parent
is the game master (GM) and approves the accounts. Balance and quests are reviewed in another pass, and so is the gear
system. The last section is a short checklist for the parent.

## What was fixed in this pass

| # | Issue | Fix |
|---|---|---|
| C1 | **One device could overwrite another device's progress.** A phone left in the background kept its old copy of the hero. When it woke up, its 5-second save timer uploaded that copy to the server, over an hour of play on the PC. The "opened on another device" kick only worked through the realm relay, so it needed the realm to be online and it came too late. On reload, the phone's local copy could also win because its clock said it was newer. | The server now lets only the newest game window write a hero. Every login or resume gets an owner id (`users.save_own`). A save from an older window gets `{err:'stale'}` and changes nothing, and that window shows "Your hero was opened on another device or in another tab" and reloads. `users.save_rev` counts the server's writes. The local copy remembers the count it was based on (`base`), and it loses to the server's save as soon as anything else has written since, whatever the device clocks say. |
| C2 | **There were no real backups.** `save_prev` is overwritten by every cloud save (every 20 s), and the copy kept by "Start over" was gone after two saves. Nothing could undo a bad day. | `save_bak` keeps one copy per hero per day (the hero as it was before that day's first save) for 14 days. It also keeps a copy before "Start over" and before a restore. Once a day the whole database is copied with `VACUUM INTO` to `data/backups/aod-YYYY-MM-DD.sqlite`, and the last 7 copies are kept. The GM player page has a new **Restore a backup** button, and every restore is written to the audit log. |
| C3 | **Developer files could be downloaded from the site.** `tools/*.mjs` (with the test GM login `gamemaster` / `secret123`), `docs/`, `README.md`, `.git/` (if the deploy copies it) and two stray 1.6 MB screenshots (`xa.png`, `xb.png`) in the site root. | `.htaccess` now returns 404 for `tools/`, `docs/`, `backups/`, `.git`, `.gitignore` and `*.md`/`*.mjs`/`*.cjs`/`*.sh`/`*.log`/`*.bak`/`*.sql`/`*.zip` files. The screenshots were removed. It also adds `Cache-Control: no-cache` on the scripts (see S2), `nosniff`, and gzip where `mod_deflate` exists. |
| C4 | **A hung request stopped all saving.** Saves are sent one at a time. On a flaky phone connection, one `fetch` that never finished held up every later save for minutes. A hung realm poll kept `busy` set and stalled multiplayer the same way. | Saves time out after 45 s and other account calls after 20 s, then the normal 10-second retry runs. Realm polls time out after 10 s. |
| C5 | **The screen went black when the phone dropped WebGL.** iOS drops the WebGL context under memory pressure, often while the game is in the background. There was no handler, so the canvas stayed black until a manual reload. | On `webglcontextlost` the game saves and shows "Getting the graphics back…". It reloads when the context comes back, or after 4 s on screen. |
| E1 | **A broken page could freeze on a loading line.** If a script failed to download or WebGL was missing, "Building the world…" stayed on screen for good. | A small inline script shows "The game could not start. Tap here to try again." if `main.js` throws before start-up, or after 60 s without start-up. |
| E2 | **A save that could not be read left a frozen screen.** The title was hidden first, then `applySave` threw, and nothing was shown. | The game goes back to the title with "Your hero could not be loaded. Ask the game master to restore a backup." Nothing is saved over the hero. |
| E3 | **No message when the server was down.** The title screen showed a bare login form with no reason. | It now says "Could not reach the game server. Check the internet and try again." |
| E4 | **A refused save failed silently.** A save larger than 1 MB (REVIEW B3) was refused by the server and nothing told the player. | The player sees a toast once: "could not be saved online… tell the game master". |
| B5 | **Realm polling was too frequent.** It ran 5 times a second even when the player was alone. | It now polls once a second while nobody is near, there is no party and nothing is waiting to be sent. Shared hosting limits concurrent PHP processes. |

**Schema v2** (`server/lib.php` `aod_migrate`) adds `users.save_rev` and `users.save_own`, and creates `save_bak` with a
unique index. Every step checks first (`PRAGMA table_info` and `IF NOT EXISTS`) and runs in one `BEGIN IMMEDIATE`
transaction, so it is safe on the live v1 database. A page from before this deploy sends no owner id, and its saves are
still accepted, so tabs left open during the deploy keep working until they reload.

Checked and passing: `node tools/questcheck.mjs` (0 failures), `tools/questplay.mjs` and `tools/controlscheck.mjs`
against a local copy of the test data. Headless checks also covered these cases: two devices on one account (the old
device is stopped, and after a reload it gets the newer progress), WebGL context loss and restore, the server
unreachable at the title, and a corrupt local save.

## Findings still open, ranked

### Should do (before or soon after launch)

- **S1 Make sure the GM account exists on the live site, with a strong password.** Admin names skip approval. If
  nobody has registered `gamemaster` yet, the first person to register that name becomes the game master. The test
  password `secret123` is in the repository's test tools, so do not use it on the live site. (This was not checked on
  the live site. Log in and look.)
- **S2 Deploy stamping.** `index.html` loads every module with `?v=dev`. If the deploy does not replace `dev` with the
  release version, phones can mix old and new modules after an update. The new `no-cache` header makes browsers
  revalidate either way, but stamping is still the clean fix.
- **S3 HTTPS only.** Passwords go in the POST body, and voice chat needs HTTPS anyway. Turn on "Force HTTPS" in
  hPanel.
- **S4 Saves grow without limit (REVIEW B3).** Every dug or placed block stays in `edits`. A big digger could pass 1 MB
  in the end, and from then on saves are only kept on that device. There is now a warning, but the real fix is to drop
  edits that restore the generated block and to cap edits per chunk (in `world.js`).
- **S5 Unload saves over 60 KB are not sent with `keepalive`.** Browsers limit keepalive bodies to 64 KB. The
  `visibilitychange` save (sent when the tab is hidden) and the local copy cover most cases. With the new `base` rule,
  the local copy also wins after a reload when nothing else wrote.
- **S6 Client trust in multiplayer.** A player who edits the game in the browser console could do these things:
  - send `hit` events with any damage to nearby players (they would lose up to the capped death coins),
  - push a party mate's story step forward,
  - edit their own save, which also affects the arena,
  - turn on the GM tools for their own hero (`account.test` is only checked in the browser for those tools).

  All of this needs developer tools. The server-side GM actions (approve, suspend, password, delete, restore) are
  checked on the server for every call. If one child does this, the GM can restore the other child's hero from a
  backup. A cheap guard would be to clamp `hit` damage to the attacker's mob level.
- **S7 `beginPlay` is async.** An exception after `mode = 'play'` becomes an unhandled rejection. E2 only covers
  `applySave`.

### Nice to have

- Peer hero models, mobs and loot are removed without disposing their merged geometries. A headless test spawned and
  killed 150 monsters and teleported across the map 30 times. GPU geometries grew slowly (+2 to +7 per 25 kills) and
  the JS heap stayed flat (75 to 117 MB). This is fine for play sessions of a few hours.
- The other REVIEW items: B4 (`interactables()` every frame), B6 (two Escape handlers) and B7 (toast pile-up on
  phones) are still open. B1 (real-day keys) and B2 (death cost cap) are already fixed.
- Login limits: 8 failed tries per name and 30 per IP in 10 minutes. A sibling can lock the GM out for 10 minutes by
  typing wrong passwords. This is acceptable at home.
- Session tokens last 30 days, renewed on use. On a shared tablet, children should use "Not you? Log out" on the
  title screen.
- Move the data folder out of `public_html` (`SetEnv AOD_DATA /home/<user>/aod-data` in `.htaccess`, if the host
  passes it to PHP). `data/` is already denied twice (its own `Require all denied` and the root `RedirectMatch`).
- The realm relay passes peer events through with only size limits (2 KB, 80 per poll, 400 kept). A tampered client
  could spam a realm. Restarting the realm (wait 10 minutes) or suspending the account stops it.
- Chat is filtered on the server (bad words, links, e-mail addresses, phone numbers) and rate-limited (5 per 10 s). Every
  player-written string (names, chat, pet names) is shown with `textContent` or escaped. No XSS paths were found.
- Passwords are hashed with Argon2id, tokens are 32 random bytes and only their SHA-256 is stored, and every query
  is prepared. No SQL injection paths were found.

## Launch day checklist (for the parent)

**Before the children start**

1. Open the game, log in as `gamemaster` and check that you see **Menu → GM tools**. If the name is free, register it
   now with a strong password that is not `secret123`.
2. In hPanel, make sure the site uses HTTPS (Security → SSL, and "Force HTTPS").
3. After the deploy, open the site once and play for a minute. The database upgrades itself (schema v2), and the first
   daily backup appears in `data/backups/` within a few minutes of play.

**Approving accounts**

- Each child creates an account on the title screen ("Create account"). They then see "waiting for the game master".
- While you play, a toast tells you when someone is waiting. Go to **Menu → GM tools → New players waiting →
  Approve**. You can also use **GM tools → Players**, filter **pending**, open the player and press **Approve**.
  Reject frees the name again.

**Backups**

- Automatic backups:
  - Every hero gets a copy at the start of each day they play, kept for 14 days.
  - A copy is made before "Start over", before a game master "Reset to level 1" and before any restore.
  - Once a day the whole database is copied to `data/backups/` (the last 7 days are kept).
- Once a week, download the newest `data/backups/aod-YYYY-MM-DD.sqlite` with the hPanel File Manager and keep it on
  your own computer. Hostinger's own daily or weekly backups are a second safety net (check that they are on for your
  plan).
- Do not copy `data/aod.sqlite` alone while children are playing, because recent changes sit in `aod.sqlite-wal`. The
  files in `data/backups/` are complete copies.

**If a child's hero looks wrong** (lost progress, items gone, wrong level)

1. Ask them to close the game on every other phone, tablet and tab. Only the newest window can save now, so an old
   window cannot overwrite the hero again.
2. Go to **GM tools → Players**, open the child, and look at their level, story step and "last save".
3. Press **Restore a backup** and pick a time from before the problem. The list shows the level, story chapter and
   play time of each copy. The hero as it is now is kept as a backup too, so a restore can be undone.
4. If the child is playing, their game stops and asks to reload, and then the restored hero loads.
5. If the panel does not help, keep the newest file from `data/backups/` and ask for help. Do not delete the account.

**Forgotten password**

- Go to **GM tools → Players**, open the child and press **Reset password**. Leave the box empty to get an easy
  password such as `otter-4821`, which is shown only once, so write it down. The child is signed out everywhere. They
  log in with it and change it under **Menu → Account**.

**Other controls on a player's page**: Suspend / Unsuspend (pauses the account, and the hero is kept), Sign out
everywhere, and Delete (you type the name to confirm, and this cannot be undone, so prefer Suspend).

**Game master powers** (only the `gamemaster` account sees them; the server checks the game master's login for every
change to another player and writes it in the log at the bottom of the player's page)

- **Teleport yourself**: **GM tools → Tap the map to teleport** opens the world map: tap anywhere to go there (drag and
  pinch still move the map; a gold bar says you are in teleport mode). **GM tools → Teleport** also lists every player
  in the game (Go: if they are in another realm you move into that realm first), every waystone, the middle of each
  dimension and the Abyss, Sky Isles and Magma Heart. **Back to where I was** undoes the last jumps.
- **Teleport a child**: **GM tools → Players**, open the child, then **Bring here** (next to you), **Go to them**, or
  **Send to…** a spot on the map, a waystone or another player. They see "The game master moved you!". If they are not
  playing, the move is written into their hero and happens the next time they play.
- **Heal / revive** (only while they play) and **Give coins…** (coins and skill points; if they are not playing, it
  waits in their hero).
- **Reset to level 1…** on a child's page: tap it, read the box, then tap the red button twice. The hero starts again
  at level 1 at the very start of the story (same hero, name and Wardrobe look; no items or coins). A backup is kept
  first: **Restore a backup → "before a game master reset"** undoes it. If the child is playing, the game tells them
  "The game master reset your hero" and loads the new hero; any other open tab or phone of theirs can no longer save.
- **Reset my hero to level 1**: in GM tools (asks twice); your old hero is kept as a backup on your own player page.
- **Item catalogue** (GM tools → Item catalogue): every item and building block. Search or pick a kind (weapons,
  armour, charms, helmets, masks, boots, wings, potions, food, materials, mounts, pet items, seeds, blocks), tap one,
  choose how many (and +0 to +10 for weapons and armour), then **Put in my bag**. The game master's bag has 160 slots
  (children keep 30).
- **My hero**: set any level (down too), skip ahead to a story chapter, max skills, gear for my level, wings, and the
  switches **No damage**, **Invisible to monsters**, **Fly mode**, **Open every waystone** and **Time of day** (these
  last only for this session, and the time of day changes only your own sky).
- How it is protected: commands to other players go through the server (`auth.php` `gm_act`), which checks the game
  master login and then puts the command into the child's realm itself. The realm relay throws away any message a
  player sends that pretends to be a game master command, and the game only obeys commands the server marked as its
  own, so a child with developer tools cannot move or reset anyone. `node tools/gmcheck.mjs` tests all of this.

**Do not** change `SAVE_EPOCH` in `js/main.js` after launch. It clears the copies of heroes kept on every device. The
server saves stay, but any progress that was not uploaded yet would be lost.
