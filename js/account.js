// Player accounts + cloud saves (talks to auth.php). Every method resolves to
// {ok: true, msg, ...} or {ok: false, msg, err} — msg is a friendly sentence for the player.
const KEY = 'aod_token';

const MSG = {
  taken: 'That name is taken — try another!',
  baduser: 'Names need 3 to 16 letters, numbers or _ (no spaces).',
  badpass: 'Passwords need 6 to 64 characters.',
  limit: 'Too many tries! Take a short break and try again in 10 minutes.',
  wrong: "That name and password don't match. Try again!",
  wrongpass: "That password isn't right.",
  expired: "You've been signed out. Please log in again.",
  offline: "Can't reach the game server. Check your internet and try again.",
  server: 'The server had a hiccup. Try again in a moment.',
  big: 'Your save is too big to keep online.',
  badsave: 'That save could not be stored.',
  noacct: 'Please log in first.',
  pending: 'Thanks! Your account is waiting for the game master to approve it. Ask them, then log in.',
  full: 'Lots of new players are waiting for approval. Please try again later.',
  denied: 'Only the game master can do that.',
  suspended: 'This account is paused by the game master. Ask them to switch it back on.',
  nouser: 'That account does not exist any more.',
  self: 'You cannot do that to your own account.',
  admin: 'Game master accounts cannot be changed here.',
  confirm: 'Type the account name exactly to confirm.',
  state: 'That account has changed. Refresh the list.',
  stale: 'Your hero was opened on another device, so this one stopped saving.',
  nobak: 'That backup is gone. Refresh the player.',
  nosave: 'That player has no hero saved yet.',
  dupchar: 'You already have a character with that hero. Pick it from the list instead.',
  nochar: 'That character could not be found.',
  offline: 'That player is not in the game right now.',
};
const msg = (e) => MSG[e] || MSG.server;

function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

export class Account {
  constructor(url = 'auth.php') {
    this.url = url;
    this.user = '';
    this.pid = '';
    this.token = '';
    this.saveDelay = 1500;      // ms: saves arriving faster than this are merged
    this._pending = null;       // newest save string not yet sent
    this._lastSent = null;
    this._timer = 0;
    this._chain = Promise.resolve();
    this._waiters = [];
    // The server lets only the newest game window write the save (auth.php 'own'). rev counts the server's writes;
    // main.js keeps it with the local copy so an old copy on this device never beats newer progress from elsewhere.
    this.own = '';
    this.rev = null;
    this.stale = false;         // true once the server said another window owns the save: saving stops
    this.staleBy = '';          // '' | 'gm' | 'gmreset': the game master changed the hero (server/gm.php)
    this.onStale = null;        // main.js: tell the player and reload
    this.chars = [];            // the account's characters, one per hero (auth.php aod_chars): [{hero, active, t, s}]
  }
  get signedIn() { return !!this.token; }

  async _post(body, keepalive = false) {
    // a request that hangs on a flaky phone connection would hold up every later save (they go one at a time):
    // give up after a while and let the retry send it again
    const ctl = !keepalive && typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => ctl.abort(), body.a === 'save' ? 45000 : 20000) : 0;
    try {
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, cache: 'no-store', keepalive, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
      if (!r.ok) return { err: 'server' };
      return await r.json();
    } catch (e) { return { err: 'offline' }; } finally { clearTimeout(tm); }
  }
  _signedIn(j) {
    this.token = j.token || this.token; this.user = j.user || this.user; this.pid = j.pid || this.pid; this.test = !!j.test;
    this._owner(j); this.chars = Array.isArray(j.chars) ? j.chars : [];
    store(KEY, this.token);
  }
  _owner(j) { this.own = typeof j.own === 'string' ? j.own : ''; this.rev = Number.isFinite(j.rev) ? j.rev : null; this.stale = false; }
  _signedOut() {
    this.token = ''; this.user = ''; this.pid = ''; this._pending = null; this._lastSent = null;
    clearTimeout(this._timer); this._timer = 0;
    store(KEY, null);
  }

  async register(user, pass) {
    user = String(user || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(user)) return { ok: false, err: 'baduser', msg: MSG.baduser };
    if (typeof pass !== 'string' || pass.length < 6 || pass.length > 64) return { ok: false, err: 'badpass', msg: MSG.badpass };
    const j = await this._post({ a: 'register', user, pass });
    if (!j.ok) return { ok: false, err: j.err, msg: msg(j.err) };
    this._signedIn(j);
    return { ok: true, msg: `Welcome, ${j.user}! Your hero is ready.`, user: j.user, token: j.token, pid: j.pid, save: null };
  }

  // ---- game master only: new accounts waiting for approval
  async pendingList() {
    if (!this.token) return { ok: false, err: 'noacct', msg: MSG.noacct };
    const j = await this._post({ a: 'pending', token: this.token });
    return j.ok ? { ok: true, list: j.list || [] } : { ok: false, err: j.err, msg: msg(j.err) };
  }
  async decide(user, approve) {
    if (!this.token) return { ok: false, err: 'noacct', msg: MSG.noacct };
    const j = await this._post({ a: approve ? 'approve' : 'reject', token: this.token, user });
    return j.ok ? { ok: true, n: j.n, msg: approve ? `${user} can play now.` : `${user} was turned away.` } : { ok: false, err: j.err, msg: msg(j.err) };
  }

  // ---- game master only: the account control panel (auth.php gm_overview / gm_player / gm_act, see server/gm.php)
  async gm(a, extra = {}) {
    if (!this.token) return { ok: false, err: 'noacct', msg: MSG.noacct };
    const j = await this._post({ ...extra, a, token: this.token });
    return j.ok ? { ...j, ok: true } : { ok: false, err: j.err, msg: msg(j.err) };
  }

  async login(user, pass) {
    user = String(user || '').trim();
    if (!user || !pass) return { ok: false, err: 'wrong', msg: MSG.wrong };
    const j = await this._post({ a: 'login', user, pass });
    if (!j.ok) return { ok: false, err: j.err, msg: msg(j.err) };
    this._signedIn(j);
    this._lastSent = j.save || null;
    return { ok: true, msg: `Welcome back, ${j.user}!`, user: j.user, token: j.token, pid: j.pid, save: j.save || null, chars: this.chars };
  }

  // Signs in with the token kept in localStorage. {ok:false, err:'none'} when there is none.
  async resume() {
    const t = load(KEY);
    if (!t) return { ok: false, err: 'none', msg: '' };
    const j = await this._post({ a: 'session', token: t });
    if (!j.ok) {
      if (j.err === 'expired') this._signedOut(); // keep the token when merely offline
      return { ok: false, err: j.err, msg: msg(j.err) };
    }
    this.token = t; this.user = j.user; this.pid = j.pid; this.test = !!j.test;
    this._owner(j); this.chars = Array.isArray(j.chars) ? j.chars : [];
    this._lastSent = j.save || null;
    return { ok: true, msg: `Welcome back, ${j.user}!`, user: j.user, token: t, pid: j.pid, save: j.save || null, chars: this.chars };
  }

  // Stores the game's save string online. Calls are merged (debounced by saveDelay) and sent one
  // at a time; the promise resolves when this string (or a newer one) is stored.
  // opts.now: send immediately (e.g. on quit). opts.unload: page is closing (uses keepalive).
  save(saveString, opts = {}) {
    if (!this.token) return Promise.resolve({ ok: false, err: 'noacct', msg: MSG.noacct });
    if (this.stale) return Promise.resolve({ ok: false, err: 'stale', msg: MSG.stale });
    if (typeof saveString !== 'string') return Promise.resolve({ ok: false, err: 'badsave', msg: MSG.badsave });
    if (saveString === this._lastSent && this._pending === null) return Promise.resolve({ ok: true, msg: 'Saved' });
    this._pending = saveString;
    const p = new Promise((res) => this._waiters.push(res));
    clearTimeout(this._timer);
    if (opts.now || opts.unload) this._flush(!!opts.unload);
    else this._timer = setTimeout(() => this._flush(false), this.saveDelay);
    return p;
  }
  flush() { return this._pending === null ? Promise.resolve({ ok: true, msg: 'Saved' }) : this.save(this._pending, { now: true }); }

  _flush(unload) {
    this._timer = 0;
    this._chain = this._chain.then(async () => {
      if (this._pending === null) return;
      const s = this._pending, waiters = this._waiters, token = this.token;
      this._pending = null; this._waiters = [];
      if (!token || this.stale) { for (const w of waiters) w(this.stale ? { ok: false, err: 'stale', msg: MSG.stale } : { ok: false, err: 'noacct', msg: MSG.noacct }); return; }
      // browsers cap keepalive bodies at 64 KB
      const body = { a: 'save', token, save: s };
      if (this.own) body.own = this.own;
      const j = await this._post(body, unload && s.length < 60000);
      let res;
      if (j.ok) { this._lastSent = s; if (Number.isFinite(j.rev)) this.rev = j.rev; res = { ok: true, msg: 'Saved' }; }
      else if (j.err === 'stale') {
        this.stale = true; this.staleBy = j.by === 'gm' || j.by === 'gmreset' ? j.by : ''; this._pending = null; clearTimeout(this._timer); this._timer = 0;
        res = { ok: false, err: 'stale', msg: MSG.stale };
        if (this.onStale) { try { this.onStale(); } catch (e) { console.error(e); } }
      } else {
        if (j.err === 'offline' || j.err === 'server') { if (this._pending === null) { this._pending = s; this._timer = setTimeout(() => this._flush(false), 10000); } }
        res = { ok: false, err: j.err, msg: msg(j.err) };
        if (j.err === 'expired') this._signedOut();
      }
      for (const w of waiters) w(res);
    });
    return this._chain;
  }

  // Plays another character of this account: the one being played is parked on the server and the chosen hero's
  // comes back (hero '' = a brand-new character, save null). Waits for a save in flight first.
  async switchChar(hero) {
    if (!this.token) return { ok: false, err: 'noacct', msg: MSG.noacct };
    await this.flush(); await this._chain;
    const j = await this._post({ a: 'switch', token: this.token, own: this.own || undefined, hero: hero || '' });
    if (!j.ok) return { ok: false, err: j.err, msg: msg(j.err) };
    this._owner(j); this.chars = Array.isArray(j.chars) ? j.chars : this.chars; this._lastSent = j.save || null;
    return { ok: true, save: j.save || null, chars: this.chars };
  }

  // Wipes the online save so the player starts over (asks for the password again).
  async reset(pass) {
    if (!this.token) return { ok: false, err: 'noacct', msg: MSG.noacct };
    this._pending = null; clearTimeout(this._timer);
    await this._chain; // let a save in flight finish first, so it cannot land after the reset
    const j = await this._post({ a: 'reset', token: this.token, pass });
    if (!j.ok) return { ok: false, err: j.err, msg: j.err === 'wrong' ? MSG.wrongpass : msg(j.err) };
    this._lastSent = null; if (Number.isFinite(j.rev)) this.rev = j.rev;
    return { ok: true, msg: 'Your adventure has been reset. A fresh start!' };
  }

  // Stops saving for good (the game master is about to replace this hero on the server): waits for a save in flight.
  async hold() { this.stale = true; this._pending = null; clearTimeout(this._timer); this._timer = 0; await this._chain; }

  async changePassword(oldPass, newPass) {
    if (!this.token) return { ok: false, err: 'noacct', msg: MSG.noacct };
    if (typeof newPass !== 'string' || newPass.length < 6 || newPass.length > 64) return { ok: false, err: 'badpass', msg: MSG.badpass };
    const j = await this._post({ a: 'password', token: this.token, old: oldPass, new: newPass });
    if (!j.ok) return { ok: false, err: j.err, msg: j.err === 'wrong' ? MSG.wrongpass : msg(j.err) };
    return { ok: true, msg: 'Password changed! Other devices have been signed out.' };
  }

  async logout() {
    await this.flush();
    const t = this.token;
    this._signedOut();
    if (t) await this._post({ a: 'logout', token: t });
    return { ok: true, msg: 'Signed out. See you soon!' };
  }
}
