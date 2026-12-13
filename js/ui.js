// Adventure of Dimensions — UI: every panel (bag, skills, quests, guide, shop, smith, storage, bounty board, farm),
// the hero select screen, tips and the procedural pixel-art item icons. See "UI contract" in docs/DESIGN.md.
// Game rules live in rpg.js: this file never re-implements one, it calls rpg.* and then G.changed(what).
import * as D from './data.js';
import * as rpg from './rpg.js';
import * as IC from './icons.js';
import * as PS from './petsyn.js';
import { FORM_INFO } from './petforms.js';
import * as THREE from 'three';
import { heroModel, animateHumanoid, petModel, animatePet, HERO_STYLE, STYLE_KEYS, cleanStyle, heroColors, randomStyle } from './models.js';

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function add(p, ...kids) { for (const k of kids) if (k != null && k !== false) p.append(k); return p; }
function btn(text, cls, fn) { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
const r1 = (v) => Math.round((v || 0) * 10) / 10;
const pct = (v) => Math.round((v || 0) * 100) + '%';
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------------ pixel-art icons (16 x 16, drawn once per item id)
// palette letters: . clear  o outline  a/b/c main colour (normal/light/dark)  x/y/z second colour  w white  h/H wood
// g/G gold  s/S stone  k dark  r red  e/E green
const SPR = {
  pick: ['................', '....oooooooo....', '...obbbbbbaao...', '..obaoooooaaco..', '..oao....ohaco..', '..oo....ohhoaco.', '.......ohho.oaco', '......ohho..oaco', '.....ohho...oaco', '....ohho.....oco', '...ohho.......o.', '..ohho..........', '.ohho...........', '.oho............', '.oo.............', '................'],
  blade: ['................', '............ooo.', '...........obbo.', '..........obabo.', '.........obaao..', '........obaao...', '.......obaao....', '......obaao.....', '..oo.obaao......', '..ogoaaao.......', '...oggao........', '...ohggo........', '..ohhoogo.......', '.ohho..oo.......', '.ogo............', '..o.............'],
  bow: ['................', '.....oooo.......', '....oaaaaoo.....', '....ooooaaao....', '....ow..ooaao...', '....ow....oaao..', '....ow.....oao..', '....ow......oao.', '....ow......oao.', '....ow.....oao..', '....ow....oaao..', '....ow..ooaao...', '....ooooaaao....', '....oaaaaoo.....', '.....oooo.......', '................'],
  bomb: ['................', '..........w.r...', '.........r.g....', '........hgr.....', '.......oh.......', '....ooooooo.....', '...okkkkkkko....', '..okkwwkkkkko...', '..okwkkkkkkko...', '..oaaaaaaaaao...', '..obbbbbbbbbo...', '..oaaaaaaaaao...', '..okkkkkkkkko...', '...okkkkkkko....', '....ooooooo.....', '................'],
  staff: ['.............w..', '...........o....', '..........obo...', '.........obabo..', '........obawabo.', '.........obabo..', '........ohobo...', '.......ohho.....', '......ohho......', '.....ohho.......', '....ohho........', '...ohho.........', '..ohho..........', '.ohho...........', '.oho............', '..o.............'],
  trident: ['................', '...o...o...o....', '..obo.obo.obo...', '..oao.oao.oao...', '..oao.oao.oao...', '..oaoooaoooao...', '..oaaaaaaaaao...', '...ooooaoooo....', '......oho.......', '......oho.......', '......oho.......', '......ogo.......', '......oho.......', '......oho.......', '......oho.......', '.......o........'],
  orb: ['................', '.....oooooo.....', '...oobbbbaaoo...', '..obbwwbaaaaco..', '..obwwbaaaaaco..', '.obbwbaaaaaaaco.', '.obbbaaaaaaaaco.', '.obaaaaaaaaacco.', '.oaaaaaaaaaacco.', '..oaaaaaaaacco..', '..oaaaaaaaccco..', '...ooaaaaccoo...', '....ogoooogo....', '....oggggggo....', '.....oGGGGo.....', '......oooo......'],
  daggers: ['................', '.oo..........oo.', '.obo........obo.', '.obao......oabo.', '..obao....oabo..', '...obao..oabo...', '....obaooabo....', '.....obaabo.....', '.....oabbao.....', '....oao..oao....', '..ogggo..ogggo..', '...oho....oho...', '..oho......oho..', '..oo........oo..', '................', '................'],
  mail: ['................', '..oooo....oooo..', '.obbaaoooobaaco.', '.obaaaaaaaaaaco.', '.oaaaaaaaaaaaco.', '..ooaaaaaaaaoo..', '...oabaaaaaco...', '...oabaawaaco...', '...oabawwwaco...', '...oabaawaaco...', '...oaaaaaaaco...', '...oaccccccco...', '...oxxxxxxxxo...', '...oaaaaaaaco...', '....oooooooo....', '................'],
  garb: ['................', '.....oo..oo.....', '...ooaaooaaoo...', '..oaaaaxxaaaao..', '.oaaaaaxxaaaaao.', '.oaaoaaaxaaoaao.', '.oaooaaaxaaooao.', '..oo.oaaxaao.oo.', '.....oxxxxxo....', '.....oaaxaao....', '....oaaaxaaao...', '....oaaaxaaao...', '...oaaaaxaaaao..', '...oacccxcccao..', '...oooooooooo...', '................'],
  ring: ['................', '................', '......oooo......', '.....oxyyxo.....', '.....oxxxxo.....', '....oooooooo....', '...oabooooaao...', '..oabo....oaao..', '..oao......oao..', '..oao......oao..', '..oaao....oaco..', '...oaaooooaco...', '....oaaaacco....', '.....oooooo.....', '................', '................'],
  charm: ['................', '.oo..........oo.', '.oho........oho.', '..oho......oho..', '...oho....oho...', '....ohooooho....', '.....oaaaao.....', '.....obaaco.....', '.....obaaco.....', '......oaaco.....', '......obaco.....', '.......oao......', '.......oxo......', '........o.......', '................', '................'],
  tooth: ['................', '................', '....oooooo......', '...obbaaaao.....', '...obaaaaco.....', '....obaaaco.....', '....obaaaco.....', '.....obaaco.....', '.....obaaco.....', '......obaco.....', '......obaco.....', '.......oaco.....', '.......oaco.....', '........oo......', '................', '................'],
  wings: ['................', 'oo............oo', 'obo..........obo', 'obbo........obbo', 'oabbo......obbao', 'oaabbo....obbaao', '.oaabbo..obbaao.', '.oaaabxooxbaaao.',
    '..oaaaxyyxaaao..', '..ocaaoxxoaaco..', '...ocao..oaco...', '...ocao..oaco...', '....oco..oco....', '....oo....oo....', '................', '................'],
  helm: ['................', '................', '......oooo......', '....oobbaaoo....', '...obbaaaaaco...', '..obaaaaaaaaco..', '..obaaaaaaaaco..', '..oaaaaaaaaaco..',
    '.ooxxxxxxxxxxoo.', '.oyxxxxxxxxxxzo.', '..oaao....oaco..', '..oaao....oaco..', '..oaco....oaco..', '...oo......oo...', '................', '................'],
  mask: ['................', '................', '................', '................', '..oooo....oooo..', '.oaaaao..oaaaao.', 'oawyyxaooawyyxao', 'oayyxxaaaayyxxao',
    'oayxxzaooayxxzao', '.oaaaao..oaaaao.', '..oooo....oooo..', '................', '................', '................', '................', '................'],
  boot: ['................', '................', '................', '.....ooooo......', '.....oaabo......', '..ww.oaabo......', '.wwwooaabo......', '..wwwoaabo......', '...wwoaaboo.....', '.....oaaaabooo..', '.....oaaaaaabbo.', '.....oaaaaaaaao.', '.....occccccccco', '.....ooooooooooo', '................', '................'],
  lens: ['................', '...ooooo........', '..ogggggo.......', '.ogyyyyygo......', '.ogywyyxgo......', '.ogywyyxgo......', '.ogyyyxxgo......', '.ogyxxxxgo......', '..ogggggoo......', '...ooooohho.....', '.........ohho...', '..........ohho..', '...........ohho.', '............oho.', '.............o..', '................'],
  coin: ['................', '................', '.....oooooo.....', '...oogggggGoo...', '..ogggwwgggGGo..', '..oggwggggggGo..', '.oggwggGGgggGGo.', '.ogggggGgggggGo.', '.ogggggGgggggGo.', '.ogggggGGggggGo.', '..oggggggggGGo..', '..oGggggggGGGo..', '...ooGGGGGGoo...', '.....oooooo.....', '................', '................'],
  heart: ['................', '................', '................', '...ooo...ooo....', '..obbaoooaaao...', '.obwbaaaaaaaco..', '.obbaaaaaaaaco..', '.oaaaaaaaaaaco..', '..oaaaaaaaaco...', '...oaaaaaaco....', '....oaaaaco.....', '.....oaaco......', '......oco.......', '.......o........', '................', '................'],
  sigil: ['................', '................', '..oooooooooooo..', '..obaaaaaaaaco..', '..obaaaxxaaaco..', '..obaaxyyxaaco..', '..obaxyyyyxaco..', '..obaaxyyxaaco..', '..obaaaxxaaaco..', '...obaaaaaaco...', '...obaaaaaaco...', '....oaaaaaco....', '.....oaaaco.....', '......oaco......', '.......oo.......', '................'],
  pearl: ['................', '................', '................', '................', '.....oooooo.....', '....obbbbaao....', '...obwwbaaaao...', '...obwbaaaaco...', '...obbaaaaaco...', '...oaaaaaacco...', '...oaaaaaccco...', '....oaaaccco....', '.....oooooo.....', '................', '................', '................'],
  feather: ['................', '...........ooo..', '.........oobbao.', '........obbaaao.', '.......obbaacao.', '......obbaacaao.', '.....obbaacaao..', '....obbaacaao...', '....obaacaao....', '...obaacaao.....', '...oacaaoo......', '..ohcaoo........', '..ohoo..........', '.oho............', '.oo.............', '................'],
  hourglass: ['................', '...oooooooooo...', '...oggggggggo...', '....oyyyyyyo....', '....oyaaaayo....', '.....oyaayo.....', '......oyao......', '.......oo.......', '......oyao......', '.....oyyayo.....', '....oyyaayyo....', '....oyaaaayo....', '...oggggggggo...', '...oooooooooo...', '................', '................'],
  potS: ['................', '................', '................', '................', '......oooo......', '......ohho......', '......oyyo......', '.....oyyyyo.....', '....oyaaaayo....', '....oabaaaao....', '....oabaaaco....', '....oaaaacco....', '.....oaacco.....', '......oooo......', '................', '................'],
  potM: ['................', '................', '.....oooooo.....', '......ohho......', '......oyyo......', '......oyyo......', '.....oyyyyo.....', '....oyyyyyyo....', '...oyaaaaaayo...', '...oabaaaaaao...', '...oabaaaaaco...', '...oabaaaaaco...', '...oaaaaaacco...', '....oaaaacco....', '.....oooooo.....', '................'],
  potL: ['................', '.....oooooo.....', '......ohho......', '.....oggggo.....', '......oyyo......', '....ooyyyyoo....', '...oyyyyyyyyo...', '..oyaaaaaaaayo..', '..oabwaaaaaaao..', '.oaabaaaaaaaaco.', '.oaabaaaawaaaco.', '.oaaaaaaaaaaaco.', '..oaaaaaaaacco..', '..oaaaaaaaccco..', '...oooooooooo...', '................'],
  elixir: ['................', '......oooo......', '......ohho......', '......oyyo......', '.....oyyyyo.....', '.....oyyyyo.....', '....oyyyyyyo....', '....oaaaaaao....', '...oabaaaaaao...', '...oabaaaaaco...', '..oaabaaaaaaco..', '..oaaaaaawaaco..', '.oaaaaaaaaaacco.', '.oaaaaaaaaaccco.', '.oooooooooooooo.', '................'],
  scroll: ['................', '..oooooooooooo..', '.obbbbbbbbbbbbo.', '.oaooooooooooao.', '..obbbbbbbbbbo..', '..obSSSSbSSSbo..', '..obbbbbbbbbbo..', '..obSSbSSSSbbo..', '..obbbbbbbbbbo..', '..obSSSSSbSSbo..', '..obbbbxxbbbbo..', '..obbbxyyxbbbo..', '.oaooooxxooooao.', '.obbbbbbbbbbbbo.', '..oooooooooooo..', '................'],
  carrot: ['................', '...........e.e..', '..........eeee..', '........oooee...', '.......oabboe...', '......oaabbao...', '.....oaacaabo...', '....oaaaaaao....', '....oacaaao.....', '...oaaaaao......', '...oaacao.......', '..oaaaao........', '..oaaoo.........', '.oaoo...........', '.oo.............', '................'],
  pie: ['................', '................', '.....w...w......', '......w...w.....', '.....w...w......', '....oooooooo....', '..oobbbbbbbboo..', '.obbabbabbabbbo.', '.obbbbbbbbbbbbo.', '.oaaaaaaaaaaaao.', '..osssssssssso..', '..oSSSSSSSSSSo..', '...oooooooooo...', '................', '................', '................'],
  star: ['................', '.......oo.......', '......obbo......', '.....obbaao.....', '.oooobbaaaaoooo.', '.obbbbaaaaaaaao.', '..obbaaaaaaaao..', '...obaaaaaaao...', '...obaaaaaaco...', '..obaaaaaaaaco..', '..obaaaoocaaco..', '.obaaoo..ooacco.', '.oooo......oooo.', '................', '................', '................'],
  fruit: ['................', '................', '................', '......oeeo......', '.....ooeeoo.....', '....obbaaaao....', '...obwbaaaaao...', '...obbakaaaco...', '...oaaaaakaco...', '...oakaaaaaco...', '...oaaaakacco...', '....oaaaacco....', '.....oooooo.....', '................', '................', '................'],
  seed: ['................', '................', '.....oo..oo.....', '....ohhoohho....', '.....ohhhho.....', '.....oxxxxo.....', '....ohhhhhho....', '...ohhhaahhho...', '..ohhhaaaahhHo..', '..ohhaabaaahHo..', '..ohhaaaaaahHo..', '..ohhhaaaahHHo..', '..ohhhhhhhHHHo..', '...oHHHHHHHHo...', '....oooooooo....', '................'],
  ore: ['................', '................', '................', '.....ooooo......', '...oosssssoo....', '..osssaasssso...', '.osssabasssSSo..', '.ossssaassaSSo..', '.osaassssabaSSo.', '.oabasssssaSSSo.', '.osaassaasSSSSo.', '..oSSSSabSSSSo..', '...oooooooooo...', '................', '................', '................'],
  wheat: ['................', '..oo..oooo..oo..', '.oaaooabbaooaao.', '.oabaoabbaoabao.', '.oabaoabbaoabao.', '..oabaabbaabao..', '..oabaabbaabao..', '...oaaabbaaao...', '....oxxxxxxo....', '....oxxxxxxo....', '....oaabbaao....', '...oaaabbaaao...', '...oacaccacao...', '..oacoacoacoao..', '..ooo.oo.oo.oo..', '................'],
  herb: ['................', '.......oo.......', '......obao......', '..oo..oaao..oo..', '.obaoooaaoooabo.', '.oaaaooaaooaaao.', '..oaaacaacaaao..', '...ooaacaaaoo...', '.....oacao......', '......oco.......', '......oco.......', '......oco.......', '.......o........', '................', '................', '................'],
  log: ['................', '................', '................', '................', '..ooooooooooo...', '.oaaaaaaaaoyyyo.', '.ocaaaaaaoyxxyo.', '.oaaacaaaoyxayo.', '.oaaaaaacoyxxyo.', '.ocaaaaaaoyyyyo.', '.oaaacaaaaoyyyo.', '..ooooooooooo...', '................', '................', '................', '................'],
  crystal: ['................', '.......oo.......', '......obbo......', '.....obbaao.....', '.....obwaao.....', '....obbwaaao....', '....obbaaaco....', '..ooobbaaacoo...', '.obbobbaaacoao..', '.obaobbaaacoaco.', '.obaaobaaacaaco.', '..obaaaaaaaaco..', '...oaaaaaacco...', '....oooooooo....', '................', '................'],
  gel: ['................', '................', '................', '................', '................', '.....oooooo.....', '...oobbbbaaoo...', '..obbwwbaaaaco..', '.obbwbaaaaaaaco.', '.obaaaaaaaaaaco.', '.oaaaaaaaaaacco.', '.oaaaaaaaaacco..', '..ooaaaaaoooo...', '....ooooo.......', '................', '................'],
  hide: ['................', '................', '..oo........oo..', '.oaaoooooooocao.', '.oaaaabaaaaaaco.', '..oaabaaaabaco..', '...oaaaabaaco...', '...oabaaaaaco...', '...oaaaabaaco...', '..oaaabaaaaaco..', '.oaabaaaabaaaco.', '.oaaooooooooaco.', '..oo........oo..', '................', '................', '................'],
  shell: ['................', '................', '................', '................', '.....oooooo.....', '...oobbbbaaoo...', '..obbacbaacaao..', '.obbacbbaacaaco.', '.obacbbaaacaaco.', '.oacbbaaaacaaco.', '.oaccccccccccco.', '..oooooooooooo..', '................', '................', '................', '................'],
  spool: ['................', '................', '................', '....oooooooo....', '...ohhhhhhhho...', '....obbbbbbo....', '....oabababo....', '....obababao....', '....oabababo....', '....obababao....', '....oabababo....', '....obbbbbbo....', '...ohhhhhhhho...', '....oooooooo....', '................', '................'],
  scale: ['................', '................', '......oooo......', '....oobbbboo....', '...obbbaaaaao...', '..obbaaaaaaaco..', '..obaaaaaaaaco..', '..obaaacaaaaco..', '..oaaaaaaaaaco..', '...oaaaaaaaco...', '...oacaaaacco...', '....oaaaacco....', '.....oaacco.....', '......oooo......', '................', '................'],
  drop: ['................', '.......oo.......', '......obao......', '......obao......', '.....obaaao.....', '.....obaaao.....', '....obwaaaao....', '...obwaaaaaao...', '...obwaaaaaco...', '...obaaaaaaco...', '...oaaaaaacco...', '....oaaaacco....', '.....oooooo.....', '................', '................', '................'],
  dust: ['................', '................', '................', '................', '................', '......w.........', '...........w....', '.......oo.......', '.....oobboo.....', '....obbaaaao.w..', '..oobaaaaaacoo..', '.obbaaawaaaacco.', '.oaaaaaaaaaccco.', '..oooooooooooo..', '................', '................'],
  trophy: ['................', '...oooooooooo...', '.ooogggggggGooo.', '.o.ogwgggggGo.o.', '.o.ogwgggggGo.o.', '.oooggggggGGooo.', '...oggggggGGo...', '....oggggGGo....', '.....oggGGo.....', '......ogGo......', '......ogGo......', '.....oggGGo.....', '....oggggGGo....', '....oooooooo....', '................', '................'],
  whistle: ['................', '................', '................', '..oo............', '.o..o...........', '..ooooooo.......', '..obbbbbaoooooo.', '.obbwaaaaaaaaao.', '.obaakkaaaaccco.', '.oaaakkaaooooo..', '.oaaaaaaco......', '..oaaaacco......', '...oooooo.......', '................', '................', '................'],
  horn: ['................', '................', '...........oooo.', '.........oobbgo.', '........obaaago.', '.......obaaaago.', '......obaaaacgo.', '.....obaaaaccoo.', '....obaaaacco...', '...obaaaacco....', '..obaaaccoo.....', '.ogaaccoo.......', '.oggooo.........', '..oo............', '................', '................'],
  shovel: ['................', '.............oo.', '............ohho', '...........ohho.', '..........ohho..', '.........ohho...', '........ohho....', '...oo..ohho.....', '..oaaoohho......', '.obaaaaho.......', '.obaaaao........', '.oaaaaaao.......', '..oaaacao.......', '...occco........', '....ooo.........', '................'],
  potBubble: ['..........w.....', '.....w...w.w....', '....w.w...w.....', '.....w..........', '......oooo......', '......ohho......', '......oyyo......', '.....oyyyyo.....', '....oyaaaayo....', '...oabwaaaaao...', '...oabaaawaao...', '...oawaaaaaco...', '...oaaaawaaco...', '....oaaaacco....', '.....oooooo.....', '................'],
  potWing: ['................', '......oooo......', '......ohho......', '......oyyo......', '.ww..oyyyyo..ww.', 'wwww.oyaayo.wwww', '.wwwoyaaaayowww.', '..wwoabaaaaoww..', '...oabaaaaaao...', '...oabaaaaaco...', '...oaaaaaaaco...', '...oaaaaaacco...', '....oaaaacco....', '.....oooooo.....', '................', '................'],
  potFlame: ['.......x........', '......xyx.......', '......xyx.......', '......oooo......', '......ohho......', '......oyyo......', '....ooyyyyoo....', '...oyaaaaaayo...', '..oabaaxaaaaao..', '..oabaxyxaaaco..', '..oaaxyyyxaaco..', '..oaaxyyyxaaco..', '..oaaaxxxaacco..', '...oaaaaaacco...', '....oooooooo....', '................'],
  core: ['................', '.....oooooo.....', '...ooaaxaaaoo...', '..oaaxxyxaaaco..', '..oaxyyyxaaaco..', '.oaaaxyxaaxacco.', '.oaaaaxaaxyxaco.', '.oaxaaaaaaxaaco.', '.oxyxaaaxaaaaco.', '.oaxaaaxyxaacco.', '..oaaaaaxaaccco.', '..oaccaaaacccoo.', '...ooccccccoo...', '.....oooooo.....', '................', '................'],
  unknown: ['................', '................', '..oooooooooooo..', '..oaaaaaaaaaao..', '..oaaaawwaaaao..', '..oaaawaawaaao..', '..oaaaaaawaaao..', '..oaaaaawaaaao..', '..oaaaawaaaaao..', '..oaaaaaaaaaao..', '..oaaaawaaaaao..', '..oaaaaaaaaaao..', '..oooooooooooo..', '................', '................', '................'],
};
// extra 16 x 16 sprites from other modules (drawn the same way; add them before their icons are first drawn)
function addSprites(o) { for (const k in o) if (!SPR[k]) SPR[k] = o[k]; }
const PAL = { o: '#10131f', w: '#ffffff', h: '#9a6a36', H: '#6a4420', g: '#f2c230', G: '#b8860b', s: '#959bab', S: '#666c7e', k: '#2a2d3a', r: '#e24a4a', e: '#58b848', E: '#357a2c' };
// item id -> [sprite, main colour, second colour, palette overrides]
const ICON = {
  acc_vigor: ['ring', '#f2c230', '#e24a4a'], acc_fang: ['charm', '#f4ead0', '#d8c8a0'], acc_boots: ['boot', '#b07a3a'], acc_lens: ['lens', '#f2c230', '#9fd8ff'], acc_coin: ['coin'], acc_locket: ['heart', '#e86a8a'],
  acc_earth: ['sigil', '#8d93a3', '#8fd14f'], acc_fire: ['ring', '#c8d0dc', '#ff7a3c'], acc_water: ['pearl', '#7ad0ff'], acc_wind: ['feather', '#e8f6ff'], acc_tooth: ['charm', '#f6eaea', '#e24a4a'], acc_glass: ['hourglass', '#7ad0ff', '#bfe8ff'],
  acc_emblem: ['sigil', '#f2c230', '#4cc0ff'], acc_fury: ['ring', '#c0442e', '#ffb347'], acc_four: ['sigil', '#fff6c0', '#ffffff'],
  potion_s: ['potS', '#e2504a', '#bfe8ff'], potion_m: ['potM', '#ec4a9a', '#bfe8ff'], potion_l: ['potL', '#ffb020', '#bfe8ff'], elixir_atk: ['elixir', '#ff8a2c', '#bfe8ff'], elixir_guard: ['elixir', '#6a9ad8', '#bfe8ff'],
  scroll_home: ['scroll', '#d8c690', '#4cc0ff'], carrot: ['carrot', '#f08a2c'], pumpkin: ['pie', '#e89a3c'], starfruit: ['star', '#ffe14a'], cactus_fruit: ['fruit', '#e8508a'],
  seed_wheat: ['seed', '#e8c85a', '#c8402c'], seed_carrot: ['seed', '#f08a2c', '#58b848'], seed_pumpkin: ['seed', '#e8642c', '#58b848'], seed_starfruit: ['seed', '#ffe14a', '#c77dff'],
  wheat: ['wheat', '#e8c85a', '#c8402c'], herb: ['herb', '#58b848'], wood: ['log', '#9a6a36', '#c89858'], crystal_shard: ['crystal', '#7ae0ff'],
  ore_copper: ['ore', '#e8884a'], ore_iron: ['ore', '#c8b8a8'], ore_silver: ['ore', '#f4f8ff'], ore_gold: ['ore', '#f2c230'], ore_void: ['ore', '#a860ff', null, { s: '#5a5470', S: '#3a3450' }],
  m_gel: ['gel', '#6cd96c'], m_hide: ['hide', '#a8713c'], m_fang: ['tooth', '#f4ead0'], m_bark: ['log', '#5a4226', '#7aa84a'], m_silk: ['spool', '#f0f4f8'], m_shell: ['shell', '#d9773c'], m_wrap: ['spool', '#d8cfa8', null, { h: '#b8a878' }],
  m_scale: ['scale', '#4ab89a'], m_brine: ['drop', '#4cc0ff'], m_stone: ['ore', '#ffd75e', null, { s: '#7a7c88', S: '#55586a' }], m_feather: ['feather', '#c8d8ff'], m_frostfur: ['hide', '#e6f2fa'], m_shard: ['crystal', '#e07cc4'],
  m_ember: ['heart', '#ff7a2c'], m_void: ['dust', '#8a4ae0'], m_trophy: ['trophy'],
  mount_strider: ['whistle', '#e8c85a'], mount_wolf: ['horn', '#e6eef6'], mount_drake: ['whistle', '#e2504a'],
  potion_breath: ['potBubble', '#3cb8ff', '#bfe8ff'], potion_fly: ['potWing', '#e8f6ff', '#bfe8ff', { a: '#a8d8ff', b: '#e8f6ff', c: '#6a9ad8' }], potion_heat: ['potFlame', '#c0442e', '#ffb020'],
  mat_pearl: ['pearl', '#7a6ae0'], mat_skystone: ['crystal', '#cfe8ff', null, { c: '#7fa8d8' }], mat_magmacore: ['core', '#5a3a3a', '#ff7a2c'],
  wings_1: ['wings', '#b8f0ff', '#c89cff'], wings_luna: ['wings', '#fff0c4', '#86ccff'], wings_2: ['wings', '#9affdc', '#5f9cff'], wings_3: ['wings', '#c48cff', '#48f0d4'], wings_4: ['wings', '#ffe08a', '#ff86cc'],
  helm_lantern: ['helm', '#a8703c', '#ffe680'], helm_storm: ['helm', '#b8c4d4', '#3a7ad8'], helm_delver: ['helm', '#5a606c', '#c8902a'], helm_frost: ['helm', '#d8ecff', '#7ad4ff'], helm_magma: ['helm', '#4a3438', '#ff7a2c'],
  mask_leaf: ['mask', '#4a9a3c', '#8ad85a'], mask_dive: ['mask', '#f0b020', '#7ae8ff'], mask_seer: ['mask', '#e8c04a', '#b4f0ff'], mask_star: ['mask', '#4a46a8', '#a8f0ff'],
  boots_spring: ['boot', '#4aa84a'], boots_dune: ['boot', '#c8a46a'], boots_tide: ['boot', '#2a8aa8'], boots_frost: ['boot', '#9cc8ee'], boots_ember: ['boot', '#5a3430'],
  acc_pearl: ['charm', '#dff4ff', '#7a6ae0'], acc_feather: ['feather', '#ffd75e'], acc_ember: ['heart', '#ff5a2c'],
  coin: ['coin'], dig: ['shovel', '#c8d0dc'], sp: ['star', '#ffd75e'], xp: ['star', '#8af07a'],
};
const HERO_SPR = { leo: 'pick', kael: 'blade', rokh: 'bow', ignis: 'bomb', luna: 'staff', nerissa: 'trident', zia: 'orb', yuki: 'daggers' };
const TYPE_SPR = { weapon: 'blade', armor: 'mail', accessory: 'ring', consumable: 'potM', seed: 'seed', material: 'ore', mount: 'whistle' };
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
function shade(c, f) { // f > 0 towards white, f < 0 towards black
  const n = parseInt(c.slice(1), 16), t = f > 0 ? 255 : 0, a = Math.abs(f), ch = (v) => Math.round(v + (t - v) * a);
  return hex((ch(n >> 16 & 255) << 16) | (ch(n >> 8 & 255) << 8) | ch(n & 255));
}
function iconSpec(id) {
  if (ICON[id]) { const [spr, a, x, pal] = ICON[id]; return { spr, a, x, pal }; }
  const it = D.ITEMS && D.ITEMS[id]; if (!it) return { spr: 'unknown', a: '#8a93b8' };
  if (it.icon) { const [spr, a, x, pal] = it.icon; return { spr, a, x, pal, glow: it.grade >= 3 ? ((D.RARITY || [])[it.rarity] || {}).css || null : null }; }
  const tcol = (D.TIER_COLORS || [])[it.tier || 0], tc = hex(tcol == null ? 0xc8d0dc : tcol);
  if (it.type === 'weapon') { const ze = (D.ZONE_ELEM || [])[it.tier]; return { spr: HERO_SPR[it.hero] || 'blade', a: tc, glow: it.guardian ? ((D.ELEMENTS[ze] || {}).css || '#d9a0ff') : null }; }
  if (it.type === 'armor') return { spr: it.style === 'g' ? 'garb' : 'mail', a: tc, x: it.style === 'g' ? shade(tc, -0.45) : '#f2c230' };
  return { spr: TYPE_SPR[it.type] || 'unknown', a: ((D.RARITY || [])[it.rarity] || {}).css || '#c8d0dc' };
}
const iconCache = new Map();
function iconMaster(id) {
  let c = iconCache.get(id); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'), sp = iconSpec(id), rows = SPR[sp.spr] || SPR.unknown, a = sp.a || '#c8d0dc', x = sp.x || '#e24a4a';
  const pal = { ...PAL, a, b: shade(a, 0.42), c: shade(a, -0.35), x, y: shade(x, 0.45), z: shade(x, -0.35), ...(sp.pal || {}) };
  for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) { const ch = (rows[r] || '')[q]; if (!ch || ch === '.') continue; g.fillStyle = pal[ch] || '#ff00ff'; g.fillRect(q, r, 1, 1); }
  if (id === 'acc_four') { const cs = ['#8fd14f', '#ff7a3c', '#4cc0ff', '#cfe8ff']; [[6, 5], [8, 5], [6, 7], [8, 7]].forEach(([px, py], i) => { g.fillStyle = cs[i]; g.fillRect(px, py, 2, 2); }); }
  if (sp.glow) { // guardian weapons: a one-pixel glowing outline in the guardian's element colour
    const im = g.getImageData(0, 0, 16, 16), d = im.data, solid = (px, py) => px >= 0 && py >= 0 && px < 16 && py < 16 && d[(py * 16 + px) * 4 + 3] > 200, edge = [];
    for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) if (!solid(px, py) && (solid(px - 1, py) || solid(px + 1, py) || solid(px, py - 1) || solid(px, py + 1))) edge.push([px, py]);
    g.fillStyle = sp.glow; g.globalAlpha = 0.9; for (const [px, py] of edge) g.fillRect(px, py, 1, 1); g.globalAlpha = 1;
  }
  const it = D.ITEMS && D.ITEMS[id];
  if (it && it.grade != null) { // potion grade: 1 to 5 little gold pips down the right edge
    for (let i = 0; i <= it.grade; i++) { g.fillStyle = '#10131f'; g.fillRect(14, 13 - i * 3, 2, 3); g.fillStyle = '#ffd75e'; g.fillRect(14, 14 - i * 3, 2, 2); }
  }
  iconCache.set(id, c); return c;
}
// a fresh <canvas> showing the icon (the 16 x 16 master is cached; CSS scales it up with crisp pixels)
function icon(id, px) {
  const c = document.createElement('canvas'); c.width = c.height = 16; c.className = 'ico'; c.style.imageRendering = 'pixelated';
  c.getContext('2d').drawImage(iconMaster(id), 0, 0);
  if (px) { c.style.width = px + 'px'; c.style.height = px + 'px'; }
  return c;
}

// ------------------------------------------------------------------ vector icons (js/icons.js) as elements
function svgEl(str, cls) { const s = el('span', 'svi' + (cls ? ' ' + cls : '')); s.innerHTML = str; return s; }

// ------------------------------------------------------------------ small shared widgets
const elemBadge = (e, short) => { const i = D.elemInfo ? D.elemInfo(e) : { name: e, icon: '' }, b = el('span', 'eb', short ? i.icon : `${i.icon} ${i.name}`); b.dataset.elem = D.ELEMENTS[e] ? e : 'none'; return b; };
function pips(n, max, color, pop) {
  const p = el('div', 'pips' + (max > 6 ? ' many' : '')); if (color) p.style.setProperty('--pc', color);
  for (let i = 0; i < max; i++) { const d = el('i', i < n ? 'on' : ''); if (pop && i === n - 1) d.classList.add('pop'); p.append(d); }
  return p;
}
function pbar(a, b, text) { const p = el('div', 'pbar' + (a >= b ? ' full' : '')), f = el('i'); f.style.width = Math.max(0, Math.min(100, b ? a / b * 100 : 0)) + '%'; return add(p, f, el('span', null, text == null ? `${a} / ${b}` : text)); }
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, text) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
const WHEEL = ['water', 'fire', 'wind', 'earth']; // clockwise from the top: each one beats the next
// element wheel diagram. o = { known: [elems] (omit = all lit), active: elem, onPick(elem) }
function wheel(o = {}) {
  const s = svg('svg', { viewBox: '0 0 200 200', class: 'wheel', role: 'img', 'aria-label': 'Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water' });
  const mk = svg('marker', { id: 'whArrow', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 4.5, markerHeight: 4.5, orient: 'auto' });
  mk.append(svg('path', { d: 'M0 0L10 5L0 10z', fill: '#f6f2e4' })); s.append(add(svg('defs', {}), mk));
  s.append(svg('circle', { cx: 100, cy: 100, r: 62, fill: 'none', stroke: 'rgba(255,255,255,.1)', 'stroke-width': 12 }));
  const R = 62, pt = (deg) => [100 + R * Math.cos(deg * Math.PI / 180), 100 + R * Math.sin(deg * Math.PI / 180)];
  for (let i = 0; i < 4; i++) { const [x0, y0] = pt(-90 + i * 90 + 30), [x1, y1] = pt(i * 90 - 36); s.append(svg('path', { d: `M${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`, fill: 'none', stroke: '#f6f2e4', 'stroke-width': 4, 'stroke-linecap': 'round', 'marker-end': 'url(#whArrow)' })); }
  s.append(svg('text', { x: 100, y: 96, 'text-anchor': 'middle', 'font-size': 15, fill: '#b3bbd8' }, 'beats'), svg('text', { x: 100, y: 118, 'text-anchor': 'middle', 'font-size': 22, fill: '#b3bbd8' }, '↻'));
  WHEEL.forEach((e, i) => {
    const [x, y] = pt(-90 + i * 90), info = D.ELEMENTS[e], known = !o.known || o.known.includes(e);
    const g = svg('g', { class: 'node' + (known ? '' : ' off') + (o.active === e ? ' act' : '') });
    g.append(svg('circle', { cx: x, cy: y, r: 29, fill: info.css, stroke: '#080a14', 'stroke-width': 3 }), svg('text', { x, y: y - 3, 'text-anchor': 'middle', 'font-size': 17, fill: '#10131f' }, info.icon), svg('text', { x, y: y + 14, 'text-anchor': 'middle', 'font-size': 15, fill: '#10131f' }, info.name));
    if (known && o.onPick) g.addEventListener('click', () => o.onPick(e));
    s.append(g);
  });
  return s;
}

// ================================================================== initUI
export function initUI(G) {
  const root = $('panel'), BAD = '#ff9080';
  const MAIN_TABS = [['bag', 'Bag'], ['skills', 'Skills'], ['quests', 'Quests'], ['book', 'Monsters'], ['pet', 'Companion'], ['guide', 'Guide']];
  const SLOTS = ['weapon', 'armor', 'accessory', ...D.GEAR_SLOTS];
  // the old "accessory" slot is called Charm on screen; the four visible-gear slots show on the hero (see models.js wearGear)
  const SLOT_NAME = { weapon: 'weapon', armor: 'armour', accessory: 'charm', wings: 'wings', helmet: 'helmet', mask: 'mask', boots: 'boots' };
  const SLOT_GHOST = { armor: 'a_0_m', accessory: 'acc_vigor', wings: 'wings_1', helmet: 'helm_lantern', mask: 'mask_dive', boots: 'boots_spring' };
  const TYPE_NAME = { weapon: 'Weapon', armor: 'Armour', accessory: 'Charm', wings: 'Wings', helmet: 'Helmet', mask: 'Mask', boots: 'Boots', consumable: 'Consumable', seed: 'Seeds', material: 'Material', mount: 'Mount', petgear: 'Companion gear' };
  const MOUNT_NAME = { strider: 'Strider', wolf: 'Frostwolf', drake: 'Drake' };
  let cur = null, opts = {}, sel = null, fresh = false;
  const st = { bagCat: 'all', swap: null, bz: null, bm: null, rename: false, guide: 0, shop: 'buy', petTab: 'about', skill: null, claim: null, pclaim: null, q: 'story', ch: null, pop: null, coins: null, sp: null };
  let bagSeen = null, newIds = new Set(), farmTimer = 0;
  if (G.isTouch) document.body.classList.add('touch');

  const rar = (it) => (D.RARITY || [])[it.rarity || 0] || { name: '', css: '#d8d8d8' };
  const heroOf = () => D.HEROES[G.P.hero] || {};
  const say = (msg, okay) => { if (msg) G.toast(msg, okay ? undefined : BAD); };
  // after an rpg.* call: message, sound, let main recalculate / save, redraw. snd: a sound name, or [cue, options]
  function finish(r, what, snd) {
    r = r || { ok: false };
    say(r.msg, r.ok); const s = r.ok ? (snd || 'ui') : 'error'; if (Array.isArray(s)) G.sfx(s[0], s[1]); else G.sfx(s);
    G.changed(what);
    if (cur) render();
    badges();
    return !!r.ok;
  }
  // the equip sound for the slots that changed: a blade for the weapon, armour, a charm; the weapon wins
  function equipSnd(slots) {
    const s = (slots || []).map(String), k = s.includes('weapon') ? 'weapon' : s.includes('accessory') ? (s.length > 1 ? 'armor' : 'charm') : 'armor';
    return ['equip_item', { slot: k }];
  }
  // a button that asks "are you sure?" by needing a second tap
  function confirmBtn(label, cls, sure, fn) {
    const b = btn(label, cls); let armed = false, t = 0;
    b.addEventListener('click', () => {
      if (armed) { clearTimeout(t); fn(); return; }
      armed = true; b.textContent = sure; b.classList.add('armed'); G.sfx('ui');
      t = setTimeout(() => { armed = false; b.textContent = label; b.classList.remove('armed'); }, 3200);
    });
    return b;
  }

  // ---------------------------------------------------------------- item cells and the detail card
  function cell(entry, o = {}) {
    const c = el('div', 'cell'), it = entry && D.ITEMS[entry.id];
    if (it) {
      c.classList.add('has'); c.style.setProperty('--rc', rar(it).css); c.append(icon(entry.id)); c.title = rpg.entryName(entry);
      c.dataset.id = entry.id; c.dataset.kind = kindOf(it, entry.id); if (entry.enh) c.dataset.enh = entry.enh;
      if (entry.n > 1) c.append(el('span', 'n', entry.n)); if (entry.enh) c.append(el('span', 'enh', '+' + entry.enh));
    }
    if (o.sel) c.classList.add('sel'); if (o.isNew) c.classList.add('new'); if (o.dim) c.classList.add('dim');
    if (o.on) c.addEventListener('click', o.on);
    return c;
  }
  // what kind of thing a cell holds (Quill points at "the armour", "a potion", "a monster drop")
  const kindOf = (it, id) => (/^ore_/.test(id || '') ? 'ore' : it.potion ? 'potion' : it.type === 'accessory' ? 'charm' : it.type === 'armor' || it.type === 'weapon' || it.type === 'material' ? it.type : it.type || 'item');
  const isSel = (src, key) => !!sel && sel.src === src && sel.key === key;
  function pick(src, key) { sel = isSel(src, key) ? null : { src, key }; G.sfx('ui'); render(); cev('uiSelect', { src, key }); }
  const cev = (name, data) => { if (G.cev) G.cev(name, data || {}); };
  // the kind of the item picked in the bag or a shop (not gear already worn)
  function selKind() { if (!sel || (sel.src !== 'bag' && sel.src !== 'stock')) return ''; const e = selEntry(), it = e && D.ITEMS[e.id]; return it ? kindOf(it, e.id) : ''; }
  function selEntry() {
    const P = G.P; if (!sel) return null; let e = null;
    if (sel.src === 'bag') e = P.bag[sel.key]; else if (sel.src === 'stash') e = P.stash[sel.key];
    else if (sel.src === 'equip') { e = P.equip[sel.key]; if (e) e = { id: e.id, n: 1, enh: e.enh || 0 }; }
    else if (sel.src === 'stock') e = { id: sel.key, n: 1 };
    if (!e || !D.ITEMS[e.id]) { sel = null; return null; }
    return e;
  }
  function typeLine(it) {
    let t = `${rar(it).name} ${(TYPE_NAME[it.type] || 'Item').toLowerCase()}`;
    if (it.potion) t = `${rar(it).name} potion`;
    if ((it.type === 'weapon' || it.type === 'armor') && D.TIERS[it.tier]) t += ` · ${D.TIERS[it.tier]} tier`;
    if (it.type === 'weapon' && it.hero && D.HEROES[it.hero]) t += ` · ${D.HEROES[it.hero].name}`;
    if (it.type === 'wings') t += ` · tier ${it.wt || 1} of 4`;
    if (it.type === 'petgear') t = `${rar(it).name} Companion ${(D.PET_SLOT_NAME[it.slot] || 'gear').toLowerCase()}`;
    return t;
  }
  function petStatLines(s) { const out = []; for (const k in D.PET_STAT_LABEL) if (s[k]) out.push(`+${s[k]}${D.PET_STAT_UNIT[k] || ''} ${D.PET_STAT_LABEL[k]}`); return out; }
  // green / red differences between a candidate's stats (a) and what is equipped (b)
  function deltas(a, b) {
    const out = [], sign = (d) => (d > 0 ? '+' : '');
    for (const k in D.STAT_LABEL) { const d = r1((a[k] || 0) - (b[k] || 0)); if (d) out.push([`${sign(d)}${d}${D.STAT_UNIT[k] || ''} ${D.STAT_LABEL[k]}`, d > 0]); }
    for (const [key, word] of [['elemDmg', 'damage'], ['res', 'resistance']]) {
      const ds = D.ELEM_ORDER.map((e) => Math.round((((a[key] || {})[e] || 0) - ((b[key] || {})[e] || 0)) * 100));
      if (ds[0] && ds.every((d) => d === ds[0])) out.push([`${sign(ds[0])}${ds[0]}% ${word}, all elements`, ds[0] > 0]);
      else ds.forEach((d, i) => { if (d) out.push([`${sign(d)}${d}% ${D.ELEMENTS[D.ELEM_ORDER[i]].name} ${word}`, d > 0]); });
    }
    return out;
  }
  // o: { compare, price: 'buy' | 'sell' | 'none' }
  function detailCard(entry, o = {}) {
    const P = G.P, it = D.ITEMS[entry.id], card = el('div', 'card'); card.style.setProperty('--rc', rar(it).css);
    add(card, add(el('div', 'ttl'), icon(entry.id), add(el('div'), el('div', 'nm', rpg.entryName(entry) + (entry.n > 1 ? ` ×${entry.n}` : '')), el('div', 'sub', typeLine(it)))));
    for (const line of rpg.statLines(rpg.entryStats(entry))) card.append(el('div', 'stl', line));
    if (it.type === 'petgear') { // Companion gear: its own stats, the Bond share for the hero, and what it replaces
      for (const line of petStatLines(PS.petEntryStats(entry))) card.append(el('div', 'stl', line));
      const pp = P.pet, worn = pp && pp.gear && pp.gear[it.slot];
      card.append(el('div', 'note' + (!pp || pp.lvl < (it.plvl || 1) ? ' bad' : ''), pp ? `For Companions of level ${it.plvl || 1}+${pp.lvl < (it.plvl || 1) ? ` (${pp.name} is level ${pp.lvl})` : ''}` : 'For Companions. Adopt one at the Companion Grove.'));
      if (it.slot !== 'charm') card.append(el('div', 'note good', 'Bond: your hero gets 25% of its attack, crit, health and armour too.'));
      if (o.compare && pp && worn && worn !== entry) { card.append(el('div', 'sec', `${pp.name} wears ${rpg.entryName(worn)}`)); for (const line of petStatLines(PS.petEntryStats(worn))) card.append(el('div', 'note', line)); }
    }
    const perks = rpg.weaponPerkLines(entry); // weapon perks of the basic attack, unlocked by enhancing at the smith
    if (perks.length && it.hero === P.hero) card.append(el('div', 'note', rpg.chargeLine(it.hero)));
    if (perks.length) { card.append(el('div', 'sec', 'Weapon perks (enhance at the smith)')); for (const p of perks) card.append(el('div', 'note' + (p.on ? ' good' : ''), (p.on ? '✓ ' : '○ ') + p.text)); }
    if (it.type === 'mount' && it.mspeed) card.append(el('div', 'stl', `Rides ${pct(it.mspeed - 1)} faster than walking`));
    const fns = rpg.gearFnLines(it); // what visible gear does (helmet, mask, boots, wings)
    if (fns.length) { card.append(el('div', 'sec', 'Powers while you wear it')); for (const [n, t] of fns) card.append(el('div', 'note good', `✦ ${n}: ${t}`)); }
    const slot = rpg.slotOf(it);
    if (it.hero && it.hero !== P.hero) card.append(el('div', 'note bad', `Only ${D.HEROES[it.hero] ? D.HEROES[it.hero].name : 'another hero'} can use this.`));
    else if (slot && o.compare) {
      const eq = P.equip[slot];
      if (!eq) card.append(el('div', 'note good', `You have no ${SLOT_NAME[slot]} equipped yet.`));
      else {
        const ds = deltas(rpg.entryStats(entry), rpg.entryStats(eq));
        card.append(el('div', 'sec', 'If you swap from ' + rpg.entryName(eq)));
        if (!ds.length) card.append(el('div', 'note', 'Exactly the same.'));
        for (const [t, up] of ds) card.append(el('div', 'stl ' + (up ? 'up' : 'dn'), (up ? '▲ ' : '▼ ') + t));
      }
    }
    if (it.desc) card.append(el('div', 'desc', it.desc));
    const ut = rpg.useText ? rpg.useText(it, G.P) : ''; if (ut && it.type !== 'mount') card.append(el('div', 'note', ut));
    if (o.price === 'buy') card.append(add(el('div', 'note'), 'Price: ', el('span', 'price', it.price)));
    else if (it.nosell && o.price !== 'none') card.append(el('div', 'note', it.fair ? 'A Castle Fair prize: it cannot be sold.' : 'Your own wings: they cannot be sold.'));
    else if (o.price !== 'none') card.append(add(el('div', 'note'), 'Merchants pay ', el('span', 'price', rpg.sellPrice(entry)), entry.n > 1 ? ' each' : ''));
    return card;
  }
  function sideCol(head, entry, cardOpts, buttons, headBtn) {
    const c = el('div', 'col'), sc = el('div', 'scroll'); sc.dataset.sc = 'det';
    add(c, add(el('div', 'col-h'), el('span', null, head), headBtn), add(sc, detailCard(entry, cardOpts)));
    if (buttons && buttons.length) c.append(add(el('div', 'acts'), ...buttons));
    return c;
  }
  const bagCount = (P) => P.bag.filter(Boolean).length;

  // ---------------------------------------------------------------- BAG: the hero on a pedestal, wearing the gear (live 3D preview)
  // One small WebGL renderer, made the first time the Bag opens and reused; it only draws while the Bag is on screen.
  const PV = { r: null, scene: null, cam: null, spin: null, hero: null, pet: null, key: '', petKey: '', ring: null, yaw: 0.45, vel: 0, drag: null, lastDrag: -9, raf: 0, last: 0, swing: 0, w: 0, h: 0, failed: false };
  function pvInit() {
    if (PV.r || PV.failed) return !!PV.r;
    try {
      const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, G.isTouch ? 1.25 : 1.5)); r.shadowMap.enabled = false;
      const c = r.domElement; c.className = 'gear-cv'; c.setAttribute('aria-label', 'Your hero. Drag to turn.');
      const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 40);
      sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3050, 1.5));
      const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(2.5, 4, 5); sc.add(key);
      const rim = new THREE.DirectionalLight(0xa8c8ff, 1.1); rim.position.set(-3, 2.5, -4); sc.add(rim);
      // pedestal: a stone disc with a glowing element ring
      const ped = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.22, 8), new THREE.MeshLambertMaterial({ color: 0x4a5274 })); disc.position.y = -0.11;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.03, 8), new THREE.MeshLambertMaterial({ color: 0x6a7398 })); top.position.y = 0.012;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0.85 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02;
      ped.add(disc, top, ring); sc.add(ped);
      const spin = new THREE.Group(); sc.add(spin);
      // backdrop: an opaque painted gradient (glow effects on the weapons need a solid background behind them)
      const bc = document.createElement('canvas'); bc.width = 64; bc.height = 128; const bg = new THREE.CanvasTexture(bc); bg.colorSpace = THREE.SRGBColorSpace; sc.background = bg;
      Object.assign(PV, { r, scene: sc, cam, spin, ring, bc, bg, bgKey: '' });
      c.addEventListener('pointerdown', (e) => { PV.drag = { id: e.pointerId, x: e.clientX }; PV.vel = 0; try { c.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
      c.addEventListener('pointermove', (e) => { if (!PV.drag || PV.drag.id !== e.pointerId) return; const dx = e.clientX - PV.drag.x; PV.drag.x = e.clientX; PV.yaw += dx * 0.012; PV.vel = dx * 0.012 * 60; PV.lastDrag = performance.now(); });
      const up = (e) => { if (PV.drag && PV.drag.id === e.pointerId) { PV.drag = null; PV.lastDrag = performance.now(); } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      return true;
    } catch (e) { PV.failed = true; console.warn('Hero preview unavailable', e); return false; }
  }
  function pvLook(look, heroKey) {
    const P = G.P, hk = heroKey || P.hero, key = hk + '|' + JSON.stringify(look || {});
    if (key !== PV.key) {
      const old = PV.key; PV.key = key;
      if (PV.hero) PV.spin.remove(PV.hero);
      try { PV.hero = heroModel(hk, look); PV.spin.add(PV.hero); } catch (e) { PV.hero = null; console.error(e); }
      if (old) PV.swing = 1; // a little flourish when the gear changes
      const ec = (D.ELEMENTS[look && look.elem] || {}).css || '#ffd75e'; if (PV.ring) PV.ring.material.color.set(ec);
      if (PV.bgKey !== ec) { // navy wall with a soft glow in the element colour behind the hero
        PV.bgKey = ec; const g = PV.bc.getContext('2d'), W = 64, H = 128;
        const lin = g.createLinearGradient(0, 0, 0, H); lin.addColorStop(0, '#161b3a'); lin.addColorStop(0.7, '#1d2450'); lin.addColorStop(1, '#2c3670'); g.fillStyle = lin; g.fillRect(0, 0, W, H);
        const rad = g.createRadialGradient(W / 2, H * 0.48, 2, W / 2, H * 0.48, W * 0.62); rad.addColorStop(0, ec + '66'); rad.addColorStop(1, ec + '00'); g.fillStyle = rad; g.fillRect(0, 0, W, H);
        PV.bg.needsUpdate = true;
      }
    }
    let pk = ''; const pet = cur === 'style' ? null : petOut(); if (pet) pk = pet.kind + ':' + pet.stage;
    if (pk !== PV.petKey) {
      PV.petKey = pk; if (PV.pet) PV.spin.remove(PV.pet); PV.pet = null;
      if (pet) { try { PV.pet = petModel(pet.kind, pet.stage); PV.pet.position.set(0.72, 0, 0.42); PV.pet.rotation.y = -0.4; PV.pet.scale.setScalar(0.62); PV.spin.add(PV.pet); } catch (e) { PV.pet = null; } }
    }
  }
  const petOut = () => { let p = null; try { p = G.pet ? G.pet() : null; } catch (e) { p = null; } return p && p.out ? p : null; };
  function pvFrame(now) {
    PV.raf = 0;
    const cv = PV.r && PV.r.domElement;
    if ((cur !== 'bag' && cur !== 'style') || !cv || !cv.isConnected || document.hidden) return; // stops when the page closes
    PV.raf = requestAnimationFrame(pvFrame);
    const dt = Math.min(0.05, (now - (PV.last || now)) / 1000); PV.last = now;
    const host = cv.parentElement, w = host.clientWidth, h = host.clientHeight;
    if (w < 8 || h < 8) return;
    const hgt = (q) => { const n = host.querySelector(q); return n ? n.offsetHeight : 0; }, wid = (q) => { const n = host.querySelector(q); return n ? n.offsetWidth : 0; };
    const topH = hgt('.gear-top') + 4, botH = hgt('.gear-bot'), sideW = Math.max(wid('.gear-l'), wid('.gear-r'));
    const fk = w + 'x' + h + ':' + topH + ':' + botH + ':' + sideW;
    if (fk !== PV.w) {
      PV.w = fk; PV.r.setSize(w, h, false); PV.cam.aspect = w / h;
      // fit the hero and pedestal (about 2.7 units tall, 1.9 wide; the pedestal may tuck behind the slots) into the free middle of the stage, between the slots and the stat strip
      const freeH = Math.max(60, h - topH - botH), freeW = Math.max(60, w - sideW * 2 * 0.7);
      const wpp = Math.max(2.75 / freeH, 1.85 / freeW), viewH = wpp * h, dist = viewH / 2 / Math.tan(PV.cam.fov * Math.PI / 360);
      const ty = 0.95 + ((topH + freeH / 2) - h / 2) * wpp;
      PV.cam.position.set(0, ty + 0.4, dist); PV.cam.lookAt(0, ty, 0); PV.cam.updateProjectionMatrix();
    }
    if (!PV.drag) {
      if (Math.abs(PV.vel) > 0.01) { PV.yaw += PV.vel * dt; PV.vel *= Math.pow(0.04, dt); }
      if (now - PV.lastDrag > 2500) PV.yaw += dt * 0.4; // slow showcase turn while idle
    }
    PV.spin.rotation.y = PV.yaw;
    if (PV.swing > 0) PV.swing = Math.max(0, PV.swing - dt * 1.8);
    if (PV.hero) animateHumanoid(PV.hero, now / 1000, false, PV.swing, false, {});
    if (PV.pet) PV.pet.position.y = Math.abs(Math.sin(now / 420)) * 0.05;
    PV.r.render(PV.scene, PV.cam);
  }
  function pvStart(host, look, heroKey) {
    if (!pvInit()) { host.classList.add('nogl'); return; }
    host.prepend(PV.r.domElement); pvLook(look, heroKey);
    if (!PV.raf) { PV.last = 0; PV.raf = requestAnimationFrame(pvFrame); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (cur === 'bag' || cur === 'style') && PV.r && !PV.raf) PV.raf = requestAnimationFrame(pvFrame); });

  // trying on: stats and look as if the entry were equipped (a shallow copy of the player; nothing is changed)
  function withItem(entry) {
    const P = G.P, it = entry && D.ITEMS[entry.id], slot = rpg.slotOf(it);
    if (!slot || !rpg.canEquip(P, entry.id)) return null;
    const Q = Object.assign({}, P, { equip: Object.assign({}, P.equip, { [slot]: { id: entry.id, enh: entry.enh || 0 } }) });
    try { return { slot, entry, stats: rpg.calcStats(Q) }; } catch (e) { return null; }
  }
  const GEAR_STATS = [['hp', 'maxHp', (v) => Math.round(v)], ['atk', 'atk', r1], ['def', 'def', r1], ['crit', 'crit', (v) => r1(v) + '%'], ['speed', 'speed', pct]];
  function gearStats(box, base, tryS) {
    box.textContent = ''; const L = D.STAT_LABEL;
    for (const [lk, k, f] of GEAR_STATS) {
      const a = base[k] || 0, b = tryS ? tryS[k] || 0 : a, d = b - a, s = el('div', 'gs');
      add(s, el('span', null, L[lk] || cap(lk)), el('b', null, f(b)));
      if (tryS && Math.abs(d) > 0.05) s.append(el('i', d > 0 ? 'up' : 'dn', (d > 0 ? '▲' : '▼') + (k === 'speed' ? pct(Math.abs(d)) : k === 'crit' ? r1(Math.abs(d)) + '%' : k === 'maxHp' ? Math.round(Math.abs(d)) : r1(Math.abs(d)))));
      box.append(s);
    }
  }
  // the gear stage: slots around the 3D hero, key stats along the bottom
  function gearStage(P, S) {
    const h = heroOf(), base = rpg.calcStats(P);
    const stage = el('div', 'gear'); stage.dataset.elem = P.elem;
    const tryOn = sel && sel.src === 'bag' ? withItem(P.bag[sel.key]) : null;
    const topRow = add(el('div', 'gear-top'), elemBadge(P.elem, true), el('b', null, P.name && P.name !== h.name ? P.name : h.name), el('span', 'lv', 'Lv ' + P.level),
      btn('Wardrobe', 'plain wd-open', () => { G.sfx('ui'); open('style', { back: 'bag' }); }));
    const tryTag = el('div', 'gear-try'), stats = el('div', 'gear-stats');
    const setTry = (t) => {
      if (pvInit()) pvLook(t ? t.stats.look : base.look);
      gearStats(stats, base, t ? t.stats : null);
      tryTag.textContent = t ? 'Trying on: ' + rpg.entryName(t.entry) : ''; tryTag.classList.toggle('on', !!t);
      stage.querySelectorAll('.gslot').forEach((g) => g.classList.toggle('swap', !!t && g.dataset.slot === t.slot));
    };
    const slotEl = (slot, label, inner, name, on, o = {}) => {
      const g = el('div', 'gslot' + (o.sel ? ' sel' : '') + (o.empty ? ' empty' : '')); g.dataset.slot = slot;
      g.append(inner); add(g, el('span', 'gl', name || label)); g.title = name ? `${label}: ${name}` : `${label}: empty`;
      g.addEventListener('click', on); return g;
    };
    const L = el('div', 'gear-l'), R = el('div', 'gear-r');
    // left: what is worn head to toe; right: weapon, wings, charm, then mount and companion
    const emptyMsg = (slot) => slot === 'wings' ? (P.level < D.WING_LVL ? `Wings awaken at level ${D.WING_LVL}.` : 'No wings on. Tap your wings in the bag, then Equip.')
      : slot === 'helmet' || slot === 'mask' || slot === 'boots' ? `No ${SLOT_NAME[slot]} yet. Camp merchants sell them: each one gives a power.` : `No ${SLOT_NAME[slot]} yet. Tap one in your bag, then Equip.`;
    for (const [col, list] of [[L, ['helmet', 'mask', 'armor', 'boots']], [R, ['weapon', 'wings', 'accessory']]]) for (const slot of list) {
      const e = P.equip[slot], label = cap(SLOT_NAME[slot]);
      const open = st.swap === slot, swapTo = () => { G.sfx('ui'); if (open) { st.swap = null; sel = null; } else { st.swap = slot; sel = e ? { src: 'equip', key: slot } : null; } render(); };
      if (e && D.ITEMS[e.id]) { const c = cell({ id: e.id, n: 1, enh: e.enh || 0 }, { sel: open }); col.append(slotEl(slot, label, c, rpg.entryName(e), swapTo, { sel: open })); }
      else { const c = el('div', 'cell ghost'); c.append(icon(slot === 'weapon' ? `w_${P.hero}_0` : SLOT_GHOST[slot])); col.append(slotEl(slot, label, c, '', swapTo, { empty: true, sel: open })); }
    }
    stage.emptyMsg = emptyMsg;
    const hint = el('div', 'gear-hint', G.isTouch ? 'Drag to turn' : 'Drag to turn · point at gear to try it on');
    const best = btn('★ Equip best', 'gold best-btn', () => { const was = { ...P.equip }, r = rpg.equipBest(P); sel = null; st.swap = null; finish(r, 'equip', r.done && r.done.length ? equipSnd(Object.keys(P.equip).filter((k) => P.equip[k] !== was[k])) : 'ui'); if (r.done && r.done.length) cev('equip', { best: 1 }); });
    best.title = 'Put on your strongest weapon, armour, charm and wings from the bag';
    { const up = rpg.betterGear(P); if (up.length) { best.classList.add('glow'); best.title = 'Stronger gear in your bag: ' + up.map((u) => u.name).join(', '); } }
    add(stage, topRow, L, R, tryTag, add(el('div', 'gear-bot'), best, stats, hint));
    setTry(tryOn);
    return { stage, setTry, tryOn };
  }

  // kinds of things in the bag (worn gear lives on the hero; spare gear is its own kind)
  const BAG_CATS = [['all', 'All'], ['potion', 'Potions'], ['use', 'Food & more'], ['mat', 'Materials'], ['gear', 'Spare gear'], ['ride', 'Mount & pet']];
  function bagCat(e) {
    const it = D.ITEMS[e.id]; if (!it) return 'use';
    if (rpg.slotOf(it)) return 'gear';
    if (it.type === 'material' || it.type === 'seed') return 'mat';
    if (it.type === 'consumable' && (it.potion || /^(potion|elixir|brew)/.test(e.id))) return 'potion';
    return 'use';
  }
  function pBag(body) {
    const P = G.P, S = G.stats();
    // hero column: the gear stage
    const c1 = el('div', 'col gear-col'), gs = gearStage(P, S);
    c1.append(gs.stage);
    // the bag, by kind of item; spare gear only shows when you open a slot on the hero to swap it (or under Spare gear)
    const c2 = el('div', 'col bagcol'), cells = el('div', 'cells scroll'); cells.dataset.sc = 'bag' + (st.swap || st.bagCat);
    const tryHover = (c, e) => { if (e && rpg.slotOf(D.ITEMS[e.id])) { // desktop: pointing at gear tries it on
      c.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') gs.setTry(withItem(e)); });
      c.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') gs.setTry(gs.tryOn); }); } };
    const head = add(el('div', 'col-h'), el('span', null, `Bag ${bagCount(P)} / ${P.bag.length}`));
    if (st.swap) {
      const slot = st.swap, base = rpg.powerOf(rpg.calcStats(P)), worn = P.equip[slot];
      head.firstChild.textContent = `Swap ${SLOT_NAME[slot]}`;
      head.append(btn('Back to bag', 'plain', () => { st.swap = null; sel = null; G.sfx('ui'); render(); }));
      const list = [];
      P.bag.forEach((e, i) => { if (e && rpg.slotOf(D.ITEMS[e.id]) === slot) list.push({ e, i, pw: rpg.powerWith(P, e) }); });
      list.sort((a, b) => (b.pw ?? -1e9) - (a.pw ?? -1e9));
      const wornBox = el('div', 'swap-worn');
      add(wornBox, el('span', 'sl', 'Wearing'), worn && D.ITEMS[worn.id] ? add(el('span', 'nm'), el('b', null, rpg.entryName(worn))) : el('span', 'nm mute', 'Nothing'));
      if (worn && slot !== 'weapon') wornBox.append(btn('Take off', 'alt', () => { const r = rpg.unequip(P, slot); if (r.ok) sel = null; finish(r, 'equip', ['equip_item', { slot: 'off' }]); }));
      for (const { e, i, pw } of list) {
        const c = cell(e, { sel: isSel('bag', i), isNew: newIds.has(e.id), dim: pw == null, on: () => pick('bag', i) });
        if (pw != null && Math.abs(pw - base) > 0.05 * Math.max(1, base) / 10) c.append(el('i', 'pw ' + (pw > base ? 'up' : 'dn'), pw > base ? '▲' : '▼'));
        tryHover(c, e); cells.append(c);
      }
      add(c2, head, wornBox, cells);
      if (!list.length) c2.append(el('div', 'note', slot === 'wings' || slot === 'helmet' || slot === 'mask' || slot === 'boots' ? gs.stage.emptyMsg(slot).replace(' Tap your wings in the bag, then Equip.', '') : `No other ${SLOT_NAME[slot]} in your bag. Shops and chests have more.`));
      else c2.append(el('div', 'note', '▲ stronger than what you wear · ▼ weaker. Tap one to compare, then Equip.'));
    } else {
      head.append(btn('Sort', 'plain', () => { rpg.sortBag(P); sel = null; G.sfx('ui'); G.changed('bag'); render(); }));
      const counts = {}; let spare = 0;
      P.bag.forEach((e) => { if (!e) return; const k = bagCat(e); counts[k] = (counts[k] || 0) + 1; if (k === 'gear') spare++; });
      counts.all = bagCount(P) - spare;
      const chips = el('div', 'bagcats');
      for (const [k, label] of BAG_CATS) {
        const n = k === 'ride' ? null : counts[k] || 0;
        chips.append(btn(label + (n ? ` ${n}` : ''), 'chip' + (st.bagCat === k ? ' on' : ''), () => { st.bagCat = k; sel = null; G.sfx('ui'); render(); }));
      }
      add(c2, head, chips, cells);
      if (st.bagCat === 'ride') {
        const has = P.mounts && P.mounts.length, mc = el('div', 'cell' + (has && P.mount ? ' has' : ' ghost')); mc.append(icon(has && P.mount ? 'mount_' + P.mount : 'mount_strider'));
        mc.addEventListener('click', () => { if (!has) { G.sfx('ui'); G.toast('No mount yet. Stables sell whistles and horns.'); return; } pick('mount', 'mount'); }); if (isSel('mount', 'mount')) mc.classList.add('sel');
        let pet = null; try { pet = G.pet ? G.pet() : null; } catch (e) { pet = null; }
        const pc = el('div', 'cell' + (pet ? ' has' : ' ghost') + (pet && !pet.out ? ' dim' : '')); pc.append(svgEl(IC.petIcon(pet ? pet.kind : null), 'pico'));
        if (pet) pc.style.setProperty('--rc', (D.ELEMENTS[pet.elem] || {}).css || '#9fe0ff');
        pc.addEventListener('click', () => { if (!pet) { G.sfx('ui'); G.toast('No companion yet. Visit the Companion Grove.'); return; } pick('pet', 'pet'); }); if (isSel('pet', 'pet')) pc.classList.add('sel');
        add(cells, add(el('div', 'ride'), mc, el('span', null, has && P.mount ? (MOUNT_NAME[P.mount] || cap(P.mount)) : 'Mount')), add(el('div', 'ride'), pc, el('span', null, pet ? pet.name : 'Companion')));
      } else {
        let shown = 0;
        P.bag.forEach((e, i) => {
          if (!e) return; const k = bagCat(e);
          if (st.bagCat === 'all' ? k === 'gear' : k !== st.bagCat) return;
          const c = cell(e, { sel: isSel('bag', i), isNew: newIds.has(e.id), on: () => pick('bag', i) }); tryHover(c, e); cells.append(c); shown++;
        });
        const free = P.bag.length - bagCount(P);
        for (let j = 0; j < Math.min(free, st.bagCat === 'all' ? free : 0); j++) cells.append(cell(null));
        if (!shown) c2.append(el('div', 'note', st.bagCat === 'gear' ? 'No spare gear. Gear you are not wearing shows up here.' : 'Nothing here yet.'));
        if (st.bagCat !== 'gear' && spare) c2.append(el('div', 'note', `${spare} spare gear in your bag: tap a slot on your hero to swap, or see Spare gear.`));
      }
    }
    // right column: item details or the hero's stat sheet
    const entry = sel && (sel.src === 'mount' || sel.src === 'pet') ? null : selEntry(); let c3;
    if (sel && sel.src === 'mount') c3 = mountCol(P);
    else if (sel && sel.src === 'pet') c3 = petCol();
    else if (entry) {
      const it = D.ITEMS[entry.id], i = sel.key, acts = [];
      if (sel.src === 'equip') {
        if (i === 'weapon') acts.push(el('div', 'note', 'A hero always carries a weapon. Equip another one to swap.'));
        else acts.push(btn('Take off', 'alt', () => { const r = rpg.unequip(P, i); if (r.ok) sel = null; finish(r, 'equip', ['equip_item', { slot: 'off' }]); }));
      } else {
        if (rpg.slotOf(it)) { const b = btn('Equip', 'gold', () => { const slot = rpg.slotOf(it), r = rpg.equip(P, i); if (r.ok) { sel = { src: 'equip', key: slot }; if (st.swap) st.swap = slot; } finish(r, 'equip', equipSnd([slot])); if (r.ok) cev('equip', { slot }); }); b.disabled = !rpg.canEquip(P, entry.id); acts.push(b); }
        else if (it.type === 'petgear') { const b = btn(P.pet ? `Put on ${P.pet.name}` : 'Put on Companion', 'gold', () => { const r = G.petEquip ? G.petEquip(i) : { ok: false }; if (r.ok) sel = null; finish(r, 'pet', ['equip_item', { slot: 'pet' }]); petChip(true); }); b.disabled = !P.pet || P.pet.lvl < (it.plvl || 1); acts.push(b); }
        else if (it.type === 'consumable' || it.type === 'mount') acts.push(btn(it.type === 'mount' ? 'Learn' : it.potion ? 'Drink' : 'Use', 'gold', () => { const r = G.useItem(i) || { ok: false }; say(r.msg, r.ok); G.sfx(r.ok ? 'ui' : 'error'); G.changed(it.type === 'mount' ? 'mount' : 'bag'); if (cur) render(); badges(); }));
        if (it.type === 'consumable' && isFn(G.pinQuick)) { // pin to one of the two quick-use slots (next to the skills; keys 5 and 6)
          const q = (P.quick || ['', '']).indexOf(entry.id);
          if (q >= 0) acts.push(btn(`Unpin from quick slot ${q + 1}`, 'alt', () => { G.pinQuick(q, ''); G.sfx('ui'); say('Removed from the quick slot.', true); render(); }));
          else for (const k of [0, 1]) acts.push(btn(`Quick slot ${k + 1}`, 'alt', () => { G.pinQuick(k, entry.id); G.sfx('ui'); say(`${it.name} is now on quick slot ${k + 1}${G.isTouch ? '' : ` (key ${k + 5})`}.`, true); render(); }));
        }
        acts.push(confirmBtn('Discard', 'warn', 'Tap again to throw away', () => { const r = rpg.discard(P, i); sel = null; finish(r, 'bag'); }));
      }
      c3 = sideCol(sel.src === 'equip' ? 'Equipped' : 'Item', entry, { compare: sel.src === 'bag' }, acts, btn('Hero stats', 'plain', () => { sel = null; G.sfx('ui'); render(); }));
    } else {
      c3 = el('div', 'col'); const sc = el('div', 'scroll'); sc.dataset.sc = 'sheet';
      const sheet = el('div', 'sheet'), L = D.STAT_LABEL;
      const rows = [[L.hp, S.maxHp], [L.atk, r1(S.atk)], [L.def, r1(S.def)], [L.crit, r1(S.crit) + '%'], [L.speed, pct(S.speed)], [L.cdr, S.cdr ? '-' + pct(S.cdr) : '0%'], [L.lifesteal, pct(S.lifesteal)], [L.regen, r1(S.regen) + '/s'], [L.xp, '+' + r1(S.xp) + '%'], [L.coin, '+' + r1(S.coin) + '%']];
      for (const [k, v] of rows) sheet.append(add(el('div'), el('span', null, k), el('b', null, v)));
      add(sc, sheet, el('div', 'sec', 'Elements'));
      for (const e of D.ELEM_ORDER) {
        const known = P.elems.includes(e), row = el('div', 'elrow' + (known ? '' : ' off'));
        add(row, elemBadge(e), el('span', 'note', known ? `Mastery ${rpg.masteryLevel(P, e)}` : 'Not learned'), el('span', 'v', `${known ? '+' + pct(S.elemDmg[e]) + ' dmg · ' : ''}${pct(S.res[e])} resist`));
        sc.append(row);
      }
      if (S.awakened) sc.append(el('div', 'awake', 'AWAKENED'));
      add(c3, el('div', 'col-h', 'Hero stats'), sc, el('div', 'note', 'Tap an item to see what it does.'));
    }
    add(body, c1, c2, c3);
    pvStart(gs.stage, (gs.tryOn ? gs.tryOn.stats : rpg.calcStats(P)).look);
  }
  const backBtn = () => btn('Hero stats', 'plain', () => { sel = null; G.sfx('ui'); render(); });
  function mountCol(P) {
    const c = el('div', 'col'), sc = el('div', 'scroll'); sc.dataset.sc = 'det';
    const ms = el('div', 'mounts');
    for (const kind of P.mounts || []) {
      const ch = el('div', 'chip' + (P.mount === kind ? ' sel' : '')); add(ch, icon('mount_' + kind), MOUNT_NAME[kind] || cap(kind));
      ch.addEventListener('click', () => { if (P.mount === kind) return; P.mount = kind; G.sfx('equip'); G.changed('mount'); render(); });
      ms.append(ch);
    }
    const it = D.ITEMS['mount_' + P.mount];
    add(sc, el('div', 'note', 'Pick the mount you call when you ride.'), ms);
    if (it && it.mspeed) sc.append(el('div', 'stl', `${MOUNT_NAME[P.mount] || cap(P.mount)} runs ${pct(it.mspeed - 1)} faster than walking`));
    sc.append(el('div', 'note', G.isTouch ? 'Tap RIDE to hop on.' : 'Press H to ride.'));
    add(c, add(el('div', 'col-h'), el('span', null, 'Mount'), backBtn()), sc);
    return c;
  }
  function petCol() {
    const c = el('div', 'col'), sc = el('div', 'scroll'); sc.dataset.sc = 'det'; let p = null; try { p = G.pet(); } catch (e) { p = null; }
    if (!p) { sel = null; return el('div', 'col'); }
    const card = el('div', 'card'); card.style.setProperty('--rc', (D.ELEMENTS[p.elem] || {}).css || '#9fe0ff');
    add(card, add(el('div', 'ttl'), svgEl(IC.petIcon(p.kind), 'pico'), add(el('div'), el('div', 'nm', p.name), el('div', 'sub', `${p.kindName || ''} · level ${p.lvl} · ${p.stageName || ''}`))));
    card.append(el('div', 'note', p.out ? `${p.name} is by your side.` : `${p.name} is resting at the Grove.`));
    sc.append(card);
    add(c, add(el('div', 'col-h'), el('span', null, 'Companion'), backBtn()), sc,
      add(el('div', 'acts'), btn(p.out ? 'Send to rest' : 'Call to my side', 'alt', () => { G.sfx('ui'); if (G.petToggle) G.petToggle(); render(); }), btn('Companion page', 'plain', () => { G.sfx('ui'); open('pet'); })));
    return c;
  }

  // ---------------------------------------------------------------- SKILLS
  const PAS_WORD = { vit: 'maximum health', pow: 'attack', focus: 'critical chance', haste: 'faster skill recharge', attune: 'damage on a weakness' };
  const pasTotal = (k, r) => { const p = D.PASSIVES[k].per * r; return `+${p < 1 ? Math.round(p * 100) : p}% ${PAS_WORD[k] || ''}`; };
  const canSpend = (P) => !!P && P.sp > 0 && (P.skills.some((r) => r > 0 && r < D.MAX_RANK && D.rankCost(r) <= P.sp) || D.PASSIVE_ORDER.some((k) => (P.passives[k] || 0) < D.MAX_RANK && D.passiveCost(P.passives[k] || 0) <= P.sp));
  function setElem(e) { const P = G.P; if (!P.elems.includes(e) || P.elem === e) return; for (let n = 0; n < 4 && P.elem !== e; n++) rpg.nextElem(P); G.sfx('equip'); G.changed('elem'); if (cur) render(); }
  function pSkills(body) {
    const P = G.P, h = heroOf(), S = G.stats(), ec = D.elemInfo(P.elem).css;
    if (!st.skill) { const i = P.skills.findIndex((r) => r > 0); st.skill = { t: 's', k: i < 0 ? 0 : i }; }
    // elements column
    const c1 = el('div', 'col'), sc1 = el('div', 'scroll'); sc1.dataset.sc = 'elem';
    add(sc1, wheel({ known: P.elems, active: P.elem, onPick: setElem }), el('div', 'note', P.elems.length > 1 ? 'Tap an element you know to switch to it.' : 'Pass temple trials to learn more elements.'));
    for (const e of D.ELEM_ORDER) {
      const known = P.elems.includes(e), l = rpg.masteryLevel(P, e), row = el('div', 'elrow' + (known ? '' : ' off')); row.dataset.elem = e;
      add(row, elemBadge(e), el('span', 'note', known ? `Mastery ${l}` : 'Not learned'), el('span', 'v', known ? `+${l * 4}% damage` : ''));
      if (known) { const mx = D.MASTERY_XP, a = mx[l], b = mx[l + 1], bar = el('div', 'mbar'), f = el('i'); f.style.width = (b ? Math.min(100, ((P.mastery[e] || 0) - a) / (b - a) * 100) : 100) + '%'; bar.title = b ? `${P.mastery[e] || 0} / ${b} defeated with ${D.ELEMENTS[e].name}` : 'Mastered'; row.append(add(bar, f)); }
      sc1.append(row);
    }
    const tr = P.trials.length;
    if (rpg.isAwakened(P)) add(sc1, el('div', 'awake', 'AWAKENED'), el('div', 'note', 'More health and power, a mightier Ultimate, +10% damage with every element.'));
    else add(sc1, el('div', 'sec', `Temple trials ${tr} / 4`), pips(tr, 4, '#ffffff'), el('div', 'note', 'Pass all four to Awaken.'));
    add(c1, el('div', 'col-h', 'Elements'), sc1);
    // list column
    const c2 = el('div', 'col'), sc2 = el('div', 'scroll'); sc2.dataset.sc = 'sk';
    sc2.append(el('div', 'col-h', 'Skills'));
    h.skills.forEach((s, i) => {
      const r = P.skills[i], row = el('div', 'lrow' + (r ? '' : ' locked') + (st.skill.t === 's' && st.skill.k === i ? ' sel' : '')); row.dataset.elem = P.elem; row.dataset.sk = i;
      const tag = el('span', 'tag', s.ult ? 'ULT' : String(i + 1)); if (s.ult && r) { tag.style.color = 'var(--gold)'; tag.style.borderColor = 'var(--gold)'; }
      add(row, tag, svgEl(IC.skillIcon(P.hero, i), 'skic' + (s.ult ? ' ult' : '')), add(el('div', 'mid'), el('b', null, s.name), r ? pips(r, D.MAX_RANK, s.ult ? '#ffd75e' : ec) : el('span', 'sub', 'Locked')));
      if (r && r < D.MAX_RANK && D.rankCost(r) <= P.sp && P.level >= D.rankLevel(r)) row.append(el('span', 'can', '▲'));
      row.addEventListener('click', () => { st.skill = { t: 's', k: i }; G.sfx('ui'); render(); });
      sc2.append(row);
    });
    sc2.append(el('div', 'col-h', 'Talents'));
    for (const k of D.PASSIVE_ORDER) {
      const p = D.PASSIVES[k], r = P.passives[k] || 0, row = el('div', 'lrow' + (st.skill.t === 'p' && st.skill.k === k ? ' sel' : '')); row.dataset.pk = k;
      const tag = el('span', 'tag', '✦'); tag.style.color = '#ffd75e'; tag.style.borderColor = '#8a6a1a';
      add(row, tag, add(el('div', 'mid'), el('b', null, p.name), pips(r, D.MAX_RANK, '#ffd75e')));
      if (r < D.MAX_RANK && D.passiveCost(r) <= P.sp) row.append(el('span', 'can', '▲'));
      row.addEventListener('click', () => { st.skill = { t: 'p', k }; G.sfx('ui'); render(); });
      sc2.append(row);
    }
    add(c2, sc2);
    // detail column
    const c3 = el('div', 'col'), sc3 = el('div', 'scroll'), card = el('div', 'card'), acts = el('div', 'acts'); sc3.dataset.sc = 'skd';
    const upBtn = (cost, fn, lv = 0) => { const b = btn(`Rank up · ${cost} SP`, 'gold', fn); if (P.level < lv) { b.disabled = true; acts.append(el('div', 'note bad', `The next rank needs level ${lv}.`)); } else if (P.sp < cost) { b.disabled = true; acts.append(el('div', 'note bad', `You need ${cost} SP (you have ${P.sp}). Level up, beat guardians and finish bounties to earn more.`)); } acts.append(b); };
    if (st.skill.t === 's') {
      const i = st.skill.k, s = h.skills[i], r = P.skills[i]; card.dataset.elem = P.elem;
      const nm = el('div', 'nm', s.name); nm.style.color = s.ult ? 'var(--gold)' : ec;
      add(card, add(el('div', 'ttl'), svgEl(IC.skillIcon(P.hero, i), 'skic big' + (s.ult ? ' ult' : '') + (r ? '' : ' off')), add(el('div'), nm, el('div', 'sub', `${D.SKILL_SLOTS[i]} · recharges in ${r1(rpg.skillCd(P, i, S))}s${G.isTouch ? '' : ` · key ${i + 1}`}`))), el('div', 'desc', s.desc));
      if (!r) add(card, el('div', 'lockbox', D.SKILL_SOURCE[i]), el('div', 'sec', 'At rank 1'), ...rpg.skillLines(P.hero, i, 1).map((t) => el('div', 'stl', t)));
      if (h.trait) add(card, el('div', 'sec', '✦ ' + h.trait.name), el('div', 'stl', h.trait.desc));
      else {
        const pp = pips(r, D.MAX_RANK, s.ult ? '#ffd75e' : ec, st.pop === 's' + i); pp.classList.add('big');
        add(card, pp, el('div', 'sec', `Rank ${r} of ${D.MAX_RANK}`), ...rpg.skillLines(P.hero, i, r).map((t) => el('div', 'stl', t)));
        if (r < D.MAX_RANK) { add(card, el('div', 'sec', 'Next rank'), ...rpg.skillLines(P.hero, i, r + 1).map((t) => el('div', 'stl up', '▲ ' + t))); upBtn(D.rankCost(r), () => { const res = rpg.skillUp(P, i); if (res.ok) st.pop = 's' + i; finish(res, 'skill', 'level'); if (res.ok) cev('skillRank', { i }); }, D.rankLevel(r)); }
        else card.append(el('div', 'note good', 'Highest rank. Magnificent!'));
        card.append(el('div', 'note', `Takes on your active element: ${D.elemInfo(P.elem).name}.`));
      }
    } else {
      const k = st.skill.k, p = D.PASSIVES[k], r = P.passives[k] || 0, pp = pips(r, D.MAX_RANK, '#ffd75e', st.pop === 'p' + k); pp.classList.add('big');
      add(card, add(el('div', 'ttl'), add(el('div'), el('div', 'nm', p.name), el('div', 'sub', 'Talent · always active'))), el('div', 'desc', p.desc), pp, el('div', 'sec', `Rank ${r} of ${D.MAX_RANK}`), el('div', 'stl', r ? pasTotal(k, r) : 'Not trained yet'));
      if (r < D.MAX_RANK) { add(card, el('div', 'sec', 'Next rank'), el('div', 'stl up', '▲ ' + pasTotal(k, r + 1))); upBtn(D.passiveCost(r), () => { const res = rpg.passiveUp(P, k); if (res.ok) st.pop = 'p' + k; finish(res, 'skill', 'level'); if (res.ok) cev('passiveRank', { k }); }); }
      else card.append(el('div', 'note good', 'Highest rank. Magnificent!'));
    }
    st.pop = null;
    add(c3, add(sc3, card), acts);
    add(body, c1, c2, c3);
  }

  // ---------------------------------------------------------------- QUESTS
  function rewardChips(r) {
    const box = el('div', 'rew'), P = G.P; if (!r) return box;
    if (r.xp) box.append(el('span', 'chip x', `${r.xp} XP`)); if (r.coins) box.append(el('span', 'chip c', `${r.coins} coins`)); if (r.sp) box.append(el('span', 'chip s', `${r.sp} SP`));
    for (const tok of r.items || []) {
      let o = null; try { o = rpg.resolveReward(P, tok); } catch (e) { o = null; }
      const it = o && D.ITEMS[o.id]; if (!it) continue;
      const c = el('span', 'chip'); c.style.color = rar(it).css; add(c, icon(o.id), `${o.n > 1 ? o.n + ' × ' : ''}${it.name}`); box.append(c);
    }
    if (r.unlock != null && heroOf().skills && heroOf().skills[r.unlock]) box.append(el('span', 'chip s', 'New skill: ' + heroOf().skills[r.unlock].name));
    return box;
  }
  function bountyCard(P, withButtons) {
    const b = P.bounty, card = el('div', 'card' + (b && b.n >= b.need ? ' gold' : ''));
    if (!b) { add(card, el('div', 'note', 'No bounty right now. Bounty boards in the village and every camp offer hunts for coins, XP and SP.')); return card; }
    const z = D.ZONE_INFO[b.zone] || {}, ready = b.n >= b.need;
    add(card, add(el('div', 'ttl'), add(el('div'), el('div', 'nm', b.name), el('div', 'sub', z.name || ''))), pbar(Math.min(b.n, b.need), b.need), rewardChips(b));
    if (withButtons) {
      const acts = el('div', 'acts');
      if (ready) acts.append(btn('Claim reward', 'gold', () => { const r = G.claimBounty() || { ok: false }; if (!r.ok) say(r.msg, false); st.claim = r.ok ? (r.lines || []) : null; G.sfx(r.ok ? 'coin' : 'error'); G.changed('quest'); if (cur) render(); badges(); }));
      else acts.append(confirmBtn('Abandon', 'warn', 'Tap again to give up', () => finish(rpg.abandonBounty(P), 'quest')));
      card.append(acts);
    } else card.append(el('div', 'note' + (ready ? ' good' : ''), ready ? 'Done! Claim your reward at any bounty board.' : 'Hand it in at any bounty board when you are done.'));
    return card;
  }
  // quest manager helpers. Every G.* used here is optional: older hosts simply show less.
  const fn = (k) => typeof G[k] === 'function';
  const partyInfo = () => { let p = null; try { p = fn('party') ? G.party() : null; } catch (e) { p = null; } return { on: !!(p && p.on), size: (p && p.size) || 1, quests: (p && Array.isArray(p.quests)) ? p.quests : [] }; };
  const trackedId = () => { try { return fn('tracked') ? G.tracked() : null; } catch (e) { return null; } };
  const SHARD_ZONES = [1, 2, 3, 4, 9, 5, 6, 7];      // story order of the eight shard guardians
  function giverPlace(s) {
    if (s.zone != null && D.ZONE_INFO[s.zone]) return D.ZONE_INFO[s.zone].place || '';
    const m = /(\d+)$/.exec(s.giver || ''), z = m && !/^v\d/.test(s.giver) ? +m[1] : 0;
    return (D.ZONE_INFO[z] || D.ZONE_INFO[0] || {}).place || '';
  }
  function questReady(P) {
    const out = { side: false, party: false, bounty: false };
    try {
      out.bounty = !!(P.bounty && P.bounty.n >= P.bounty.need);
      out.side = (D.SIDE || []).some((s) => rpg.sideState(P, s) === 2);
      out.party = partyInfo().quests.some((q) => q.state === 2);
    } catch (e) { /* data still loading */ }
    out.any = out.side || out.party || out.bounty; return out;
  }
  function trackBtn(id) {
    if (!fn('track')) return null;
    const on = trackedId() === id;
    return btn(on ? '★ Tracking' : '☆ Track', 'plain mini-btn trk' + (on ? ' on' : ''), () => { G.track(on ? null : id); G.sfx('ui'); G.changed('quest'); render(); });
  }
  function pQuests(body) {
    const P = G.P, q = G.quest() || { steps: [], step: 0, kc: 0, shards: 0 }, steps = q.steps || [], rdy = questReady(P), pi = partyInfo();
    if (!['story', 'side', 'party', 'bounty'].includes(st.q)) st.q = 'story';
    // left: the four sections + shards
    const c1 = el('div', 'col'), list = el('div', 'glist qtabs');
    for (const [k, label] of [['story', 'Story'], ['side', 'Side'], ['party', 'Party'], ['bounty', 'Bounties']]) {
      const b = btn(label, k === st.q ? 'on' : '', () => { if (st.q !== k) { st.q = k; G.sfx('ui'); fresh = true; render(); } });
      if (rdy[k]) b.append(el('i', 'dot on'));
      list.append(b);
    }
    const sh = el('div', 'qshards'); SHARD_ZONES.forEach((z, k) => { const zi = D.ZONE_INFO[z] || {}, i = el('i', k < q.shards ? 'on' : ''); i.style.color = zi.shardColor || '#fff'; i.title = zi.shard || ''; sh.append(i); });
    add(c1, list, el('div', 'col-h', `Shards ${Math.min(q.shards || 0, 8)} / 8`), sh);
    const c2 = el('div', 'col'), sc = el('div', 'scroll'); sc.dataset.sc = 'q' + st.q; let curRow = null;

    if (st.q === 'story') {
      let ch = Array.isArray(q.chapters) && q.chapters.length ? q.chapters : [{ zone: null, name: 'The main story', from: 0 }];
      ch = ch.map((c, i) => ({ ...c, a: i ? c.from : 0, b: i + 1 < ch.length ? ch[i + 1].from : steps.length }));
      const finished = q.step >= steps.length;
      c2.append(el('div', 'col-h', finished ? 'Story complete' : `Story · step ${Math.min(q.step + 1, steps.length)} of ${steps.length}`));
      ch.forEach((c, ci) => {
        const done = q.step >= c.b, isCur = !done && q.step >= c.a, open = isCur || st.ch === ci, zi = D.ZONE_INFO[c.zone] || {};
        const head = el('div', 'chap ' + (done ? 'done' : isCur ? 'cur' : 'later'));
        add(head, el('span', 'n', done ? '✓' : String(ci + 1)), add(el('div', 'mid'), el('b', null, c.name || zi.name || `Chapter ${ci + 1}`), el('span', 'sub', done ? 'Complete' : isCur ? `${q.step - c.a} of ${c.b - c.a} steps done` : 'Still ahead')));
        if (done) { head.append(el('span', 'tw', open ? '▾' : '▸')); head.onclick = () => { st.ch = open ? null : ci; G.sfx('ui'); render(); }; }
        sc.append(head);
        if (!open) return;
        for (let i = c.a; i < c.b; i++) {
          const s = steps[i]; if (!s) continue;
          if (i === q.step) {
            curRow = el('div', 'step cur'); add(curRow, el('span', 'lbl', 'NOW'), el('span', null, s.text));
            if ((s.type === 'kill' || s.type === 'practice') && s.n) curRow.append(pbar(Math.min(q.kc || 0, s.n), s.n));
            if (s.where || zi.name) curRow.append(el('span', 'note', 'Where: ' + (s.where || zi.name + (zi.place ? ' · camp at ' + zi.place : ''))));
            if (s.hint) curRow.append(el('span', 'note qhint', '💡 How: ' + s.hint));
            if (s.stuck) for (let k = 0; k < Math.min(q.stuck || 0, s.stuck.length); k++) curRow.append(el('span', 'note qhint', '💡 Stuck? ' + s.stuck[k]));
            curRow.append(rewardChips(s)); sc.append(curRow);
          } else sc.append(el('div', 'step ' + (i < q.step ? 'done' : 'next'), i > q.step + 2 ? '???' : s.text));
        }
      });
      if (finished) sc.append(add(el('div', 'step cur'), el('span', 'lbl', 'COMPLETE'), el('span', null, 'The dimensions are whole again. Explore freely!')));
    } else if (st.q === 'side') {
      const all = D.SIDE || [], by = (n) => all.filter((s) => rpg.sideState(P, s) === n), ready = by(2), act = by(1), avail = by(0), done = by(3);
      c2.append(el('div', 'col-h', `Side quests · ${done.length} of ${all.length} done`));
      if (!ready.length && !act.length) sc.append(el('div', 'note', 'No side quests on the go. Look for people with a ! above their head: they have jobs for you.'));
      for (const s of [...ready, ...act]) {
        const [a, b] = rpg.sideProgress(P, s), isR = rpg.sideState(P, s) === 2, card = el('div', 'card qcard' + (isR ? ' gold' : '')), who = D.NPC_NAMES[s.giver] || 'the quest giver';
        add(card, add(el('div', 'qh'), el('div', 'nm', s.name), trackBtn(s.id)), el('div', 'desc', s.text), pbar(a, b), rewardChips(s.reward));
        card.append(el('div', 'note' + (isR ? ' good' : ''), isR ? `Done! Return to ${who} in ${giverPlace(s)} for your reward.` : `From ${who} · ${giverPlace(s)}`));
        sc.append(card);
      }
      if (avail.length) sc.append(el('div', 'sec', 'Waiting for you'));
      for (const s of avail) sc.append(add(el('div', 'card qcard dim'), el('div', 'nm', s.name), el('div', 'note', `Talk to ${D.NPC_NAMES[s.giver] || 'a villager'} in ${giverPlace(s)}`), rewardChips(s.reward)));
      if (done.length) sc.append(el('div', 'sec', 'Finished'));
      for (const s of done) sc.append(el('div', 'step done', s.name));
    } else if (st.q === 'party') {
      c2.append(el('div', 'col-h', pi.on ? `Party quests · ${pi.size} heroes together` : 'Party quests'));
      if (st.pclaim) { const cd = el('div', 'card gold'); add(cd, el('div', 'nm', 'Party reward!'), ...st.pclaim.map((t) => el('div', 'stl', t))); sc.append(cd); }
      if (!pi.on) {
        const ex = el('div', 'card');
        add(ex, el('div', 'nm', 'Better together!'), el('div', 'desc', 'Party quests need at least two heroes. On the title screen tap Host a party and share the 4-letter code with a friend, or type their code and tap Join.'),
          el('div', 'sec', 'Things only a party can do'));
        for (const t of ['Storm Rifts: open a Rift Stone and beat three waves and a Rift Horror', 'Twin Seal vaults: stand on both rune plates at once', 'Element combos: hit the same monster with two different elements', 'Revive a fallen friend by standing next to them', 'Boss rematches: tougher guardians, better loot']) ex.append(el('div', 'step', t));
        sc.append(ex);
      }
      for (const pq of pi.quests) {
        const isR = pq.state === 2, isD = pq.state === 3, card = el('div', 'card qcard' + (isR ? ' gold' : '') + (!pi.on || isD ? ' dim' : ''));
        add(card, add(el('div', 'qh'), el('div', 'nm', (isD ? '✓ ' : '') + (pq.name || 'Party quest')), isD ? null : trackBtn(pq.id)), el('div', 'desc', pq.text || ''));
        if (!isD) card.append(pbar(Math.min(pq.have || 0, pq.need || 1), pq.need || 1));
        if (pq.reward && typeof pq.reward === 'object') card.append(rewardChips(pq.reward)); else if (pq.reward) card.append(el('div', 'note', String(pq.reward)));
        if (isR && fn('claimParty')) card.append(btn('Claim', 'gold', () => { const r = G.claimParty(pq.id) || { ok: false, msg: 'Could not claim that yet.' }; if (!r.ok) say(r.msg, false); st.pclaim = r.ok ? [r.msg, ...(r.lines || [])].filter(Boolean) : null; G.sfx(r.ok ? 'coin' : 'error'); G.changed('quest'); fresh = true; if (cur) render(); badges(); }));
        sc.append(card);
      }
      if (pi.on && !pi.quests.length) sc.append(el('div', 'note', 'No party quests right now. Try a Storm Rift together!'));
    } else {
      c2.append(el('div', 'col-h', 'Bounties'));
      add(sc, bountyCard(P, false), el('div', 'note', 'Bounty boards stand in the village and every camp. Each board has three new hunts every day.'));
      const tl = el('div', 'tally'), C = P.counts || {};
      for (const [k, label] of [['kills', 'Monsters'], ['elites', 'Elites'], ['chests', 'Chests'], ['bounties', 'Bounties'], ['harvests', 'Harvests'], ['deaths', 'Defeats']]) tl.append(add(el('div'), el('b', null, C[k] || 0), label));
      add(sc, el('div', 'sec', 'Your adventure so far'), tl);
    }
    add(c2, sc); add(body, c1, c2);
    if (fresh && curRow) requestAnimationFrame(() => { sc.scrollTop = Math.max(0, curRow.offsetTop - sc.offsetTop - 60); });
  }

  // ---------------------------------------------------------------- GUIDE
  function pGuide(body) {
    // two pages: Quill's Coach notes (everything the coach taught, with Show me again) and the Guide
    const sw = add(el('div', 'seg gsw'), btn('Coach notes', st.gtab === 'notes' ? 'on' : '', () => { st.gtab = 'notes'; G.sfx('ui'); fresh = true; render(); }),
      btn('Guide', st.gtab === 'notes' ? '' : 'on', () => { st.gtab = 'guide'; G.sfx('ui'); fresh = true; render(); }));
    if (st.gtab === 'notes' && isFn(G.coachNotes)) { const c = el('div', 'col notescol'), sc = el('div', 'scroll'); sc.dataset.sc = 'cn'; add(c, sw, sc); G.coachNotes(sc, () => render()); body.append(c); return; }
    const pages = D.GUIDE || [], c1 = el('div', 'col'), list = el('div', 'scroll glist'); list.dataset.sc = 'gl';
    if (st.guide >= pages.length) st.guide = 0;
    pages.forEach((p, i) => list.append(btn(p.title, i === st.guide ? 'on' : '', () => { st.guide = i; G.sfx('ui'); fresh = true; render(); })));
    add(c1, sw, el('div', 'col-h', 'How to play'), list);
    const c2 = el('div', 'col'), sc = el('div', 'scroll gbody'), p = pages[st.guide] || { title: '', body: [] }; if (!fresh) sc.dataset.sc = 'gb';
    sc.append(el('h3', null, p.title));
    if (/element/i.test(p.title)) {
      const leg = el('div', 'leg');
      for (const e of WHEEL) add(leg, add(el('div'), elemBadge(e), ` beats ${D.ELEMENTS[D.ELEMENTS[e].beats].name} · ${D.ELEMENTS[e].status}`));
      sc.append(add(el('div', 'gwheel'), wheel({ known: G.P ? G.P.elems : null, active: G.P ? G.P.elem : null }), leg));
    }
    const lines = p.body || (G.isTouch ? p.touch : p.desk) || [];
    for (const t of lines) sc.append(el('p', p.body ? '' : 'li', t));
    add(c2, sc); add(body, c1, c2);
  }

  // ---------------------------------------------------------------- SHOP
  function pShop(body) {
    const P = G.P, zone = opts.zone != null ? opts.zone : G.zone(), buying = st.shop === 'buy';
    const c1 = el('div', 'col'), seg = el('div', 'seg');
    add(seg, btn('Buy', buying ? 'on' : '', () => { st.shop = 'buy'; sel = null; G.sfx('ui'); render(); }), btn('Sell', buying ? '' : 'on', () => { st.shop = 'sell'; sel = null; G.sfx('ui'); render(); }));
    const cells = el('div', 'cells scroll'); cells.dataset.sc = 'shop' + st.shop;
    if (buying) {
      for (const id of rpg.shopStock(P, zone, G.progress())) {
        const it = D.ITEMS[id]; if (!it) continue;
        const owned = it.type === 'mount' && P.mounts.includes(it.mount), pc = el('div', 'pcell' + (P.coins < it.price ? ' poor' : ''));
        add(pc, cell({ id, n: 1 }, { sel: isSel('stock', id), dim: owned, on: () => pick('stock', id) }), owned ? 'owned' : String(it.price));
        cells.append(pc);
      }
    } else P.bag.forEach((e, i) => cells.append(cell(e, { sel: isSel('bag', i), on: e ? () => pick('bag', i) : null })));
    add(c1, seg, add(el('div', 'col-h'), el('span', null, buying ? 'For sale' : 'Your bag'), el('span', null, `Bag ${bagCount(P)} / ${P.bag.length}`)), cells);
    const entry = selEntry(); let c2;
    if (entry && (sel.src === 'stock') === buying) {
      const it = D.ITEMS[entry.id], acts = [];
      if (buying) {
        const owned = it.type === 'mount' && P.mounts.includes(it.mount);
        const gift = n1 => n1 === 1 && !owned && isFn(G.freeBuy) && G.freeBuy(entry.id); // Tilly's first potion on the Beginner's Road, when coins are short
        const mk = (n) => { const free = gift(n), b = btn(owned ? 'Owned' : free ? 'Buy · free' : n > 1 ? `Buy ${n} · ${it.price * n}` : `Buy · ${it.price}`, 'gold', () => { const r = rpg.buy(P, entry.id, n, { free }); if (finish(r, 'shop', 'buy')) cev('shopBuy', { id: entry.id, n, free: free ? 1 : 0 }); }); b.disabled = owned || (!free && P.coins < it.price * n); return b; };
        if (!owned && P.coins < it.price && !gift(1)) acts.push(el('div', 'note bad', `Not enough coins: you need ${it.price - P.coins} more.`));
        acts.push(mk(1)); if (it.stack > 1) acts.push(mk(5));
      } else {
        const i = sel.key, each = rpg.sellPrice(entry), precious = (it.rarity || 0) >= 2 || (entry.enh || 0) > 0;
        const go = (n) => () => { if (finish(rpg.sell(P, i, n), 'shop', 'sell')) cev('shopSell', { id: entry.id, n }); };
        acts.push(precious ? confirmBtn(`Sell · +${each}`, 'alt', 'Tap again to sell', go(1)) : btn(entry.n > 1 ? `Sell 1 · +${each}` : `Sell · +${each}`, 'alt', go(1)));
        if (entry.n > 1) acts.push(btn(`Sell all ${entry.n} · +${each * entry.n}`, 'alt', go(entry.n)));
      }
      c2 = sideCol(buying ? 'For sale' : 'Sell', entry, { compare: true, price: buying ? 'buy' : 'sell' }, acts);
    } else {
      sel = null; c2 = el('div', 'col');
      add(c2, el('div', 'col-h', buying ? 'For sale' : 'Sell'), add(el('div', 'card'), el('div', 'desc', buying ? 'Tap something to see what it does and how it compares with your gear.' : 'Tap an item in your bag to sell it. Monster materials are only good for selling; keep ore for the smith.')));
    }
    add(body, c1, c2);
  }

  // ---------------------------------------------------------------- SMITH
  function pSmith(body) {
    const P = G.P;
    for (const slot of ['weapon', 'armor']) {
      const e = P.equip[slot], c = el('div', 'col card forge');
      c.append(el('div', 'col-h', slot === 'weapon' ? 'Your weapon' : 'Your armour'));
      if (!e || !D.ITEMS[e.id]) { add(c, el('div', 'note', 'Nothing equipped here. Put on some armour from your Bag and come back.')); body.append(c); continue; }
      const it = D.ITEMS[e.id], lv = e.enh || 0, cost = rpg.enhCost(e); c.style.setProperty('--rc', rar(it).css);
      const big = icon(e.id); big.classList.add('big');
      add(c, big, el('div', 'nm', rpg.entryName(e)), pips(lv, D.MAX_ENH, '#ffd75e', st.pop === slot));
      if (slot === 'weapon') { const have = rpg.weaponPerkLines(e).filter((p) => p.on); if (have.length) c.append(el('div', 'note good', 'Perks: ' + have.map((p) => `+${p.at} ${p.name}`).join(' · '))); }
      if (cost) {
        const a = rpg.entryStats(e), b = rpg.entryStats({ ...e, enh: lv + 1 });
        for (const k of ['atk', 'hp', 'def']) if (a[k] || b[k]) c.append(add(el('div', 'chg'), `${D.STAT_LABEL[k]} ${a[k]}`, el('i', null, '→'), el('span', 'up', String(b[k]))));
        if (slot === 'weapon') { const nx = rpg.weaponPerkLines(e).find((p) => !p.on); if (nx) c.append(el('div', 'note' + (nx.at === lv + 1 ? ' good' : ''), (nx.at === lv + 1 ? 'Unlocks now! ' : 'Next perk ') + nx.text)); }
        const have = rpg.countItem(P, cost.ore), row = el('div', 'cost'), ore = el('span', have < cost.n ? 'bad' : '');
        add(ore, icon(cost.ore), ` ${cost.n} × ${D.ITEMS[cost.ore].name} (you have ${have})`);
        add(row, el('span', 'price' + (P.coins < cost.coins ? ' bad' : ''), cost.coins), ore); c.append(row);
        if (have < cost.n) c.append(el('div', 'note', 'Dig ore veins with your dig tool, or find ore in chests.'));
        const free = isFn(G.freeEnh) && G.freeEnh(slot); // Brenna's first enhance on the Beginner's Road, when coins or ore are short
        if (free) c.append(el('div', 'note good', 'Brenna: "This first one is on me!"'));
        const b2 = btn(`Enhance to +${lv + 1}`, 'gold', () => { const r = rpg.enhance(P, slot, { free }); if (r.ok) st.pop = slot; if (finish(r, 'equip', 'enhance')) cev('smithEnhance', { slot, enh: lv + 1, free: free ? 1 : 0 }); });
        b2.disabled = !free && (P.coins < cost.coins || have < cost.n); c.append(b2);
      } else c.append(el('div', 'note good', lv >= D.MAX_ENH ? '+10: the finest there is!' : 'This cannot be enhanced.'));
      body.append(c);
    }
    if (P.pet && P.pet.gear && D.PET_GEAR_SLOTS.some((k) => P.pet.gear[k])) { // Companion gear enhances the same way
      body.classList.add('petg'); const c = el('div', 'col card forge pforge'), sc = el('div', 'scroll'); sc.dataset.sc = 'psmith';
      c.append(el('div', 'col-h', `${P.pet.name}'s gear`));
      for (const sl of D.PET_GEAR_SLOTS) {
        const e = P.pet.gear[sl], it = e && D.ITEMS[e.id]; if (!it) continue;
        const cost = PS.petEnhCost(e), lv = e.enh || 0, row = el('div', 'lrow pgear'); row.style.setProperty('--rc', rar(it).css); row.dataset.slot = sl;
        const mid = add(el('div', 'mid'), el('b', null, rpg.entryName(e)), el('span', 'sub', petStatLines(PS.petEntryStats(e)).join(' · ')));
        if (cost) {
          const have = rpg.countItem(P, cost.ore), nx = petStatLines(PS.petEntryStats({ ...e, enh: lv + 1 })).join(' · ');
          mid.append(el('span', 'sub', `→ ${nx}`), add(el('span', 'sub' + (P.coins < cost.coins || have < cost.n ? ' bad' : '')), `${cost.coins} coins · ${cost.n} × ${D.ITEMS[cost.ore].name} (you have ${have})`));
          const b2 = btn(`+${lv + 1}`, 'gold', () => { const r = G.petEnhance ? G.petEnhance(sl) : { ok: false }; finish(r, 'pet', 'enhance'); }); b2.disabled = P.coins < cost.coins || have < cost.n;
          add(row, icon(e.id), mid, b2);
        } else add(row, icon(e.id), mid, el('span', 'tag', 'MAX'));
        sc.append(row);
      }
      add(c, sc); body.append(c);
    }
    st.pop = null;
    body.append(add(el('div', 'strip'), add(el('div', 'mid'), el('b', null, 'Each + adds 8% to attack, health and armour.'), el('span', null, 'Better gear needs rarer ore. Enhanced weapons glow and grow.'))));
  }

  // ---------------------------------------------------------------- WINGWRIGHT: wings grow in four tiers (data.js WING_TIERS)
  function pWings(body) {
    const P = G.P, w = rpg.wingNext(P), c = el('div', 'col card forge');
    c.append(el('div', 'col-h', 'Your wings'));
    if (!w) {
      c.append(el('div', 'note', rpg.ownsWings(P) ? 'Put your wings on first (Bag, Wings slot), then I can work on them.' : `Every hero's wing aura wakes at level ${D.WING_LVL}.`));
      body.append(c);
    } else {
      const it = w.cur, big = icon(P.equip.wings.id); big.classList.add('big'); c.style.setProperty('--rc', rar(it).css);
      add(c, big, el('div', 'nm', it.name), pips(w.t, 4, '#cfe8ff', st.pop === 'wings'));
      for (const [n, t] of rpg.gearFnLines(it)) c.append(el('div', 'note good', `✦ ${n}: ${t}`));
      body.append(c);
      const c2 = el('div', 'col card forge');
      if (!w.next) add(c2, el('div', 'col-h', 'The finest wings'), el('div', 'note good', 'Celestial Wings fly as long as you like, faster than any bird. There is nothing finer!'));
      else {
        const n = w.next, ni = n.it, nb = icon(n.id); nb.classList.add('big'); c2.style.setProperty('--rc', rar(ni).css);
        add(c2, el('div', 'col-h', 'Next: tier ' + n.t), nb, el('div', 'nm', ni.name));
        for (const f of ni.fn) if (!(it.fn || []).includes(f) && D.GEAR_FN[f]) c2.append(el('div', 'note good', `New: ${D.GEAR_FN[f][0]}. ${D.GEAR_FN[f][1]}`));
        const sl = rpg.statLines(rpg.entryStats({ id: n.id, n: 1 })); if (sl.length) c2.append(el('div', 'stl', sl.join(' · ')));
        c2.append(el('div', 'note' + (P.level >= n.lvl ? ' good' : ' bad'), P.level >= n.lvl ? `Level ${n.lvl} ✓` : `Needs level ${n.lvl} (you are ${P.level})`));
        const row = el('div', 'cost'); row.append(el('span', 'price' + (P.coins < n.cost.coins ? ' bad' : ''), n.cost.coins));
        for (const [id, k] of n.cost.mats) { const have = rpg.countItem(P, id), m = el('span', have < k ? 'bad' : ''); add(m, icon(id), ` ${k} × ${D.ITEMS[id].name} (${have})`); row.append(m); }
        c2.append(row);
        const miss = rpg.wingMissing(P);
        const b = btn(`Make ${ni.name}`, 'gold', () => { const r = rpg.upgradeWings(P); if (r.ok) { st.pop = 'wings'; G.toast('Your wings shimmer and grow!', '#cfe8ff'); } finish(r, 'equip', 'craft'); });
        b.disabled = miss.length > 0; c2.append(b);
      }
      body.append(c2);
    }
    st.pop = null;
    body.append(add(el('div', 'strip'), add(el('div', 'mid'), el('b', null, 'Glimmer (30) double jump · Zephyr (50) glide · Aurora (70) fly · Celestial (90) fly forever'),
      el('span', null, 'Storm Feathers: Highpass harpies. Raw Gems: crystal beasts. Ember Hearts and Void Dust: the Lava and Rift lands. Skystones: the Sky Isles.'))));
  }

  // ---------------------------------------------------------------- STORAGE
  function pStash(body) {
    const P = G.P;
    const side = (label, list, src, key) => {
      const c = el('div', 'col'), cells = el('div', 'cells scroll'); cells.dataset.sc = key;
      add(c, add(el('div', 'col-h'), el('span', null, `${label} ${list.filter(Boolean).length} / ${list.length}`), btn('Sort', 'plain', () => { rpg.sortBag(P, list); sel = null; G.sfx('ui'); G.changed('bag'); render(); })), cells);
      list.forEach((e, i) => cells.append(cell(e, { sel: isSel(src, i), on: e ? () => pick(src, i) : null })));
      return c;
    };
    add(body, side('Bag', P.bag, 'bag', 'sb'), side('Storage', P.stash, 'stash', 'ss'));
    const strip = el('div', 'strip'), entry = selEntry();
    if (entry) {
      const it = D.ITEMS[entry.id], put = sel.src === 'bag', i = sel.key; strip.style.setProperty('--rc', rar(it).css);
      const go = (n) => () => { const r = put ? rpg.stashPut(P, i, n) : rpg.stashTake(P, i, n); if ((put ? P.bag : P.stash)[i] == null) sel = null; finish(r, 'bag', ['equip_item', { slot: 'store' }]); };
      add(strip, icon(entry.id), add(el('div', 'mid'), el('b', null, rpg.entryName(entry) + (entry.n > 1 ? ` ×${entry.n}` : '')), el('span', null, rpg.statLines(rpg.entryStats(entry)).join(' · ') || it.desc || '')));
      if (entry.n > 1) strip.append(btn(put ? 'Store 1' : 'Take 1', 'plain', go(1)));
      strip.append(btn(put ? (entry.n > 1 ? 'Store all' : 'Store') : (entry.n > 1 ? 'Take all' : 'Take'), 'gold', go(entry.n)));
    } else add(strip, add(el('div', 'mid'), el('b', null, 'Tap an item to move it.'), el('span', null, 'Every storage chest opens the same storage, in the inn and in every camp.')));
    body.append(strip);
  }

  // ---------------------------------------------------------------- BOUNTY BOARD
  function pBoard(body) {
    const P = G.P, zone = opts.zone != null ? opts.zone : G.zone(), day = G.dayKey();
    const c1 = el('div', 'col'), sc1 = el('div', 'scroll');
    add(sc1, bountyCard(P, true));
    if (st.claim) { const card = el('div', 'card gold'); add(card, el('div', 'nm', 'Bounty complete!'), ...st.claim.map((t) => el('div', 'stl up', t))); sc1.append(card); }
    add(c1, el('div', 'col-h', 'Your bounty'), sc1);
    const c2 = el('div', 'col'), sc2 = el('div', 'scroll'); sc2.dataset.sc = 'offers';
    for (const b of rpg.bounties(zone, day, P.level)) {
      const card = el('div', 'card'), mine = P.bounty && P.bounty.id === b.id, doneToday = !!P.bountyDone[b.id];
      add(card, el('div', 'nm', b.name), rewardChips(b));
      if (doneToday) card.append(el('div', 'note good', '✓ Done today. New hunts are posted every morning.'));
      else if (mine) card.append(el('div', 'note good', 'This is your bounty. Good hunting!'));
      else { const a = btn('Accept', '', () => { st.claim = null; finish(rpg.takeBounty(P, b), 'quest'); }); a.disabled = !!P.bounty; card.append(add(el('div', 'acts'), a)); }
      sc2.append(card);
    }
    if (P.bounty) sc2.append(el('div', 'note', 'One bounty at a time: finish or abandon yours to take another.'));
    add(c2, el('div', 'col-h', `Today's hunts · ${(D.ZONE_INFO[zone] || {}).name || ''}`), sc2);
    add(body, c1, c2);
  }

  // ---------------------------------------------------------------- FARM PLOT
  const timeLeft = (s) => (s > 90 ? `${Math.ceil(s / 60)} min` : `${s} s`);
  function pFarm(body) {
    const P = G.P, plot = opts.plot != null ? opts.plot : 0, now = Date.now();
    const c1 = el('div', 'col'), plots = el('div', 'plots');
    P.farm.forEach((pl, i) => {
      const cs = rpg.cropState(pl, now), t = el('div', 'plot' + (i === plot ? ' cur' : '') + (cs.ready ? ' ready' : ''));
      if (pl && D.ITEMS[pl.seed]) add(t, icon(D.ITEMS[pl.seed].gives), cs.ready ? 'Ready!' : timeLeft(cs.left)); else t.append('Empty');
      plots.append(t);
    });
    add(c1, el('div', 'col-h', 'Your field'), plots, el('div', 'note', 'Crops keep growing while you adventure, even when you are not playing. Every 8 harvests earns a skill point.'));
    const c2 = el('div', 'col'), sc = el('div', 'scroll'), pl = P.farm[plot]; sc.dataset.sc = 'seeds';
    if (pl && D.ITEMS[pl.seed]) {
      const it = D.ITEMS[pl.seed], cs = rpg.cropState(pl, now), card = el('div', 'card' + (cs.ready ? ' gold' : ''));
      add(card, add(el('div', 'ttl'), icon(it.gives), add(el('div'), el('div', 'nm', D.ITEMS[it.gives].name), el('div', 'sub', cs.ready ? 'Ready to harvest!' : `Growing: about ${timeLeft(cs.left)} to go`))), pips(cs.stage + 1, 4, '#8fd14f'));
      card.append(el('div', 'note', cs.ready ? 'Close this and use the plot to harvest.' : 'Come back later. You can plant the other plots meanwhile.'));
      add(sc, card); add(c2, el('div', 'col-h', `Plot ${plot + 1}`), sc, add(el('div', 'acts'), btn('Done', 'gold', close)));
    } else {
      const seeds = rpg.seedsInBag(P);
      if (!seeds.length) sc.append(add(el('div', 'card'), el('div', 'desc', `You have no seeds. ${D.NPC_NAMES.merchant0 || 'The village trader'} sells them, and Farmer Tobin gives some to helpful heroes.`)));
      for (const id of seeds) {
        const it = D.ITEMS[id], row = el('div', 'lrow seedrow');
        add(row, icon(id), add(el('div', 'mid'), el('b', null, `${it.name} ×${rpg.countItem(P, id)}`), el('span', 'sub', `${Math.ceil(it.grow / 60)} min · gives ${it.yield[0]}–${it.yield[1]} ${D.ITEMS[it.gives].name}`)), btn('Plant', 'gold', () => finish(rpg.plant(P, plot, id), 'farm', 'plant')));
        sc.append(row);
      }
      add(c2, el('div', 'col-h', `Plot ${plot + 1} · pick a seed to plant`), sc);
    }
    add(body, c1, c2);
  }

  // ---------------------------------------------------------------- MONSTER BOOK (bestiary)
  // G.book() -> { seen: { 'z:code': 1 }, kills: { 'z:code': n } }; G.mobInfo(zone, code) -> details (see docs). Both optional.
  // monster codes of a dimension: every regular monster (0..9, so new ones show up by themselves), then the mini bosses (11, 16) and the guardian (10)
  const BOOK_CODES = (z) => { const n = Math.min(10, ((D.ZONE_INFO[z] || {}).mobs || []).length); const sp = (D.SPECIAL || {})[z]; return [...Array.from({ length: n }, (_, i) => i), ...(sp ? [20, 21] : []), 11, 16, ...(sp ? [22] : []), 10]; };
  const KIND_NAME = { mob: 'Monster', mini: 'Mini boss', boss: 'Guardian', titan: 'Titan' };
  const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch (e) { return d; } };
  const zoneShort = (z) => ((D.ZONE_INFO[z] || {}).name || `Dimension ${z}`).replace(/^Dimension of /, '');
  function rawMob(z, code) {   // what data.js alone knows: used when G.mobInfo is missing or incomplete
    const zi = D.ZONE_INFO[z] || {}, sp = (D.SPECIAL || {})[z] || {}, m = code === 10 ? zi.boss : code === 11 ? (zi.minis || [])[0] : code === 16 ? (zi.minis || [])[1] : code === 22 ? sp.boss : code >= 20 ? (sp.mobs || [])[code - 20] : (zi.mobs || [])[code];
    if (!m) return null;
    return { name: m.name, kind: code === 10 ? 'boss' : code === 22 ? 'titan' : code >= 20 ? 'mob' : code >= 11 ? 'mini' : 'mob', elem: m.elem, color: m.color != null ? hex(m.color) : '#8a93b8', lair: m.lair || (m.arena && m.arena.name) || '' };
  }
  function mobData(z, code) {
    const raw = rawMob(z, code); if (!raw) return null;
    const inf = fn('mobInfo') ? safe(() => G.mobInfo(z, code), null) : null;
    return { ...raw, ...(inf || {}), lair: raw.lair, full: !!inf };
  }
  const bookKey = (z, code) => z + ':' + code;
  function bookState() { const b = fn('book') ? safe(() => G.book(), null) : null; return { seen: (b && b.seen) || {}, kills: (b && b.kills) || {}, ok: !!b }; }
  const isSeen = (bk, z, code) => !!(bk.seen[bookKey(z, code)] || bk.kills[bookKey(z, code)]);
  function elemTag(e) {
    if (e === 'random') { const b = el('span', 'eb', '✦ Shifting'); b.dataset.elem = 'none'; return b; }
    return elemBadge(e || 'none');
  }
  function monPortrait(m, seen, cls) {
    const box = el('span', 'mport ' + (m.kind || 'mob') + (cls ? ' ' + cls : '') + (seen ? '' : ' unseen'));
    if (seen && m.img) { const img = el('img'); img.alt = ''; img.src = m.img; box.append(img); } else box.innerHTML = IC.monsterIcon(m.kind === 'titan' ? 'boss' : m.kind, m.color, seen);
    return box;
  }
  function dropChip(drop) {
    if (!drop) return null;
    let id = D.ITEMS[drop] ? drop : null;
    if (!id) for (const k in D.ITEMS) if (D.ITEMS[k].name === drop) { id = k; break; }
    const ch = el('span', 'chip'); if (id) { ch.style.color = rar(D.ITEMS[id]).css; add(ch, icon(id), D.ITEMS[id].name); } else ch.append(String(drop));
    return ch;
  }
  function pBook(body) {
    const zones = (D.STORY || D.ZONE_INFO.map((_, i) => i)).filter((z) => D.ZONE_INFO[z]), bk = bookState();
    if (!zones.includes(st.bz)) { const zn = G.zone ? G.zone() : 0; st.bz = zones.includes(zn) ? zn : zones[0]; st.bm = null; }
    // dimensions, in story order
    const c1 = el('div', 'col'), list = el('div', 'scroll glist zlist'); list.dataset.sc = 'bz';
    let total = 0, seenAll = 0;
    for (const z of zones) {
      const n = BOOK_CODES(z).filter((cd) => rawMob(z, cd) && isSeen(bk, z, cd)).length, of = BOOK_CODES(z).filter((cd) => rawMob(z, cd)).length; total += of; seenAll += n;
      const b = btn('', z === st.bz ? 'on' : '', () => { if (st.bz !== z) { st.bz = z; st.bm = null; G.sfx('ui'); render(); } });
      b.dataset.elem = (D.ZONE_ELEM || [])[z] || 'none';
      add(b, el('span', 'zn', zoneShort(z)), el('span', 'zc' + (n === of ? ' full' : ''), `${n}/${of}`)); list.append(b);
    }
    add(c1, el('div', 'col-h', `Found ${seenAll} / ${total}`), list);
    // creatures of the chosen dimension
    const z = st.bz, c2 = el('div', 'col'), sc2 = el('div', 'scroll'); sc2.dataset.sc = 'bm' + z;
    const codes = BOOK_CODES(z).filter((cd) => rawMob(z, cd));
    if (st.bm == null || !codes.includes(st.bm)) st.bm = codes.find((cd) => isSeen(bk, z, cd)) ?? codes[0];
    let lastKind = '';
    for (const cd of codes) {
      const m = rawMob(z, cd), seen = isSeen(bk, z, cd), kills = bk.kills[bookKey(z, cd)] || 0;
      if (m.kind !== lastKind) { lastKind = m.kind; sc2.append(el('div', 'sec', m.kind === 'mob' ? 'Monsters' : m.kind === 'mini' ? 'Mini bosses' : m.kind === 'titan' ? 'Titans' : 'Guardian')); }
      const row = el('div', 'lrow mrow ' + m.kind + (st.bm === cd ? ' sel' : '') + (seen ? '' : ' unseen'));
      add(row, monPortrait(m, seen), add(el('div', 'mid'), el('b', null, seen ? m.name : '???'), el('span', 'sub', seen ? (kills ? `Defeated ${kills}` : 'Spotted') : KIND_NAME[m.kind])));
      if (seen) { const d = el('i', 'edot'); d.dataset.elem = D.ELEMENTS[m.elem] ? m.elem : 'none'; row.firstChild.append(d); }
      row.addEventListener('click', () => { st.bm = cd; G.sfx('ui'); render(); });
      sc2.append(row);
    }
    add(c2, el('div', 'col-h', (D.ZONE_INFO[z] || {}).name || ''), sc2);
    // the page itself
    const c3 = el('div', 'col'), sc3 = el('div', 'scroll'); sc3.dataset.sc = 'bd';
    const m = mobData(z, st.bm), seen = isSeen(bk, z, st.bm), card = el('div', 'card mpage ' + (m ? m.kind : ''));
    if (!m) card.append(el('div', 'note', 'Nothing here yet.'));
    else if (!seen) {
      add(card, add(el('div', 'ttl'), monPortrait(m, false, 'big'), add(el('div'), el('div', 'nm', '???'), el('div', 'sub', `${KIND_NAME[m.kind]} · ${zoneShort(z)}`))));
      card.append(el('div', 'desc', m.kind === 'boss' ? `The guardian of the ${(D.ZONE_INFO[z] || {}).name || 'dimension'}. Face it to fill in this page.`
        : m.kind === 'titan' ? `A titan sleeps in the ${m.lair || 'deep places'}. You can only get there with the right potion.` : m.kind === 'mini' ? `A mini boss rules this dimension. Rumour says it lairs in ${m.lair || 'a hidden den'}.` : 'An unknown creature. Spot it in the wild to fill in this page.'));
    } else {
      const kills = bk.kills[bookKey(z, st.bm)] || 0, nm = el('div', 'nm', m.name); nm.style.color = m.kind === 'boss' ? 'var(--gold)' : '';
      add(card, add(el('div', 'ttl'), monPortrait(m, true, 'big'), add(el('div'), nm, el('div', 'sub', `${KIND_NAME[m.kind] || 'Monster'} · ${zoneShort(z)}`))));
      const chips = el('div', 'chips mchips'); chips.append(elemTag(m.elem));
      if (Array.isArray(m.lvl)) chips.append(el('span', 'chip', m.lvl[0] === m.lvl[1] ? `Lv ${m.lvl[0]}` : `Lv ${m.lvl[0]}–${m.lvl[1]}`));
      if (m.hp != null) chips.append(el('span', 'chip hp', `♥ ${m.hp} HP`)); if (m.atk != null) chips.append(el('span', 'chip atk', `⚔ ${m.atk} ATK`));
      chips.append(el('span', 'chip kc', `Defeated ×${kills}`)); card.append(chips);
      if (m.weak) card.append(add(el('div', 'mline'), el('span', 'note', 'Weak to'), elemTag(m.weak)));
      else if (m.full) card.append(add(el('div', 'mline'), el('span', 'note', 'Weak to'), el('span', 'note', m.elem === 'random' ? 'whatever beats its current element' : 'nothing in particular')));
      if (m.drop) card.append(add(el('div', 'mline'), el('span', 'note', 'Drops'), dropChip(m.drop)));
      if (m.lair) card.append(add(el('div', 'mline'), el('span', 'note', m.kind === 'boss' ? 'Arena' : m.kind === 'titan' ? 'Home' : 'Lair'), el('span', 'stl', m.lair)));
      if (Array.isArray(m.moves) && m.moves.length) {
        card.append(el('div', 'sec', 'Moves'));
        for (const mv of m.moves) {
          const far = mv.range === 'far', row = el('div', 'move');
          add(row, add(el('div', 'mh'), el('b', null, mv.name || 'Attack'), el('span', 'rng ' + (far ? 'far' : 'near'), far ? 'FAR' : 'NEAR')), mv.desc ? el('div', 'note', mv.desc) : null);
          card.append(row);
        }
      }
      if (!m.full) card.append(el('div', 'note', 'More about this creature will appear here soon.'));
    }
    if (!bk.ok) sc3.append(el('div', 'note', 'Creatures you meet are recorded here as you explore.'));
    add(sc3, card); add(c3, el('div', 'col-h', 'Monster page'), sc3);
    add(body, c1, c2, c3);
  }

  // ---------------------------------------------------------------- COMPANION
  // G.pet() -> null (not adopted) or { kind, kindName, name, lvl, maxLvl, xp, need, stage, stageName, elem, desc, stats, abilities, out, treats, trainReady, trainLeft }
  const STAT_NAME = { atk: 'Attack', hp: 'Health', def: 'Armour', speed: 'Speed', crit: 'Critical', heal: 'Healing', range: 'Range', cd: 'Recharge' };
  const getPet = () => (fn('pet') ? safe(() => G.pet(), null) : null);
  function petAct(name, ...args) {
    if (!fn(name)) { say('Not available yet.'); G.sfx('error'); return; }
    let r; try { r = G[name](...args); } catch (e) { console.error(e); r = { ok: false, msg: 'Something went wrong.' }; }
    if (r == null || r === true) r = { ok: true }; else if (r === false) r = { ok: false };
    say(r.msg, r.ok); G.sfx(r.ok ? 'level' : 'error');
    if (r.ok && G.changed) G.changed('pet');
    if (cur) render(); petChip(true);
  }
  // ---------------------------------------------------------------- COMPANION: the companion itself in 3D (drag to turn)
  // Its own small renderer (the Bag's can stay where it is), made the first time the Companion page opens; draws only while it is on screen.
  const PP = { r: null, scene: null, cam: null, spin: null, pet: null, key: '', yaw: 0.6, vel: 0, drag: null, lastDrag: -9, raf: 0, last: 0, w: '', fitH: 1, failed: false, ring: null };
  function ppInit() {
    if (PP.r || PP.failed) return !!PP.r;
    try {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, G.isTouch ? 1.5 : 2)); r.setClearColor(0x000000, 0);
      const c = r.domElement; c.className = 'pet-cv'; c.setAttribute('aria-label', 'Your companion. Drag to turn.');
      const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 30);
      sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3050, 1.6));
      const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 4, 5); sc.add(key);
      const rim = new THREE.DirectionalLight(0xa8c8ff, 1.1); rim.position.set(-3, 2.5, -4); sc.add(rim);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0.8 })); ring.rotation.x = Math.PI / 2;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 })); disc.rotation.x = -Math.PI / 2; disc.position.y = -0.005;
      const spin = new THREE.Group(); sc.add(spin, ring, disc);
      Object.assign(PP, { r, scene: sc, cam, spin, ring, disc });
      c.addEventListener('pointerdown', (e) => { PP.drag = { id: e.pointerId, x: e.clientX }; PP.vel = 0; try { c.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
      c.addEventListener('pointermove', (e) => { if (!PP.drag || PP.drag.id !== e.pointerId) return; const dx = e.clientX - PP.drag.x; PP.drag.x = e.clientX; PP.yaw += dx * 0.014; PP.vel = dx * 0.014 * 60; PP.lastDrag = performance.now(); });
      const up = (e) => { if (PP.drag && PP.drag.id === e.pointerId) { PP.drag = null; PP.lastDrag = performance.now(); } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      return true;
    } catch (e) { PP.failed = true; console.warn('Companion preview unavailable', e); return false; }
  }
  function ppFrame(now) {
    PP.raf = 0;
    const cv = PP.r && PP.r.domElement;
    if (cur !== 'pet' || !cv || !cv.isConnected || document.hidden) return; // stops when the page closes
    PP.raf = requestAnimationFrame(ppFrame);
    const dt = Math.min(0.05, (now - (PP.last || now)) / 1000); PP.last = now;
    const host = cv.parentElement, w = host.clientWidth, h = host.clientHeight;
    if (w < 8 || h < 8) return;
    const fk = w + 'x' + h + ':' + PP.fitH;
    if (fk !== PP.w) { // fit the companion (about fitH tall) and its ring into the box
      PP.w = fk; PP.r.setSize(w, h, false); PP.cam.aspect = w / h;
      const span = Math.max(PP.fitH * 1.45, 2.3 * PP.ringR / Math.max(0.6, w / h)), dist = span / 2 / Math.tan(PP.cam.fov * Math.PI / 360);
      PP.cam.position.set(0, PP.fitH * 0.62 + dist * 0.28, dist); PP.cam.lookAt(0, PP.fitH * 0.45, 0); PP.cam.updateProjectionMatrix();
    }
    if (!PP.drag) {
      if (Math.abs(PP.vel) > 0.01) { PP.yaw += PP.vel * dt; PP.vel *= Math.pow(0.04, dt); }
      if (now - PP.lastDrag > 2500) PP.yaw += dt * 0.45; // slow showcase turn while idle
    }
    PP.spin.rotation.y = PP.yaw;
    if (PP.pet) animatePet(PP.pet, now / 1000, false, 0, { time: now / 1000 });
    PP.r.render(PP.scene, PP.cam);
  }
  // shows the companion in host (returns false when there is no WebGL: the caller keeps the picture)
  function ppStart(host, pet) {
    if (!ppInit()) return false;
    const key = (pet.kind || '') + ':' + (pet.stage || 0);
    if (key !== PP.key || !PP.pet) {
      if (PP.pet) PP.spin.remove(PP.pet);
      try { PP.pet = petModel(pet.kind, pet.stage || 0); } catch (e) { PP.pet = null; return false; }
      PP.key = key; PP.spin.add(PP.pet);
      const b = new THREE.Box3().setFromObject(PP.pet), sz = b.getSize(new THREE.Vector3());
      PP.fitH = Math.max(0.3, sz.y); PP.ringR = Math.max(sz.x, sz.z) * 0.62 + 0.08; PP.ring.scale.setScalar(PP.ringR); PP.disc.scale.setScalar(PP.ringR); PP.w = '';
    }
    PP.ring.material.color.set((D.ELEMENTS[pet.elem] || {}).css || '#ffd75e');
    PP.r.domElement.classList.toggle('away', !pet.out);
    host.prepend(PP.r.domElement);
    if (!PP.raf) { PP.last = 0; PP.raf = requestAnimationFrame(ppFrame); }
    return true;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cur === 'pet' && PP.r && PP.r.domElement.isConnected && !PP.raf) PP.raf = requestAnimationFrame(ppFrame); });

  function pPet(body) {
    const pet = getPet();
    if (!pet) {
      const card = el('div', 'card pet-tease'), row = el('div', 'pet-row');
      for (const k of IC.PET_ORDER) row.append(svgEl(IC.PET_ICONS[k], 'petmini' + (k === IC.HERO_PET[G.P.hero] ? ' mine' : '')));
      add(card, svgEl(IC.PET_EGG, 'egg'), el('div', 'nm', 'A magical companion awaits'),
        el('div', 'desc', 'Adopt a companion at the Companion Grove in the city after defeating King Gloop.'),
        el('div', 'note', 'Companions fight at your side, learn new tricks as they grow, and change shape twice as they level up. Every hero bonds with a different kind.'), row);
      body.classList.add('one'); body.append(card); return;
    }
    const lvl = pet.lvl || 1, maxLvl = pet.maxLvl || lvl, stage = Math.max(0, Math.min(2, pet.stage || 0));
    // left: portrait, level, actions
    const c1 = el('div', 'col'), por = el('div', 'portrait petpor'); por.dataset.elem = pet.elem || 'none';
    add(por, pet.elem ? elemBadge(pet.elem) : null, el('span', 'lv', `Lv ${lvl}`), el('div', 'who', pet.name || pet.kindName || 'Companion'));
    if (!ppStart(por, pet)) por.prepend(svgEl(IC.petIcon(pet.kind || pet.kindName), 'pbig' + (pet.out ? '' : ' away'))); // the 3D companion, else its picture
    const c2 = el('div', 'col'), sc2 = el('div', 'scroll'); sc2.dataset.sc = 'pet2';
    add(sc2, el('div', 'sub', [pet.kindName, pet.stageName].filter(Boolean).join(' · ')));
    sc2.append(lvl >= maxLvl ? pbar(1, 1, 'Max level!') : pbar(pet.xp || 0, pet.need || 1, `Lv ${lvl} · XP ${pet.xp || 0} / ${pet.need || 1}`));
    const stg = el('div', 'stages'); for (let i = 0; i < 3; i++) stg.append(el('i', i <= stage ? 'on' : '')); add(sc2, add(el('div', 'mline'), el('span', 'note', 'Growth'), stg, el('span', 'note', `stage ${stage + 1} of 3`)));
    const sc1 = el('div', 'col petren');
    if (st.rename) {
      const inp = el('input'); inp.maxLength = 12; inp.value = pet.name || ''; inp.placeholder = pet.kindName || 'Name';
      const ok = () => { const v = inp.value.trim(); st.rename = false; if (v && v !== pet.name) petAct('petRename', v); else render(); };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') ok(); if (e.key === 'Escape') { st.rename = false; render(); } });
      add(sc1, inp, add(el('div', 'acts'), btn('Save', 'gold', ok), btn('Cancel', 'plain', () => { st.rename = false; render(); })));
      requestAnimationFrame(() => { try { inp.focus(); inp.select(); } catch (e) { /* ignore */ } });
    }
    const acts = el('div', 'acts petacts'), treats = pet.treats || 0;
    const tb = btn(pet.trainReady ? 'Train' : `Train · ${timeLeft(Math.max(0, Math.ceil(pet.trainLeft || 0)))}`, 'gold', () => petAct('petTrain')); tb.disabled = !pet.trainReady || lvl >= maxLvl;
    const fb = btn(`Feed treat (${treats})`, 'alt', () => petAct('petFeed')); fb.disabled = treats <= 0;
    add(acts, tb, fb, btn(pet.out ? 'Dismiss' : 'Summon', pet.out ? 'plain' : '', () => petAct('petToggle')), btn('Rename', 'plain', () => { st.rename = !st.rename; G.sfx('ui'); render(); }));
    add(c1, por, st.rename ? sc1 : acts);
    // right: tabs (About / Gear / Skills / Aura / Synergy)
    const PP = G.P.pet, tab = PP ? st.petTab || 'about' : 'about', tabs = el('div', 'seg ptabs');
    sc2.dataset.sc = 'pet2' + tab;
    for (const [k, label] of [['about', 'About'], ['gear', 'Gear'], ['skills', 'Skills'], ['aura', 'Aura'], ['syn', 'Synergy']]) {
      const b = btn(label, tab === k ? 'on' : '', () => { st.petTab = k; G.sfx('ui'); render(); }); b.dataset.tab = k;
      if (k === 'skills' && PP && PS.petSpLeft(PP) > 0) b.append(el('i', 'dot'));
      tabs.append(b);
    }
    if (tab === 'about') {
      if (pet.desc) sc2.append(el('div', 'desc', pet.desc));
      const S = pet.stats || {}, keysS = Object.keys(S);
      if (keysS.length) { const sheet = el('div', 'sheet'); for (const k of keysS) sheet.append(add(el('div'), el('span', null, STAT_NAME[k] || cap(k)), el('b', null, typeof S[k] === 'number' ? String(r1(S[k])) : String(S[k])))); add(sc2, el('div', 'sec', 'Stats'), sheet); }
      const abs = Array.isArray(pet.abilities) ? pet.abilities : [];
      if (abs.length) sc2.append(el('div', 'sec', 'Abilities'));
      for (const a of abs) {
        const row = el('div', 'lrow pab' + (a.unlocked ? '' : ' locked')); row.dataset.elem = pet.elem || 'none';
        const ic = typeof a.icon === 'string' && a.icon.trim().startsWith('<svg') ? a.icon : IC.elemIcon(pet.elem);
        add(row, svgEl(ic, 'skic'), add(el('div', 'mid'), el('b', null, a.name || 'Ability'), el('span', 'sub', a.desc || '')), el('span', 'tag', a.unlocked ? 'ON' : `Lv ${a.lvl || '?'}`));
        sc2.append(row);
      }
    } else if (tab === 'gear' && PP) {
      sc2.textContent = '';
      for (const sl of D.PET_GEAR_SLOTS) {
        const e = PP.gear && PP.gear[sl], it = e && D.ITEMS[e.id], row = el('div', 'lrow pgear'); row.dataset.slot = sl;
        if (it) {
          row.style.setProperty('--rc', rar(it).css);
          add(row, icon(e.id), add(el('div', 'mid'), el('b', null, rpg.entryName(e)), el('span', 'sub', `${D.PET_SLOT_NAME[sl]} · ${petStatLines(PS.petEntryStats(e)).join(' · ')}`)),
            btn('Take off', 'plain', () => petAct('petUnequip', sl)));
        } else add(row, el('span', 'cell ghost pslot', D.PET_SLOT_NAME[sl][0]), add(el('div', 'mid'), el('b', null, `No ${D.PET_SLOT_NAME[sl]}`), el('span', 'sub', sl === 'collar' ? 'Collars add attack and crit' : sl === 'vest' ? 'Vests add health and armour' : 'Charms help the Synergy bar and form')));
        sc2.append(row);
      }
      const spare = []; G.P.bag.forEach((b, i) => { if (b && D.ITEMS[b.id] && D.ITEMS[b.id].type === 'petgear') spare.push([b, i]); });
      sc2.append(el('div', 'sec', 'Companion gear in your bag'));
      if (!spare.length) sc2.append(el('div', 'note', 'None yet. Keeper Fen sells Companion gear, bosses drop it, and the Arena Medal shop has the best.'));
      for (const [b, i] of spare) {
        const it = D.ITEMS[b.id], row = el('div', 'lrow pgear'), low = PP.lvl < (it.plvl || 1); row.style.setProperty('--rc', rar(it).css);
        const pb = btn('Put on', 'gold', () => petAct('petEquip', i)); pb.disabled = low;
        add(row, icon(b.id), add(el('div', 'mid'), el('b', null, rpg.entryName(b)), el('span', 'sub' + (low ? ' bad' : ''), low ? `Needs companion level ${it.plvl}` : petStatLines(PS.petEntryStats(b)).join(' · '))), pb);
        sc2.append(row);
      }
      sc2.append(el('div', 'note', 'Brenna the Smith can enhance Companion gear, just like yours.'));
      const bond = PS.bondStats(PP), bl = Object.keys(bond).map((k) => `+${bond[k]}${k === 'crit' ? '%' : ''} ${D.STAT_LABEL[k] || k}`);
      add(sc2, el('div', 'sec', 'Bond bonus for your hero'), el('div', 'note' + (bl.length ? ' good' : ''), bl.length ? (PP.out ? '' : '(only while it is by your side) ') + bl.join(' · ') : 'Your hero gets 25% of the Collar\'s and Vest\'s stats while your Companion is by your side.'));
    } else if (tab === 'skills' && PP) {
      sc2.textContent = '';
      const left = PS.petSpLeft(PP), total = PS.petSpTotal(PP.lvl);
      sc2.append(add(el('div', 'spbox'), el('b', null, `${left}`), el('span', null, ` Pet Skill Points to spend (of ${total})`)));
      const rowFor = (id, name, desc) => {
        const r = PS.rankOf(PP, id), max = PS.RANK_MAX[id], why = PS.rankBlock(PP, id), row = el('div', 'lrow prank' + (why && why.startsWith('Unlocks') ? ' locked' : '')); row.dataset.rank = id;
        const b = btn(r >= max ? 'MAX' : `+ (${PS.rankCost(r)} SP)`, r >= max ? 'plain' : 'gold', () => petAct('petRank', id)); b.disabled = !!why; if (why) b.title = why;
        add(row, add(el('div', 'mid'), el('b', null, name), el('span', 'sub', why && why.startsWith('Unlocks') ? why : desc)), pips(r, max, '#9fe0ff'), b);
        return row;
      };
      const ab = D.COMPANIONS[PP.kind].abilities;
      sc2.append(el('div', 'sec', 'Companion abilities'));
      ab.forEach((a, i) => sc2.append(rowFor('a' + i, a.name, 'Each rank: +12% power, 5% shorter recharge')));
      const fs = PS.formSkills(PP.kind), fi = FORM_INFO[PP.kind];
      sc2.append(el('div', 'sec', `Synergy skills (${fi ? fi.name.split(',')[0] : 'form'})`));
      fs.forEach((k, i) => sc2.append(rowFor('f' + (i + 1), k.name, k.desc + ' Each rank: +15% power.')));
      sc2.append(el('div', 'sec', 'Bond'));
      for (const b of PS.BOND) sc2.append(rowFor(b.id, b.name, b.desc));
      sc2.append(el('div', 'note', `Ranks 1-3 cost 1 SP, ranks 4-5 cost 2 SP. Keeper Fen can give all your Pet SP back for ${PS.respecCost(PP)} coins.`));
    } else if (tab === 'aura' && PP) {
      sc2.textContent = '';
      const tier = PS.petAuraTier(PP.lvl), A = rpg.petAura ? rpg.petAura({ pet: { ...PP, out: true } }) : {};
      sc2.append(el('div', 'note', `${PP.name}'s aura grows as it levels up. It shines in ${(D.ELEMENTS[pet.elem] || {}).name || 'its element'} colours.`));
      PS.PET_AURA.forEach((a, i) => {
        const on = i < tier, row = el('div', 'lrow ptier' + (on ? '' : ' locked') + (i === tier - 1 ? ' cur' : '')); row.dataset.elem = pet.elem || 'none';
        add(row, el('span', 'tag', `Lv ${a.lvl}`), add(el('div', 'mid'), el('b', null, a.name), el('span', 'sub', a.desc)), el('span', 'tag', on ? (i === tier - 1 ? 'NOW' : '✓') : ''));
        sc2.append(row);
      });
      const al = Object.keys(A).filter((k) => A[k]).map((k) => `${STAT_NAME[k] || cap(k)} +${r1(A[k])}`);
      if (al.length) add(sc2, el('div', 'sec', 'Aura bonus for your hero'), el('div', 'note good', al.join(' · ')));
    } else if (tab === 'syn' && PP) {
      sc2.textContent = '';
      const fi = FORM_INFO[PP.kind], info = G.synInfo ? safe(() => G.synInfo(), null) : null, pct = Math.floor(PP.syn || 0);
      add(sc2, el('div', 'sub', fi ? fi.name : 'Synergy form'), pbar(pct, PS.SYN.max, info && info.on ? `Transformed! ${Math.ceil(info.left)} s left` : `Synergy ${pct}%`));
      sc2.append(el('div', 'note', `The Synergy bar fills when monsters hit you and when you hit them. When it is full, tap ${G.isTouch ? 'the Companion button' : 'the Companion button (key T)'} in a fight and ${PP.name} becomes ${fi ? fi.name.split(',')[0] : 'a hero'} for ${Math.round(PS.synDuration(PP))} seconds. It fights by itself and cannot be hurt.`));
      const sheet = el('div', 'sheet');
      for (const [k, v] of [['Form lasts', Math.round(PS.synDuration(PP) * 10) / 10 + ' s'], ['Bar fills', '×' + r1(PS.synFillMul(PP))], ['Hits for', Math.round(PS.formAtkMul(PP) * 100) + '% of yours']]) sheet.append(add(el('div'), el('span', null, k), el('b', null, v)));
      sc2.append(sheet);
      sc2.append(el('div', 'sec', 'Synergy skills'));
      PS.formSkills(PP.kind).forEach((k, i) => { const row = el('div', 'lrow pab'); row.dataset.elem = pet.elem || 'none'; add(row, svgEl(IC.elemIcon(pet.elem), 'skic'), add(el('div', 'mid'), el('b', null, k.name), el('span', 'sub', k.desc)), el('span', 'tag', `${G.isTouch ? '' : (i ? 'U · ' : 'Y · ')}${k.cd}s`)); sc2.append(row); });
      sc2.append(el('div', 'note', 'Not in towns, and not while riding. Keeper Fen\'s Synergy training in the Grove ring fills the bar 5 times faster.'));
    }
    add(c2, tabs, el('div', 'col-h', tab === 'about' ? (pet.name ? `About ${pet.name}` : 'About') : tab === 'gear' ? `${pet.name}'s gear` : tab === 'skills' ? 'Pet Skill Points' : tab === 'aura' ? 'Companion aura' : 'Synergy'), sc2);
    add(body, c1, c2);
  }
  // HUD chip: portrait + level of the companion, next to the hero stats
  const chipEl = $('petChip'); let chipKey = '';
  function petChip(force) {
    if (!chipEl) return;
    const pet = G.P ? getPet() : null, key = pet ? [pet.kind, pet.kindName, pet.name, pet.lvl, pet.out ? 1 : 0, pet.elem, pet.trainReady ? 1 : 0].join('|') : '';
    if (!force && key === chipKey) return; chipKey = key;
    chipEl.classList.toggle('hidden', !pet); if (!pet) { chipEl.textContent = ''; return; }
    chipEl.textContent = ''; chipEl.dataset.elem = pet.elem || 'none'; chipEl.classList.toggle('away', !pet.out); chipEl.classList.toggle('ready', !!pet.trainReady);
    chipEl.title = `${pet.name || pet.kindName || 'Companion'} · level ${pet.lvl || 1}${pet.out ? '' : ' (resting)'}`;
    add(chipEl, svgEl(IC.petIcon(pet.kind || pet.kindName), 'pi'), el('b', null, pet.name || pet.kindName || 'Companion'), el('span', 'lv', 'Lv ' + (pet.lvl || 1)));
  }
  if (chipEl) {
    chipEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    chipEl.addEventListener('click', (e) => { e.stopPropagation(); const A = window.AOD; if (cur || (A && (A.mode !== 'play' || (A.modal && A.modal !== 'menu'))) || (G.P && G.P.down)) return; G.sfx('ui'); open('pet'); });
    setInterval(() => { if (!document.hidden) petChip(false); }, 700);
  }

  // ---------------------------------------------------------------- HUD icons: skill buttons, touch buttons, element switch
  let iconHero = null;
  const setIc = (e, str) => { if (e) { e.classList.add('ico'); e.style.setProperty('--ic', IC.iconUrl(str)); } };
  function dressHud() {
    const hero = G.P && G.P.hero; if (!hero || hero === iconHero) return; iconHero = hero;
    for (let i = 0; i < 4; i++) {
      const b = $('sk' + i); if (!b) continue;
      let ic = b.querySelector('.ic'); if (!ic) { ic = el('span', 'ic'); b.prepend(ic); }
      ic.innerHTML = IC.skillIcon(hero, i);
    }
    setIc($('tAct'), IC.weaponIcon(hero));
  }
  {
    setIc($('tJump'), IC.CONTROL_ICONS.jump); setIc($('tDodge'), IC.CONTROL_ICONS.roll); setIc($('tPot'), IC.CONTROL_ICONS.heal); setIc($('tMount'), IC.CONTROL_ICONS.ride);
    setIc($('tAct'), IC.WEAPON_ICONS.kael);
    const watch = (id, fnc, o) => { const e = $(id); if (!e || !window.MutationObserver) return; fnc(e); new MutationObserver(() => fnc(e)).observe(e, o || { childList: true, characterData: true, subtree: true }); };
    watch('tPot', (e) => { const m = /(\d+)/.exec(e.textContent || ''); const n = m ? m[1] : ''; if (e.dataset.n !== n) e.dataset.n = n; e.classList.toggle('empty', n === '0'); });
    // the label under the hand: 'WAY\nSTONE' -> WAYSTONE, 'HOP OFF' keeps its space
    watch('tUse', (e) => { const t = (e.textContent || '').replace(/\n/g, '').trim(); if (e.dataset.l === t) return; e.dataset.l = t; setIc(e, t === 'TALK' ? IC.CONTROL_ICONS.talk : IC.CONTROL_ICONS.interact); });
    watch('elemBtn', (e) => { const k = e.dataset.elem || 'none'; if (e.dataset.ice !== k) { e.dataset.ice = k; setIc(e, IC.elemIcon(k)); } }, { attributes: true, attributeFilter: ['data-elem'] });
  }

  // ---------------------------------------------------------------- frame: header, tabs, open / close
  // ---------------------------------------------------------------- WARDROBE: skin, hair, outfit, trim and eye colours and a hair style
  // In game it edits P.styles[hero] (saved, sent to the realm); from hero select it edits opts.pending (put on the hero when play starts).
  const STYLE_ROWS = [['skin', 'Skin'], ['hair', 'Hair'], ['hairStyle', 'Hair style'], ['outfit', 'Outfit'], ['trim', 'Trim'], ['eyes', 'Eyes']];
  const zeroStyle = () => Object.fromEntries(STYLE_KEYS.map((k) => [k, 0]));
  const styleHeroKey = () => (opts.hero && D.HEROES[opts.hero] ? opts.hero : G.P.hero);
  const styleOf = (P) => ({ ...zeroStyle(), ...(cleanStyle(P && P.styles && P.styles[P.hero]) || {}) });
  function setPlayerStyle(s) {
    const P = G.P, c = cleanStyle(s);
    if (!P.styles || typeof P.styles !== 'object') P.styles = {};
    if (c) P.styles[P.hero] = c; else delete P.styles[P.hero];
    G.changed('style'); // rebuilds the hero in place (gear kept), saves, and the realm state carries it to other players
  }
  function pStyle(body) {
    const k = styleHeroKey(), h = D.HEROES[k], own = heroColors(k), pending = opts.pending || null;
    // in game the Wardrobe works at the Heroes' Hall mirror only: elsewhere, tell the way (G.wardrobeAway -> null | { lines })
    const away = !pending && G.wardrobeAway ? G.wardrobeAway() : null;
    if (away) {
      const box = el('div', 'pempty wd-away');
      add(box, el('b', null, "Visit the Heroes' Hall mirror to change your style"), ...away.lines.map((l) => el('span', null, l)),
        btn(opts.back ? 'Back to bag' : 'OK', 'gold', () => { G.sfx('ui'); if (opts.back) open(opts.back); else close(); }));
      body.append(box);
      return;
    }
    const s = pending || styleOf(G.P);
    const lookOf = () => (pending ? { elem: h.elem, style: cleanStyle(s) } : rpg.calcStats(G.P).look);
    const c1 = el('div', 'col'), stage = el('div', 'gear wd-stage'); stage.dataset.elem = h.elem;
    add(stage, add(el('div', 'wd-name'), elemBadge(h.elem, true), el('b', null, h.name)), el('div', 'gear-hint wd-hint', 'Drag to turn'));
    c1.append(stage);
    const c2 = el('div', 'col'), sc = el('div', 'scroll wd-rows'); sc.dataset.sc = 'wd';
    const rows = {};
    const mark = () => { for (const key in rows) rows[key].forEach((b, i) => b.classList.toggle('on', s[key] === i)); };
    const apply = (next) => {
      for (const key of STYLE_KEYS) s[key] = next[key] | 0;
      if (!pending) setPlayerStyle(s);
      mark(); if (pvInit()) { pvLook(lookOf(), k); PV.swing = 1; }
    };
    for (const [key, label] of STYLE_ROWS) {
      const row = el('div', 'wd-row'), sw = el('div', 'wd-sw'); rows[key] = [];
      HERO_STYLE[key].forEach((v, i) => {
        let b;
        if (key === 'hairStyle') b = btn(v, 'wd-chip');
        else {
          b = btn('', 'wd-c' + (i ? '' : ' own')); b.style.setProperty('--c', i ? hex(v) : own[key]);
          b.title = i ? `${label} ${i}` : `${h.name}'s own ${label.toLowerCase()}`; b.setAttribute('aria-label', b.title);
        }
        b.addEventListener('click', () => { if (s[key] === i) return; G.sfx('ui'); apply({ ...s, [key]: i }); });
        rows[key].push(b); sw.append(b);
      });
      add(sc, add(row, el('div', 'wd-l', label), sw));
    }
    mark();
    const done = () => { G.sfx('ui'); if (opts.back) open(opts.back); else { const d = opts.done; close(); if (d) d(); } };
    const acts = add(el('div', 'acts'),
      btn('Random', 'alt', () => { G.sfx('equip'); apply(randomStyle()); }),
      btn('Reset', 'plain', () => { G.sfx('ui'); apply(zeroStyle()); }),
      btn(opts.back ? 'Back to bag' : 'Done', 'gold', done));
    add(c2, add(el('div', 'col-h'), el('span', null, pending ? 'Make your hero your own' : 'Other players see your style')), sc, acts);
    add(body, c1, c2);
    pvStart(stage, lookOf(), k);
  }
  // G API: G.style() -> { skin, hair, hairStyle, outfit, trim, eyes } (indexes, 0 = the hero's own)
  //        G.setStyle(partial | null) -> the new style;  G.styleOptions() -> rows with labels and choices ('#rrggbb' colours or hair style names)
  G.style = () => styleOf(G.P);
  G.setStyle = (o) => { setPlayerStyle(o ? { ...styleOf(G.P), ...o } : null); if (cur === 'style') render(); return styleOf(G.P); };
  G.styleOptions = (heroKey) => {
    const own = heroColors(heroKey || G.P.hero);
    return STYLE_ROWS.map(([key, label]) => ({ key, label, choices: HERO_STYLE[key].map((v, i) => (key === 'hairStyle' ? v : i ? hex(v) : own[key])) }));
  };
  G.wardrobe = () => open('style');

  const PANELS = { social: pSocial, account: pAccount, bag: pBag, skills: pSkills, quests: pQuests, guide: pGuide, book: pBook, pet: pPet, shop: pShop, smith: pSmith, wings: pWings, stash: pStash, board: pBoard, farm: pFarm, style: pStyle };
  // panels added by other modules (js/activities.js): render(body, opts), title(opts) -> [title, subtitle]
  const EXTRA_TITLE = {};
  function addPanel(name, renderFn, titleFn) { PANELS[name] = renderFn; if (titleFn) EXTRA_TITLE[name] = titleFn; }
  function titleOf() {
    if (EXTRA_TITLE[cur]) return EXTRA_TITLE[cur](opts);
    const zone = opts.zone != null ? opts.zone : (G.zone ? G.zone() : 0), place = (D.ZONE_INFO[zone] || {}).place || '';
    switch (cur) {
      case 'shop': return [D.NPC_NAMES[opts.npc] || 'Merchant', place];
      case 'smith': return [D.NPC_NAMES[opts.npc] || D.NPC_NAMES.smith || 'The Smith', 'makes your weapon and armour stronger'];
      case 'wings': return [D.NPC_NAMES.wingwright || 'The Wingwright', 'makes your wings grow'];
      case 'stash': return ['Storage chest', ''];
      case 'board': return ['Bounty board', place];
      case 'farm': return ['Farm plot', 'Valley Village'];
      case 'account': return ['Account', ''];
      case 'style': return ['Wardrobe', (D.HEROES[styleHeroKey()] || {}).name || ''];
    }
    return [cap(cur), ''];
  }
  function render() {
    if (!cur) return;
    const P = G.P, keep = {}, keepAt = {};
    // a redraw (a tap on an item, a tab inside the panel) keeps every list where it was; only a newly opened panel starts at the top.
    // Lists with data-sc are matched by name; other scroll boxes by their place in the panel. `fresh` (new page / tab) resets the unnamed ones.
    const where = (n) => { let s = ''; for (; n && n !== root; n = n.parentElement) s = n.className + ':' + Array.prototype.indexOf.call(n.parentElement.children, n) + '/' + s; return s; };
    if (!st.popIn) root.querySelectorAll('*').forEach((n) => { if (n.scrollTop > 0) { if (n.dataset.sc) keep[n.dataset.sc] = n.scrollTop; else if (!fresh) keepAt[where(n)] = n.scrollTop; } });
    root.textContent = ''; root.dataset.panel = cur;
    const firstDraw = st.popIn; st.popIn = false; // only a newly opened panel pops in; later redraws (a tap on an item) must not flash
    const win = el('div', 'pn-win frame' + (firstDraw ? '' : ' again') + (cur === 'social' ? ' small' : cur === 'account' ? ' tiny' : cur === 'style' ? ' small' : '')), hd = el('div', 'pn-head'), body = el('div', 'pn-body pn-' + cur);
    if (cur === 'social') {
      const tabs = el('div', 'pn-tabs');
      for (const [k, label] of [['party', 'Party'], ['nearby', 'Players nearby']]) {
        const b = btn(label, 'pn-tab' + (k === S.tab ? ' on' : ''), () => { if (k !== S.tab) { G.sfx('ui'); S.tab = k; fresh = true; render(); } });
        if (k === 'party' && S.tab !== 'party' && partyNow().invites.length) b.append(el('i', 'dot on'));
        tabs.append(b);
      }
      hd.append(tabs);
    } else if (MAIN_TABS.some((t) => t[0] === cur)) {
      const tabs = el('div', 'pn-tabs');
      for (const [k, label] of MAIN_TABS) {
        const b = btn(label, 'pn-tab' + (k === cur ? ' on' : ''), () => { if (k !== cur) { G.sfx('ui'); open(k); } });
        if ((k === 'skills' && cur !== 'skills' && canSpend(P)) || (k === 'bag' && cur !== 'bag' && hasNew(P)) || (k === 'quests' && cur !== 'quests' && questReady(P).any)) b.append(el('i', 'dot on'));
        tabs.append(b);
      }
      hd.append(tabs);
    } else { const [t, sub] = titleOf(), tt = el('div', 'pn-title', t); if (sub) tt.append(el('small', null, sub)); hd.append(tt); }
    const res = el('div', 'pn-res'), coin = el('span', 'res coin', P.coins), sp = el('span', 'res sp' + (P.sp > 0 ? ' has' : ''), 'SP ' + P.sp);
    if (st.coins != null && st.coins !== P.coins) coin.classList.add('bump'); if (st.sp != null && st.sp !== P.sp) sp.classList.add('bump'); st.coins = P.coins; st.sp = P.sp;
    if (cur !== 'social' && cur !== 'account' && cur !== 'style') res.append(coin); if (['bag', 'skills', 'quests', 'board'].includes(cur)) res.append(sp); if ((cur === 'bag' && P.tickets > 0) || cur === 'fair') res.append(el('span', 'res tix', '🎟 ' + (P.tickets | 0))); // Castle Fair tickets (js/fair.js)
    const x = btn('✕', 'plain pn-x', () => { G.sfx('ui'); close(); }); x.setAttribute('aria-label', 'Close');
    add(hd, res, x); add(win, hd, body); root.append(win);
    try { PANELS[cur](body, opts); } catch (err) { console.error('UI panel "' + cur + '" failed', err); body.append(el('div', 'note bad', 'Something went wrong showing this screen.')); }
    root.querySelectorAll('[data-sc]').forEach((n) => { if (keep[n.dataset.sc]) n.scrollTop = keep[n.dataset.sc]; });
    if (Object.keys(keepAt).length) root.querySelectorAll('*').forEach((n) => { if (!n.dataset.sc) { const v = keepAt[where(n)]; if (v) n.scrollTop = v; } });
    fresh = false;
  }
  function open(name, o) {
    if (!PANELS[name] || !G.P) return;
    cur = name; opts = o || {}; sel = null; st.popIn = true; st.claim = null; st.pclaim = null; st.ch = null; if (name === 'quests') st.q = (o && o.tab) || 'story'; st.pop = null; st.coins = null; st.sp = null; fresh = true;
    if (name === 'bag') { newIds = newSince(G.P); bagSeen = snapshot(G.P); st.swap = null; }
    if (name === 'shop') st.shop = 'buy';
    if (name === 'guide') st.gtab = opts.tab === 'notes' ? 'notes' : 'guide';
    if (name === 'guide' && opts.page) { const gi = (D.GUIDE || []).findIndex((pg) => pg.title === opts.page); if (gi >= 0) st.guide = gi; }
    if (name === 'account') st.reset = false;
    if (name === 'social') { const pt = partyNow(); S.pid = opts.pid != null ? opts.pid : null; S.scrolled = false; S.tab = opts.tab || (S.pid != null ? (pt.members.some((m) => String(m.pid) === String(S.pid)) ? 'party' : 'nearby') : (pt.members.length > 1 || pt.invites.length ? 'party' : 'nearby')); }
    root.classList.remove('hidden'); document.body.classList.add('ui-open'); guardTap();
    clearInterval(farmTimer); farmTimer = name === 'farm' ? setInterval(() => { if (cur === 'farm' && !pressing && !root.querySelector('.armed')) render(); }, 5000)
      : name === 'social' ? setInterval(() => { if (cur === 'social' && !pressing && !root.querySelector('.armed') && !root.contains(document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement : null)) render(); }, 2000)
      : name === 'pet' ? setInterval(() => { if (cur !== 'pet' || pressing || st.rename || root.querySelector('.armed')) return; const p = getPet(); if (p && !p.trainReady && p.trainLeft > 0) render(); }, 1000) : 0;
    st.rename = false;
    render();
    if (G.onOpen) G.onOpen(name);
    badges();
  }
  function close() {
    if (!cur) return;
    cur = null; sel = null; clearInterval(farmTimer); farmTimer = 0;
    root.classList.add('hidden'); root.textContent = ''; document.body.classList.remove('ui-open');
    if (G.onClose) G.onClose();
    badges();
  }
  // A screen opened by a touch that is still going on (the TALK / USE button acts on pointerdown) must not get that
  // same touch's click: the browser sends it to whatever is now under the finger, the dark backdrop (it closed the
  // screen at once) or a button of the new screen. guardTap() eats that one click; the next touch disarms it.
  let tapDown = false, eatUntil = 0, pressing = false; // pressing: the timed redraws below wait, so they never pull a button from under a finger
  window.addEventListener('pointerdown', () => { tapDown = true; pressing = true; eatUntil = 0; }, true);
  window.addEventListener('pointerup', () => { pressing = false; }, true);
  window.addEventListener('pointercancel', () => { tapDown = false; pressing = false; }, true); // a scroll or drag: no click follows
  window.addEventListener('click', (e) => {
    const eat = eatUntil && performance.now() < eatUntil; tapDown = false; eatUntil = 0;
    if (eat) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  function guardTap() { if (tapDown) eatUntil = performance.now() + 800; }
  // nothing that happens on a panel may reach the game underneath
  for (const ev of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu', 'wheel', 'touchstart', 'touchmove']) root.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'click' && e.target === root) { G.sfx('ui'); close(); } }, { passive: true });
  window.addEventListener('keydown', (e) => { if (cur && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);

  // ---------------------------------------------------------------- notification dots
  const snapshot = (P) => { const m = new Map(); for (const e of P.bag) if (e) m.set(e.id, (m.get(e.id) || 0) + e.n); return m; };
  function newSince(P) { const out = new Set(); if (!bagSeen) return out; for (const [id, n] of snapshot(P)) if (n > (bagSeen.get(id) || 0)) out.add(id); return out; }
  const hasNew = (P) => newSince(P).size > 0;
  function setDot(id, on) { const b = $(id), d = b && b.querySelector('.dot'); if (d) d.classList.toggle('on', !!on); }
  function badges() {
    const P = G.P; if (!P || !P.bag) return;
    if (!bagSeen || cur === 'bag') bagSeen = snapshot(P);
    else { const now = snapshot(P); for (const [id, n] of bagSeen) { const m = now.get(id) || 0; if (m < n) { if (m) bagSeen.set(id, m); else bagSeen.delete(id); } } }   // used-up items do not count as "seen" any more
    setDot('bSkills', canSpend(P)); setDot('bBag', hasNew(P)); const qb = $('quest'); if (qb) qb.classList.toggle('ready', questReady(P).any);
    dressHotbar(); dressHud(); petChip(false);
  }

  // ---------------------------------------------------------------- hotbar polish: pixel icons, keep the chosen slot in view on phones
  const hb = $('hotbar');
  function dressHotbar() {
    if (!hb) return; const P = G.P, wid = P && P.equip && P.equip.weapon ? P.equip.weapon.id : '';
    for (const s of hb.children) {
      const t = s.childNodes.length === 1 && s.firstChild.nodeType === 3 ? s.textContent : '';
      if (t === '⚔' && wid) { s.textContent = ''; s.dataset.ic = wid; s.append(icon(wid)); }
      else if (t === '⛏') { s.textContent = ''; s.dataset.ic = 'dig'; s.append(icon('dig')); }
      else if (s.dataset.ic && s.dataset.ic !== 'dig' && wid && s.dataset.ic !== wid && s.firstChild) { s.dataset.ic = wid; s.replaceChild(icon(wid), s.firstChild); }
    }
  }
  if (hb && window.MutationObserver) new MutationObserver(() => { dressHotbar(); const s = hb.querySelector('.slot.sel'); if (s && hb.scrollWidth > hb.clientWidth) hb.scrollLeft = s.offsetLeft - (hb.clientWidth - s.offsetWidth) / 2; }).observe(hb, { childList: true });

  // ---------------------------------------------------------------- tips: Quill shows them now (js/lessons.js FACTS)
  function tip(key) { if (G.P) cev('fact', { key }); }
  const tipSeen = (key) => !!(G.P && G.P.coach && G.P.coach.did && G.P.coach.did['fact:' + key]);

  // ---------------------------------------------------------------- hero select
  function showSelect(cb, o = {}) {
    const box = $('select'); if (!box) return; box.textContent = ''; box.classList.remove('hidden');
    const order = D.HERO_ORDER, taken = o.taken || [];
    let chosen = o.current && D.HEROES[o.current] ? o.current : order.find((k) => !taken.includes(k)) || order[0];
    const pend = {}; // hero -> Wardrobe style picked here, put on the new hero when play starts
    const mx = (k) => Math.max(...order.map((h) => D.HEROES[h][k] || 0));
    const grid = el('div', 'sel-grid'), info = el('div', 'sel-info frame'), cards = {};
    const portrait = (k) => { try { return G.portrait(k) || ''; } catch (e) { return ''; } };
    function drawInfo() {
      const h = D.HEROES[chosen]; info.textContent = ''; info.dataset.elem = h.elem;
      const sc = el('div', 'scroll'), h3 = el('h3', null, h.name); h3.append(elemBadge(h.elem));
      const chips = el('div', 'chips'); add(chips, el('span', 'chip', h.role), el('span', 'chip', 'Weapon: ' + h.weapon));
      if (h.startWings) chips.append(el('span', 'chip', 'Born with wings: double jump')); if (h.swim) chips.append(el('span', 'chip', 'Strong swimmer')); if (h.mine) chips.append(el('span', 'chip', 'Fast digger')); if (h.def) chips.append(el('span', 'chip', 'Heavy armour'));
      add(sc, h3, el('div', 't', h.title), el('div', 'blurb', h.blurb), chips);
      for (const [k, label, cls] of [['hp', 'Health', ''], ['atk', 'Attack', 'atk'], ['speed', 'Speed', 'spd']]) { const row = el('div', 'sbar ' + cls), f = el('i'); f.style.width = Math.round((h[k] || 0) / mx(k) * 100) + '%'; add(row, label, add(el('div'), f)); sc.append(row); }
      if (h.trait) { const c = el('div', 'sel-sk trait'); add(c, add(el('span', 'slotn'), '✦'), el('b', null, h.trait.name), el('span', 'd', h.trait.desc), el('span', 'src', 'Hero trait: always on')); sc.append(c); }
      h.skills.forEach((s, i) => { const c = el('div', 'sel-sk' + (s.ult ? ' ult' : '')); add(c, add(el('span', 'slotn'), svgEl(IC.skillIcon(chosen, i)), s.ult ? 'ULT' : String(i + 1)), el('b', null, s.name), el('span', 'd', s.desc), el('span', 'src', D.SKILL_SOURCE[i])); sc.append(c); });
      const go = btn(`Play as ${h.name}`, 'gold', () => {
        G.sfx('level'); box.classList.add('hidden'); const k = chosen, ps = cleanStyle(pend[k]); cb(k);
        if (ps && G.P && G.P.hero === k) { G.P.styles = { [k]: ps }; G.changed('style'); }
      });
      const look = btn(cleanStyle(pend[chosen]) ? 'Change look ✓' : 'Change look', 'alt wd-open', () => { G.sfx('ui'); open('style', { hero: chosen, pending: pend[chosen] || (pend[chosen] = zeroStyle()), done: drawInfo }); });
      add(info, sc, look, go);
    }
    for (const k of order) {
      const h = D.HEROES[k], c = el('div', 'hcard' + (k === chosen ? ' sel' : '') + (taken.includes(k) ? ' taken' : '')); c.dataset.k = k; c.dataset.elem = h.elem;
      const src = portrait(k); if (src) { const img = el('img'); img.alt = ''; img.src = src; c.append(img); }
      add(c, elemBadge(h.elem, true), el('span', null, h.name));
      c.addEventListener('click', () => { if (taken.includes(k)) { G.sfx('error'); G.toast(`${h.name} is already one of your characters. Pick a new hero!`); return; } if (chosen === k) return; cards[chosen].classList.remove('sel'); chosen = k; c.classList.add('sel'); G.sfx('ui'); drawInfo(); });
      cards[k] = c; grid.append(c);
    }
    drawInfo();
    add(box, el('h2', null, taken.length ? 'Choose a new hero' : 'Choose your hero'), add(el('div', 'sel-wrap'), grid, info));
  }

  // ================================================================ MMO: login / account, chat, party + players, voice
  const UIC = IC.UI_ICONS;
  const isFn = (f) => typeof f === 'function';
  const gcall = (name, ...a) => { try { return isFn(G[name]) ? G[name](...a) : undefined; } catch (e) { console.error('G.' + name + ' failed', e); return undefined; } };
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  const heroName = (k) => (D.HEROES[k] || {}).name || 'Hero';
  const NET_MSG = 'Could not reach the game server. Check the internet and try again.';
  const later = (v) => Promise.resolve(v);
  function portraitEl(hero, extra) {
    const d = el('span', 'por'); d.dataset.elem = (D.HEROES[hero] || {}).elem || 'none';
    let src = ''; try { src = hero && G.portrait ? G.portrait(hero) || '' : ''; } catch (e) { src = ''; }
    if (src) { const i = el('img'); i.alt = ''; i.src = src; d.append(i); } else d.append(svgEl(hero ? IC.weaponIcon(hero) : UIC.account));
    if (extra) d.append(extra);
    return d;
  }
  const iconBtn = (svgStr, label, cls, fn) => { const b = btn('', cls, fn); b.append(svgEl(svgStr)); if (label) b.append(label); return b; };
  // the screen behind is busy with something modal: do not pop a panel over it
  const busyScreen = () => ['dialog', 'menu', 'mapview', 'cut', 'select'].some((id) => { const e = $(id); return e && !e.classList.contains('hidden'); });

  // ---------------------------------------------------------------- title screen: log in / create account / welcome back
  const A = { mode: lsGet('aod_last_user') ? 'login' : 'create', state: 'idle', user: null, save: null, busy: false, msg: '', bad: false, show: false, vals: { u: lsGet('aod_last_user') || '', p: '', c: '' }, at: 0 };
  const tbox = $('titleBox'), titleEl = $('title');
  const USER_RE = /^[A-Za-z0-9_]{3,16}$/;
  function authShow() {
    if (!tbox) return;
    const now = performance.now(); if (now - A.at < 400 && A.state !== 'idle') return; A.at = now;
    A.msg = ''; A.busy = false;
    if (!G.auth || !isFn(G.auth.resume)) { A.state = 'none'; renderAuth(); return; }
    A.state = 'wait'; renderAuth();
    later().then(() => G.auth.resume()).then((r) => {
      if (r && r.ok) { A.user = r.user || A.user; A.save = r.save || null; A.pick = null; A.state = 'welcome'; }
      else { A.state = 'form'; if (r && (r.err === 'offline' || r.err === 'server')) { A.msg = NET_MSG; A.bad = true; } } // say why, instead of a bare login form
      renderAuth();
    }, () => { A.state = 'form'; A.msg = NET_MSG; A.bad = true; renderAuth(); });
  }
  function renderAuth() {
    if (!tbox) return; tbox.textContent = ''; if (titleEl) titleEl.classList.remove('wchars');
    if (A.state === 'wait') { tbox.append(add(el('div', 'frame auth-wait'), el('span', 'spin'), 'Checking your account…')); return; }
    if (A.state === 'none') { // main.js has no accounts yet: keep the game playable through the old Solo button
      const c = el('div', 'frame welcome'), go = btn('Play', 'gold enter', () => { const b = $('bSolo'); if (b) b.click(); });
      add(c, add(el('div', 'who'), el('h2', null, 'Adventure awaits!'), el('div', 'sv', 'Accounts are not switched on yet.')), go); tbox.append(c); return;
    }
    if (A.state === 'welcome') { tbox.append(welcomeCard()); return; }
    tbox.append(authForm());
  }
  // welcome back: the account's characters (one per hero) to continue, or a new character with a hero not used yet
  const fmtN = (n) => Math.round(n).toLocaleString('en-US');
  function welcomeCard() {
    const chars = gAuth('chars') || [], c = el('div', 'frame welcome' + (chars.length ? ' multi' : '')), who = el('div', 'who'), s = A.save;
    const out = btn('Not you? Log out', 'out', () => { G.sfx('ui'); doLogout(); });
    const enter = (o, label) => {
      const go = btn(label, 'gold enter', () => {
        if (A.busy) return; A.busy = true; go.disabled = true; go.textContent = ''; add(go, el('span', 'spin'), o.fresh ? 'Getting ready…' : 'Entering…');
        later().then(() => gAuth('enter', o)).then((r) => { if (r && r.ok === false) { A.busy = false; A.msg = r.msg || 'Could not enter the world.'; renderAuth(); } },
          () => { A.busy = false; renderAuth(); });
        setTimeout(() => { if (A.busy) { A.busy = false; if (titleEl && !titleEl.classList.contains('hidden')) renderAuth(); } }, 8000);
      });
      return go;
    };
    if (!chars.length) { // no character yet (or an older server): the single-hero card
      if (s && s.hero) c.append(portraitEl(s.hero)); else c.append(add(el('span', 'por'), svgEl(UIC.account)));
      const sv = el('div', 'sv');
      if (s && s.hero) add(sv, 'Your hero: ', el('b', null, heroName(s.hero)), `, level ${s.level || 1}`); else sv.textContent = 'No hero yet: you will choose one next!';
      add(who, el('div', 'hi', 'Welcome back,'), el('h2', null, `${A.user || 'Hero'}!`), sv, out);
      if (A.msg) who.append(el('div', 'auth-msg bad', A.msg));
      add(c, who, enter({}, 'Enter the world')); return c;
    }
    const all = D.HERO_ORDER.length, left = all - chars.length;
    if (!A.pick || (A.pick !== 'new' && !chars.some((x) => x.hero === A.pick))) A.pick = (chars.find((x) => x.active) || chars[0]).hero;
    add(who, add(el('div', 'whead'), el('h2', null, `Welcome back, ${A.user || 'Hero'}!`), out));
    const strip = el('div', 'chars');
    for (const ch of chars) {
      const k = el('button', 'char' + (A.pick === ch.hero ? ' sel' : '')); k.type = 'button'; k.dataset.elem = (D.HEROES[ch.hero] || {}).elem || 'none';
      add(k, portraitEl(ch.hero), el('b', 'nm', heroName(ch.hero)), el('span', 'lv', `Level ${ch.lv}`),
        add(el('span', 'st'), el('i', null, '📖'), `${ch.journal[0]}/${ch.journal[1]}`), add(el('span', 'st'), el('i', null, '💰'), fmtN(ch.worth)));
      k.title = `${heroName(ch.hero)}: level ${ch.lv}, ${ch.journal[0]} of ${ch.journal[1]} journal stickers, net worth ${fmtN(ch.worth)} coins`;
      k.addEventListener('click', () => { if (A.busy || A.pick === ch.hero) return; G.sfx('ui'); A.pick = ch.hero; A.msg = ''; renderAuth(); });
      strip.append(k);
    }
    if (left > 0) {
      const k = el('button', 'char new' + (A.pick === 'new' ? ' sel' : '')); k.type = 'button';
      add(k, add(el('span', 'por plus'), '+'), el('b', 'nm', 'New character'), el('span', 'lv', `${left} hero${left === 1 ? '' : 'es'} left`));
      k.addEventListener('click', () => { if (A.busy || A.pick === 'new') return; G.sfx('ui'); A.pick = 'new'; A.msg = ''; renderAuth(); });
      strip.append(k);
    }
    who.append(strip);
    if (A.msg) who.append(el('div', 'auth-msg bad', A.msg));
    const go = A.pick === 'new' ? enter({ fresh: true }, '+ New character') : enter({ hero: A.pick }, `▶ Play as ${heroName(A.pick)}`);
    const key = add(el('div', 'key'), add(el('span'), el('i', null, '📖'), 'Journal stickers'), add(el('span'), el('i', null, '💰'), 'Worth in coins')); // what the card icons mean
    add(c, who, add(el('div', 'wfoot'), key, go));
    if (titleEl) titleEl.classList.add('wchars'); // short screens make room: smaller logo, no crest (index.html)
    requestAnimationFrame(() => { const sel = strip.querySelector('.sel'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    return c;
  }
  const gAuth = (fnName, ...a) => (G.auth && isFn(G.auth[fnName]) ? G.auth[fnName](...a) : undefined);
  function doLogout() {
    A.state = 'wait'; renderAuth();
    later().then(() => gAuth('logout')).catch(() => {}).then(() => { A.user = null; A.save = null; A.mode = 'login'; A.vals.p = A.vals.c = ''; A.state = 'form'; A.msg = ''; renderAuth(); });
  }
  function authForm() {
    const card = el('div', 'auth frame'), create = A.mode === 'create';
    const tabs = el('div', 'auth-tabs');
    for (const [k, label] of [['login', 'Log in'], ['create', 'Create account']]) tabs.append(btn(label, k === A.mode ? 'on' : '', () => { if (A.busy || A.mode === k) return; G.sfx('ui'); A.mode = k; A.msg = ''; A.vals.c = ''; renderAuth(); }));
    const form = el('form'); form.noValidate = true; form.autocomplete = 'on';
    const field = (label, key, type, ac, ph) => {
      const l = el('label', null, label), i = el('input'); i.type = type; i.value = A.vals[key]; i.autocomplete = ac; i.placeholder = ph; i.spellcheck = false;
      i.setAttribute('autocapitalize', 'off'); i.setAttribute('autocorrect', 'off'); i.dataset.k = key; if (key === 'u') i.maxLength = 16; else i.maxLength = 64;
      i.addEventListener('input', () => { A.vals[key] = i.value; i.classList.remove('bad'); });
      if (type === 'password') { const w = el('span', 'pw'), eye = btn('', 'eye'); eye.setAttribute('aria-label', 'Show password'); eye.append(svgEl(UIC.eye)); eye.tabIndex = -1;
        eye.addEventListener('click', () => { const show = form.querySelector('input[data-k="p"]').type === 'password'; form.querySelectorAll('.pw input').forEach((x) => { x.type = show ? 'text' : 'password'; }); form.querySelectorAll('.pw .eye').forEach((x) => { x.firstChild.replaceWith(svgEl(show ? UIC.eyeOff : UIC.eye)); x.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); }); });
        add(l, add(w, i, eye)); } else l.append(i);
      return l;
    };
    const fields = add(el('div', 'auth-fields'), field('Hero name', 'u', 'text', 'username', 'e.g. StarRider_7'), field('Password', 'p', 'password', create ? 'new-password' : 'current-password', '6 or more'),
      create && field('Password again', 'c', 'password', 'new-password', 'same again'));
    const go = el('button', 'gold big', create ? 'Create account' : 'Log in'); go.type = 'submit';
    const msg = el('div', 'auth-msg' + (A.msg ? (A.bad ? ' bad' : ' good') : ''), A.msg || (create ? '3–16 letters, numbers or _' : ''));
    add(form, fields, add(el('div', 'auth-go'), go, msg));
    if (create) form.append(el('div', 'auth-safe', 'Tip: pick a fun hero name, not your real name. Keep your password a secret, even from friends.'));
    const say2 = (t, bad, key) => { msg.textContent = t; msg.className = 'auth-msg' + (bad ? ' bad' : ' good'); A.msg = t; A.bad = bad; if (key) { const i = form.querySelector(`input[data-k="${key}"]`); if (i) { i.classList.add('bad'); i.focus(); } } };
    form.addEventListener('submit', (e) => {
      e.preventDefault(); if (A.busy) return;
      const u = A.vals.u.trim(), p = A.vals.p, c = A.vals.c;
      if (!u) return say2('Type your hero name first.', true, 'u');
      if (!USER_RE.test(u)) return say2('Hero names use 3 to 16 letters, numbers or _ (no spaces).', true, 'u');
      if (p.length < 6) return say2('Passwords need at least 6 characters.', true, 'p');
      if (create && p !== c) return say2('The two passwords do not match. Try typing them again.', true, 'c');
      if (!G.auth || !isFn(G.auth[create ? 'register' : 'login'])) return say2('Accounts are not ready yet. Please try again later.', true);
      A.busy = true; form.querySelectorAll('input, button').forEach((x) => { x.disabled = true; }); go.textContent = ''; add(go, el('span', 'spin'), create ? 'Creating…' : 'Logging in…'); say2('', false);
      later().then(() => G.auth[create ? 'register' : 'login'](u, p)).then((r) => {
        A.busy = false;
        if (r && r.ok && (gAuth('chars') || []).length) { lsSet('aod_last_user', u); A.user = r.user || u; A.save = r.save || null; A.vals.p = A.vals.c = ''; A.msg = ''; A.pick = null; A.state = 'welcome'; G.sfx('level'); renderAuth(); }
        else if (r && r.ok) { lsSet('aod_last_user', u); A.user = u; A.vals.p = A.vals.c = ''; A.msg = r.msg || (create ? 'Account created!' : 'Welcome back!'); A.bad = false; G.sfx('level'); renderAuth(); later().then(() => gAuth('enter')).catch((err) => console.error(err)); }
        else { A.msg = (r && r.msg) || 'That did not work. Please try again.'; A.bad = true; G.sfx('error'); renderAuth(); }
      }, () => { A.busy = false; A.msg = NET_MSG; A.bad = true; G.sfx('error'); renderAuth(); });
    });
    add(card, tabs, form);
    return card;
  }
  if (titleEl && window.MutationObserver) { let vis = !titleEl.classList.contains('hidden'); new MutationObserver(() => { const v = !titleEl.classList.contains('hidden'); if (v && !vis) authShow(); vis = v; }).observe(titleEl, { attributes: true, attributeFilter: ['class'] }); if (vis) authShow(); }

  // ---------------------------------------------------------------- party helpers
  function partyNow() { const p = gcall('party'); return { members: p && Array.isArray(p.members) ? p.members : [], leader: !!(p && p.leader), invites: p && Array.isArray(p.invites) ? p.invites : [] }; }
  let inParty = false;
  const checkParty = () => { inParty = partyNow().members.length > 1; return inParty; };
  function pidByName(name) {
    if (!name) return null;
    for (const m of partyNow().members) if (m.name === name) return m.pid;
    for (const p of gcall('players') || []) if (p.name === name) return p.pid;
    return null;
  }
  function openSocialOn(name, pid) {
    if (pid == null) pid = pidByName(name);
    if (busyScreen() || !G.P) return;
    G.sfx('ui'); open('social', { pid, name });
  }

  // ---------------------------------------------------------------- chat
  const CH_NAME = { say: 'Nearby', party: 'Party', world: 'World' };
  const QUICK = ['Hi!', 'Follow me!', 'Need help!', 'Thanks!', 'Good game!', 'Over here!'];
  const C = { view: 'all', send: 'say', lines: [], open: false, idleT: 0, last: 0, unread: {} };
  const chatBox = $('chat'), chatLog = $('chatLog'), chatTabs = $('chatTabs'), chatForm = $('chatForm'), chatIn = $('chatIn'), chatCh = $('chatCh'), sheet = $('chatSheet'), bChat = $('bChat'), bMic = $('bMic');
  if (bChat) { bChat.append(svgEl(UIC.chat), el('i', 'dot')); bChat.addEventListener('click', () => { G.sfx('ui'); if (C.open) chatClose(); else chatOpen(); }); }
  if ($('chatSend')) $('chatSend').append(svgEl(UIC.send));
  function prefs() { const p = gcall('chatPrefs'); return p && typeof p === 'object' ? { world: p.world !== false } : { world: lsGet('aod_chat_world') !== '0' }; }
  function setPrefs(o) { if (isFn(G.setChatPrefs)) gcall('setChatPrefs', o); else if ('world' in o) lsSet('aod_chat_world', o.world ? '1' : '0'); chatTabsDraw(); chatRedraw(); }
  const chanOk = (ch) => ch === 'say' || (ch === 'party' && inParty) || (ch === 'world' && prefs().world);
  const shows = (o) => C.view === 'all' || o.ch === C.view || o.ch === 'system';
  function chatTabsDraw() {
    if (!chatTabs) return; chatTabs.textContent = '';
    if (!chanOk(C.view) && C.view !== 'all') C.view = 'all';
    if (!chanOk(C.send)) C.send = 'say';
    for (const [k, label] of [['all', 'All'], ['say', 'Nearby'], ['party', 'Party'], ['world', 'World']]) {
      if (k !== 'all' && !chanOk(k)) continue;
      const b = btn(label, (C.view === k ? 'on' : '') + (C.unread[k] && C.view !== k ? ' new' : ''), () => { C.view = k; C.unread[k] = 0; if (k !== 'all') C.send = k; G.sfx('ui'); chatTabsDraw(); chatRedraw(); chatChDraw(); wake(); });
      b.dataset.ch = k; chatTabs.append(b);
    }
  }
  function lineEl(o) {
    const d = el('div', 'cl c-' + o.ch + (o.me ? ' me' : ''));
    if (o.ch === 'party' || o.ch === 'world') d.append(el('span', 'ch', CH_NAME[o.ch]));
    if (o.name && o.ch !== 'system') {
      const n = el('span', 'nm', o.name);
      if (!o.me) { n.setAttribute('role', 'button'); n.addEventListener('click', (e) => { e.stopPropagation(); openSocialOn(o.name, o.pid); }); }
      d.append(n);
    }
    d.append(document.createTextNode(o.m));
    return d;
  }
  function chatRedraw() { if (!chatLog) return; chatLog.textContent = ''; for (const o of C.lines.filter(shows).slice(-30)) chatLog.append(lineEl(o)); }
  function wake() {
    if (!chatBox) return; chatBox.classList.remove('idle'); clearTimeout(C.idleT);
    C.idleT = setTimeout(() => { if (!C.open) chatBox.classList.add('idle'); }, 9000);
  }
  function chatAdd(o) {
    if (!o || o.m == null) return;
    const ch = ['say', 'party', 'world', 'system'].includes(o.ch) ? o.ch : 'say';
    const m = String(o.m).replace(/\s+/g, ' ').trim().slice(0, 200); if (!m) return;
    if (ch === 'world' && !prefs().world) return;
    const pid = o.pid != null ? o.pid : (o.me || ch === 'system' ? null : pidByName(o.name));
    if (!o.me && pid != null && gcall('muted', pid)) return;
    const line = { ch, name: o.name ? String(o.name).slice(0, 20) : '', m, me: !!o.me, pid };
    C.lines.push(line); if (C.lines.length > 80) C.lines.shift();
    if (chatLog && shows(line)) { chatLog.append(lineEl(line)); while (chatLog.childElementCount > 30) chatLog.firstChild.remove(); }
    else if (ch !== 'system') { C.unread[ch] = 1; chatTabsDraw(); }
    if (!o.me && bChat && !C.open && (ch === 'party' || ch === 'say')) { const d = bChat.querySelector('.dot'); if (d) d.classList.add('on'); }
    wake();
  }
  function chatSend(ch, text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!t) return false;
    const now = performance.now(); if (now - C.last < 700) return false; C.last = now;
    if (!chanOk(ch)) ch = 'say';
    if (!isFn(G.chat)) { chatAdd({ ch: 'system', m: 'Chat is not connected yet.' }); return false; }
    gcall('chat', ch, t); return true;
  }
  function chatChDraw() { if (!chatCh) return; chatCh.textContent = CH_NAME[C.send] + ' ▾'; chatCh.className = 'plain c-' + C.send; chatCh.title = 'Change channel (Tab)'; }
  function cycleCh() { const o = ['say', 'party', 'world'].filter(chanOk); C.send = o[(o.indexOf(C.send) + 1) % o.length] || 'say'; chatChDraw(); if (sheet && !sheet.classList.contains('hidden')) sheetDraw(); }
  if (chatCh) chatCh.addEventListener('click', () => { G.sfx('ui'); cycleCh(); if (chatIn) chatIn.focus(); });
  if (chatForm) chatForm.addEventListener('submit', (e) => { e.preventDefault(); chatSend(C.send, chatIn.value); chatClose(); });
  if (chatIn) chatIn.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chatClose(); }
    else if (e.key === 'Tab') { e.preventDefault(); cycleCh(); }
  });
  function chatOpen(ch) {
    if (ch && chanOk(ch)) C.send = ch;
    checkParty(); chatTabsDraw(); C.open = true; wake(); if (chatBox) chatBox.classList.add('open');
    const d = bChat && bChat.querySelector('.dot'); if (d) d.classList.remove('on');
    if (G.isTouch) { sheetDraw(); sheet.classList.remove('hidden'); return; }
    if (!chatForm) return;
    chatChDraw(); chatForm.classList.remove('hidden');
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* fine */ }
    setTimeout(() => chatIn.focus(), 0);
  }
  function chatClose() {
    C.open = false; if (chatBox) chatBox.classList.remove('open');
    if (chatForm) { chatForm.classList.add('hidden'); chatIn.value = ''; chatIn.blur(); }
    if (sheet) { const i = sheet.querySelector('input'); if (i) i.blur(); sheet.classList.add('hidden'); sheet.textContent = ''; }
    wake();
  }
  function sheetDraw() {
    if (!sheet) return; const keep = sheet.querySelector('input'), val = keep ? keep.value : ''; sheet.textContent = '';
    const seg = el('div', 'seg');
    for (const k of ['say', 'party', 'world']) { const b = btn(CH_NAME[k], (C.send === k ? 'on ' : '') + 'c-' + k, () => { C.send = k; G.sfx('ui'); sheetDraw(); }); b.disabled = !chanOk(k); seg.append(b); }
    const x = btn('✕', 'plain x', () => { G.sfx('ui'); chatClose(); }); x.setAttribute('aria-label', 'Close chat');
    const f = el('form', 'row'), i = el('input'); i.maxLength = 120; i.placeholder = `Message to ${CH_NAME[C.send]}…`; i.value = val; i.spellcheck = false; i.setAttribute('enterkeyhint', 'send'); i.autocomplete = 'off';
    const sb = btn('', 'send'); sb.type = 'submit'; sb.append(svgEl(UIC.send)); sb.setAttribute('aria-label', 'Send');
    f.addEventListener('submit', (e) => { e.preventDefault(); if (chatSend(C.send, i.value)) chatClose(); });
    const q = el('div', 'quick'); for (const t of QUICK) q.append(btn(t, '', () => { G.sfx('ui'); chatSend(C.send, t); chatClose(); }));
    add(sheet, add(el('div', 'row'), seg, x), add(f, i, sb), q);
  }
  if (sheet) for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) sheet.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  chatTabsDraw(); chatChDraw(); wake();

  // ---------------------------------------------------------------- party invites (toast cards)
  const invBox = $('invites');
  function invite(o) {
    if (!invBox || !o) return;
    if (invBox.querySelector(`[data-id="${CSS.escape(String(o.id))}"]`)) return;
    while (invBox.childElementCount >= 3) invBox.firstChild.remove();
    const c = el('div', 'inv frame'); c.dataset.id = String(o.id);
    let t = 0; const done = () => { clearTimeout(t); c.remove(); if (cur === 'social') render(); };
    add(c, add(el('div', 't'), svgEl(UIC.party), add(el('span'), el('b', null, String(o.name || 'A hero').slice(0, 20)), ' invites you to join their party!')),
      add(el('div', 'bt'), btn('Join', '', () => { G.sfx('ui'); gcall('partyAccept', o.id); done(); }), btn('No thanks', 'plain', () => { G.sfx('ui'); gcall('partyDecline', o.id); done(); })), el('i', 'tm'));
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    invBox.append(c); G.sfx('ui'); t = setTimeout(done, 30000);
  }

  // ---------------------------------------------------------------- voice
  const V = { noted: lsGet('aod_voice_ok') === '1', key: '', busy: false };
  const vnote = $('voiceNote');
  const voiceNow = () => { const v = gcall('voice'); return v && typeof v === 'object' ? v : { on: false, muted: false, myLevel: 0, peers: {} }; };
  function voiceStart() {
    if (V.busy) return; V.busy = true; if (bMic) bMic.classList.add('wait');
    later().then(() => gcall('voiceToggle')).catch(() => {}).then(() => { V.busy = false; if (bMic) bMic.classList.remove('wait'); updMic(); if (cur === 'social') render(); });
  }
  function voiceAsk() {
    if (!vnote) { voiceStart(); return; }
    vnote.textContent = ''; const f = el('div', 'frame');
    add(f, add(el('h3'), svgEl(UIC.micOn), 'Party voice chat'),
      el('p', null, 'Talk with your party using your microphone. Your browser will ask if the game may use the mic: tap Allow.'),
      el('p', null, 'Only heroes in your party can hear you. You can mute yourself, or anyone else, at any time.'),
      add(el('div', 'bt'), btn('Not now', 'plain', () => { G.sfx('ui'); vnote.classList.add('hidden'); }), btn('Turn on voice', 'gold', () => { V.noted = true; lsSet('aod_voice_ok', '1'); vnote.classList.add('hidden'); voiceStart(); })));
    vnote.append(f); vnote.classList.remove('hidden');
  }
  if (vnote) for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'click']) vnote.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'click' && e.target === vnote) vnote.classList.add('hidden'); }, { passive: true });
  function voiceButton() { const v = voiceNow(); if (!v.on) { if (V.noted) voiceStart(); else voiceAsk(); } else { gcall('voiceMute', !v.muted); updMic(); if (cur === 'social') render(); } }
  if (bMic) bMic.addEventListener('click', () => { G.sfx('ui'); voiceButton(); });
  const LOUD = 0.06;
  function updMic() {
    if (!bMic) return;
    const show = inParty && isFn(G.voice); bMic.classList.toggle('hidden', !show); if (!show) return;
    const v = voiceNow(), state = !v.on ? 'off' : v.muted ? 'muted' : 'live';
    if (V.key !== state) {
      V.key = state; bMic.textContent = ''; bMic.append(svgEl(state === 'off' ? UIC.micOff : state === 'muted' ? UIC.micMuted : UIC.micOn));
      bMic.classList.toggle('live', state === 'live'); bMic.classList.toggle('muted', state === 'muted');
      const lab = { off: 'Voice chat is off: tap to turn it on', muted: 'Your mic is muted: tap to talk', live: 'Your party can hear you: tap to mute' }[state];
      bMic.title = lab; bMic.setAttribute('aria-label', lab);
    }
    bMic.classList.toggle('talk', state === 'live' && (v.myLevel || 0) > LOUD);
  }
  function voiceTick() {
    if (!G.P) return;
    updMic();
    if (cur === 'social' && S.tab === 'party' && isFn(G.voice)) {
      const v = voiceNow();
      root.querySelectorAll('.prow[data-pid]').forEach((r) => {
        const pid = r.dataset.pid, me = r.classList.contains('me'), pr = v.peers && v.peers[pid];
        r.classList.toggle('talk', !!v.on && (me ? !v.muted && (v.myLevel || 0) > LOUD : !!(pr && pr.connected && (pr.level || 0) > LOUD)));
      });
    }
  }
  setInterval(voiceTick, 120);
  setInterval(() => { if (G.P) { const was = inParty; checkParty(); if (was !== inParty) partyChanged(); } }, 1000);
  function partyChanged() {
    checkParty(); updMic(); chatTabsDraw(); chatChDraw();
    if (cur === 'social' && !root.querySelector('.armed')) render();
  }

  // ---------------------------------------------------------------- survival HUD: potion timers, air, heat, quick potions, touch Down button
  const AB = $('airBar'), ABq = (q) => (AB ? AB.querySelector(q) : null);
  const ABe = { air: ABq('.ab-air i'), brew: ABq('.ab-brew i'), t: ABq('.ab-t'), near: ABq('.ab-near'), arr: ABq('.ab-arr'), nt: ABq('.ab-nt'), key: '' };
  const SV = { box: $('survival'), fx: $('effects'), air: $('airMeter'), heat: $('heatMeter'), belt: $('potBelt'), down: $('tDown'), fxKey: '', beltKey: '', airN: -1, downOn: false, t: 0 };
  const AIR_N = 10, FX_COL = { potion_breath: '#4cc0ff', potion_fly: '#cfe8ff', potion_heat: '#ff7a3c' };
  if (SV.heat) { const ti = SV.heat.querySelector('.ti'); if (ti) ti.innerHTML = UIC.thermo; }
  if (SV.air) for (let i = 0; i < AIR_N; i++) SV.air.append(el('i'));
  if (SV.down) {
    setIcDown(SV.down);
    const set = (on) => { if (SV.downOn === on) return; SV.downOn = on; SV.down.classList.toggle('on', on); gcall('input', 'down', on); };
    SV.down.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) SV.down.addEventListener(ev, () => set(false));
    SV.downSet = set;
  }
  function setIcDown(e) { e.classList.add('ico'); e.style.setProperty('--ic', IC.iconUrl(IC.CONTROL_ICONS.down)); }
  function airBar(m, air) {
    if (!AB) return;
    const sea = m && m.sea, brew = sea && sea.brew, show = air != null || !!(sea && sea.on);
    AB.classList.toggle('hidden', !show); if (!show) return;
    const a = air != null ? air : 1, free = !!(m.gear && m.gear.breath) || !!brew;
    ABe.air.style.width = (a * 100).toFixed(1) + '%';
    AB.classList.toggle('low', a < 0.25 && !free); AB.classList.toggle('free', free && a >= 0.25);
    AB.classList.toggle('brew', !!brew); AB.classList.toggle('brewlow', !!brew && brew.left <= 20);
    if (brew) ABe.brew.style.width = (Math.max(0, Math.min(1, brew.frac)) * 100).toFixed(1) + '%';
    const tt = brew ? (brew.left >= 60 ? Math.floor(brew.left / 60) + ':' + String(Math.floor(brew.left % 60)).padStart(2, '0') : Math.ceil(brew.left) + 's') : Math.round(a * 100) + '%';
    if (ABe.t.textContent !== tt) ABe.t.textContent = tt;
    const n = sea && sea.near;
    ABe.near.classList.toggle('hidden', !n);
    if (n) {
      ABe.arr.style.transform = `rotate(${n.ang.toFixed(2)}rad)`;
      const t = `${n.name} ${n.d} m`; if (ABe.nt.textContent !== t) ABe.nt.textContent = t;
    }
    const lab = `Air ${Math.round(a * 100)}%${brew ? `, Bubble Brew ${Math.ceil(brew.left)} s` : ''}${n ? `, nearest air: ${n.name} ${n.d} m` : ''}`;
    if (lab !== ABe.key) { ABe.key = lab; AB.title = lab; AB.setAttribute('aria-label', lab); }
  }
  const fmtLeft = (s) => (s >= 60 ? Math.ceil(s / 60) + 'm' : Math.max(0, Math.ceil(s)) + '');
  function survivalTick() {
    if (!SV.box) return;
    const m = G.P && isFn(G.meters) ? gcall('meters') : null;
    // potion timers
    const effs = m && Array.isArray(m.effects) ? m.effects.filter((f) => f && f.left > 0) : [];
    if (m && m.wing && m.wing.id) effs.push({ id: m.wing.id, name: m.wing.fly ? 'Wing flight' : 'Wings resting', left: m.wing.left, total: m.wing.total }); // the wing meter (tier 3 wings)
    const key = effs.map((f) => f.id).join(',');
    if (key !== SV.fxKey) {
      SV.fxKey = key; SV.fx.textContent = '';
      for (const f of effs) { const d = el('div', 'fx'); d.dataset.id = f.id; const inner = el('span'); inner.append(icon(f.id)); add(d, inner, el('b')); SV.fx.append(d); }
    }
    effs.forEach((f, i) => {
      const d = SV.fx.children[i]; if (!d) return;
      const p = f.total > 0 ? Math.max(0, Math.min(1, f.left / f.total)) : 1;
      d.style.setProperty('--p', p.toFixed(3)); d.classList.toggle('low', f.left < 10);
      const it = D.ITEMS[f.id]; d.style.setProperty('--fc', f.left < 10 ? '#ff9080' : (FX_COL[f.id] || '#9fe0ff'));
      const t = fmtLeft(f.left); if (d.lastChild.textContent !== t) d.lastChild.textContent = t;
      d.title = `${f.name || (it && it.name) || 'Potion'}: ${Math.ceil(f.left)} s left`;
    });
    // air: a line under the hero panel (#airBar), with the Bubble Brew's line and timer and an arrow to the nearest air
    const air = m && m.air != null ? Math.max(0, Math.min(1, +m.air)) : null;
    SV.air.classList.add('hidden');
    airBar(m, air);
    // heat: a thermometer bar, orange then red, blinking when nearly too hot
    const heat = m && m.heat != null ? Math.max(0, Math.min(1, +m.heat)) : null;
    SV.heat.classList.toggle('hidden', heat == null);
    if (heat != null) {
      SV.heat.querySelector('.tb2 i').style.width = (heat * 100).toFixed(1) + '%';
      SV.heat.classList.toggle('warm', heat >= 0.45 && heat < 0.75); SV.heat.classList.toggle('hot', heat >= 0.75);
      SV.heat.title = `Heat ${Math.round(heat * 100)}%`; SV.heat.setAttribute('aria-label', SV.heat.title);
    }
    SV.box.classList.toggle('hidden', !effs.length && heat == null);
    // touch Down button: only while flying or swimming
    if (SV.down) { const show = !!(m && (m.flying || m.swimming)) && G.isTouch; SV.down.classList.toggle('hidden', !show); if (!show && SV.downOn) SV.downSet(false); }
    // quick potion belt (refreshed a few times a second)
    if (++SV.t % 4 === 0 && SV.belt) beltDraw(effs);
  }
  function beltDraw(effs) {
    const pins = G.P && isFn(G.quickSlots) ? gcall('quickSlots') || [] : [];
    const q = G.P && isFn(G.quickItems) ? (gcall('quickItems') || []).filter((x) => x && x.id && x.n > 0 && !pins.some((p) => p.id === x.id)) : [];
    const active = new Set((effs || []).map((f) => f.id));
    const key = pins.map((x) => x.id + ':' + x.n).join(',') + '|' + q.map((x) => x.id + ':' + x.n + (active.has(x.id) ? '*' : '')).join(',');
    if (key === SV.beltKey) return; SV.beltKey = key;
    SV.belt.textContent = ''; SV.belt.classList.toggle('hidden', !q.length && !pins.length);
    pins.forEach((x, k) => { // the two quick-use slots the player pinned from the bag
      const it = x.id && D.ITEMS[x.id], name = it ? it.name : '';
      const b = btn('', 'qs' + (!x.id ? ' none' : x.n <= 0 ? ' out' : ''), (e) => { e.stopPropagation(); G.sfx('ui'); gcall('useQuick', k); SV.beltKey = ''; setTimeout(() => beltDraw(), 60); });
      if (it) add(b, icon(x.id), el('b', null, x.n > 99 ? '99+' : x.n)); else add(b, el('i', 'plus', '+'));
      if (!G.isTouch) add(b, el('kbd', null, String(k + 5)));
      b.title = it ? `${name} (${x.n}) — quick slot ${k + 1}` : `Quick slot ${k + 1}: pin an item from the Bag`; b.setAttribute('aria-label', it ? `Use ${name}, ${x.n} left` : `Empty quick slot ${k + 1}`);
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      SV.belt.append(b);
    });
    for (const x of q) {
      const it = D.ITEMS[x.id], name = (it && it.name) || x.id;
      const b = btn('', active.has(x.id) ? 'on' : '', (e) => { e.stopPropagation(); G.sfx('ui'); gcall('useItemId', x.id); SV.beltKey = ''; setTimeout(() => beltDraw(), 60); });
      add(b, icon(x.id), el('b', null, x.n > 99 ? '99+' : x.n)); b.title = `${name} (${x.n})`; b.setAttribute('aria-label', `Drink ${name}, ${x.n} left`);
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      SV.belt.append(b);
    }
  }
  setInterval(survivalTick, 100);

  // ---------------------------------------------------------------- social panel: Party / Players nearby
  const S = { tab: 'party', pid: null, invited: new Map(), timer: 0, scrolled: false };
  function pSocial(body) {
    checkParty();
    const list = el('div', 'plist scroll'); list.dataset.sc = 'soc-' + S.tab;
    const foot = el('div');
    const pt = partyNow(), mine = new Set(pt.members.map((m) => String(m.pid)));
    if (S.tab === 'party') {
      for (const iv of pt.invites) {
        list.append(add(el('div', 'prow hi'), add(el('span', 'por'), svgEl(UIC.invite)), add(el('div', 'mid'), el('b', null, String(iv.name || 'A hero')), el('span', null, 'invites you to join their party')),
          add(el('div', 'acts'), btn('Join', '', () => { G.sfx('ui'); gcall('partyAccept', iv.id); invBox && invBox.querySelectorAll(`[data-id="${CSS.escape(String(iv.id))}"]`).forEach((n) => n.remove()); setTimeout(render, 150); }),
            btn('No thanks', 'plain', () => { G.sfx('ui'); gcall('partyDecline', iv.id); setTimeout(render, 150); }))));
      }
      if (pt.members.length <= 1) {
        list.append(add(el('div', 'pempty'), svgEl(UIC.party), el('div', null, 'You are not in a party yet.'), el('div', null, 'Invite heroes from Players nearby. A party shares quests, rewards and voice chat.'),
          btn('Find players', 'alt', () => { G.sfx('ui'); S.tab = 'nearby'; render(); })));
      } else {
        const v = voiceNow();
        for (const m of pt.members) {
          const pid = String(m.pid), r = el('div', 'prow' + (m.me ? ' me' : '') + (S.pid != null && String(S.pid) === pid ? ' hi' : '')); r.dataset.pid = pid;
          const extra = document.createDocumentFragment();
          if (m.leader) extra.append(svgEl(UIC.crown, 'crown'));
          const pr = v.peers && v.peers[pid];
          if (v.on && (m.me || pr)) extra.append(svgEl(m.me ? (v.muted ? UIC.micMuted : UIC.micOn) : pr && pr.connected ? (gcall('muted', m.pid) ? UIC.mute : UIC.micOn) : UIC.micOff, 'vc'));
          const mid = add(el('div', 'mid'), add(el('b', null, String(m.name || 'Hero')), m.me ? el('small', null, '(you)') : null, m.leader ? el('small', null, 'Leader') : null, !m.online ? el('small', null, 'away') : null), el('span', null, `${heroName(m.hero)} · Lv ${m.lvl || 1}`));
          if (m.mh) { const h = pbar(Math.max(0, Math.round(m.hp || 0)), Math.round(m.mh), ' '); h.classList.add('hp'); mid.append(h); }
          const acts = el('div', 'acts');
          if (m.step >= 0) mid.append(el('span', 'pq', (m.focus ? '★ Party follows · ' : '') + `Story step ${m.step + 1}` + (m.quest ? ': ' + m.quest : '')));
          if ((pt.leader || (isFn(G.isGM) && G.isGM() && !m.me)) && pt.members.length > 1) acts.append(btn(m.focus ? 'Followed' : 'Follow', m.focus ? 'gold' : '', () => { gcall('partyFocus', m.pid); setTimeout(partyChanged, 80); }));
          if (m.me) acts.append(confirmBtn('Leave', 'warn', 'Tap to leave', () => { gcall('partyLeave'); setTimeout(partyChanged, 150); }));
          else {
            acts.append(muteBtn(m.pid));
            if (pt.leader) acts.append(confirmBtn('Kick', 'warn', 'Sure?', () => { gcall('partyKick', m.pid); setTimeout(partyChanged, 150); }));
          }
          add(r, portraitEl(m.hero, extra), mid, acts); list.append(r);
        }
        if (pt.members.length > 1) list.append(el('div', 'note', 'Story in a party: everyone follows the quest of the friend furthest behind (★), so nobody is left out. Friends who are further along earn helper rewards. ' + (pt.leader ? 'As leader, tap Follow to choose whose story the party follows.' : 'The leader can choose whose story the party follows.')));
        if (isFn(G.voice)) {
          const on = !!v.on, bar = el('div', 'vbar');
          add(bar, svgEl(on ? (v.muted ? UIC.micMuted : UIC.micOn) : UIC.micOff), add(el('div', 'tx', 'Party voice chat'), el('small', null, on ? (v.muted ? 'You are muted. Your party can not hear you.' : 'Your party can hear you.') : 'Talk with your party using your microphone.')));
          if (on) bar.append(btn(v.muted ? 'Unmute me' : 'Mute me', 'alt', () => { G.sfx('ui'); gcall('voiceMute', !v.muted); render(); }));
          bar.append(btn(on ? 'Leave voice' : 'Join voice', on ? 'plain' : '', () => { G.sfx('ui'); if (on) voiceStart(); else if (V.noted) voiceStart(); else voiceAsk(); }));
          foot.append(bar);
        }
      }
    } else {
      const ps = (gcall('players') || []).slice().sort((a, b) => (a.dist == null ? 1e9 : a.dist) - (b.dist == null ? 1e9 : b.dist));
      if (!ps.length) list.append(add(el('div', 'pempty'), svgEl(UIC.party), el('div', null, 'No other heroes nearby right now.'), el('div', null, 'Keep exploring: heroes show up here when they are close.')));
      const now = performance.now();
      for (const p of ps) {
        const pid = String(p.pid), r = el('div', 'prow' + (S.pid != null && String(S.pid) === pid ? ' hi' : '')); r.dataset.pid = pid;
        const where = p.dist != null ? `${Math.round(p.dist)} m away` : p.zone != null ? ((D.ZONE_INFO[p.zone] || {}).place || 'far away') : '';
        const mid = add(el('div', 'mid'), el('b', null, String(p.name || 'Hero')), el('span', null, [`${heroName(p.hero)} · Lv ${p.lvl || 1}`, where].filter(Boolean).join(' · ')));
        const acts = el('div', 'acts');
        if (mine.has(pid)) acts.append(el('span', 'chip', 'In your party'));
        else {
          const sent = S.invited.get(pid), b = iconBtn(UIC.invite, sent && now - sent < 30000 ? 'Invited' : 'Invite', '', () => { G.sfx('ui'); gcall('partyInvite', p.pid); S.invited.set(pid, performance.now()); b.disabled = true; b.lastChild.textContent = 'Invited'; });
          b.disabled = !!(sent && now - sent < 30000); acts.append(b);
        }
        acts.append(muteBtn(p.pid));
        add(r, portraitEl(p.hero), mid, acts); list.append(r);
      }
      foot.append(el('div', 'note', 'Be kind to other heroes! Mute hides someone\'s chat and voice from you.'));
    }
    add(body, list, foot);
    if (!S.scrolled && S.pid != null) { S.scrolled = true; const h = list.querySelector('.prow.hi'); if (h) requestAnimationFrame(() => h.scrollIntoView({ block: 'nearest' })); }
  }
  function muteBtn(pid) {
    const m = !!gcall('muted', pid), b = iconBtn(m ? UIC.mute : UIC.sound, '', 'ic ' + (m ? 'warn' : 'plain'), () => { G.sfx('ui'); gcall('mute', pid, !m); if (m === false) C.lines = C.lines.filter((l) => String(l.pid) !== String(pid)); chatRedraw(); render(); });
    const lab = m ? 'Muted: tap to hear them again' : 'Mute this hero (hide their chat and voice)'; b.title = lab; b.setAttribute('aria-label', lab); return b;
  }

  // ---------------------------------------------------------------- account panel
  function accountUser() { if (A.user) return A.user; const u = G.auth && G.auth.user; try { return (isFn(u) ? u() : u) || ''; } catch (e) { return ''; } }
  function pAccount(body) {
    const P = G.P, user = accountUser();
    add(body, add(el('div', 'acc-card'), svgEl(UIC.account), add(el('div'), el('b', null, user || 'Your account'), el('span', null, `Playing as ${heroName(P.hero)} · level ${P.level || 1}`))));
    const wOn = prefs().world;
    add(body, add(el('div', 'acc-row'), add(el('div', 'tx', 'World chat'), el('small', null, wOn ? 'You see messages from everyone in the world.' : 'Hidden: you only see Nearby and Party chat.')),
      btn(wOn ? 'Shown' : 'Hidden', 'tgl ' + (wOn ? '' : 'plain'), () => { G.sfx('ui'); setPrefs({ world: !wOn }); render(); })));
    add(body, add(el('div', 'acc-row'), add(el('div', 'tx', 'Change character'), el('small', null, 'Your hero is saved. Pick another of your characters, or start a new one with a different hero.')),
      iconBtn(UIC.account, 'Characters', 'plain', () => { G.sfx('ui'); close(); gAuth('characters'); })));
    add(body, add(el('div', 'acc-row'), add(el('div', 'tx', 'Log out'), el('small', null, 'Your hero is saved on the server. Log in again any time.')),
      iconBtn(UIC.logout, 'Log out', 'plain', () => { G.sfx('ui'); close(); A.user = null; A.state = 'idle'; gAuth('logout'); })));
    if (!st.reset) {
      add(body, add(el('div', 'acc-row'), add(el('div', 'tx', 'Start over'), el('small', null, 'Erase this hero and begin a brand-new adventure.')), btn('Start over…', 'warn', () => { G.sfx('ui'); st.reset = true; render(); const dz = root.querySelector('.danger'); if (dz) dz.scrollIntoView({ block: 'nearest' }); const i = dz && dz.querySelector('input'); if (i && !G.isTouch) i.focus(); })));
      return;
    }
    const box = el('div', 'danger'), msg = el('div', 'msg'), pw = el('span', 'pw'), i = el('input'), eye = btn('', 'eye');
    i.type = 'password'; i.placeholder = 'Your password'; i.autocomplete = 'current-password'; i.maxLength = 64; eye.append(svgEl(UIC.eye)); eye.tabIndex = -1; eye.setAttribute('aria-label', 'Show password');
    eye.addEventListener('click', () => { const s = i.type === 'password'; i.type = s ? 'text' : 'password'; eye.firstChild.replaceWith(svgEl(s ? UIC.eyeOff : UIC.eye)); });
    add(pw, i, eye);
    let busy = false;
    const go = btn('Erase my hero', 'warn', () => {
      if (busy) return; const p = i.value;
      if (!p) { msg.textContent = 'Type your password first.'; i.focus(); return; }
      if (!G.auth || !isFn(G.auth.reset)) { msg.textContent = 'This is not available right now.'; return; }
      busy = true; go.disabled = no.disabled = i.disabled = true; go.textContent = ''; add(go, el('span', 'spin'), 'Erasing…'); msg.textContent = '';
      later().then(() => G.auth.reset(p)).then((r) => {
        busy = false;
        if (r && r.ok) { st.reset = false; close(); if (r.msg) G.toast(r.msg); return; }
        go.disabled = no.disabled = i.disabled = false; go.textContent = 'Erase my hero'; msg.textContent = (r && r.msg) || 'That password did not match.'; i.value = ''; i.focus(); G.sfx('error');
      }, () => { busy = false; go.disabled = no.disabled = i.disabled = false; go.textContent = 'Erase my hero'; msg.textContent = NET_MSG; });
    });
    const no = btn('Keep my hero', 'plain', () => { G.sfx('ui'); st.reset = false; render(); });
    add(box, add(el('p'), el('b', null, `This erases ${P.name || 'your hero'} and ALL progress:`), ' levels, items, coins, quests and your companion. It can not be undone.'),
      el('p', null, 'To make sure it is really you, type your password:'), add(el('div', 'row'), pw, go), msg, add(el('div', 'row'), no));
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    body.append(box);
  }

  // ---------------------------------------------------------------- map buttons (main.js wires them)
  for (const [id, ic] of [['mapZoomIn', UIC.zoomIn], ['mapZoomOut', UIC.zoomOut], ['mapCenter', UIC.center]]) { const b = $(id); if (b) b.prepend(svgEl(ic)); }
  if ($('mapZoomIn')) $('mapZoomIn').title = 'Zoom in'; if ($('mapZoomOut')) $('mapZoomOut').title = 'Zoom out'; if ($('mapCenter')) $('mapCenter').title = 'Center on me';

  const UI = {
    open, close, tip, tipSeen, showSelect, icon, badges, addPanel, addSprites, guardTap,
    authShow, chatAdd, chatOpen, chatClose, chatIsOpen: () => C.open, invite, partyChanged, voiceChanged: updMic,
    isOpen: () => !!cur,
    refresh() { if (cur) render(); },
    get current() { return cur; },
    // what the open page shows, for Quill: the slot being swapped, the kind of item picked, the shop side, the Companion tab
    get view() { return { swap: cur === 'bag' ? st.swap : null, selKind: cur ? selKind() : '', shop: cur === 'shop' ? st.shop : '', petTab: cur === 'pet' ? st.petTab : '' }; },
  };
  return UI;
}
