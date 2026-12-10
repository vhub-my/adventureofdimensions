// Co-op networking: polls the PHP room relay (api.php).
export class Net {
  constructor() {
    this.on = false;
    this.id = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    this.room = '';
    this.peers = {};
    this.out = [];
    this.since = -1;
    this.busy = false;
    this.timer = 0;
    this.fail = 0;
    this.interval = 0.2;
  }
  async call(body) {
    const r = await fetch(`api.php?room=${this.room}&id=${this.id}&since=${this.since}`, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store', keepalive: !!body.leave,
    });
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }
  static code() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += a[Math.random() * a.length | 0]; return s; }
  // Returns null on success or an error code string.
  async start(room, create, state) {
    this.room = room.toUpperCase(); this.since = -1; this.out = []; this.peers = {};
    let j;
    try { j = await this.call({ create: create ? 1 : 0, s: state }); } catch (e) { return 'offline'; }
    if (!j || j.err) return (j && j.err) || 'offline';
    this.since = j.n; this.peers = j.p || {}; this.on = true; this.fail = 0; this.host = !!create;
    return null;
  }
  send(ev) { if (this.on) this.out.push(ev); }
  stop() {
    if (!this.on) return;
    this.on = false;
    try { this.call({ leave: 1 }); } catch (e) { /* ignore */ }
    this.peers = {};
  }
  // Call every frame. stateFn() -> my state. onEvents(list of {f, d}).
  tick(dt, stateFn, onEvents) {
    if (!this.on) return;
    this.timer -= dt;
    if (this.timer > 0 || this.busy) return;
    this.timer = this.interval;
    this.busy = true;
    const ev = this.out; this.out = [];
    this.call({ s: stateFn(), ev }).then((j) => {
      this.busy = false;
      if (j && j.err === 'noroom' && this.host) { this.call({ create: 1, s: stateFn() }).then((r) => { if (r && r.ok) this.since = r.n; }).catch(() => {}); return; } // room expired while we were away: reopen it
      if (!j || j.err) { this.fail++; return; }
      this.fail = 0;
      this.since = j.n; this.peers = j.p || {}; this.rev = (this.rev || 0) + 1;
      if (j.ev && j.ev.length) onEvents(j.ev);
    }).catch(() => { this.busy = false; this.fail++; this.out = ev.concat(this.out).slice(-200); });
  }
}
