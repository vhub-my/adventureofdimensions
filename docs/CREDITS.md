# Credits

## Music: recorded instrument samples

The instrument notes in `assets/music/*.mp3` (played by the sampler layer of `js/music.js`) come from the
**FluidR3_GM** General MIDI soundfont by **Frank Wen**, as rendered to one mp3 per note by
**gleitz/midi-js-soundfonts**: <https://github.com/gleitz/midi-js-soundfonts>.

Licence: **Creative Commons Attribution 3.0** (CC BY 3.0), <https://creativecommons.org/licenses/by/3.0/>.

Changes made for this game (by `tools/buildsamples.mjs`): only a few notes per instrument kept, mixed down to mono,
resampled (22.05 / 32 kHz), trimmed and faded, levelled, sustained instruments given crossfaded loops, some notes
retuned by a few cents, the notes of each instrument joined into one file and re-encoded as 56 kbit/s mp3.

Instruments used: orchestral harp, acoustic guitar (nylon, steel), sitar, pizzicato strings, marimba, tubular bells,
music box, vibraphone, glockenspiel, celesta, acoustic grand piano, flute, clarinet, oboe, recorder, violin, cello,
brass section, French horn, trumpet, tuba, acoustic bass, electric bass (pick), accordion, string ensembles 1 and 2,
tremolo strings, choir aahs, timpani.

The same attribution is in `assets/music/manifest.json` (`credit`), which is served with the game.
Everything else in the soundtrack (the compositions, drums and effects) is generated in code by `js/music.js`.

## Sound effects: recorded clips (comparison stage)

The recorded sound-effect clips in `assets/sfx/*.mp3` (built by `tools/buildsfx.mjs`, heard side by side with the generated
sounds on `tools/sfxcompare.html`; not used by the game yet, see `docs/SFX_SAMPLES.md`) come from these packs on
OpenGameArt.org. All are **CC0 1.0** (public domain dedication, <https://creativecommons.org/publicdomain/zero/1.0/>):
no attribution is required, we credit them with thanks.

- **Kenney** (kenney.nl): "50 RPG sound effects" <https://opengameart.org/content/50-rpg-sound-effects>,
  "Interface Sounds" <https://opengameart.org/content/interface-sounds>, and "Impact Sounds"
  (<https://kenney.nl/assets/impact-sounds>, taken from the compilation below)
- **lentikula**: "Basic Spell Impacts", "Druid Spell Impacts", "Healing Spell Impacts" (<https://lentikula.itch.io/>),
  taken from the compilation below
- **untamedpixels**: "150 Combat Sound Effects" (CC0 compilation) <https://opengameart.org/content/150-combat-sound-effects>
- **rubberduck**: "80 CC0 RPG SFX", "80 CC0 creature SFX", "100 CC0 SFX", "100 CC0 SFX #2", "75 CC0 breaking / falling /
  hit SFX", "40 CC0 water / splash / slime SFX", "25 CC0 bang / firework SFX" (<https://opengameart.org/users/rubberduck>)
- **StarNinjas**: "20 Sword Sound Effects (Attacks and Clashes)", "10 Impact / Shield Blocks", "12 Coin Sound Effects"
- **artisticdude**: "Swishes Sound Pack"
- **Ogrebane**: "Battle Sound Effects" (multi-licensed; used under its CC0 option)
- **Vehicle**: "Fantasy Sound Effects (Tinysized SFX)"
- **Bart Kelsey**: "Ice spells"
- **AntumDeluge**: "Large Wings Flap" (from "fast simple chop 5" by dave.des, CC0)
- **themightyglider**: "Catching fire", "Breaking rock"

Changes made for this game: short excerpts cut at the onset, faded, some pitched, filtered or reversed, levelled, mixed to
mono and re-encoded as 80 kbit/s mp3. The exact source file of every clip is listed in `assets/sfx/manifest.json` and in
the table of `docs/SFX_SAMPLES.md`.
