// Per-class vehicle sounds (story + multiplayer). Packs are lazy-loaded so
// phones only decode the classes you actually hear. Missing clips fall back
// to the existing generic car_engine_idle / car_engine_rev / car_horn /
// door_open / tire_skid banks, and crash hits stay on the existing car_hit_*
// samples. Remote cars are mixed with PannerNodes.

export const VEH_KINDS = [
  'sedan', 'suv', 'suv-luxury', 'hatchback-sports', 'van', 'truck',
  'police', 'taxi', 'ambulance', 'boxtruck', 'semi', 'military'
];
export const VEH_CLIPS = ['idle', 'drive', 'start', 'horn', 'door_open', 'door_close', 'brake', 'skid'];

const ALIAS = { pickup: 'truck', 'hatchback': 'hatchback-sports', 'suvluxury': 'suv-luxury', 'box-truck': 'boxtruck', 'box_truck': 'boxtruck' };
const FALLBACK = {
  idle: 'car_engine_idle',
  drive: 'car_engine_rev',
  start: 'car_engine_idle',
  horn: 'car_horn',
  door_open: 'door_open',
  door_close: 'door_open',
  brake: 'tire_skid',
  skid: 'tire_skid'
};
const MAX_REMOTE = 4;
const MAXD = 70;

export function vehKind(k) {
  if (!k) return 'sedan';
  const n = String(k).toLowerCase();
  if (VEH_KINDS.includes(n)) return n;
  if (ALIAS[n]) return ALIAS[n];
  if (n.includes('semi') || n.includes('tractor')) return 'semi';
  if (n.includes('military') || n.includes('army')) return 'military';
  if (n.includes('box') || n.includes('delivery')) return 'boxtruck';
  if (n.includes('ambulance')) return 'ambulance';
  if (n.includes('police')) return 'police';
  if (n.includes('taxi') || n.includes('cab')) return 'taxi';
  if (n.includes('hatch') || n.includes('sport')) return 'hatchback-sports';
  if (n.includes('lux')) return 'suv-luxury';
  if (n.includes('suv')) return 'suv';
  if (n.includes('van')) return 'van';
  if (n.includes('pickup') || n.includes('truck')) return 'truck';
  return 'sedan';
}

export function installVehAudio(P) {
  if (P._vehInstalled) return P;
  P._vehInstalled = true;
  P.VEH_KINDS = VEH_KINDS;
  P.VEH_CLIPS = VEH_CLIPS;

  const prevSus = P.suspendAll;
  P.suspendAll = function () {
    try { this.vehStopAll && this.vehStopAll(); } catch (e) { /* ignore */ }
    return prevSus.call(this);
  };

  P.vehKind = vehKind;

  P.vehName = function (kind, clip) {
    return 'veh/' + vehKind(kind) + '/' + clip;
  };

  P.vehWarm = function (kind) {
    kind = vehKind(kind);
    this._vehReady = this._vehReady || {};
    if (this._vehReady[kind]) return this._vehReady[kind];
    const ps = VEH_CLIPS.map(c => this.load(this.vehName(kind, c)));
    return this._vehReady[kind] = Promise.all(ps).then(() => kind);
  };

  P._vehBuf = function (kind, clip) {
    const n = this.vehName(kind, clip);
    if (this.bufs[n]) return n;
    this.load(n);
    const fb = FALLBACK[clip];
    if (fb && this.bufs[fb]) return fb;
    if (fb) this.load(fb);
    return this.bufs[fb] ? fb : null;
  };

  P._vehLog = function (kind, clip, extra) {
    this._logAud && this._logAud('veh', Object.assign({ kind: vehKind(kind), clip, name: this.vehName(kind, clip) }, extra || {}));
  };

  P._vehSlots = function () {
    return this._vehMap || (this._vehMap = new Map());
  };

  P._vehStopSrc = function (s) {
    if (!s) return;
    try { if (s.g && s.g.gain) s.g.gain.setTargetAtTime(0, this.ctx ? this.ctx.currentTime : 0, .08); } catch (e) { /* ignore */ }
    setTimeout(() => { try { s.stop && s.stop(); } catch (err) { /* ignore */ } }, 400);
  };

  P._vehGet = function (id) {
    const m = this._vehSlots();
    let s = m.get(id);
    if (!s) { s = { id, idle: null, drive: null, skid: null, kind: null }; m.set(id, s); }
    return s;
  };

  P._vehCull = function () {
    const m = this._vehSlots();
    const rem = [];
    for (const [id, s] of m) if (id !== 'local' && id !== 'story' && s && !s.local) rem.push(s);
    if (rem.length <= MAX_REMOTE) return;
    rem.sort((a, b) => (b._d == null ? 1e9 : b._d) - (a._d == null ? 1e9 : a._d));
    while (rem.length > MAX_REMOTE) {
      const s = rem.pop();
      this.vehEngine(s.id, { on: false });
    }
  };

  P._vehLoop = function (slot, key, name, o) {
    const ctx = this.ctx; if (!ctx) return null;
    const cur = slot[key];
    if (cur && cur._atqName === name && !cur._dead) return cur;
    if (cur) { this._vehStopSrc(cur); slot[key] = null; }
    if (!name) return null;
    const src = this.play(name, {
      loop: true, vol: 0, jit: 0,
      pos: o.local ? null : (o.pos || null),
      flat: !!o.local,
      maxD: o.maxD || MAXD,
      ref: o.local ? 8 : 4
    });
    if (src && !src.dummy) { slot[key] = src; return src; }
    return null;
  };

  P.vehEngine = function (id, o = {}) {
    if (!this.ctx) return;
    id = id || 'local';
    const kind = vehKind(o.kind);
    this.vehWarm(kind);
    const on = !!o.on;
    const slot = this._vehGet(id);
    slot.kind = kind; slot.local = !!o.local; slot.pos = o.pos || slot.pos;
    if (o.pos) slot._d = this.dist(o.pos);
    const t = this.ctx.currentTime;
    if (!on) {
      this._vehStopSrc(slot.idle); this._vehStopSrc(slot.drive); this._vehStopSrc(slot.skid);
      slot.idle = slot.drive = slot.skid = null;
      this._vehSlots().delete(id);
      return;
    }
    if (!o.local) this._vehCull();
    const rpm = Math.max(0, Math.min(1, o.rpm == null ? 0 : o.rpm));
    const thr = Math.max(0, Math.min(1, o.throttle == null ? rpm : o.throttle));
    const idleName = this._vehBuf(kind, 'idle');
    const driveName = this._vehBuf(kind, 'drive');
    const idle = this._vehLoop(slot, 'idle', idleName, o);
    const drive = this._vehLoop(slot, 'drive', driveName, o);
    if (idle && idle.g) {
      idle.g.gain.setTargetAtTime(.28 + (1 - thr) * .18 + rpm * .08, t, .12);
      if (idle.playbackRate && idle.playbackRate.setTargetAtTime) idle.playbackRate.setTargetAtTime(.9 + rpm * .28, t, .16);
      if (o.pos && !o.local) this.move(idle, o.pos);
    }
    if (drive && drive.g) {
      drive.g.gain.setTargetAtTime(thr * .42 + rpm * .28, t, .1);
      if (drive.playbackRate && drive.playbackRate.setTargetAtTime) drive.playbackRate.setTargetAtTime(.85 + rpm * .45 + thr * .12, t, .12);
      if (o.pos && !o.local) this.move(drive, o.pos);
    }
    // Brake squeal / skid loops, volume from amt
    const skidAmt = Math.max(0, o.skid || 0);
    const brkAmt = Math.max(0, o.brake || 0);
    const tireAmt = Math.max(skidAmt, brkAmt);
    if (tireAmt > .04) {
      const clip = brkAmt >= skidAmt && brkAmt > .08 ? 'brake' : 'skid';
      const tn = this._vehBuf(kind, clip) || this._vehBuf(kind, 'skid');
      const sk = this._vehLoop(slot, 'skid', tn, o);
      if (sk && sk.g) {
        sk.g.gain.setTargetAtTime(Math.min(.55, tireAmt), t, .08);
        if (o.pos && !o.local) this.move(sk, o.pos);
      }
    } else if (slot.skid && slot.skid.g) {
      slot.skid.g.gain.setTargetAtTime(0, t, .1);
    }
    if (!slot._loggedOn) { slot._loggedOn = 1; this._vehLog(kind, 'idle', { id, rpm, throttle: thr }); }
  };

  P._vehOneShot = function (kind, clip, pos, o = {}) {
    kind = vehKind(kind);
    const vol = o.vol ?? .85, jit = o.jit ?? .02, maxD = o.maxD || MAXD;
    const go = () => {
      const n = this._vehBuf(kind, clip);
      this._vehLog(kind, clip, { pos: !!pos, buf: n || null });
      if (!n) return null;
      return this.play(n, { vol, jit, pos: pos || null, flat: !pos, maxD, rate: 1 });
    };
    if (this.bufs[this.vehName(kind, clip)]) return go();
    return this.vehWarm(kind).then(go);
  };

  P.vehStart = function (kind, pos, o = {}) {
    return this._vehOneShot(kind, 'start', pos, Object.assign({ vol: .85, maxD: MAXD }, o));
  };

  P.vehHorn = function (kind, pos, o = {}) {
    const played = this._vehOneShot(kind, 'horn', pos, Object.assign({ vol: .85, maxD: 50 }, o));
    if (played && typeof played.then === 'function') {
      return played.then(src => { if (!src) this.horn(pos); return src; });
    }
    if (!played) this.horn(pos);
    return played;
  };

  P.vehDoor = function (kind, which, pos, o = {}) {
    const clip = which === 'close' ? 'door_close' : 'door_open';
    return this._vehOneShot(kind, clip, pos, Object.assign({ vol: .8, jit: .03, maxD: 30 }, o));
  };

  P.vehStopAll = function () {
    const m = this._vehSlots();
    for (const [id, s] of m) {
      this._vehStopSrc(s.idle); this._vehStopSrc(s.drive); this._vehStopSrc(s.skid);
    }
    m.clear();
  };

  // Play every clip of a class once (proof / debug). Returns a promise of the names that sounded.
  P.vehPreview = function (kind, o = {}) {
    kind = vehKind(kind);
    return this.vehWarm(kind).then(() => {
      const pos = o.pos || null;
      const played = [];
      for (const clip of VEH_CLIPS) {
        const n = this._vehBuf(kind, clip);
        this._vehLog(kind, clip, { preview: 1, buf: n || null });
        if (!n) continue;
        const src = this.play(n, { vol: o.vol ?? .7, jit: 0, pos, flat: !pos, loop: false, maxD: 80, rate: 1 });
        if (src && !src.dummy) played.push({ kind, clip, name: n });
      }
      return played;
    });
  };

  return P;
}
