// Simulation : physique simplifiée en coordonnées piste (s, d), IA, accidents, stands, sessions
import { PIT, HW } from './tracks.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const rnd = Math.random;
function gauss() { let u = 0; for (let i = 0; i < 4; i++) u += rnd(); return (u - 2) * 1.73; }

const TYG = { S: 1.016, M: 1, H: 0.987 }, TYW = { S: 1.6, M: 1, H: 0.62 };
const LEN = { f1: 4.75, gt: 4.5, proto: 4.95, stock: 5.05, rally: 4.05, retro: 4.35, pickup: 5.05 };
export const POINTS = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const PARC = [-22, -28.8, -15.2]; // parc fermé : les trois premiers se garent sous le podium
export const PODIUM_R = [-22, -25.2, -18.8], PODIUM_H = [1.0, 0.7, 0.5];

export class Sim {
  constructor(track, entries, o) {
    this.tr = track; this.L = track.L; this.type = o.type; this.o = o; this.t = 0;
    this.wet = o.wet || 0; this.chaos = o.chaos ?? 1;
    this.events = []; this.fx = []; this.haz = []; this.act = [];
    this.lights = 0; this.vsc = false; this.vscV = 90; this.flag = false; this.done = false; this.fastest = null; this.finCount = 0; this.leader = null; this._oc = 0;
    this.cars = entries.map((e, i) => this.mkCar(e, i));
    if (this.type === 'race') {
      this.phase = 'grid';
      const grid = o.grid || this.cars.map((c, i) => i);
      grid.forEach((ci, k) => {
        const c = this.cars[ci]; c.state = 'grid'; c.dist = -6 - k * 3.75; c.s = c.dist + this.L; c.d = k % 2 ? -2.4 : 2.4; c.gridPos = k + 1;
        c.react = 0.12 + rnd() * 0.5 + (rnd() < 0.03 * this.chaos ? 1.5 + rnd() * 2 : 0);
        c.pilot.st = 'out'; c.pilot.vis = true;
      });
    } else {
      this.phase = 'run'; this.clock = o.duration;
      for (const c of this.cars) { this.toGarage(c); c.departT = 1 + rnd() * Math.min(25, o.duration * 0.15); }
    }
    this.order = this.cars.slice(); this.updOrder();
  }

  mkCar(e, i) {
    const pace0 = 1 + gauss() * 0.006 + Math.min(e.points || 0, 200) * 0.00005;
    return { i, e, team: e.team, pace0, pace: pace0, dist: 0, s: 0, d: 0, v: 0, yaw: 0, spin: 0, spinRate: 0, spinT: 0, slide: 0, state: 'garage', surf: 0,
      lapT0: 0, lapValid: false, last: 0, best: 0, laps: 0, finished: false, finT: 0, rank: 0, pos: i + 1, gridPos: 0,
      damage: 0, wear: 0, tyre: this.pickTyre(), boost: 0, boxT0: 1, wantPit: false, pits: 0, boxT: 0, pitChk: -1,
      err: 1, errT: 0, aggr: 0.75 + rnd() * 0.5, passSide: 0, passO: null, passT: 0, steer: 0, ax: 0, brake: false, draft: false,
      len: LEN[e.type] || 4.6, hop: 0, hopV: 0, rollA: 0, rollV: 0, wob: 0, lock: 0, anim: null, departT: 0, stint: 0, outT: 0, removed: false, hitT: -9, react: 0, d0: 0,
      boxS: PIT.box0 + PIT.boxStep * e.team, stopS: PIT.box0 + PIT.boxStep * e.team + (e.slot ? -2.3 : 2.05), gs: PIT.box0 + PIT.boxStep * e.team + (e.slot ? 2.1 : -2.1),
      pilot: { vis: false, r: 0, d: 0, y: 0, walk: 0, st: 'in', t: 0, face: 0, wp: null } };
  }
  pickTyre(soft) { if (this.wet > 0.3) return 'P'; const r = rnd(); return soft ? (r < 0.6 ? 'S' : 'M') : r < 0.36 ? 'S' : r < 0.76 ? 'M' : 'H'; }
  rel(c) { return c.s > this.L / 2 ? c.s - this.L : c.s; }
  setRel(c, r) { const lap = Math.floor(c.dist / this.L); let nd = lap * this.L + r; if (r < 0) nd += this.L; if (nd - c.dist > this.L / 2) nd -= this.L; if (c.dist - nd > this.L / 2) nd += this.L; c.dist = nd; c.s = ((nd % this.L) + this.L) % this.L; }
  toGarage(c) { c.state = 'garage'; c.v = 0; this.setRel(c, c.gs); c.d = PIT.garD; c.yaw = -Math.PI / 2; c.spin = 0; c.slide = 0; c.rollA = 0; c.hop = 0; c.pilot.st = 'out'; c.pilot.vis = true; }
  rel0(dist) { const s = ((dist % this.L) + this.L) % this.L; return s > this.L / 2 ? s - this.L : s; }
  ev(type, text, car) { this.events.push({ type, text, car, t: this.t }); if (this.events.length > 60) this.events.shift(); }
  emit(t, c, n = 1, x = 0) { if (this.fx.length < 200) this.fx.push({ t, s: c.s, d: c.d, n, x }); }

  startRace() { if (this.phase !== 'grid') return; this.phase = 'boarding'; this.bT = this.t; for (const c of this.cars) { c.pilot.st = 'board'; c.pilot.t = -rnd() * 1.6; } }

  step(dt) {
    this.t += dt; const T = this.t;
    // phases
    if (this.type !== 'race') {
      if (this.phase === 'run') { this.clock -= dt; if (this.clock <= 0) { this.clock = 0; this.phase = 'flag'; this.flagT = T; this.flag = true; for (const c of this.cars) c.wantPit = true; this.ev('flag', 'Drapeau à damier — fin de la session'); } }
      else if (this.phase === 'flag' && !this.done) { let busy = false; for (const c of this.cars) if (!c.removed && c.state !== 'garage' && c.state !== 'out') busy = true; if (!busy || T - this.flagT > 80) this.done = true; }
    } else {
      if (this.phase === 'boarding' && T - this.bT > 4.4) { this.phase = 'lights'; this.lT = T; this.hold = 0.5 + rnd() * 1.4; }
      else if (this.phase === 'lights') {
        this.lights = Math.min(5, Math.floor((T - this.lT) / 0.9) + 1);
        if (T - this.lT > 4.5 + this.hold) { this.lights = 0; this.phase = 'green'; this.greenT = T; for (const c of this.cars) c.lapT0 = T; this.ev('start', 'DÉPART !'); }
      } else if (this.phase === 'flag' && !this.done) {
        let run = false; for (const c of this.cars) if (!c.finished && c.state !== 'out' && !c.removed) run = true;
        if (!run || T - this.flagT > 70) this.done = true;
      }
    }
    const act = this.act; act.length = 0; this.haz.length = 0;
    for (const c of this.cars) {
      if (c.removed || c.state === 'garage' || c.anim) continue; act.push(c);
      if ((c.state === 'spin' || c.state === 'out') && Math.abs(c.d) < 9) this.haz.push(c);
    }
    if (this.type === 'race') { let v = false; for (const h of this.haz) if (h.state === 'out' && Math.abs(h.d) < 7.6 && h.hop <= 0) v = true;
      if (v && !this.vsc && this.phase === 'green') { this.vsc = true; this.ev('vsc', 'Voiture de sécurité virtuelle : tout le monde ralentit'); } else if (!v && this.vsc) { this.vsc = false; this.ev('green', 'Drapeau vert : la course est relancée !'); } }
    this.vscV += ((this.vsc ? 36 : 90) - this.vscV) * Math.min(1, dt * 0.7);
    act.sort((a, b) => a.s - b.s); for (let p = 0; p < act.length; p++) act[p]._p = p;
    for (const c of this.cars) this.updCar(c, dt);
    this.collide();
    for (const c of this.cars) this.updPilot(c, dt);
    if (++this._oc % 12 === 0) this.updOrder();
  }

  garageOut(c) { // sort du box en marche avant puis braque dans la voie des stands
    const R = 6.5, s1 = PIT.garD - PIT.laneD - R, len = s1 + Math.PI * R / 2, HP = Math.PI / 2;
    return { t: 0, dur: 4.2, len, fn: u => { const p = u * len; if (p < s1) return [c.gs, PIT.garD - p, -HP]; const a = (p - s1) / R; return [c.gs + R - R * Math.cos(a), PIT.laneD + R - R * Math.sin(a), -HP + a]; },
      done: () => { c.state = 'pitout'; c.v = 8; c.yaw = 0; } };
  }
  garageIn(c) { // avance devant son box puis recule en braquant dans le garage
    const R = PIT.garD - PIT.boxD, x1 = c.gs + R, l1 = Math.abs(x1 - c.stopS), l2 = Math.PI * R / 2, len = l1 + l2, HP = Math.PI / 2;
    const an = { t: 0, dur: 5.5, len, rev: false, fn: u => { const p = u * len; if (p < l1) { an.rev = x1 < c.stopS; return [c.stopS + (x1 - c.stopS) * (p / l1), PIT.boxD, 0]; } an.rev = true; const a = HP - (p - l1) / R; return [c.gs + R - R * Math.cos(a), PIT.garD - R * Math.sin(a), -HP + a]; },
      done: () => { c.state = 'garage'; c.yaw = -HP; c.v = 0; c.steer = 0; c.pilot.st = 'exit'; c.pilot.t = 0; c.pilot.vis = true; c.departT = this.t + 8 + rnd() * 22; } };
    return an;
  }
  laneClear(c, wide) {
    for (const o of this.act) { if (o === c || (o.state !== 'pitin' && o.state !== 'pitout')) continue; const r = this.rel(o); if (r > c.boxS - (wide ? 85 : 30) && r < c.boxS + 25) return false; }
    for (const o of this.cars) if (o !== c && o.anim && Math.abs(o.boxS - c.boxS) < 20) return false;
    return true;
  }

  updCar(c, dt) {
    const T = this.t;
    if (c.anim) {
      const a = c.anim; a.t += dt; const u = smooth(a.t / a.dur), q = a.fn(u), py = c.yaw;
      this.setRel(c, q[0]); c.d = q[1]; c.yaw = q[2]; c.v = a.len / a.dur * 6 * u * (1 - u) * (a.rev ? -1 : 1) * (q[3] || 1); c.steer += (clamp((c.yaw - py) / Math.max(dt, 1e-3) * 0.9 * (a.rev ? -1 : 1), -0.5, 0.5) - c.steer) * Math.min(1, 8 * dt);
      if (a.t >= a.dur) { c.anim = null; a.done(); }
      return;
    }
    switch (c.state) {
      case 'garage': {
        const p = c.pilot;
        if (this.phase === 'run' && this.clock > 25) {
          if (p.st === 'out' && T >= c.departT - 2.2) { p.st = 'board'; p.t = 0; }
          if (p.st === 'in' && T >= c.departT && this.laneClear(c, true)) {
            c.tyre = this.pickTyre(true); c.wear = 0; c.stint = 2 + ((rnd() * 3) | 0); c.wantPit = false; c.lapValid = false;
            c.anim = this.garageOut(c);
          }
        }
        break;
      }
      case 'grid': if (this.phase === 'green' && T >= this.greenT + c.react) { c.state = 'track'; this.emit('smoke', c, 1); this.emit('skid', c, 1, 0); } break;
      case 'track': case 'pitin': case 'pitout': this.drive(c, dt); break;
      case 'box': {
        c.v = 0; c.boxT -= dt;
        if (this.type === 'race') { if (!c.finished && c.boxT <= 0 && this.laneClear(c)) c.state = 'pitout'; }
        else if (c.boxT <= 0) {
          c.anim = this.garageIn(c);
          c.state = 'garage';
        }
        break;
      }
      case 'spin': this.updSpin(c, dt); if (c.v > 5 && rnd() < dt * 40) this.emit('skid', c, 1, c.yaw + c.spin); break;
      case 'out': {
        c.outT += dt; c.v = Math.max(0, c.v - (c.hop > 0 ? 6 : 18) * dt);
        if (c.hop > 0) { c.hopV -= 20 * dt; c.hop += c.hopV * dt; c.rollA += c.rollV * dt; if (c.hop <= 0) { c.hop = 0; c.rollA = Math.round(c.rollA / Math.PI) * Math.PI; if (Math.abs(c.hopV) > 5 && c.v > 6) { c.hopV = -c.hopV * 0.35; c.hop = 0.01; this.emit('spark', c, 8); this.emit('debris', c, 5); } else { c.hopV = 0; c.rollV = 0; } } }
        else if (c.v > 5 && rnd() < dt * 40) this.emit('skid', c, 1, c.yaw + c.spin); c.spin += c.spinRate * dt; c.spinRate *= Math.exp(-2.5 * dt);
        if (c.v > 0.1) { this.advance(c, c.v * dt); c.d += c.slide * dt; c.slide *= Math.exp(-2 * dt); this.barrier(c, true); }
        if (c.outT > 2.5 && c.pilot.st === 'in') { c.pilot.st = 'exit'; c.pilot.t = 0; c.pilot.vis = true; }
        if (c.outT > 15 && !c.removed) { c.removed = true; c.pilot.vis = false; c.pilot.st = 'gone'; }
        if (c.removed && this.type !== 'race' && c.outT > 24 && this.phase === 'run') {
          c.removed = false; c.damage = 0; c.outT = 0; this.toGarage(c); c.departT = T + 12 + rnd() * 15;
        }
        break;
      }
    }
  }

  drive(c, dt) {
    const tr = this.tr, L = this.L, n = tr.n, ds = tr.ds, T = this.t;
    let idx = (c.s / ds) | 0; if (idx >= n) idx = n - 1;
    const k = tr.k[idx], ke = tr.ke[idx], r = c.s > L / 2 ? c.s - L : c.s, wet = this.wet;
    const onTrack = c.state === 'track';
    const tyreG = c.tyre !== 'P' ? (1 - 0.45 * wet) * TYG[c.tyre] : 0.9 - 0.12 * wet;
    const off = onTrack && Math.abs(c.d) > HW + 0.4;
    const dmg = Math.min(c.damage, 1);
    const gripF = c.pace * c.pace * tyreG * (1 - 0.13 * Math.min(1.3, c.wear)) * (1 - 0.25 * dmg) * (off ? 0.55 : 1);
    const grip = 24 * gripF, brakeA = 27 * Math.min(1, gripF + 0.1);
    let top = 78 * c.pace * (1 - 0.22 * dmg) * (c.tyre === 'P' ? 0.985 : 1) * (c.draft ? 1.05 : 1);
    c.spin -= c.spin * Math.min(1, 4 * dt); c.wob *= Math.exp(-3 * dt);
    // erreurs de pilotage
    c.errT -= dt;
    if (c.errT <= 0) { c.err = 1; if (onTrack && rnd() < dt * 0.0032 * this.chaos * c.aggr * (1 + 2.2 * wet)) { c.err = 1.1 + rnd() * 0.24; c.errT = 0.9 + rnd(); } }
    // vitesse cible (freinage anticipé)
    let vt = top; const f = Math.sqrt(gripF) * c.err;
    for (let j = 0; j < 76; j += 2) { let q = idx + j; if (q >= n) q -= n; const vcq = tr.vc[q] * f; if (vcq < vt) { const cand = Math.sqrt(vcq * vcq + 1.84 * brakeA * j * ds); if (cand < vt) vt = cand; } }
    let dT = tr.line[idx], dS = c.d, scripted = false;
    if (onTrack) {
      if (this.type === 'race' && !c.finished && this.phase === 'green' && r > PIT.entry - 170 && r < PIT.entry - 150 && c.pitChk !== c.laps) {
        c.pitChk = c.laps; const left = this.o.laps - c.laps - 1;
        if (left >= 1 && (c.wear > 0.72 || c.damage > 0.3 || (c.tyre !== 'P' && wet > 0.4 + rnd() * 0.25) || (c.tyre === 'P' && wet < 0.2 - rnd() * 0.12))) c.wantPit = true;
        else if (c.damage > 0.6) c.wantPit = true;
      }
      if (c.finished) vt = Math.min(vt, 40);
      if (this.vscV < 85) vt = Math.min(vt, this.vscV);
      if (c.wantPit && r > PIT.entry - 140 && r < PIT.entry) { dT = 4.6; vt = Math.min(vt, Math.sqrt(36 * 36 + 2 * brakeA * (PIT.entry - r))); }
      if (c.wantPit && r >= PIT.entry && r < PIT.entry + 14 && c.d > 0.5) { c.state = 'pitin'; c.d0 = c.d; c.passO = null; }
      for (const h of this.haz) { if (h === c) continue; let g = h.s - c.s; if (g < 0) g += L; if (g < 120 && g > 2) { vt = Math.min(vt, 28 + g * 0.2); if (Math.abs(h.d - dT) < 3.2) dT = h.d > 0 ? h.d - 3.4 : h.d + 3.4; } }
    }
    if (c.state === 'pitin') {
      scripted = true;
      if (r < PIT.laneIn) { dS = lerp(c.d0, PIT.laneD, smooth((r - PIT.entry) / (PIT.laneIn - PIT.entry))); vt = Math.min(vt, Math.sqrt(PIT.speed * PIT.speed + 2 * brakeA * (PIT.laneIn - r))); }
      else {
        const db = c.stopS - r; dS = db < 7.5 ? lerp(PIT.boxD, PIT.laneD, smooth(db / 7.5)) : PIT.laneD; vt = Math.min(PIT.speed, Math.sqrt(14 * Math.max(db, 0)) + 0.3);
        if (db < 0.25) { this.arriveBox(c); return; }
      }
    } else if (c.state === 'pitout') {
      scripted = true;
      if (r < PIT.laneOut) { dS = c.d + (PIT.laneD - c.d) * Math.min(1, dt * 2.2); vt = Math.min(vt, PIT.speed); }
      else { dS = lerp(PIT.laneD, 4.6, smooth((r - PIT.laneOut) / (PIT.exit - PIT.laneOut))); if (r >= PIT.exit) { c.state = 'track'; scripted = false; dT = 4.6; } }
    }
    // trafic
    const act = this.act, m = act.length; c.draft = false;
    const pitQ = c.state === 'pitin' || (onTrack && c.wantPit && r > PIT.entry - 140 && r < PIT.entry + 14);
    if (c.passO) { const o = c.passO; let g = o.s - c.s; if (g < 0) g += L; c.passT -= dt; if (g < 40 && c.passT > 0 && !o.removed && onTrack) dT = clamp(o.d + c.passSide * 2.9, -5.1, 5.1); else { c.passO = null; c.passSide = 0; } }
    if (m > 1) {
      for (let q = 1; q <= 7 && q < m; q++) {
        const o = act[(c._p + q) % m]; let gap = o.s - c.s; if (gap < 0) gap += L; if (gap > 140) break;
        const lat = o.d - c.d, al = Math.abs(lat);
        if (o.state === 'box' && !onTrack) continue;
        const pq = pitQ && o.state === 'pitin';
        if (!pq && al > 4 && (!onTrack || o.state !== 'track')) continue;
        if (gap < 5.4 && !pq) { if (al < 2.6 && onTrack) dT = clamp(o.d - (lat >= 0 ? 1 : -1) * 2.9, -5.2, 5.2); continue; }
        if (al < 2.25 || pq) {
          const free = gap - 5.0, vF = Math.sqrt(o.v * o.v + 1.4 * brakeA * Math.max(free - 1.5, 0));
          if (onTrack && !pq && !this.vsc && vt > o.v + 0.6 && free < 7 + Math.max(0, c.v - o.v) * 1.7 + c.v * 0.12 && c.passO !== o) {
            const kk = tr.kw[(idx + 12) % n]; let side = kk > 0.004 ? 1 : kk < -0.004 ? -1 : (o.d > 0 ? -1 : 1);
            if (o.d * side > 1.6) side = -side;
            let tgt = o.d + side * 2.9; if (Math.abs(tgt) > 5.1) { side = -side; tgt = o.d + side * 2.9; }
            if (Math.abs(tgt) <= 5.1) { c.passSide = side; c.passO = o; c.passT = 6; dT = tgt; }
          }
          if (vF < vt) vt = Math.max(vF, c.passO === o ? 3 : 0);
          if (free < 26 && c.v > 30 && al < 1.5) c.draft = true;
          break;
        }
      }
      if (onTrack) for (let q = 1; q <= 2 && q < m; q++) {
        const o = act[(c._p - q + m) % m]; let gap = c.s - o.s; if (gap < 0) gap += L; if (gap > 5.4) break;
        const lat = o.d - c.d; if (Math.abs(lat) < 2.6 && o.state === 'track') dT = clamp(o.d - (lat >= 0 ? 1 : -1) * 2.9, -5.3, 5.3);
      }
    }
    // longitudinal
    const v0 = c.v;
    if (c.v < vt) { let a = 15 * (1 - (c.v / top) * (c.v / top)) * Math.min(1, gripF + 0.15); if (off) a *= 0.5; if (a < 0) a = 0; c.v += Math.min(a * dt, vt - c.v); c.brake = false; }
    else { const dec = Math.min(brakeA * dt, c.v - vt); c.v -= dec; c.brake = dec > 5 * dt; if (onTrack && dec >= brakeA * dt * 0.99 && c.v > 25 && rnd() < dt * (0.25 + c.wear * 0.5)) { c.lock = 0.5; } }
    if (c.lock > 0) { c.lock -= dt; if (c.brake && rnd() < dt * 30) { this.emit('smoke', c, 1); this.emit('skid', c, 1, c.yaw); } }
    let adv;
    if (!scripted) {
      const aReq = c.v * c.v * ke;
      if (aReq > grip * 1.04) {
        const ex = aReq - grip; c.slide -= (k >= 0 ? 1 : -1) * ex * 0.75 * dt; c.v -= Math.min(6, ex * 0.4) * dt;
        if (ex > grip * 0.3 && rnd() < dt * 2.2) { this.spinCar(c); return; }
        if (c.v > 20 && rnd() < dt * 12) this.emit('smoke', c, 1);
        if (c.v > 12 && rnd() < dt * 30) this.emit('skid', c, 1, c.yaw);
      } else c.slide *= Math.exp(-3.5 * dt);
      const e = dT - c.d, latV = clamp(e * 1.7, -5, 5) * Math.min(1, c.v / 7);
      const yawDes = clamp(latV / Math.max(c.v, 7), -0.4, 0.4);
      c.yaw += (yawDes - c.yaw) * Math.min(1, 7 * dt);
      adv = c.v * Math.cos(c.yaw) / Math.max(0.5, 1 - c.d * k) * dt;
      c.d += (c.v * Math.sin(c.yaw) + c.slide) * dt;
      c.steer += (clamp(k * 3 + (yawDes - c.yaw) * 3 + yawDes, -0.5, 0.5) - c.steer) * Math.min(1, 10 * dt);
    } else {
      adv = c.v * dt / Math.max(0.5, 1 - c.d * k);
      const ny = clamp(Math.atan2(dS - c.d, Math.max(adv, 0.02)), -0.6, 0.6); c.yaw += (ny - c.yaw) * Math.min(1, 10 * dt); c.d = dS; c.steer = c.yaw; c.slide = 0;
    }
    c.ax += ((c.v - v0) / dt - c.ax) * Math.min(1, 6 * dt);
    this.advance(c, adv);
    c.wear += adv / (L * 9) * (c.tyre === 'P' ? (wet < 0.2 ? 3 : 1) : TYW[c.tyre]);
    if (c.state === 'track') {
      if (off) {
        const grav = c.d > 0 ? tr.surfL[idx] === 1 : tr.surfR[idx] === 1;
        c.v -= (grav ? 5 + c.v * 0.45 : 1.5 + c.v * 0.1) * dt; if (c.v < 0) c.v = 0; c.surf = grav ? 2 : 1;
        if (c.v > 6 && rnd() < dt * 25) this.emit(grav ? 'dust' : 'grass', c, 1);
      } else c.surf = 0;
      this.barrier(c, false);
    } else c.surf = 0;
  }

  barrier(c, wreck) {
    const tr = this.tr; let idx = (c.s / tr.ds) | 0; if (idx >= tr.n) idx = tr.n - 1;
    const lL = tr.eL[idx] - 1, lR = tr.eR[idx] - 1;
    if (c.d <= lL && c.d >= -lR) return;
    const vn = Math.abs(c.v * Math.sin(c.yaw) + c.slide), sev = vn + c.v * (c.state === 'spin' ? 0.12 : 0.06);
    c.d = clamp(c.d, -lR, lL); c.slide *= -0.25; c.yaw *= -0.3; c.v *= 0.72;
    if (wreck) return;
    if (sev > 1.5) this.emit('spark', c, Math.min(12, sev * 1.5) | 0);
    if (sev > 3) { c.damage += sev * 0.035 * (0.6 + rnd()); if (this.t - c.hitT > 3) { c.hitT = this.t; this.ev('crash', `${c.e.name} tape le rail !`, c); } }
    if (c.damage >= 1 || sev > 11) this.retire(c, sev);
    else if (sev > 6 && c.state !== 'spin') this.spinCar(c);
  }
  spinCar(c) {
    if (c.state !== 'track') return;
    c.state = 'spin'; c.spinRate = (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 4); c.spinT = 0; c.passO = null;
    if (this.t - c.hitT > 3) this.ev('spin', `Tête-à-queue pour ${c.e.name}`, c);
  }
  retire(c, sev = 8) {
    if (c.state === 'out') return;
    if (c.v > 12 && (sev > 12 || rnd() < 0.45)) { c.hopV = 4 + rnd() * 4.5; c.hop = 0.01; c.rollV = (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 6); }
    c.state = 'out'; c.outT = 0; c.damage = 1; c.spinRate = (rnd() - 0.5) * 8; c.finT = this.t; c.passO = null;
    this.emit('debris', c, 14); this.ev('out', this.type === 'race' ? `ABANDON : ${c.e.name} est hors course` : `${c.e.name} détruit sa voiture`, c);
  }
  updSpin(c, dt) {
    c.spin += c.spinRate * dt; c.v = Math.max(0, c.v - 16 * dt); c.slide *= Math.exp(-1.2 * dt);
    c.d += c.slide * dt; this.advance(c, c.v * dt);
    if (c.v > 4 && rnd() < dt * 30) this.emit('smoke', c, 1);
    this.barrier(c, false); if (c.state !== 'spin') return;
    if (c.v < 0.5) {
      c.spinRate *= Math.exp(-6 * dt); c.spinT += dt;
      if (c.spinT > 1.4 + c.aggr) { c.state = 'track'; while (c.spin > Math.PI) c.spin -= 2 * Math.PI; while (c.spin < -Math.PI) c.spin += 2 * Math.PI; c.yaw = 0; c.slide = 0; c.err = 1; }
    }
  }
  arriveBox(c) {
    c.state = 'box'; c.v = 0; c.d = PIT.boxD; c.yaw = 0; this.setRel(c, c.stopS); c.wantPit = false;
    if (this.type === 'race') {
      if (c.finished) { c.boxT = 1e9; c.pilot.st = 'exit'; c.pilot.t = -0.8; c.pilot.vis = true; return; }
      c.pits++; const botch = rnd() < 0.07 ? 3 + rnd() * 5 : 0;
      c.boxT = 2.6 + rnd() * 1.8 + c.damage * 7 + botch; c.boxT0 = c.boxT; c.wear = 0; c.damage = 0; c.tyre = this.pickTyre();
      this.ev('pit', botch ? `Arrêt raté pour ${c.e.name} !` : `${c.e.name} aux stands`, c);
    } else { c.boxT = 1.2; c.damage = 0; }
  }

  advance(c, adv) {
    const L = this.L, b = Math.floor(c.dist / L); c.dist += adv; const a = Math.floor(c.dist / L); c.s = c.dist - a * L;
    if (a > b) this.lapCross(c, a);
  }
  lapCross(c, n) {
    const T = this.t, inPit = c.state !== 'track';
    if (this.type === 'race') {
      if (n >= 1 && this.phase !== 'grid') {
        const lt = T - c.lapT0; c.last = lt; if (!c.best || lt < c.best) c.best = lt;
        if (!inPit && n > 1 && (!this.fastest || lt < this.fastest.t)) { this.fastest = { t: lt, car: c }; if (n > 2) this.ev('fast', `Meilleur tour : ${c.e.name} ${fmt(lt)}`, c); }
      }
      c.lapT0 = T; c.laps = n; c.boost = rnd() < 0.3 ? 0.004 + rnd() * 0.004 : 0; c.pace = c.pace0 + gauss() * 0.004 + c.boost;
      if (c.finished) return;
      if (this.flag) { c.finished = true; c.finT = T; c.rank = ++this.finCount; c.wantPit = true; if (c.rank <= 3) c.stopS = PARC[c.rank - 1]; }
      else if (n >= this.o.laps) { this.flag = true; this.phase = 'flag'; this.flagT = T; c.finished = true; c.finT = T; c.rank = ++this.finCount; c.wantPit = true; c.stopS = PARC[0]; this.ev('win', `🏁 ${c.e.name} remporte la course !`, c); }
    } else {
      if (c.lapValid && !inPit) {
        const lt = T - c.lapT0; c.last = lt; if (!c.best || lt < c.best) c.best = lt; c.stint--;
        if (!this.fastest || lt < this.fastest.t) { this.fastest = { t: lt, car: c }; this.ev('fast', `${c.e.name} prend le meilleur temps : ${fmt(lt)}`, c); }
      }
      c.lapValid = !inPit; c.lapT0 = T; c.laps = n; c.boost = rnd() < 0.3 ? 0.004 + rnd() * 0.004 : 0; c.pace = c.pace0 + gauss() * 0.004 + c.boost;
      if (!inPit && (c.stint <= 0 || this.phase !== 'run' || c.damage > 0.3)) c.wantPit = true;
    }
  }

  collide() {
    const act = this.act, m = act.length, L = this.L;
    for (let p = 0; p < m; p++) {
      const a = act[p];
      for (let q = 1; q <= 3 && q < m; q++) {
        const b = act[(p + q) % m]; let gap = b.s - a.s; if (gap < 0) gap += L; if (gap > 5.1) break; const LL = (a.len + b.len) / 2; if (gap > LL) continue;
        const lat = b.d - a.d, al = Math.abs(lat); if (al > 1.95) continue;
        if (a.v < 0.1 && b.v < 0.1) continue;
        if (a.state === 'box' || b.state === 'box') continue;
        const soft = a.state.startsWith('pit') && b.state.startsWith('pit');
        const ovL = LL - gap, ovD = 1.95 - al, closing = a.v - b.v; let sev;
        if (ovL < ovD * 1.5) {
          a.dist -= ovL; a.s = ((a.dist % L) + L) % L;
          if (closing > 0) { a.v = Math.max(0, b.v - 0.5); b.v += closing * 0.35; if (closing > 1.5) { const j = (lat >= 0 ? 1 : -1) * Math.min(0.22, closing * 0.02); b.yaw += j; b.slide += j * 9; a.wob = Math.min(1, a.wob + closing * 0.08); b.wob = Math.min(1, b.wob + closing * 0.08); } }
          sev = Math.max(0, closing);
        } else {
          const sg = lat >= 0 ? 1 : -1; a.d -= sg * ovD * 0.5; b.d += sg * ovD * 0.5; a.slide -= sg * 1.3; b.slide += sg * 1.3; a.yaw -= sg * 0.05; b.yaw += sg * 0.05; a.wob = Math.min(1, a.wob + 0.35); b.wob = Math.min(1, b.wob + 0.35);
          sev = 1.5 + Math.abs(closing) * 0.25 + Math.abs(a.slide - b.slide) * 0.2;
        }
        if (soft) continue;
        if (sev > 1.2 && rnd() < 0.5) this.emit('spark', a, 3);
        if (sev > 7) {
          if (this.dbg) this.dbg(a, b, sev, closing, ovL < ovD * 1.5);
          const ch = this.chaos;
          const dk = b.v < 3 ? 0.5 : 1; a.damage += sev * 0.017 * dk * (0.5 + rnd()); b.damage += sev * 0.014 * dk * (0.5 + rnd());
          if (this.t - a.hitT > 2.5) { a.hitT = b.hitT = this.t; this.ev('crash', `Accrochage ${a.e.name} / ${b.e.name} !`, a); }
          if (sev > 9) this.emit('debris', b, 6);
          if (a.damage >= 1) this.retire(a, sev); else if (rnd() < 0.15 * ch) this.spinCar(a);
          if (b.damage >= 1) this.retire(b, sev); else if (rnd() < 0.25 * ch) { this.spinCar(b); b.slide += (rnd() - 0.5) * 6; }
        } else if (sev > 3.5 && rnd() < 0.03 * this.chaos) this.spinCar(rnd() < 0.5 ? a : b);
      }
    }
  }

  beside(c, p) { if (c.state === 'garage' || c.anim) { p.r = c.gs + 1.5; p.d = PIT.garD; } else { p.r = this.rel(c); p.d = c.d + (c.d >= 0 ? 1.6 : -1.6); } }
  updPilot(c, dt) {
    const p = c.pilot; p.t += dt; p.y = 0;
    switch (p.st) {
      case 'in': p.vis = false; break;
      case 'out': p.vis = true; this.beside(c, p); p.face = 0; break;
      case 'board': {
        p.vis = true; this.beside(c, p); const u = clamp(p.t / 1.6, 0, 1), cr = c.state === 'garage' ? c.gs : this.rel(c);
        p.r = lerp(p.r, cr, u); p.d = lerp(p.d, c.d, u); if (p.t > 0) p.walk += dt * 9; p.y = -u * 0.5;
        if (u >= 1) { p.st = 'in'; p.vis = false; }
        break;
      }
      case 'exit': {
        if (p.t < 0) { p.vis = false; break; }
        p.vis = true; this.beside(c, p); const u = clamp(p.t / 1.4, 0, 1), cr = c.state === 'garage' ? c.gs : this.rel(c);
        p.r = lerp(cr, p.r, u); p.d = lerp(c.d, p.d, u); p.walk += dt * 9; p.y = -(1 - u) * 0.5;
        if (u >= 1) {
          if (c.state === 'out') { const tr = this.tr; let idx = (c.s / tr.ds) | 0; if (idx >= tr.n) idx = 0; p.st = 'walk'; p.wp = [[p.r, c.d >= 0 ? tr.eL[idx] - 0.5 : -(tr.eR[idx] - 0.5), 0]]; p.next = 'out2'; }
          else if (this.type === 'race' && c.finished && c.rank <= 3) { const k = c.rank - 1; p.st = 'walk'; p.wp = [[p.r, 19.7, 0], [PODIUM_R[k], 19.7, 0], [PODIUM_R[k], 19.9, PODIUM_H[k]]]; p.next = 'podium'; }
          else p.st = 'out';
        }
        break;
      }
      case 'walk': {
        const w = p.wp[0]; const dr = w[0] - p.r, dd = w[1] - p.d, l = Math.hypot(dr, dd), stp = 6.5 * dt;
        p.walk += dt * 11; p.face = Math.atan2(dd, dr);
        if (l <= stp) { p.r = w[0]; p.d = w[1]; p.py = w[2]; p.wp.shift(); if (!p.wp.length) { p.st = p.next; p.t = 0; } }
        else { p.r += dr / l * stp; p.d += dd / l * stp; }
        p.y = p.py || 0;
        break;
      }
      case 'out2': p.y = 0; break;
      case 'podium': p.y = (p.py || 0) + Math.abs(Math.sin(p.t * 6)) * 0.35; p.face = -Math.PI / 2; break;
    }
  }

  updOrder() {
    const race = this.type === 'race';
    this.order.sort((a, b) => {
      if (race) { if (a.finished || b.finished) { if (a.finished && b.finished) return a.rank - b.rank; return a.finished ? -1 : 1; } return b.dist - a.dist; }
      if (a.best && b.best) return a.best - b.best; if (a.best) return -1; if (b.best) return 1; return a.i - b.i;
    });
    this.order.forEach((c, i) => { c.pos = i + 1; });
    if (race && this.phase === 'green') { const l = this.order[0]; if (this.leader && l !== this.leader && l.laps >= 1) this.ev('lead', `${l.e.name} prend la tête !`, l); this.leader = l; }
  }
  results() { this.updOrder(); return this.order.map(c => ({ id: c.e.id, name: c.e.name, best: c.best, laps: Math.max(0, c.laps), out: c.state === 'out' || c.removed, finished: c.finished, finT: c.finT, pits: c.pits })); }
  skip() {
    if (this.type === 'race' && this.phase === 'grid') this.startRace();
    let g = 0; while (!this.done && g++ < 400000) { this.step(1 / 60); this.fx.length = 0; }
  }
}

export function fmt(t) { if (!t) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(3); }
