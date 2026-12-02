// Foule : personnages articulés (tête, cheveux, torse, bras, jambes) — spectateurs, promeneurs, mécaniciens, commissaires
import * as THREE from 'three';
import { trackPos, PIT } from './tracks.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const DOGC = [0x8a5a2b, 0xd9b382, 0x2b2420, 0xf0ece4, 0x6b6b6b, 0xb5651d], ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const SHIRTS = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0xffffff, 0xff8a3d, 0x9b59b6, 0x1abc9c, 0xe84393, 0x34495e, 0xd35400, 0xecf0f1, 0xc0392b, 0x16a085];
const PANTS = [0x2c3e50, 0x34495e, 0x1f2a36, 0x5d6d7e, 0x6e5b4b, 0x283747, 0x7f8c8d, 0x3b3b3b];
const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR = [0x2b1d14, 0x4a3323, 0x0e0e10, 0xb98b4a, 0x7a4a2a, 0xd8d8d8, 0xa33b1c];
const pick = a => a[(Math.random() * a.length) | 0];

class Figures {
  constructor(n, opt = {}) {
    this.n = n; this.group = new THREE.Group();
    const cs = opt.lo ? 1 : 3, rs = opt.lo ? 5 : 8, W = (g, v = 1) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(v), 3)); return g; };
    const cap = (r, len, y) => W(new THREE.CapsuleGeometry(r, len, cs, rs).translate(0, y, 0));
    const head = mergeGeometries([W(new THREE.IcosahedronGeometry(.155, opt.lo ? 1 : 2)), W(new THREE.SphereGeometry(.024, 5, 4).translate(.135, .025, .058), .08), W(new THREE.SphereGeometry(.024, 5, 4).translate(.135, .025, -.058), .08), W(new THREE.BoxGeometry(.04, .04, .03).translate(.155, -.02, 0), .86), W(new THREE.CylinderGeometry(.06, .07, .1, 6).translate(0, -.17, 0), .92)]);
    const lleg = () => mergeGeometries([cap(.072, .25, -.2), W(new THREE.BoxGeometry(.25, .09, .13).translate(.05, -.385, 0), .16)]);
    const farm = () => mergeGeometries([cap(.05, .16, -.13), W(new THREE.SphereGeometry(.058, 6, 5).translate(0, -.28, 0), .97)]);
    const geos = [mergeGeometries([W(new THREE.CapsuleGeometry(.2, .27, cs, rs).scale(.7, 1, 1.03)), W(new THREE.SphereGeometry(.085, 6, 5).translate(0, .25, .23)), W(new THREE.SphereGeometry(.085, 6, 5).translate(0, .25, -.23))]), head, W(new THREE.SphereGeometry(.172, rs, 4, 0, 6.2832, 0, 1.7)),
      cap(.09, .24, -.2), cap(.09, .24, -.2), cap(.064, .16, -.14), cap(.064, .16, -.14), lleg(), lleg(), farm(), farm()];
    this.piv = [[0, 1.1, 0], [0, 1.56, 0], [-.02, 1.575, 0], [0, .8, .11], [0, .8, -.11], [0, 1.37, .27], [0, 1.37, -.27]];
    this.m = geos.map((g, k) => {
      const mat = new THREE.MeshStandardMaterial({ roughness: k === 1 ? 0.7 : 0.9, vertexColors: true });
      if (opt.uni) { const ph = new Float32Array(n); for (let i = 0; i < n; i++) ph[i] = opt.ph[i]; g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
        mat.onBeforeCompile = sh => { sh.uniforms.uTime = opt.uni.uTime; sh.uniforms.uCheer = opt.uni.uCheer;
          sh.vertexShader = 'uniform float uTime; uniform float uCheer; attribute float aPh;\n' + sh.vertexShader.replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', 'mvPosition = instanceMatrix * mvPosition;\n  mvPosition.y += max(0.0, sin(uTime*(6.0+fract(aPh)*4.0)+aPh)) * 0.34 * step(1.0 - uCheer, fract(aPh*0.37));')); }; }
      const im = new THREE.InstancedMesh(g, mat, n); im.frustumCulled = false; im.castShadow = !!opt.shadow && k !== 2; this.group.add(im); return im;
    });
    this.K = new THREE.Matrix4(); this.B = new THREE.Matrix4(); this.L = new THREE.Matrix4(); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.c = new THREE.Color();
  }
  colors(i, shirt, pants, skin, hair) { const c = this.c, m = this.m; m[0].setColorAt(i, c.set(shirt)); m[5].setColorAt(i, c); m[6].setColorAt(i, c); m[3].setColorAt(i, c.set(pants)); m[4].setColorAt(i, c); m[7].setColorAt(i, c); m[8].setColorAt(i, c); m[1].setColorAt(i, c.set(skin)); m[9].setColorAt(i, c); m[10].setColorAt(i, c); m[2].setColorAt(i, c.set(hair)); }
  // legA : balancement des jambes ; armL/armR : angle des bras ; sit : assis
  pose(i, x, y, z, yaw, h, legA, armL, armR, sit) {
    const { B, L, M, piv, m } = this; this.Q.setFromAxisAngle(this.up, yaw); B.compose(this.V.set(x, y - (sit ? 0.4 * h : 0), z), this.Q, this.S.set(h, h, h));
    for (let k = 0; k < 7; k++) {
      const p = piv[k]; let a = 0, kn = 0; if (k === 3) a = sit ? 1.35 : legA; else if (k === 4) a = sit ? 1.35 : -legA; else if (k === 5) a = armL; else if (k === 6) a = armR;
      if (a) L.makeRotationZ(a); else L.identity(); L.setPosition(p[0], p[1], p[2]); M.multiplyMatrices(B, L); m[k].setMatrixAt(i, M);
      if (k < 3) continue;
      // genou / coude : second segment articulé
      if (k < 5) kn = sit ? -1.35 : -(0.08 + 1.1 * Math.max(0, -a) + 0.25 * Math.max(0, a)); else kn = a > 1.5 ? 0.25 : 0.3 + 0.7 * Math.max(0, a);
      L.makeRotationZ(kn); L.setPosition(0, k < 5 ? -0.4 : -0.28, 0); this.K.multiplyMatrices(M, L); m[k + 4].setMatrixAt(i, this.K);
    }
  }
  flush() { for (const im of this.m) im.instanceMatrix.needsUpdate = true; }
  dispose() { for (const im of this.m) { im.geometry.dispose(); im.material.dispose(); im.dispose(); } }
}

export class People {
  constructor(world, sim, entries) {
    this.world = world; this.group = new THREE.Group(); this.uni = { uTime: { value: 0 }, uCheer: { value: 0.1 } }; this.cheer = 0.1; this.P = {};
    // --- spectateurs
    const seats = world.seats, ns = seats.length, ph = seats.map(() => Math.random() * 100);
    const st = this.seated = new Figures(ns, { uni: this.uni, ph, lo: true }); this.ns = ns; this.hidN = 0; this.hidAcc = 0; this.endT = 0; this.order = seats.map((s, i) => i).sort(() => Math.random() - 0.5);
    seats.forEach((s, i) => { const up = Math.random() < 0.14, h = 0.88 + Math.random() * 0.2; st.colors(i, pick(SHIRTS), pick(PANTS), pick(SKIN), pick(HAIR)); st.pose(i, s.x, s.y - 0.3, s.z, s.rot - Math.PI / 2, h, 0, up ? 2.9 : 0.5, up ? -2.9 : 0.5, !s.stand); });
    this.group.add(st.group);
    // --- agents mobiles
    const A = this.agents = [];
    for (const lp of world.loops) {
      const pts = lp.pts, cum = [0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
      lp.cum = cum; lp.len = cum[pts.length];
      for (let i = 0; i < lp.count; i++) A.push({ k: 'walk', lp, u: Math.random() * lp.len, dir: Math.random() < 0.5 ? 1 : -1, off: (Math.random() * 2 - 1) * lp.w, sp: 1.5 + Math.random() * 1.4, pause: 0, st: 'walk' });
    }
    for (const pa of world.paths) {
      const pts = pa.pts, cum = [0]; for (let i = 0; i < pts.length - 1; i++) cum.push(cum[i] + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
      pa.cum = cum; pa.len = cum[pts.length - 1]; pa.open = true;
      for (let i = 0; i < pa.count; i++) A.push({ k: 'walk', lp: pa, u: Math.random() * pa.len, dir: Math.random() < 0.5 ? 1 : -1, off: (Math.random() * 2 - 1) * pa.w, sp: 1.4 + Math.random() * 1.5, pause: Math.random() < 0.25 ? Math.random() * 20 : 0, st: 'walk' });
    }
    this.nWalk = A.length;
    for (const sn of world.snacks || []) for (let j = 0; j < 5; j++) A.push({ k: 'queue', x: sn.x - 0.5 + (j % 2) * 0.45, z: sn.z - j * 0.78, y: 0.02, rot: -Math.PI / 2, j });
    entries.forEach((e, i) => { for (let j = 0; j < 4; j++) { const hx = 95 + PIT.box0 + PIT.boxStep * e.team + (e.slot ? 1.2 : -3.6) + j * 0.8, hz = 105 - 20.3 - (j % 2) * 0.7; A.push({ k: 'crew', car: i, j, x: hx, z: hz, hx, hz, y: 0, rot: -Math.PI / 2, col: e.c1, col2: e.c2 }); } });
    for (const m of world.marshals) A.push({ k: 'marsh', m, x: m.x, y: m.y, z: m.z });
    for (let r = 0; r < 6; r++) { const m = world.marshals[(r * 3) % Math.max(1, world.marshals.length)] || { x: 0, y: 0, z: 0 }; A.push({ k: 'run', x: m.x, y: m.y, z: m.z, hx: m.x, hz: m.z, rot: 0, slot: r }); }
    const dy = this.dyn = new Figures(A.length, { shadow: true });
    A.forEach((a, i) => {
      a.ph = Math.random() * 6; a.h = 0.9 + Math.random() * 0.18; a.t = 0; a.rot = a.rot || 0;
      if (a.k === 'walk' || a.k === 'queue') dy.colors(i, pick(SHIRTS), pick(PANTS), pick(SKIN), pick(HAIR));
      else if (a.k === 'crew') dy.colors(i, a.col, a.col, 0xf2f2f2, a.col2);
      else dy.colors(i, 0xff7a1a, 0xff7a1a, 0xf1c9a5, 0xffffff);
    });
    this.group.add(dy.group);
    // chiens en promenade
    const owners = []; for (let i = 0; i < this.nWalk; i++) if (Math.random() < 0.09) { A[i].dog = owners.length; owners.push(i); }
    const bx = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
    const dg = mergeGeometries([new THREE.CapsuleGeometry(.11, .34, 2, 7).rotateZ(Math.PI / 2).translate(0, .33, 0), new THREE.SphereGeometry(.105, 8, 6).translate(.3, .46, 0), bx(.13, .07, .09, .41, .43, 0), bx(.04, .1, .03, .27, .56, .07), bx(.04, .1, .03, .27, .56, -.07),
      bx(.05, .25, .05, .17, .12, .07), bx(.05, .25, .05, .17, .12, -.07), bx(.05, .25, .05, -.17, .12, .07), bx(.05, .25, .05, -.17, .12, -.07), bx(.04, .2, .04, -.3, .48, 0).rotateZ(-.3)]);
    this.dog = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ roughness: 0.9 }), Math.max(1, owners.length)); this.dog.frustumCulled = false; this.dog.castShadow = true; this.dog.count = owners.length;
    for (let i = 0; i < owners.length; i++) this.dog.setColorAt(i, new THREE.Color(pick(DOGC))); this.group.add(this.dog);
    this.DM = new THREE.Matrix4(); this.DQ = new THREE.Quaternion(); this.DV = new THREE.Vector3(); this.DS = new THREE.Vector3(); this.UP = new THREE.Vector3(0, 1, 0);
    // parking : remet les voitures en place (elles partent après la course)
    const pk = world.park; this.pst = new Float32Array(pk ? pk.spots.length : 0);
    if (pk) { pk.spots.forEach((p, j) => { this.DM.compose(this.DV.set(p[0], 0, p[1]), this.DQ.setFromAxisAngle(this.UP, p[2]), this.DS.set(1, 1, 1)); pk.im.setMatrixAt(j, this.DM); }); pk.im.instanceMatrix.needsUpdate = true; }
  }
  goHome(w) {
    const pk = this.world.park; let s = -1; if (pk) for (let q = 0; q < 6; q++) { const j = (Math.random() * pk.spots.length) | 0; if (this.pst[j] === 0) { s = j; break; } }
    w.spot = s; if (s >= 0) { this.pst[s] = 1; w.tx = pk.spots[s][0] + (Math.random() < 0.5 ? 1.1 : -1.1); w.tz = pk.spots[s][1]; } else { w.tx = w.x > 10 ? 136 : -118; w.tz = 150 + Math.random() * 12; }
    w.st = 'home'; w.hid = false;
  }
  pathPos(lp, u, off, o) {
    const pts = lp.pts, cum = lp.cum, np = lp.open ? pts.length - 1 : pts.length; if (!lp.open) u = ((u % lp.len) + lp.len) % lp.len;
    let i = 0; while (i < np - 1 && cum[i + 1] < u) i++;
    const a = pts[i], b = pts[(i + 1) % pts.length], l = cum[i + 1] - cum[i] || 1, f = (u - cum[i]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    o.x = a[0] + (b[0] - a[0]) * f - dz * off; o.z = a[1] + (b[1] - a[1]) * f + dx * off; o.dx = dx; o.dz = dz; o.seg = i;
  }
  update(dt, t, sim) {
    this.uni.uTime.value = t; this.cheer += (0.1 - this.cheer) * Math.min(1, dt * 0.25); this.uni.uCheer.value = this.cheer;
    const dy = this.dyn, o = {}, free = this.world.freeSeats, hA = this.world.heightAt, P = this.P, tr = this.world.tr, race = sim.type === 'race', A = this.agents;
    // fin de course : tout le monde est rentré -> fête sous le podium, puis le public rentre chez lui
    let party = race && !!sim.flag; if (party) for (const c of sim.cars) if (!c.removed && c.state !== 'box' && c.state !== 'out' && c.state !== 'garage') { party = false; break; }
    this.endT = party ? this.endT + dt : 0; const exo = this.endT > 28, pk = this.world.park;
    if (exo) {
      this.hidAcc += this.ns / 150 * dt; let ch = false; while (this.hidAcc >= 1 && this.hidN < this.ns) { this.hidAcc--; const si = this.order[this.hidN++]; for (const im of this.seated.m) im.setMatrixAt(si, ZERO); ch = true; } if (ch) this.seated.flush();
      if (pk) { if (this.endT < 220 && Math.random() < dt * pk.spots.length / 170) { const j = (Math.random() * pk.spots.length) | 0; if (this.pst[j] === 0) this.pst[j] = 2; }
        let mv = false; for (let j = 0; j < this.pst.length; j++) { const v = this.pst[j]; if (v < 2) continue; const tt = v - 2 + dt, sp = pk.spots[j]; this.pst[j] = tt + 2; mv = true;
          const az = sp[1] > 160 ? -2.5 : 2.5, dir = sp[1] + az < 156 ? 1 : -1, u = Math.min(1, tt / 2.2), e = u * u * (3 - 2 * u), t2 = Math.max(0, tt - 1.4), dist = t2 < 2.6 ? 2.5 * t2 * t2 : 16.9 + 13 * (t2 - 2.6), x = sp[0] + dir * dist;
          const tg = dir > 0 ? (sp[2] > Math.PI ? 6.2832 : 0) : Math.PI; if (Math.abs(x) > 300) { this.pst[j] = -1; pk.im.setMatrixAt(j, ZERO); continue; }
          this.DM.compose(this.DV.set(x, 0, sp[1] + az * e), this.DQ.setFromAxisAngle(this.UP, sp[2] + (tg - sp[2]) * e), this.DS.set(1, 1, 1)); pk.im.setMatrixAt(j, this.DM); }
        if (mv) pk.im.instanceMatrix.needsUpdate = true; }
    }
    for (let i = 0; i < A.length; i++) {
      const w = A[i]; let leg = 0, aL = 0, aR = 0, sit = false; w.t += dt;
      if (w.k === 'walk') {
        if (w.st === 'walk') {
          const lp = w.lp;
          if (w.pause > 0) w.pause -= dt; else {
            w.u += w.dir * w.sp * dt; w.ph += dt * w.sp * 3.4; leg = Math.sin(w.ph) * 0.55;
            if (lp.open) { if (w.u > lp.len) { w.u = lp.len; w.dir = -1; } else if (w.u < 0) { w.u = 0; w.dir = 1; } }
            if (Math.random() < dt * 0.03) w.pause = 1 + Math.random() * 7; if (lp.main && w.z > 143 && !exo && Math.random() < dt * 0.05) for (const sn of this.world.snacks || []) if (Math.abs(sn.x - w.x) < 4) { w.pause = 6 + Math.random() * 14; w.eat = true; } if (Math.random() < dt * 0.008) w.dir = -w.dir;
          }
          this.pathPos(lp, w.u, w.off, o); w.x = o.x; w.z = o.z; w.y = lp.y !== undefined ? lp.y : hA(o.x, o.z) + 0.02;
          if (w.pause > 0 && lp.open) w.rot = lp.face !== undefined ? Math.atan2(-o.dx * lp.face, -o.dz * lp.face) : w.rot; else w.rot = Math.atan2(-o.dz * w.dir, o.dx * w.dir);
          if (exo && (lp.park || (lp.main && w.z > 141)) && Math.random() < dt * 0.12) this.goHome(w);
          else if (!exo && lp.main && o.seg === 0 && free.length && Math.random() < dt * 0.02) { const si = (Math.random() * free.length) | 0, s = free[si]; if (Math.abs(s.x - w.x) < 5) { free.splice(si, 1); w.seat = s; w.st = 'toseat'; } }
        } else if (w.st === 'toseat') {
          const s = w.seat; w.ph += dt * 6; leg = Math.sin(w.ph) * 0.55; const dx = s.x - w.x;
          if (Math.abs(dx) > 0.15) { w.x += Math.sign(dx) * Math.min(Math.abs(dx), 2.2 * dt); w.rot = dx > 0 ? 0 : Math.PI; }
          else { w.z += 1.5 * dt; w.rot = -Math.PI / 2; w.y = Math.min(s.y, Math.max(0, Math.floor((w.z - 125) / 1.2) + 1) * 0.7); if (w.z >= s.z) { w.z = s.z; w.y = s.y - 0.3; w.st = 'sit'; w.t = 0; w.sitT = 25 + Math.random() * 60; w.rot = Math.PI / 2; } }
        } else if (w.st === 'sit') { sit = true; aL = aR = 0.5; if (w.t > w.sitT || exo) { w.st = 'leave'; w.y = w.seat.y; } }
        else if (w.st === 'home') { const dx = w.tx - w.x, dz = w.tz - w.z, l = Math.hypot(dx, dz); w.y = 0.02;
          if (l > 0.5) { const m = Math.min(l, 2.1 * dt); w.x += dx / l * m; w.z += dz / l * m; w.rot = Math.atan2(-dz, dx); w.ph += dt * 7; leg = Math.sin(w.ph) * 0.55; }
          else { w.st = 'gone'; w.t = 0; w.wait = 2 + Math.random() * 25; if (w.spot >= 0) this.pst[w.spot] = 2; } }
        else if (w.st === 'gone') { w.hid = true; if (this.endT < 200 && w.t > w.wait) { w.x = -108 + Math.random() * 236; w.z = 141.5; this.goHome(w); } }
        else { w.ph += dt * 6; leg = Math.sin(w.ph) * 0.55; w.z -= 1.5 * dt; w.rot = Math.PI / 2; w.y = Math.max(0, Math.floor((w.z - 125) / 1.2) + 1) * 0.7; if (w.z <= 123 + w.off * 0.5) { free.push(w.seat); w.seat = null; w.st = 'walk'; w.u = w.x + 114; } }
        if (w.pause <= 0) w.eat = false; if (w.eat && w.st === 'walk') { w.rot = -Math.PI / 2; aL = 2.0 + Math.sin(t * 3 + w.ph) * 0.35; }
        aL = aL || -leg * 0.8; aR = aR || leg * 0.8;
      } else if (w.k === 'crew') {
        const c = sim.cars[w.car]; let tx = w.hx, tz = w.hz, work = false;
        if (c && !c.removed) {
          const grid = race && (sim.phase === 'grid' || (sim.phase === 'boarding' && sim.t - sim.bT < 2)), stop = c.state === 'box' && race && !c.finished;
          if (party) { const hs = w.car * 4 + w.j; tx = 73 + ((hs * 37 % 100) / 100 - 0.5) * 27; tz = 105 - (11.2 + (hs * 53 % 100) / 100 * 4.4); }
          else if ((grid && w.j < 2) || stop) { trackPos(tr, c.s, c.d, P); const along = stop ? (w.j < 2 ? 1.72 : -1.62) : (w.j ? 1.5 : -1.5), lat = stop ? (w.j % 2 ? 1.5 : -1.5) : (c.d >= 0 ? -1 : 1) * 1.6; tx = P.x + along * P.tx + lat * P.tz; tz = P.z + along * P.tz - lat * P.tx; work = stop; w.face = Math.atan2(-(P.z - tz), P.x + along * P.tx - tx); }
        }
        const dx = tx - w.x, dz = tz - w.z, l = Math.hypot(dx, dz), stp = 10 * dt;
        if (l > 0.06) { const m = Math.min(l, stp); w.x += dx / l * m; w.z += dz / l * m; w.rot = Math.atan2(-dz, dx); w.ph += dt * 13; leg = Math.sin(w.ph) * 0.7; aL = -leg; aR = leg; }
        else if (party && tx !== w.hx) { w.rot = Math.PI / 2; aL = 2.6 + Math.sin(t * 8 + w.j) * 0.35; aR = -aL; }
        else if (work) { w.rot = w.face; aL = aR = 1.1 + Math.sin(t * 22 + w.j) * 0.25; } else if (tx === w.hx) w.rot = -Math.PI / 2;
      } else if (w.k === 'queue') {
        if (w.j === 0) aL = 1.6 + Math.sin(t * 2 + w.ph) * 0.3; else if (Math.sin(t * 0.4 + w.ph) > 0.8) aR = 0.9;
      } else if (w.k === 'marsh') {
        const m = w.m; let warn = false; for (const h of sim.haz) { let g = h.s - m.s; if (g < 0) g += tr.L; if (g < 160) warn = true; }
        m.flag.visible = warn; if (warn) { m.flag.rotation.y = Math.sin(t * 9) * 0.9; m.flag.position.y = m.y + 3.2 + Math.sin(t * 9) * 0.2; aL = 2.6 + Math.sin(t * 9) * 0.4; }
      } else {
        const h = sim.haz[w.slot >> 1]; let tx = w.hx, tz = w.hz;
        if (h && h.state === 'out' && h.outT > 2 && h.hop <= 0) { trackPos(tr, h.s, h.d, P); const dd = Math.hypot(P.x - w.hx, P.z - w.hz); if (dd < 260) { tx = P.x + (w.slot % 2 ? 1.6 : -1.6); tz = P.z + 1.4; } }
        const dx = tx - w.x, dz = tz - w.z, l = Math.hypot(dx, dz);
        if (l > 0.3) { const m = Math.min(l, 9 * dt); w.x += dx / l * m; w.z += dz / l * m; w.rot = Math.atan2(-dz, dx); w.ph += dt * 13; leg = Math.sin(w.ph) * 0.75; aL = -leg; aR = leg; w.y = Math.max(hA(w.x, w.z), tx !== w.hx && l < 14 ? P.y : -99) + 0.02; }
        else if (tx !== w.hx) { aL = 1.2 + Math.sin(t * 8 + w.slot) * 0.5; aR = 1.0; }
      }
      const bob = leg ? Math.abs(Math.cos(w.ph)) * 0.05 : 0;
      dy.pose(i, w.x, w.y + bob, w.z, w.rot, w.hid ? 0 : w.h, leg, aL, aR, sit);
      if (w.dog !== undefined) { const show = !w.hid && (w.st === 'walk' || w.st === 'home'), cr = Math.cos(w.rot), sr = Math.sin(w.rot), sc = show ? 0.85 + (w.dog % 4) * 0.12 : 0;
        this.DM.compose(this.DV.set(w.x + cr * 0.8 + sr * 0.45, w.y + bob * 0.6, w.z - sr * 0.8 + cr * 0.45), this.DQ.setFromAxisAngle(this.UP, w.rot + Math.sin(w.ph * 0.5) * 0.12), this.DS.set(sc, sc, sc)); this.dog.setMatrixAt(w.dog, this.DM); }
    }
    dy.flush(); this.dog.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.seated.dispose(); this.dyn.dispose(); this.dog.geometry.dispose(); this.dog.material.dispose(); this.dog.dispose(); }
}
