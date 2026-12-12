// Shared-world networking: polls the PHP realm relay (api.php; protocol documented at its top).
// Everyone plays in realms (channels) of up to 16 players. The server sends us only the players
// near us (150 blocks) plus our party members, a realm roster every few seconds, party state,
// invites, chat and events.
export class Net {
  constructor() {
    this.on = false;
    this.id = '';          // my pid (stable per account), set by start()
    this.name = '';
    this.token = '';
    this.c = '';           // connection id issued by the server
    this.realm = 0;
    this.wv = 0;           // world layout version (main.js sets it): realms never mix versions (api.php JOIN)
    this.peers = {};       // pid -> state of visible players (near me or in my party)
    this.roster = {};      // pid -> {name, lvl, hero, zone} for everyone in the realm (incl. me)
    this.names = {};       // pid -> name (everyone we have heard of)
    this.party = null;     // {id, leader, members:[pid], names:{pid:name}} | null
    this.invites = [];     // [{id, from, name}]
    this.out = [];
    this.ops = [];         // queued party operations (one per poll)
    this.since = -1;
    this.busy = false;
    this.timer = 0;
    this.fail = 0;
    this.rev = 0;
    this.err = '';         // '' | 'kicked' | 'auth' after the server ended this connection
    this.interval = 0.2;
    this._chat = []; this._party = []; this._invite = []; this._perr = [];
    this._partyKey = 'null';
  }
  static code() { return ''; } // legacy (room codes are gone); kept so old callers do not crash
  // true when I lead my party or play solo (old "host" meaning: I decide shared things)
  get host() { return !this.party || this.party.leader === this.id; }
  get room() { return this.realm ? 'Realm ' + this.realm : ''; }

  async call(body, keepalive = false) {
    // a poll that hangs (flaky phone network) would keep `busy` set and stall the realm for minutes: time it out
    const ctl = !keepalive && typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => ctl.abort(), 10000) : 0;
    try {
      const r = await fetch('api.php', {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, cache: 'no-store', keepalive, signal: ctl ? ctl.signal : undefined,
        body: JSON.stringify({ token: this.token, pid: this.id, c: this.c, realm: this.realm, ...body }),
      });
      if (!r.ok) throw new Error('http ' + r.status);
      return await r.json();
    } finally { clearTimeout(tm); }
  }

  // Joins the shared world. Returns null on success or 'offline' | 'auth' | 'full'.
  async start(token, realm = 0, state = null) {
    this.token = token || ''; this.err = '';
    this.out = []; this.ops = []; this.peers = {}; this.since = -1;
    let j;
    try { j = await this.call({ join: 1, realm: realm || 0, wv: this.wv, s: state }); } catch (e) { return 'offline'; }
    if (!j || !j.ok) return (j && j.err === 'full') ? 'full' : (j && j.err === 'auth') ? 'auth' : 'offline';
    this.id = j.pid; this.c = j.c; this.realm = j.realm; this.name = j.name; this.names[j.pid] = j.name;
    this.on = true; this.fail = 0;
    this._apply(j, null);
    return null;
  }

  send(ev) { if (this.on) this.out.push(ev); }                          // scope 'near'
  sendTo(scope, ev) { if (this.on) this.out.push(scope === 'near' ? ev : { to: scope, d: ev }); } // 'near'|'party'|'all'|pid
  chat(ch, text) {
    if (!this.on || !['say', 'party', 'world'].includes(ch)) return false;
    const m = String(text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 160);
    if (!m || (ch === 'party' && !this.party)) return false;
    this.out.push({ t: 'chat', ch, m });
    return true;
  }
  partyInvite(pid) { this.ops.push({ a: 'invite', pid }); }
  partyAccept(id) { this.ops.push({ a: 'accept', id }); this.invites = this.invites.filter((v) => v.id !== id); }
  partyDecline(id) { this.ops.push({ a: 'decline', id }); this.invites = this.invites.filter((v) => v.id !== id); }
  partyLeave() { this.ops.push({ a: 'leave' }); }
  partyKick(pid) { this.ops.push({ a: 'kick', pid }); }

  // hooks
  onChat(fn) { this._chat.push(fn); }        // fn({ch, from, name, m, t})
  onParty(fn) { this._party.push(fn); }      // fn(party | null)
  onInvite(fn) { this._invite.push(fn); }    // fn({id, from, name})
  onPartyError(fn) { this._perr.push(fn); }  // fn(code, friendlyMessage)

  stop() {
    if (!this.on) return;
    this.on = false;
    this.call({ leave: 1 }, true).catch(() => { /* ignore */ });
    this.peers = {}; this.party = null; this.invites = []; this.roster = {};
  }

  // Call regularly (main.js: every 200 ms). stateFn() -> my state; onEvents(list of {f, d}).
  tick(dt, stateFn, onEvents) {
    if (!this.on || this.err) return;
    this.timer -= dt;
    if (this.timer > 0 || this.busy) return;
    // nobody near and no party: poll once a second instead of five times (shared hosting counts every PHP request)
    this.timer = this.party || this.out.length || this.ops.length || Object.keys(this.peers).length ? this.interval : 1.0;
    this.busy = true;
    const ev = this.out; this.out = [];
    const op = this.ops.shift();
    const body = { since: this.since, s: stateFn(), ev };
    if (op) body.party = op;
    this.call(body).then(async (j) => {
      if (j && j.err === 'rejoin') { // timed out (tab asleep) or realm recycled: join again
        let r = null; try { r = await this.call({ join: 1, realm: this.realm, wv: this.wv, s: stateFn() }); } catch (e) { /* offline */ }
        if (r && r.err === 'full') { try { r = await this.call({ join: 1, wv: this.wv, s: stateFn() }); } catch (e) { r = null; } }
        if (r && r.ok) { this.c = r.c; this.realm = r.realm; this.since = -1; this._apply(r, onEvents); this.fail = 0; } else this.fail++;
        this.busy = false; return;
      }
      this.busy = false;
      if (j && (j.err === 'kicked' || j.err === 'auth')) { this.err = j.err; this.fail = 999; return; } // main.js drops to solo
      if (!j || j.err) { this.fail++; if (op) this.ops.unshift(op); return; }
      this.fail = 0;
      this._apply(j, onEvents);
    }).catch(() => { this.busy = false; this.fail++; this.out = ev.concat(this.out).slice(-200); if (op) this.ops.unshift(op); });
  }

  _apply(j, onEvents) {
    this.since = j.n;
    this.peers = j.p || {};
    for (const pid in this.peers) if (this.peers[pid] && this.peers[pid].n) this.names[pid] = this.peers[pid].n;
    if (j.r) {
      const r = {};
      for (const pid in j.r) { const [name, lvl, hero, zone] = j.r[pid]; r[pid] = { name, lvl, hero, zone }; this.names[pid] = name; }
      this.roster = r;
    }
    const party = j.party || null;
    if (party && party.names) Object.assign(this.names, party.names);
    const key = JSON.stringify(party);
    if (key !== this._partyKey) { this._partyKey = key; this.party = party; this._emit(this._party, party); }
    const inv = Array.isArray(j.inv) ? j.inv : [];
    const known = new Set(this.invites.map((v) => v.id));
    this.invites = inv;
    for (const v of inv) { this.names[v.from] = v.name; if (!known.has(v.id)) this._emit(this._invite, v); }
    if (j.pe) this._emit(this._perr, j.pe, PARTY_MSG[j.pe] || 'That did not work.');
    this.rev++;
    const game = [];
    for (const e of j.ev || []) {
      const d = e.d;
      if (d && d.t === 'chat') this._emit(this._chat, { ch: d.ch, from: d.from, name: d.name, m: d.m, t: d.ts });
      else game.push(e);
    }
    if (game.length && onEvents) onEvents(game);
  }
  _emit(list, ...a) { for (const fn of list) { try { fn(...a); } catch (e) { console.error(e); } } }
}

export const PARTY_MSG = {
  nobody: 'That player is not here any more.',
  self: 'You cannot invite yourself!',
  already: 'They are already in your party.',
  partyfull: 'The party is full (5 heroes max).',
  gone: 'That invite has expired.',
  notleader: 'Only the party leader can do that.',
  busy: 'Too many invites waiting — try again in a minute.',
};
