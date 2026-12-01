// Effets : particules, pluie, nuages, hélicoptère, montgolfières
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DW, DH } from './world.js';

export class Particles {
  constructor(max = 5000) {
    this.max = max; this.n = 0; this.cur = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.a0 = new Float32Array(max); this.s0 = new Float32Array(max); this.gr = new Float32Array(max); this.gv = new Float32Array(max); this.dr = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uScale; void main(){ vC=aCol; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=aSize*uScale/max(0.1,-mv.z); }`,
      fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.15,d)*vC.a; if(a<.01) discard; gl_FragColor=vec4(vC.rgb,a); }` });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 5;
  }
  emit(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, grav = 0, drag = 1) {
    const i = this.cur; this.cur = (this.cur + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = this.ml[i] = life; this.s0[i] = size; this.gr[i] = grow; this.a0[i] = a; this.gv[i] = grav; this.dr[i] = drag;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a; this.size[i] = size;
  }
  update(dt) {
    const { pos, vel, life, ml, col, size } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) continue; life[i] -= dt;
      if (life[i] <= 0) { col[i * 4 + 3] = 0; size[i] = 0; continue; }
      const k = Math.exp(-this.dr[i] * dt); vel[i * 3] *= k; vel[i * 3 + 2] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k - this.gv[i] * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const u = life[i] / ml[i]; col[i * 4 + 3] = this.a0[i] * Math.min(1, u * 2); size[i] = this.s0[i] + this.gr[i] * (1 - u);
    }
    const g = this.obj.geometry; g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
}

export class Rain {
  constructor(count = 7000) {
    const p = new Float32Array(count * 6), e = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) { const x = (Math.random() * 2 - 1) * (DW + 10), y = Math.random() * 70, z = (Math.random() * 2 - 1) * (DH + 10); p.set([x, y, z, x, y, z], i * 6); e[i * 2] = 0; e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: `attribute float aEnd; uniform float uT; void main(){ vec3 p=position; float y=mod(p.y-uT*55.+p.x*.37,70.); p.y=y-6.+aEnd*2.2; p.x+=(70.-y)*.08+aEnd*.18; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uA; void main(){ gl_FragColor=vec4(.78,.85,.95,uA); }` });
    this.obj = new THREE.LineSegments(g, this.mat); this.obj.frustumCulled = false; this.count = count; this.obj.renderOrder = 4;
  }
  update(t, rain) { this.obj.visible = rain > 0.03; this.mat.uniforms.uT.value = t; this.mat.uniforms.uA.value = 0.25 + rain * 0.3; this.obj.geometry.setDrawRange(0, Math.floor(this.count * rain) * 2); }
}

export class Clouds {
  constructor() {
    this.group = new THREE.Group(); this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, roughness: 1, depthWrite: false }); this.list = [];
    for (let i = 0; i < 16; i++) {
      const parts = []; const k = 3 + (i % 3);
      for (let j = 0; j < k; j++) parts.push(new THREE.IcosahedronGeometry(14 + Math.random() * 12, 2).scale(1.5, 0.45, 1).translate((j - k / 2) * 18 + Math.random() * 6, Math.random() * 4, Math.random() * 14 - 7));
      const m = new THREE.Mesh(mergeGeometries(parts), this.mat); m.position.set((Math.random() * 2 - 1) * DW, 62 + Math.random() * 16, (Math.random() * 2 - 1) * DH); m.renderOrder = 6; this.group.add(m); this.list.push(m);
    }
  }
  update(dt, cloud, rain, day) {
    this.mat.opacity += (Math.min(0.92, cloud * 1.1) - this.mat.opacity) * Math.min(1, dt * 2); this.group.visible = this.mat.opacity > 0.02;
    const g = (1 - rain * 0.62) * (0.25 + 0.75 * day); this.mat.color.setRGB(g, g, g * 1.03);
    for (const m of this.list) { m.position.x += dt * 2.2; if (m.position.x > DW + 40) m.position.x = -DW - 40; }
  }
}

export class Heli {
  constructor() {
    const g = this.group = new THREE.Group(); const body = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }), dk = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.5 }), rd = new THREE.MeshStandardMaterial({ color: 0xd0281e });
    const b = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10).scale(1.5, 1, 1), body), nose = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8).scale(1, 0.8, 0.9).translate(1.1, -0.1, 0), dk);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 0.35).translate(-3.2, 0.3, 0), rd), fin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.1).translate(-4.9, 0.8, 0), rd);
    this.rotor = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.06, 0.4), dk); this.rotor.position.y = 1.45; const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 7.4), dk); this.rotor.add(r2);
    this.tr = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.05), dk); this.tr.position.set(-4.9, 0.8, 0.14);
    const sk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.1).translate(0, -1.4, 0.8), dk), sk2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.1).translate(0, -1.4, -0.8), dk);
    g.add(b, nose, tail, fin, this.rotor, this.tr, sk, sk2); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.a = 0; g.position.set(0, 40, 0); this.tgt = new THREE.Vector3();
  }
  update(dt, target) {
    this.a += dt * 0.35; this.tgt.lerp(target, Math.min(1, dt * 1.2));
    const x = this.tgt.x + Math.cos(this.a) * 26, z = this.tgt.z + Math.sin(this.a) * 26, y = this.tgt.y + 24 + Math.sin(this.a * 2.3) * 2, p = this.group.position;
    const dx = x - p.x, dz = z - p.z; p.x += dx * Math.min(1, dt * 1.5); p.z += dz * Math.min(1, dt * 1.5); p.y += (y - p.y) * Math.min(1, dt);
    if (Math.hypot(dx, dz) > 0.5) { const ya = Math.atan2(-dz, dx); let d = ya - this.group.rotation.y; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; this.group.rotation.y += d * Math.min(1, dt * 2); }
    this.group.rotation.z = -0.12; this.rotor.rotation.y += dt * 40; this.tr.rotation.z += dt * 50;
  }
}

export function makeBalloons() {
  const g = new THREE.Group(), list = []; const cols = [[0xe74c3c, 0xf1c40f], [0x3498db, 0xffffff], [0x9b59b6, 0xff8a3d]];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group(), geo = new THREE.SphereGeometry(6, 16, 12).scale(1, 1.15, 1); const ca = new Float32Array(geo.attributes.position.count * 3), c1 = new THREE.Color(cols[i][0]), c2 = new THREE.Color(cols[i][1]);
    for (let v = 0; v < geo.attributes.position.count; v++) { const an = Math.atan2(geo.attributes.position.getZ(v), geo.attributes.position.getX(v)); const c = Math.floor((an + Math.PI) / 6.2832 * 8.001) % 2 ? c1 : c2; ca.set([c.r, c.g, c.b], v * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    const env = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); env.position.y = 9; const bk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 1.6), new THREE.MeshStandardMaterial({ color: 0x7a5230 }));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5, 12, 1, true), new THREE.MeshStandardMaterial({ color: cols[i][0], side: THREE.DoubleSide })); cone.rotation.x = Math.PI; cone.position.y = 2.6;
    b.add(env, bk, cone); env.castShadow = true; g.add(b); list.push({ b, ph: i * 2.1, r: 0.72 + i * 0.1, h: 46 + i * 9, sp: 0.018 + i * 0.006 });
  }
  return { group: g, update(t) { for (const o of list) { const a = t * o.sp + o.ph; o.b.position.set(Math.cos(a) * DW * o.r, o.h + Math.sin(t * 0.4 + o.ph) * 3, Math.sin(a) * DH * o.r); o.b.rotation.y = a; } } };
}
