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
