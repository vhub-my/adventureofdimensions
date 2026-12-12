// Detailed map of Valley City: a top-down picture of the real blocks (4 pixels per block, height shaded, with
// outlines and shadows so walls, roofs and the castle read clearly) plus kid-friendly labels for every place.
// main.js keeps the pan / zoom view (world coordinates, same as the world map); this module builds the image,
// clamps the view to the city and draws everything for one frame.
const S = 4; // image pixels per block
const PAD = 3; // blocks of countryside drawn around the city's outer edge
const TOUCH = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
const CITY_HINT = (TOUCH ? 'drag to move · pinch' : 'drag to move · scroll') + ' to zoom in for names';
const CITY_KEY = [['▲', '#ff4060', 'you'], ['●', '#ffd75e', 'quest'], ['●', '#40c8ff', 'friends'], ['●', '#40ff90', 'party']];

// A map key (also used by the world map in main.js): coloured symbols with their words in a bar along the bottom,
// wrapped onto a second line when the map is narrow (phones), with the drag / zoom hint at the end if it fits.
// keys: [[symbol, colour, words]]. Returns { h: bar height in canvas px, draw(canvasHeight) }.
export function mapKey(g, w, dpr, keys, hint) {
  const font = `bold ${Math.round(12 * dpr)}px sans-serif`, gap = 12 * dpr, sp = 4 * dpr, lh = 17 * dpr, x0 = 8 * dpr, items = [];
  g.font = font; let x = x0, line = 0;
  for (const [ic, c, t] of keys) {
    const iw = g.measureText(ic).width, iw2 = iw + sp + g.measureText(t).width;
    if (x > x0 && x + iw2 > w - x0) { line++; x = x0; }
    items.push({ ic, c, t, x, iw, line }); x += iw2 + gap;
  }
  let hintAt = null;
  if (hint) { const hw = g.measureText(hint).width; if (x + hw <= w - x0) hintAt = [w - x0 - hw, line]; else if (line < 1 && hw <= w - 2 * x0) hintAt = [x0, ++line]; }
  const H = (line + 1) * lh + 6 * dpr;
  return { h: H, draw(h) {
    g.fillStyle = 'rgba(8,10,20,.9)'; g.fillRect(0, h - H, w, H); g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle';
    const y = (l) => h - H + 3 * dpr + lh * (l + 0.5);
    for (const it of items) { g.fillStyle = it.c; g.fillText(it.ic, it.x, y(it.line)); g.fillStyle = '#fff'; g.fillText(it.t, it.x + it.iw + sp, y(it.line)); }
    if (hintAt) { g.fillStyle = '#b8c4d8'; g.fillText(hint, hintAt[0], y(hintAt[1])); }
    g.textBaseline = 'alphabetic';
  } };
}

export function createCityMap({ world, B, BLOCKS, WH, WORLD, tileCanvas, names = {} }) {
  let img = null, box = null, places = null, built = -1e9;
  const colors = new Map();

  // the colour of a block seen from above: the average of its top tile in the block atlas
  let atlasPx = null;
  function blockColor(id) {
    let c = colors.get(id); if (c) return c;
    const d = BLOCKS[id];
    if (!atlasPx) { const a = tileCanvas(); if (a) atlasPx = a.getContext('2d').getImageData(0, 0, a.width, a.height); }
    c = [128, 128, 128];
    if (d && atlasPx) {
      const t = d.tiles[0], n = atlasPx.width / 16, x0 = (t % n) * 16, y0 = Math.floor(t / n) * 16;
      let r = 0, g = 0, b = 0, m = 0;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = ((y0 + y) * atlasPx.width + x0 + x) * 4; if (atlasPx.data[i + 3] < 40) continue; r += atlasPx.data[i]; g += atlasPx.data[i + 1]; b += atlasPx.data[i + 2]; m++; }
      if (m) c = [r / m, g / m, b / m];
    }
    if (id === B.WATER) c = [56, 120, 214];
    colors.set(id, c); return c;
  }
  const seen = (id) => { const d = BLOCKS[id]; return d && id !== B.AIR && (d.solid || d.fluid); };

  // ---- the image: one scan per column straight through the chunk arrays (fast enough to redo on every open)
  function build() {
    const c = world.city; if (!c) return null;
    const x0 = Math.floor(c.x0) - PAD, z0 = Math.floor(c.z0) - PAD, x1 = Math.ceil(c.x1) + PAD, z1 = Math.ceil(c.z1) + PAD;
    const W = x1 - x0 + 1, D = z1 - z0 + 1, top = Math.min(WH - 1, Math.ceil((c.castle.top || WH) + 4));
    const hgt = new Int16Array(W * D), ids = new Uint8Array(W * D), wet = new Uint8Array(W * D);
    for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) {
      const ld = world.chunks && world.chunks.get(cx * 4096 + cz), data = ld ? ld.data : world.genChunk(cx, cz);
      for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
        const x = cx * 16 + lx, z = cz * 16 + lz; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        const o = (x - x0) + (z - z0) * W; let y = top, id = 0;
        for (; y > 0; y--) { id = data[lx + lz * 16 + y * 256]; if (seen(id)) break; }
        hgt[o] = y; ids[o] = id;
        if (BLOCKS[id] && BLOCKS[id].fluid) { let d = 0; while (d < 6 && y - d > 0 && BLOCKS[data[lx + lz * 16 + (y - d) * 256]].fluid) d++; wet[o] = d; }
      }
    }
    const ground = (c.gates[0] && c.gates[0].y ? c.gates[0].y : hgt[(W >> 1) + (D >> 1) * W]) - 1;
    const H = (i, j) => (i < 0 || j < 0 || i >= W || j >= D ? ground : hgt[i + j * W]);
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = D * S;
    const g = cv.getContext('2d'), im = g.createImageData(W * S, D * S), px = im.data;
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const o = i + j * W, h = hgt[o], id = ids[o];
      let [r, gg, b] = blockColor(id);
      let f = 1 + Math.max(-0.22, Math.min(0.32, (h - ground) * 0.011)); // taller = a little brighter
      if (wet[o]) f *= 1.05 - wet[o] * 0.05; // deeper water is darker
      const nw = H(i - 1, j - 1), n = H(i, j - 1), w = H(i - 1, j);
      if (nw - h >= 2 || n - h >= 3 || w - h >= 3) f *= 0.7; // in the shadow of something tall (sun from the north-west)
      else if (h > nw) f *= 1.08;
      r *= f; gg *= f; b *= f;
      const dropE = h - H(i + 1, j) >= 2, dropW = h - H(i - 1, j) >= 2, dropN = h - H(i, j - 1) >= 2, dropS = h - H(i, j + 1) >= 2;
      for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
        const edge = (dropW && u === 0) || (dropE && u === S - 1) || (dropN && v === 0) || (dropS && v === S - 1);
        const k = edge ? 0.5 : 1, q = ((j * S + v) * W * S + i * S + u) * 4;
        px[q] = Math.min(255, r * k); px[q + 1] = Math.min(255, gg * k); px[q + 2] = Math.min(255, b * k); px[q + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    box = { x0, z0, x1: x1 + 1, z1: z1 + 1 };
    return cv;
  }

  // ---- the places: [x, z, icon, short name, long name, priority, colour]
  function makePlaces() {
    const c = world.city, sp = world.npcSpots || {}, L = [];
    const add = (p, icon, short, long, pri = 1, col = '#fff') => { if (p) L.push({ x: p[0], z: p[1], icon, short, long: long || short, pri, col }); };
    const npc = (k) => (sp[k] ? [sp[k][0], sp[k][2]] : null);
    const first = (s) => (names[s] || '').split(' ')[0];
    add([c.castle.x, c.castle.z], '🏰', 'Castle', 'The Castle', 10, '#ffe07a');
    const ws = (world.waystones || []).find((w) => w.id === 'village');
    add(ws && [ws.x, ws.z], '💎', 'Waystone', 'Waystone', 8, '#8ff0ff');
    add([c.cx, c.cz + 37], '⛲', 'Fountain', 'Fountain Plaza', 6, '#bfe8ff');
    add(npc('merchant0'), '🛒', 'Shop', `Shop (${first('merchant0') || 'Tilly'})`, 7);
    add(npc('inn'), '🛏️', 'Inn', `Inn (${first('inn') || 'Mira'})`, 7);
    add(npc('elder'), '📜', 'Elder', names.elder || 'Elder Rowan', 7);
    add(npc('smith'), '⚒️', 'Smith', names.smith || 'Brenna the Smith', 7);
    add(npc('wingwright'), '🪶', 'Wings', `Wings (${first('wingwright') || 'Aeris'})`, 6);
    add(npc('stable'), '🐴', 'Stable', 'Stable', 5);
    add(npc('trainer'), '🎯', 'Training', 'Training Yard', 5);
    add(c.grove && [c.grove[0], c.grove[2]], '🥚', 'Pets', 'Companion Grove', 6);
    add(c.petRing && [c.petRing[0], c.petRing[2]], '🐾', 'Pet Ring', 'Pet Training Ring', 3);
    add(c.arena && [c.arena.x, c.arena.z], '⚔️', 'Arena', 'Battle Arena', 5);
    const plots = (world.farmPlots || []).filter((p) => world.inCity(p.x, p.z));
    if (plots.length) add([plots.reduce((s, p) => s + p.x, 0) / plots.length, plots.reduce((s, p) => s + p.z, 0) / plots.length], '🌾', 'Farm', 'Farm', 4);
    add(world.portal && [world.portal.x, world.portal.z + 3], '🌀', 'Rift Gate', 'Rift Gate', 6, '#d8b8ff');
    add(c.hall && [c.hall.x, c.hall.z], '🛡️', "Heroes' Hall", "Heroes' Hall (beds, mirror, storage)", 7, '#ffe07a');
    for (const s of c.stops || []) add([s.x, s.z], '🐴', 'Carriage', `Carriage (${s.name})`, 2, '#ffd9a0');
    add(c.fair && [c.fair.x, c.fair.z], '🎡', 'Castle Fair', 'Castle Fair (rides, booth games, prizes)', 3, '#ffb0e0');
    for (const p of c.ponds || []) add([p[0], p[2]], '🎣', 'Pond', 'Silver Pond (fishing)', 2, '#9fe0ff');
    add(c.coop && [c.coop[0], c.coop[2]], '🐔', 'Chickens', 'Chicken yard', 1);
    add(c.library && [c.library[0], c.library[2]], '📚', 'Library', 'Old Town library', 2);
    add(c.market && [c.market[0], c.market[2] - 12], '🧺', 'Market', 'Market Row stalls', 3);
    const GN = { N: 'North Gate', S: 'South Gate', E: 'East Gate', W: 'West Gate' };
    for (const gt of c.gates || []) {
      const dx = Math.sign(c.cx - gt.x), dz = Math.sign(c.cz - gt.z); // labels sit just inside the wall
      add([gt.x + dx * 9, gt.z + dz * 9], '🚪', GN[gt.dir] || 'Gate', GN[gt.dir] || 'Gate', 6, '#ffd9a0');
    }
    // the districts: just a name, shown when there is room
    for (const d of c.districts || []) if (d.name !== 'Fairground') L.push({ x: d.x, z: d.z, icon: '', short: d.name, long: d.name, pri: 0, col: '#d8e8c0', text: true });
    return L;
  }

  // view helpers: the city fills the shorter side of the canvas at zoom fitZoom()
  const span = () => (box ? Math.max(box.x1 - box.x0, box.z1 - box.z0) : 180);
  const fitZoom = () => WORLD / span();
  function clamp(view) {
    const z0 = fitZoom() * 0.9; view.zoom = Math.min(fitZoom() * 7, Math.max(z0, view.zoom));
    const c = world.city; if (!c) return;
    view.x = Math.min(c.x1, Math.max(c.x0, view.x)); view.z = Math.min(c.z1, Math.max(c.z0, view.z));
  }

  // one frame. s: { g, w, h, dpr, k (canvas px per block), X(x), Z(z), me: {x,z,yaw}, home: {x,z,name}|null,
  //   others: [{x,z,mate,name}], quest: [x,z]|null, pick: bool }
  function draw(s) {
    const { g, w, h, dpr, k, X, Z } = s;
    if (!img) { img = build(); built = performance.now(); }
    if (!places) places = makePlaces();
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#20381c'; g.fillRect(0, 0, w, h);
    if (s.worldImg) { // the countryside around the walls, from the coarse world map, dimmed so the city stands out
      g.imageSmoothingEnabled = true; g.drawImage(s.worldImg, X(0), Z(0), WORLD * k, WORLD * k);
      g.fillStyle = 'rgba(6,10,20,.45)'; g.fillRect(0, 0, w, h);
    }
    if (img) { g.imageSmoothingEnabled = k < S; g.drawImage(img, X(box.x0), Z(box.z0), (box.x1 - box.x0) * k, (box.z1 - box.z0) * k); }
    g.imageSmoothingEnabled = true; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const css = k / dpr, long = css >= 4.2, R = Math.round((css >= 5 ? 13 : 11) * dpr), used = [];
    const hit = (a) => used.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
    const key = mapKey(g, w, dpr, CITY_KEY, CITY_HINT), kh = key.h; used.push([0, h - kh, w, h + 99]); // names stay above the key
    const badge = (x, y, icon, ring, r = R) => {
      g.fillStyle = 'rgba(10,14,30,.82)'; g.strokeStyle = ring; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
      g.font = `${Math.round(r * 1.15)}px sans-serif`; g.fillStyle = '#fff'; g.fillText(icon, x, y + r * 0.06);
    };
    const pill = (x, y, t, col, size = 12) => {
      g.font = `bold ${Math.round(size * dpr)}px sans-serif`;
      const tw = g.measureText(t).width + 10 * dpr, th = (size + 6) * dpr, rect = [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2];
      if (hit(rect)) return false;
      used.push(rect);
      g.fillStyle = 'rgba(8,10,24,.78)'; roundRect(g, rect[0], rect[1], tw, th, 5 * dpr); g.fill();
      g.fillStyle = col; g.fillText(t, x, y + dpr * 0.5); return true;
    };
    // icons first (sorted so the most important win), then names wherever they fit
    const list = places.slice();
    if (s.home) list.push({ x: s.home.x, z: s.home.z, icon: '⭐', short: 'My Home', long: 'My Home', pri: 9, col: '#ffd75e', ring: '#ffd75e' });
    list.sort((a, b) => b.pri - a.pri);
    for (const p of list) { if (p.text) continue; const x = X(p.x), y = Z(p.z); used.push([x - R, y - R, x + R, y + R]); }
    // keep names off the quest pin and the you-arrow (drawn on top later): the pin covered a Carriage name on a phone
    const kh0 = key.h, m0 = 26 * dpr, ex = (x, y) => { // where onEdge (below) will put a mark that is out of the view
      if (x >= m0 && y >= m0 && x <= w - m0 && y <= h - m0 - kh0) return [x, y];
      const cx = w / 2, cy = (h - kh0) / 2, dx = x - cx, dy = y - cy, f = Math.min((cx - m0) / Math.abs(dx || 1e-6), (cy - m0) / Math.abs(dy || 1e-6)); return [cx + dx * f, cy + dy * f];
    };
    for (const [q, r] of [[s.quest, 16], [s.me && [s.me.x, s.me.z], 17]]) if (q) { const [x, y] = ex(X(q[0]), Z(q[1])); used.push([x - r * dpr, y - r * dpr, x + r * dpr, y + r * dpr]); }
    for (const p of list.slice().reverse()) if (!p.text) badge(X(p.x), Z(p.z), p.icon, p.ring || (p.col === '#fff' ? '#9fb4d8' : p.col));
    const spots = (x, y, tw) => [[x, y + R + 9 * dpr], [x + R + 4 * dpr + tw / 2, y], [x - R - 4 * dpr - tw / 2, y], [x, y - R - 9 * dpr]];
    for (const p of list) { // below the icon, else beside it or above it; the short name if the long one fits nowhere
      const x = X(p.x), y = Z(p.z);
      if (p.text) { pill(x, y, p.short, p.col, 11); continue; }
      for (const t of long && p.long !== p.short ? [p.long, p.short] : [p.short]) {
        g.font = `bold ${Math.round(12 * dpr)}px sans-serif`; const tw = g.measureText(t).width + 10 * dpr;
        if (spots(x, y, tw).some(([a, b]) => pill(a, b, t, p.col))) break;
      }
    }
    // the quest goal, other players and you; a goal or a hero outside the view sits on the edge with an arrow
    const m = 26 * dpr, cx = w / 2, cy = (h - kh) / 2;
    const onEdge = (x, y, col) => {
      if (x >= m && y >= m && x <= w - m && y <= h - m - kh) return [x, y, false];
      const dx = x - cx, dy = y - cy, f = Math.min((cx - m) / Math.abs(dx || 1e-6), (cy - m) / Math.abs(dy || 1e-6));
      x = cx + dx * f; y = cy + dy * f;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr;
      g.beginPath(); g.moveTo(24 * dpr, 0); g.lineTo(8 * dpr, -10 * dpr); g.lineTo(8 * dpr, 10 * dpr); g.closePath(); g.fill(); g.stroke(); g.restore();
      return [x, y, true];
    };
    if (s.quest) {
      const [x, y] = onEdge(X(s.quest[0]), Z(s.quest[1]), '#ffd75e');
      g.strokeStyle = '#ffd75e'; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(x, y, 14 * dpr, 0, 7); g.stroke();
      g.fillStyle = '#ffd75e'; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(x, y, 9 * dpr, 0, 7); g.fill(); g.stroke();
      g.font = `bold ${Math.round(13 * dpr)}px sans-serif`; g.fillStyle = '#000'; g.fillText('!', x, y + dpr);
    }
    for (const o of s.others || []) {
      const x = X(o.x), y = Z(o.z);
      g.fillStyle = o.mate ? '#40ff90' : '#40c8ff'; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(x, y, 6 * dpr, 0, 7); g.fill(); g.stroke();
      if (o.name && long) { g.font = `bold ${Math.round(11 * dpr)}px sans-serif`; g.lineWidth = 3 * dpr; g.strokeText(o.name, x, y - 13 * dpr); g.fillStyle = '#fff'; g.fillText(o.name, x, y - 13 * dpr); }
    }
    const me = s.me, [mx, my, away] = onEdge(X(me.x), Z(me.z), '#ff4060');
    g.save(); g.translate(mx, my); g.rotate(-me.yaw); g.scale(dpr, dpr);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill();
    g.fillStyle = '#ff4060'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke();
    g.restore();
    if (away || !long || css < 6) { // "You" tag so kids find themselves at once, where it covers no name
      g.font = `bold ${Math.round(12 * dpr)}px sans-serif`; const tw = g.measureText('You').width / 2 + 3 * dpr, th = 9 * dpr;
      const at = [[mx, my - 24 * dpr], [mx, my + 30 * dpr], [mx + 22 * dpr + tw, my], [mx - 22 * dpr - tw, my]].filter(([x, y]) => y > th + 2 * dpr && y < h - kh - th);
      const [tx, ty] = at.find(([x, y]) => !hit([x - tw, y - th, x + tw, y + th])) || at[0] || [mx, my + 30 * dpr];
      g.lineWidth = 3 * dpr; g.strokeStyle = '#000'; g.strokeText('You', tx, ty); g.fillStyle = '#ff8098'; g.fillText('You', tx, ty);
    }
    // compass and legend
    { const x = w - 22 * dpr, y = 22 * dpr; g.fillStyle = 'rgba(8,10,24,.7)'; g.beginPath(); g.arc(x, y, 15 * dpr, 0, 7); g.fill();
      g.fillStyle = '#ff6b6b'; g.beginPath(); g.moveTo(x, y - 12 * dpr); g.lineTo(x + 5 * dpr, y); g.lineTo(x - 5 * dpr, y); g.closePath(); g.fill();
      g.font = `bold ${Math.round(10 * dpr)}px sans-serif`; g.fillStyle = '#fff'; g.fillText('N', x, y + 6 * dpr); }
    key.draw(h); g.textAlign = 'left';
  }

  // City / World tabs at the top of the map's side column (built here so index.html needs no new markup)
  function mountTabs(side, onPick) {
    if (!side || document.getElementById('mapTabs')) return null;
    const st = document.createElement('style');
    st.textContent = '#mapTabs { display: flex; gap: 6px; } #mapTabs button { flex: 1; min-height: 44px; padding: 0 4px; font-size: 14px; } #mapTabs button.on { background: linear-gradient(#ffe07a, #dc9c22); color: #2a1a00; text-shadow: none; }';
    document.head.append(st);
    const row = document.createElement('div'); row.id = 'mapTabs'; row.setAttribute('role', 'tablist');
    const mk = (id, t, city) => { const b = document.createElement('button'); b.id = id; b.className = 'plain'; b.textContent = t; b.setAttribute('role', 'tab'); b.addEventListener('click', (e) => { e.stopPropagation(); onPick(city); }); row.append(b); return b; };
    const bc = mk('mapTabCity', 'City', true), bw = mk('mapTabWorld', 'World', false);
    const title = side.querySelector('b'); if (title) title.after(row); else side.prepend(row);
    return {
      set(city, hidden) {
        row.style.display = hidden ? 'none' : '';
        bc.classList.toggle('on', city); bw.classList.toggle('on', !city); bc.setAttribute('aria-selected', city); bw.setAttribute('aria-selected', !city);
        if (title) title.textContent = city ? 'Valley City' : 'World map';
      },
    };
  }

  return {
    refresh() { if (performance.now() - built > 120000) { img = null; places = null; } }, // when the map opens: rebuild if the picture is old (2 min)
    draw, clamp, fitZoom, mountTabs, keyH: (g, w, dpr) => mapKey(g, w, dpr, CITY_KEY, CITY_HINT).h,
    center() { const c = world.city; return c ? [c.cx, c.cz] : [WORLD / 2, WORLD / 2]; },
  };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
