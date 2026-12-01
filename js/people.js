// Foule : spectateurs, promeneurs, mécaniciens, commissaires
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trackPos, PIT } from './tracks.js';

const SHIRTS = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0xffffff, 0xff8a3d, 0x9b59b6, 0x1abc9c, 0xe84393, 0x34495e, 0xd35400, 0xecf0f1];
const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68642, 0x8d5524, 0xffdbac];

function bodyGeo() {
  const mk = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  return mergeGeometries([mk(new THREE.BoxGeometry(.3, .62, .44).translate(0, 1.07, 0), [1, 1, 1]), mk(new THREE.BoxGeometry(.24, .76, .36).translate(0, .38, 0), [.22, .24, .3])]);
}
function cheerPatch(mat, uni) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uni.uTime; sh.uniforms.uCheer = uni.uCheer;
    sh.vertexShader = 'uniform float uTime; uniform float uCheer;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x*1.73 + instanceMatrix[3].z*2.31;
      float act = step(1.0 - uCheer, fract(ph*0.37));
      transformed.y += max(0.0, sin(uTime*(6.0+fract(ph)*4.0)+ph)) * 0.32 * act;
      #endif`);
  };
}

export class People {
  constructor(world, sim, entries) {
    this.world = world; this.group = new THREE.Group(); this.uni = { uTime: { value: 0 }, uCheer: { value: 0.1 } }; this.cheer = 0.1;
    const bg = bodyGeo(), hg = new THREE.SphereGeometry(.17, 8, 6).translate(0, 1.55, 0);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    this.M = M; this.Q = Q; this.V = V; this.S = S; this.up = up;
    // spectateurs assis
    const seats = world.seats, ns = seats.length;
    const bm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), hm = new THREE.MeshStandardMaterial({ roughness: 0.8 }); cheerPatch(bm, this.uni); cheerPatch(hm, this.uni);
    const sb = new THREE.InstancedMesh(bg, bm, ns), sh = new THREE.InstancedMesh(hg, hm, ns);
    seats.forEach((s, i) => { Q.setFromAxisAngle(up, s.rot + Math.PI / 2); M.compose(V.set(s.x, s.y - 0.25, s.z), Q, S.set(1, 0.82, 1)); sb.setMatrixAt(i, M); sh.setMatrixAt(i, M); c.set(SHIRTS[(Math.random() * SHIRTS.length) | 0]); sb.setColorAt(i, c); c.set(SKIN[(Math.random() * SKIN.length) | 0]); sh.setColorAt(i, c); });
    sb.frustumCulled = sh.frustumCulled = false; this.group.add(sb, sh);
    // promeneurs + mécanos + commissaires (instances dynamiques)
    this.walkers = [];
    for (const lp of world.loops) {
      const pts = lp.pts, cum = [0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
      lp.cum = cum; lp.len = cum[pts.length];
      for (let i = 0; i < lp.count; i++) this.walkers.push({ lp, u: Math.random() * lp.len, dir: Math.random() < 0.5 ? 1 : -1, off: (Math.random() * 2 - 1) * lp.w, sp: 1.6 + Math.random() * 1.6, pause: 0, st: 'walk', ph: Math.random() * 6, x: 0, y: lp.y, z: 0, rot: 0, t: 0, seat: null });
    }
    this.crew = []; this.sim = sim;
    entries.forEach((e, i) => { for (let j = 0; j < 2; j++) { const hx = 95 + PIT.box0 + PIT.boxStep * e.team + (e.slot ? 2.6 : -2.6) + j * 1.1, hz = 105 - 20.6 - j * 0.8; this.crew.push({ car: i, j, x: hx, z: hz, hx, hz, y: 0, rot: Math.PI / 2, ph: Math.random() * 6, col: e.c1, moving: 0 }); } });
    this.marsh = world.marshals;
    const nd = this.walkers.length + this.crew.length + this.marsh.length; this.nd = nd;
    this.db = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), nd); this.dh = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ roughness: 0.8 }), nd);
    this.db.castShadow = true; this.db.frustumCulled = this.dh.frustumCulled = false;
    let k = 0;
    for (const w of this.walkers) { c.set(SHIRTS[(Math.random() * SHIRTS.length) | 0]); this.db.setColorAt(k, c); c.set(SKIN[(Math.random() * SKIN.length) | 0]); this.dh.setColorAt(k, c); k++; }
    for (const w of this.crew) { c.set(w.col); this.db.setColorAt(k, c); c.set(0xf0f0f0); this.dh.setColorAt(k, c); k++; }
    for (const w of this.marsh) { c.set(0xff7a1a); this.db.setColorAt(k, c); c.set(0xffffff); this.dh.setColorAt(k, c); k++; }
    this.group.add(this.db, this.dh); this.P = {};
  }
  loopPos(lp, u, off, out) {
    const pts = lp.pts, cum = lp.cum; u = ((u % lp.len) + lp.len) % lp.len; let i = 0; while (cum[i + 1] < u) i++;
    const a = pts[i], b = pts[(i + 1) % pts.length], l = cum[i + 1] - cum[i], f = (u - cum[i]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    out.x = a[0] + (b[0] - a[0]) * f - dz * off; out.z = a[1] + (b[1] - a[1]) * f + dx * off; out.dx = dx; out.dz = dz; out.seg = i;
  }
  update(dt, t, sim) {
    this.uni.uTime.value = t; this.cheer += (0.1 - this.cheer) * Math.min(1, dt * 0.25); this.uni.uCheer.value = this.cheer;
    const { M, Q, V, S, up } = this, o = {}; let k = 0; const free = this.world.freeSeats;
    for (const w of this.walkers) {
      w.t += dt;
      if (w.st === 'walk') {
        if (w.pause > 0) w.pause -= dt; else { w.u += w.dir * w.sp * dt; w.ph += dt * w.sp * 3.2; if (Math.random() < dt * 0.03) w.pause = 1 + Math.random() * 5; if (Math.random() < dt * 0.01) w.dir = -w.dir; }
        this.loopPos(w.lp, w.u, w.off, o); w.x = o.x; w.z = o.z; w.y = w.lp.y; w.rot = Math.atan2(-o.dz * w.dir, o.dx * w.dir);
        if (w.lp.main && o.seg === 0 && free.length && Math.random() < dt * 0.02) { const si = (Math.random() * free.length) | 0, s = free[si]; if (Math.abs(s.x - w.x) < 5) { free.splice(si, 1); w.seat = s; w.st = 'toseat'; } }
      } else if (w.st === 'toseat') {
        const s = w.seat; w.ph += dt * 6; const dx = s.x - w.x;
        if (Math.abs(dx) > 0.15) { w.x += Math.sign(dx) * Math.min(Math.abs(dx), 2.2 * dt); w.rot = dx > 0 ? 0 : Math.PI; }
        else { w.z += 1.5 * dt; w.rot = -Math.PI / 2; w.y = Math.min(s.y, Math.max(0, Math.floor((w.z - 125) / 1.2) + 1) * 0.7); if (w.z >= s.z) { w.z = s.z; w.y = s.y; w.st = 'sit'; w.t = 0; w.sitT = 20 + Math.random() * 50; w.rot = Math.PI / 2; } }
      } else if (w.st === 'sit') { if (w.t > w.sitT) w.st = 'leave'; }
      else if (w.st === 'leave') { w.ph += dt * 6; w.z -= 1.5 * dt; w.rot = Math.PI / 2; w.y = Math.max(0, Math.floor((w.z - 125) / 1.2) + 1) * 0.7; if (w.z <= 123 + w.off * 0.5) { free.push(w.seat); w.seat = null; w.st = 'walk'; w.u = w.x + 114; } }
      const sit = w.st === 'sit', bob = sit || w.pause > 0 ? 0 : Math.abs(Math.sin(w.ph)) * 0.09;
      Q.setFromAxisAngle(up, w.rot); M.compose(V.set(w.x, w.y + bob - (sit ? 0.25 : 0), w.z), Q, S.set(1, sit ? 0.82 : 1, 1)); this.db.setMatrixAt(k, M); this.dh.setMatrixAt(k, M); k++;
    }
    const P = this.P, tr = this.world.tr, race = sim.type === 'race';
    for (const w of this.crew) {
      const c = sim.cars[w.car]; let tx = w.hx, tz = w.hz;
      if (c && !c.removed) {
        if ((race && (sim.phase === 'grid' || (sim.phase === 'boarding' && sim.t - sim.bT < 2))) || (c.state === 'box' && race && !c.finished)) {
          trackPos(tr, c.s, c.d, P); const along = w.j ? 1.5 : -1.5, lat = (c.d >= 0 ? -1 : 1) * 1.55; tx = P.x + along * P.tx + lat * P.tz; tz = P.z + along * P.tz - lat * P.tx;
        }
      }
      const dx = tx - w.x, dz = tz - w.z, l = Math.hypot(dx, dz), stp = 11 * dt;
      if (l > 0.05) { const m = Math.min(l, stp); w.x += dx / l * m; w.z += dz / l * m; w.rot = Math.atan2(-dz, dx); w.ph += dt * 12; w.moving = 1; } else w.moving = 0;
      Q.setFromAxisAngle(up, w.rot); M.compose(V.set(w.x, w.moving ? Math.abs(Math.sin(w.ph)) * 0.1 : 0, w.z), Q, S.set(1, 1, 1)); this.db.setMatrixAt(k, M); this.dh.setMatrixAt(k, M); k++;
    }
    for (const m of this.marsh) {
      let warn = false; for (const h of sim.haz) { let g = h.s - m.s; if (g < 0) g += tr.L; if (g < 160) warn = true; }
      m.flag.visible = warn; if (warn) { m.flag.rotation.y = Math.sin(t * 9) * 0.9; m.flag.position.y = m.y + 3.2 + Math.sin(t * 9) * 0.2; }
      Q.identity(); M.compose(V.set(m.x, m.y, m.z), Q, S.set(1, 1, 1)); this.db.setMatrixAt(k, M); this.dh.setMatrixAt(k, M); k++;
    }
    this.db.instanceMatrix.needsUpdate = true; this.dh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.traverse(o => { if (o.isInstancedMesh) { o.dispose(); o.material.dispose(); } }); }
}
