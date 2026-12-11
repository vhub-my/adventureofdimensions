// Party voice chat: WebRTC peer-to-peer mesh between party members only (max 5 => 4 links).
// Signalling travels through the realm relay as {t:'rtc', k, ...} events sent to one pid; the
// server only delivers 'rtc' between members of the same party. No TURN server: if two players
// cannot reach each other directly the link shows failed:true in state().
//
// Usage: const voice = new Voice(net);
//   net events: case 'rtc': voice.onSignal(from, d)
//   whenever the party changes: voice.update(party ? party.members : [])
//   await voice.start() -> {ok, msg}; voice.stop(); voice.setMuted(b); voice.setPushToTalk(b); voice.talk(b)
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const GATHER_MS = 2500;     // wait at most this long for ICE candidates before sending the SDP
const RETRY_MS = 15000;     // retry a failed link after this long (lower pid re-offers)
const MAX_RETRY = 2;

export class Voice {
  constructor(net) {
    this.net = net;
    this.on = false;
    this.muted = false;
    this.ptt = false;
    this.talking = false;
    this.members = [];       // party member pids (without me)
    this.links = {};         // pid -> {pc, audio, analyser, failed, tries, timer}
    this.stream = null;
    this.ctx = null;
    this.myAnalyser = null;
    this.err = '';
  }
  get me() { return this.net.id; }

  async start() {
    if (this.on) return { ok: true, msg: 'Voice chat is on.' };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      this.err = 'unsupported'; return { ok: false, msg: "Voice chat doesn't work in this browser." };
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    } catch (e) {
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      const none = e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError');
      this.err = denied ? 'denied' : none ? 'nomic' : 'micfail';
      return { ok: false, msg: denied ? 'Microphone permission was blocked. Allow the microphone in your browser to talk with your party.' : none ? 'No microphone found.' : "Couldn't start the microphone." };
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { this.ctx = new AC(); if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); this.myAnalyser = this._analyse(this.stream); }
    } catch (e) { this.ctx = null; }
    this.on = true; this.err = '';
    this._applyMic();
    for (const pid of this.members) this._ensure(pid);
    return { ok: true, msg: 'Voice chat is on — your party can hear you.' };
  }

  stop() {
    if (!this.on) return;
    for (const pid of Object.keys(this.links)) { this._signal(pid, { k: 'bye' }); this._drop(pid); }
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null; this.myAnalyser = null;
    if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; }
    this.on = false;
  }

  setMuted(b) { this.muted = !!b; this._applyMic(); }
  setPushToTalk(b) { this.ptt = !!b; this.talking = false; this._applyMic(); }
  talk(b) { this.talking = !!b; this._applyMic(); }
  _applyMic() {
    const live = !this.muted && (!this.ptt || this.talking);
    if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = live;
  }

  // Call whenever the party changes (pids may include me).
  update(pids) {
    const me = this.me;
    const next = (Array.isArray(pids) ? pids : []).filter((p) => p && p !== me);
    for (const pid of Object.keys(this.links)) if (!next.includes(pid)) this._drop(pid);
    this.members = next;
    if (this.on) for (const pid of next) this._ensure(pid);
  }

  state() {
    const peers = {};
    for (const pid of this.members) {
      const L = this.links[pid];
      const cs = L ? L.pc.connectionState : 'none';
      peers[pid] = { connected: cs === 'connected', state: cs, failed: !!(L && L.failed), level: L && L.analyser ? level(L.analyser) : 0 };
    }
    return { on: this.on, muted: this.muted, ptt: this.ptt, talking: this.talking, err: this.err, peers, myLevel: this.myAnalyser && !this.muted && (!this.ptt || this.talking) ? level(this.myAnalyser) : 0 };
  }

  // Incoming signalling event from party member `from`.
  async onSignal(from, d) {
    if (!d || !this.members.includes(from)) return; // voice only with party members
    const me = this.me;
    try {
      if (d.k === 'bye') { this._drop(from); return; }
      if (!this.on) return;
      if (d.k === 'hello') { // the other side just turned voice on
        if (me < from) { const L = this.links[from]; if (L && L.pc.connectionState !== 'connected') this._drop(from); if (!this.links[from]) this._offer(from); }
        return;
      }
      if (d.k === 'offer' && me > from && typeof d.sdp === 'string') {
        this._drop(from);
        const L = this._link(from);
        await L.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
        await L.pc.setLocalDescription(await L.pc.createAnswer());
        await gathered(L.pc);
        if (this.links[from] === L) this._signal(from, { k: 'answer', id: d.id, sdp: L.pc.localDescription.sdp });
        return;
      }
      if (d.k === 'answer' && me < from && typeof d.sdp === 'string') {
        const L = this.links[from];
        if (L && L.id === d.id && L.pc.signalingState === 'have-local-offer') await L.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
      }
    } catch (e) {
      console.warn('voice signal', e);
      const L = this.links[from]; if (L) L.failed = true;
    }
  }

  // ---- internals -----------------------------------------------------------------------------
  _signal(pid, d) { this.net.sendTo(pid, { t: 'rtc', ...d }); }
  _ensure(pid) {
    if (this.links[pid]) return;
    if (this.me < pid) this._offer(pid);
    else this._signal(pid, { k: 'hello' }); // ask the lower pid to make the offer (avoids glare)
  }
  _link(pid) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const L = { id: Math.random().toString(36).slice(2, 10), pc, audio: null, analyser: null, failed: false, tries: (this.links[pid] && this.links[pid].tries) || 0, timer: 0 };
    this.links[pid] = L;
    if (this.stream) for (const t of this.stream.getAudioTracks()) pc.addTrack(t, this.stream);
    pc.ontrack = (e) => {
      const s = e.streams[0] || new MediaStream([e.track]);
      if (!L.audio) { L.audio = new Audio(); L.audio.autoplay = true; }
      L.audio.srcObject = s;
      L.audio.play().catch(() => { /* autoplay blocked until the next click; Chrome allows it after getUserMedia */ });
      L.analyser = this._analyse(s);
    };
    pc.onconnectionstatechange = () => {
      if (this.links[pid] !== L) return;
      const cs = pc.connectionState;
      if (cs === 'connected') { L.failed = false; L.tries = 0; }
      if (cs === 'failed') {
        L.failed = true;
        if (this.me < pid && L.tries < MAX_RETRY) {
          clearTimeout(L.timer);
          L.timer = setTimeout(() => { if (this.links[pid] === L && this.on) { const n = L.tries + 1; this._drop(pid); this._offer(pid); if (this.links[pid]) this.links[pid].tries = n; } }, RETRY_MS);
        }
      }
    };
    return L;
  }
  async _offer(pid) {
    const L = this._link(pid);
    try {
      if (!this.stream) L.pc.addTransceiver('audio', { direction: 'recvonly' });
      await L.pc.setLocalDescription(await L.pc.createOffer());
      await gathered(L.pc);
      if (this.links[pid] === L) this._signal(pid, { k: 'offer', id: L.id, sdp: L.pc.localDescription.sdp });
    } catch (e) { L.failed = true; }
  }
  _drop(pid) {
    const L = this.links[pid];
    if (!L) return;
    delete this.links[pid];
    clearTimeout(L.timer);
    try { L.pc.close(); } catch (e) { /* ignore */ }
    if (L.audio) { L.audio.srcObject = null; }
  }
  _analyse(stream) {
    if (!this.ctx) return null;
    try {
      const a = this.ctx.createAnalyser(); a.fftSize = 512;
      this.ctx.createMediaStreamSource(stream).connect(a);
      return a;
    } catch (e) { return null; }
  }
}

function level(a) {
  const buf = new Float32Array(a.fftSize);
  a.getFloatTimeDomainData(buf);
  let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.min(1, Math.sqrt(s / buf.length) * 4);
}

// Resolves once ICE gathering is complete (or after GATHER_MS), so one message carries the SDP
// with its candidates (no trickle; keeps signalling to one event each way).
function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(done, GATHER_MS);
    function done() { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', chk); res(); }
    function chk() { if (pc.iceGatheringState === 'complete') done(); }
    pc.addEventListener('icegatheringstatechange', chk);
  });
}
