// Décor : salon, table basse, maquette (terrain, piste, barrières, stands, tribunes, arbres...)
import * as THREE from 'three';
import { trackPos, PIT, HW, fbm, hash2, THEMES } from './tracks.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { grainTex, grassTex, rockTex, detail } from './tex.js';

export const DW = 270, DH = 168, TABLE_Y = -10;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const C = h => new THREE.Color(h);
let _seed = 1; const rnd = () => { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; };

class GB {
  constructor() { this.p = []; this.c = []; }
  quad(a, b, c, d, col) { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) this.c.push(col.r, col.g, col.b); }
  box(cx, cy, cz, sx, sy, sz, col, rot = 0) {
    const cs = Math.cos(rot), sn = Math.sin(rot), hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const v = (lx, ly, lz) => [cx + lx * cs + lz * sn, cy + ly, cz - lx * sn + lz * cs];
    const p = [v(-hx, -hy, -hz), v(hx, -hy, -hz), v(hx, hy, -hz), v(-hx, hy, -hz), v(-hx, -hy, hz), v(hx, -hy, hz), v(hx, hy, hz), v(-hx, hy, hz)];
    this.quad(p[3], p[2], p[1], p[0], col); this.quad(p[4], p[5], p[6], p[7], col); this.quad(p[0], p[1], p[5], p[4], col);
    this.quad(p[7], p[6], p[2], p[3], col); this.quad(p[0], p[4], p[7], p[3], col); this.quad(p[1], p[2], p[6], p[5], col);
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); return g; }
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// ---------- Salon ----------
export function buildRoom(scene) {
  const g = new THREE.Group(); const FLOOR = -170;
  const wood = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#6b4226'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { x.strokeStyle = `rgba(${30 + Math.random() * 60},${15 + Math.random() * 30},${5 + Math.random() * 15},${0.08 + Math.random() * 0.12})`; x.lineWidth = 1 + Math.random() * 2; const y = Math.random() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w / 3, y + Math.random() * 14 - 7, 2 * w / 3, y + Math.random() * 14 - 7, w, y + Math.random() * 6 - 3); x.stroke(); }
  }, [2, 2]);
  const tableMat = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(800, 9, 500), tableMat); top.position.y = TABLE_Y - 4.5; top.receiveShadow = true; top.castShadow = true; g.add(top);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(18, 152, 18), tableMat); l.position.set(sx * 370, TABLE_Y - 9 - 76, sz * 220); l.castShadow = true; g.add(l); }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(740, 5, 440), tableMat); shelf.position.y = TABLE_Y - 110; g.add(shelf);
  const planks = canvasTex(512, 512, (x, w, h) => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) { const l = 28 + Math.random() * 14; x.fillStyle = `hsl(28,32%,${l}%)`; x.fillRect(c * w / 3 + (r % 2) * w / 6 - w / 6, r * h / 8, w / 3 - 2, h / 8 - 2); }
    x.fillStyle = 'rgba(0,0,0,.25)'; for (let r = 0; r < 8; r++) x.fillRect(0, r * h / 8 - 1, w, 2);
  }, [9, 9]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; g.add(floor);
  const rug = new THREE.Mesh(new THREE.BoxGeometry(1700, 8, 1200), new THREE.MeshStandardMaterial({ color: 0x27434f, roughness: 1 })); rug.position.y = FLOOR + 4; rug.receiveShadow = true; g.add(rug);
  const rug2 = new THREE.Mesh(new THREE.BoxGeometry(1560, 8, 1060), new THREE.MeshStandardMaterial({ color: 0x34586a, roughness: 1 })); rug2.position.y = FLOOR + 8; rug2.receiveShadow = true; g.add(rug2);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4400, 2400, 4400), new THREE.MeshStandardMaterial({ color: 0x7a746c, roughness: 1, side: THREE.BackSide })); walls.position.y = FLOOR + 1200; g.add(walls);
  // canapé
  const fab = new THREE.MeshStandardMaterial({ color: 0x6f6a66, roughness: 1 }), fab2 = new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1 });
  const sofa = new THREE.Group();
  const sb = (sx, sy, sz, x, y, z, m = fab) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; sofa.add(b); };
  sb(1300, 130, 420, 0, 65, 0); sb(1300, 300, 110, 0, 220, -155); sb(120, 240, 420, -650, 120, 0); sb(120, 240, 420, 650, 120, 0);
  for (let i = -1; i <= 1; i++) { sb(370, 50, 290, i * 385, 155, 40, fab2); sb(370, 170, 60, i * 385, 245, -80, fab2); }
  sofa.position.set(0, FLOOR, -900); g.add(sofa);
  // lampadaire
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 760, 10), new THREE.MeshStandardMaterial({ color: 0x1c1c1c, metalness: 0.8, roughness: 0.3 })); pole.position.set(-900, FLOOR + 380, -700); g.add(pole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(90, 130, 150, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide })); shade.position.set(-900, FLOOR + 800, -700); g.add(shade);
  const lamp = new THREE.PointLight(0xffc98a, 1.1, 0, 0); lamp.position.set(-900, FLOOR + 780, -700); g.add(lamp);
  // tasse et livre posés sur la table
  const cer = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: 0.2, clearcoat: 1 });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(17, 15, 38, 28), cer); mug.position.set(332, TABLE_Y + 19, 196); mug.castShadow = true; g.add(mug);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(15.5, 28), new THREE.MeshStandardMaterial({ color: 0x2a1508, roughness: 0.1 })); coffee.rotation.x = -Math.PI / 2; coffee.position.set(332, TABLE_Y + 34, 196); g.add(coffee);
  const hdl = new THREE.Mesh(new THREE.TorusGeometry(10, 2.6, 8, 18), cer); hdl.position.set(351, TABLE_Y + 19, 196); g.add(hdl);
  const book = new THREE.Mesh(new THREE.BoxGeometry(95, 9, 130), new THREE.MeshStandardMaterial({ color: 0x8c2f2a, roughness: 0.6 })); book.position.set(-338, TABLE_Y + 4.5, 150); book.rotation.y = 0.2; book.castShadow = true; g.add(book);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(91, 7, 126), new THREE.MeshStandardMaterial({ color: 0xece6d6 })); pages.position.set(-336, TABLE_Y + 4.5, 151); pages.rotation.y = 0.2; g.add(pages);
  scene.add(g); return g;
}

// ---------- Maquette ----------
export function buildWorld(tr, entries) {
  const def = tr.def, th = THEMES[def.theme], seed = def.id.charCodeAt(0) + def.id.charCodeAt(1) * 3; _seed = seed * 9973 + 17;
  const group = new THREE.Group(), anim = [], n = tr.n, P = {};
  const lake = def.lake;
  const gb = new GB(), gg = new GB(), lg = new GB(); // structures, sols, lumières
  const grassA = C(th.grass[0]), grassB = C(th.grass[1]), rockC = C(th.rock), gravelC = C(th.gravel), concC = C(0x9da0a3), pitC = C(0x4d5055), soilC = C(th.soil);
  const pt = (i, d, yo) => [tr.x[i] + d * tr.tz[i], tr.y[i] + yo, tr.z[i] - d * tr.tx[i]];

  // --- emplacements des tribunes / village (avant le terrain pour aplanir)
  const stands = [{ cx: 10, cz: 125, y: 0, yaw: 0, len: 240, rows: 12, roof: true, main: true, col: 0x2b6cb0 }], pads = [];
  const standCols = [0xc0392b, 0xe0a020, 0x2e8b57, 0x8e44ad, 0x2b6cb0];
  for (let c = 0; c < 16 && stands.length < 6; c++) {
    const i = Math.floor(((c * 7) % 16 + 0.5) / 16 * n), r = tr.rel(i); if ((r > -320 && r < 120) || tr.bridge[i]) continue;
    const side = tr.kw[i] > 0.004 ? -1 : tr.kw[i] < -0.004 ? 1 : (c % 2 ? 1 : -1), ext = side > 0 ? tr.extL[i] : tr.extR[i]; if (ext < 14) continue;
    const d0 = side * (ext + 5), px = tr.x[i] + d0 * tr.tz[i], pz = tr.z[i] - d0 * tr.tx[i], yaw = Math.atan2(-tr.tz[i], tr.tx[i]) + (side > 0 ? Math.PI : 0), cs = Math.cos(yaw), sn = Math.sin(yaw);
    const len = 34, dep = 11.6; let ok = true;
    for (const [lx, lz] of [[0, dep], [-len / 2, dep], [len / 2, dep], [-len / 2, 0], [len / 2, 0], [0, dep / 2], [-len / 2, dep / 2], [len / 2, dep / 2]]) {
      const wx = px + lx * cs + lz * sn, wz = pz - lx * sn + lz * cs, q = tr.nearest(wx, wz);
      if (Math.abs(wx) > DW - 6 || Math.abs(wz) > DH - 6 || q.dist < 16.8 || q.bridgeDist < 14 || q.m < -18) ok = false;
      if (lake && Math.hypot(wx - lake.x, wz - lake.z) < lake.r + 4) ok = false;
    }
    for (const s of stands) if (Math.hypot(s.cx - px, s.cz - pz) < (s.main ? 150 : 80)) ok = false;
    if (!ok) continue;
    stands.push({ cx: px, cz: pz, y: tr.y[i], yaw, len, rows: 8, roof: stands.length % 2 === 0, col: standCols[stands.length % 5] });
    pads.push({ x: px + dep / 2 * sn, z: pz + dep / 2 * cs, r: 26, y: tr.y[i] });
  }
  let village = null; { let best = 0;
    for (let a = 0; a < 700; a++) {
      const x = (rnd() * 2 - 1) * (DW - 20), z = (rnd() * 2 - 1) * (DH - 20), q = tr.nearest(x, z);
      let sc = Math.min(q.m, q.bridgeDist - 14, DW - Math.abs(x) - 4, DH - Math.abs(z) - 4);
      if (lake) sc = Math.min(sc, Math.hypot(x - lake.x, z - lake.z) - lake.r - 6);
      for (const s of stands) sc = Math.min(sc, Math.hypot(x - s.cx, z - s.cz) - (s.main ? 135 : 34));
      if (sc > best) { best = sc; village = { x, z, r: Math.min(sc, 30), y: q.y }; }
    }
    if (best < 20) village = null; else pads.push({ x: village.x, z: village.z, r: village.r, y: village.y });
  }

  const rects = [{ x0: -118, x1: 138, z0: 147, z1: 166, y: 0 }];
  // --- terrain
  const nx = 180, nz = 112, X = nx + 1, Z = nz + 1, H = new Float32Array(X * Z), dxs = 2 * DW / nx, dzs = 2 * DH / nz, cs0 = tr.coarse, cn = cs0.x.length;
  for (let iz = 0; iz < Z; iz++) for (let ix = 0; ix < X; ix++) {
    const x = -DW + ix * dxs, z = -DH + iz * dzs; let mB = 1e9, hN = 0, sw = 0, sh = 0;
    for (let i = 0; i < cn; i++) { const ddx = x - cs0.x[i], ddz = z - cs0.z[i], d2 = ddx * ddx + ddz * ddz, m = Math.sqrt(d2) - cs0.f[i]; if (m < mB) { mB = m; hN = cs0.y[i]; } const w = 1 / (d2 * d2 + 1); sw += w; sh += w * cs0.y[i]; }
    let noiseF = sst(4, 60, mB), h = lerp(hN, sh / sw, sst(0, 18, mB));
    if (lake) { const dl = Math.hypot(x - lake.x, z - lake.z); noiseF *= sst(lake.r * 0.9, lake.r * 1.7, dl); h -= 5 * sst(lake.r, lake.r * 0.4, dl) * sst(0, 8, mB); }
    const edge = Math.min(DW - Math.abs(x), DH - Math.abs(z));
    h += (fbm(x * 0.018, z * 0.018, seed) - 0.25) * 1.6 * th.hill * noiseF + (th.hill > 12 ? Math.pow(fbm(x * 0.011, z * 0.011, seed + 9), 3) * 60 * sst(30, 90, mB) : 0);
    for (const p of pads) h = lerp(h, p.y, sst(p.r, p.r * 0.6, Math.hypot(x - p.x, z - p.z)));
    for (const q of rects) h = lerp(h, q.y, sst(6, 0, Math.max(q.x0 - x, x - q.x1, 0)) * sst(5, 0, Math.max(q.z0 - z, z - q.z1, 0)));
    H[iz * X + ix] = h - 0.25;
  }
  const heightAt = (x, z) => {
    const fx = clamp((x + DW) / dxs, 0, nx - 0.001), fz = clamp((z + DH) / dzs, 0, nz - 0.001), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, a = iz * X + ix;
    return (H[a] * (1 - u) + H[a + 1] * u) * (1 - v) + (H[a + X] * (1 - u) + H[a + X + 1] * u) * v;
  };
  let waterY = 0; if (lake) waterY = heightAt(lake.x, lake.z) + 3.1;
  { const pos = new Float32Array(X * Z * 3), col = new Float32Array(X * Z * 3), idx = [], cc = new THREE.Color(), sand = C(0xd8c79a), snowC = C(0xffffff);
    for (let iz = 0; iz < Z; iz++) for (let ix = 0; ix < X; ix++) {
      const a = iz * X + ix, x = -DW + ix * dxs, z = -DH + iz * dzs, h = H[a]; pos[a * 3] = x; pos[a * 3 + 1] = h; pos[a * 3 + 2] = z;
      const hx = H[iz * X + Math.min(nx, ix + 1)] - H[iz * X + Math.max(0, ix - 1)], hz = H[Math.min(nz, iz + 1) * X + ix] - H[Math.max(0, iz - 1) * X + ix], slope = Math.hypot(hx, hz) / (2 * dxs);
      cc.copy(grassA).lerp(grassB, sst(0.3, 0.7, fbm(x * 0.05, z * 0.05, seed + 5))); cc.multiplyScalar(0.92 + hash2(ix, iz, seed) * 0.16);
      if (!th.snow && def.theme !== 'desert' && def.theme !== 'ville') cc.multiplyScalar(Math.sin((x + z) * 0.16) > 0 ? 1.045 : 0.955);
      cc.lerp(rockC, sst(0.45, 0.8, slope)); if (th.hill > 12 && !th.snow) cc.lerp(snowC, sst(26, 36, h));
      if (lake && h < waterY + 0.5 && Math.hypot(x - lake.x, z - lake.z) < lake.r * 1.35) cc.lerp(sand, sst(waterY + 0.5, waterY - 0.3, h));
      col[a * 3] = cc.r; col[a * 3 + 1] = cc.g; col[a * 3 + 2] = cc.b;
    }
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) { const a = iz * X + ix; idx.push(a, a + X, a + 1, a + 1, a + X, a + X + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const dry = th.snow || def.theme === 'desert' || def.theme === 'ville';
    const m = new THREE.Mesh(g, detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), dry ? rockTex() : grassTex(), { scale: dry ? 0.12 : 0.2, amt: dry ? 0.3 : 0.42, bump: dry ? 0.25 : 0.4, far: 0.11 })); m.receiveShadow = true; m.castShadow = true; group.add(m);
    // tranche de la maquette
    const base = TABLE_Y + 2, soil2 = soilC.clone().multiplyScalar(0.7);
    const edgeQ = (x0, z0, x1, z1) => { const h0 = heightAt(x0, z0), h1 = heightAt(x1, z1); gb.quad([x0, h0, z0], [x1, h1, z1], [x1, Math.min(h1, -1.5), z1], [x0, Math.min(h0, -1.5), z0], soilC); gb.quad([x0, Math.min(h0, -1.5), z0], [x1, Math.min(h1, -1.5), z1], [x1, base, z1], [x0, base, z0], soil2); };
    for (let ix = 0; ix < nx; ix++) { const x0 = -DW + ix * dxs, x1 = x0 + dxs; edgeQ(x0, -DH, x1, -DH); edgeQ(x0, DH, x1, DH); }
    for (let iz = 0; iz < nz; iz++) { const z0 = -DH + iz * dzs, z1 = z0 + dzs; edgeQ(-DW, z0, -DW, z1); edgeQ(DW, z0, DW, z1); }
    gb.box(0, TABLE_Y + 1, 0, 2 * DW + 8, 2, 2 * DH + 8, C(0x15151a));
  }
  let water = null;
  if (lake) {
    water = new THREE.Mesh(new THREE.CircleGeometry(lake.r * 1.25, 48), new THREE.MeshPhysicalMaterial({ color: th.water, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.86 }));
    water.rotation.x = -Math.PI / 2; water.position.set(lake.x, waterY, lake.z); water.receiveShadow = true; group.add(water);
    if (lake.r > 35) for (let b = 0; b < 3; b++) {
      const boat = new THREE.Group(); const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 1.2), new THREE.MeshStandardMaterial({ color: 0xffffff })); hull.position.y = 0.3;
      const sail = new THREE.Mesh(new THREE.ConeGeometry(1.3, 4, 3), new THREE.MeshStandardMaterial({ color: [0xff5a4a, 0xffd24a, 0x4ab0ff][b] })); sail.position.y = 2.6; sail.scale.z = 0.15; boat.add(hull, sail); group.add(boat);
      const ph = b * 2.1, rr = lake.r * (0.25 + b * 0.13); anim.push((dt, t) => { const a = t * 0.05 * (b % 2 ? -1 : 1) + ph; boat.position.set(lake.x + Math.cos(a) * rr, waterY + 0.05 + Math.sin(t * 1.3 + ph) * 0.06, lake.z + Math.sin(a) * rr * 0.8); boat.rotation.y = -a + (b % 2 ? Math.PI / 2 : -Math.PI / 2); boat.rotation.z = Math.sin(t + ph) * 0.05; });
    }
  }

  // --- piste : bas-côtés, vibreurs, barrières, pont
  const vergeG = grassA.clone().lerp(grassB, 0.3).multiplyScalar(1.06), red = C(0xd0281e), white = C(0xf2f2f2), rail = C(0xc4cad0), concW = C(0xd8d8d6), deckC = C(0x8d9094);
  const paintA = C(0x2a5fb8), paintB = C(0x3d4046), astro = C(0x1f7a3a), bann = { pos: [], uv: [] };
  const surfCol = s => (s === 1 ? gravelC : s === 2 ? concC : s === 3 ? pitC : vergeG);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, br = tr.bridge[i] && tr.bridge[j];
    for (const s of [1, -1]) {
      const ext = s > 0 ? tr.extL : tr.extR, surf = s > 0 ? tr.surfL[i] : tr.surfR[i], wall = s > 0 ? tr.wallL : tr.wallR, wt = s > 0 ? tr.wtL[i] : tr.wtR[i];
      const e0 = ext[i], e1 = ext[j], sc = surfCol(surf);
      const cc = tr.curb[i] && surf !== 3 ? ((i >> 1) & 1 ? red : white) : sc;
      const kb = tr.curb[i] && surf !== 3, ky = kb ? 0.17 : 0.035;
      gg.quad(pt(i, s * 5.95, .035), pt(j, s * 5.95, .035), pt(j, s * 7.2, ky), pt(i, s * 7.2, ky), cc);
      if (kb) { gg.quad(pt(i, s * 7.2, ky), pt(j, s * 7.2, ky), pt(j, s * 7.32, .02), pt(i, s * 7.32, .02), cc); if (surf === 0) gg.quad(pt(i, s * 7.32, .03), pt(j, s * 7.32, .03), pt(j, s * 8.3, .03), pt(i, s * 8.3, .03), astro); }
      if (surf === 1 && e0 > 12 && e1 > 12) { gg.quad(pt(i, s * 7.2, .02), pt(j, s * 7.2, .02), pt(j, s * 10.2, .02), pt(i, s * 10.2, .02), (i >> 2) & 1 ? paintA : paintB); gg.quad(pt(i, s * 10.2, .02), pt(j, s * 10.2, .02), pt(j, s * e1, .02), pt(i, s * e0, .02), sc); }
      else gg.quad(pt(i, s * 7.2, .02), pt(j, s * 7.2, .02), pt(j, s * e1, .02), pt(i, s * e0, .02), sc);
      if (br) gb.quad(pt(i, s * e0, .02), pt(j, s * e1, .02), pt(j, s * e1, -1.4), pt(i, s * e0, -1.4), deckC);
      else gg.quad(pt(i, s * e0, .02), pt(j, s * e1, .02), pt(j, s * (e1 + 3), -1.2), pt(i, s * (e0 + 3), -1.2), vergeG);
      const w0 = wall[i], w1 = wall[j];
      if (w0 > 0 && w1 > 0 && Math.abs(w0 - w1) < 2) {
        const hgt = wt === 1 ? 1.15 : wt === 2 ? 1.05 : 0.9, wc = wt === 1 ? ((i & 1) ? red : white) : wt === 2 ? concW : wt === 3 ? white : rail;
        gb.quad(pt(i, s * w0, 0), pt(j, s * w1, 0), pt(j, s * w1, hgt), pt(i, s * w0, hgt), wc);
        if (wt !== 1 && (i % 30) < 8 && !br) { const q = i % 30, row = ((i / 30) | 0) % 8, u0 = s > 0 ? q / 8 : 1 - q / 8, u1 = s > 0 ? (q + 1) / 8 : 1 - (q + 1) / 8, v0 = 1 - (row + 1) / 8, v1 = 1 - row / 8, o = s * 0.04;
          const a = pt(i, s * w0 - o, 0.12), b = pt(j, s * w1 - o, 0.12), c2 = pt(j, s * w1 - o, hgt - 0.06), d2 = pt(i, s * w0 - o, hgt - 0.06);
          bann.pos.push(...a, ...b, ...c2, ...a, ...c2, ...d2); bann.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); }
        gb.quad(pt(i, s * w0, hgt), pt(j, s * w1, hgt), pt(j, s * (w1 + .4), hgt), pt(i, s * (w0 + .4), hgt), wc);
        gb.quad(pt(i, s * (w0 + .4), 0), pt(j, s * (w1 + .4), 0), pt(j, s * (w1 + .4), hgt), pt(i, s * (w0 + .4), hgt), wc);
      }
    }
    if (br) {
      const e = tr.extL[i], f = tr.extR[i]; gb.quad(pt(i, e, -1.4), pt(j, tr.extL[j], -1.4), pt(j, -tr.extR[j], -1.4), pt(i, -f, -1.4), deckC);
      if (i % 9 === 0 && tr.nearest(tr.x[i], tr.z[i]).dist > 19) for (const s of [1, -1]) { const p = pt(i, s * 5, 0), hb = heightAt(p[0], p[2]) - 0.5, ht = tr.y[i] - 1.4; gb.box(p[0], (hb + ht) / 2, p[2], 1.7, ht - hb, 1.7, concW, Math.atan2(-tr.tz[i], tr.tx[i])); }
    }
  }
  // asphalte
  const asphTex = canvasTex(512, 2048, (x, w, h) => {
    const R = Math.random, wrapY = (y, f) => { f(y); f(y - h); };
    x.fillStyle = '#34363a'; x.fillRect(0, 0, w, h);
    // reprises d'enrobé (bandes plus claires / plus sombres)
    for (let i = 0; i < 9; i++) { const v = 38 + R() * 34, y0 = R() * h, hh = 120 + R() * 420, half = R() < 0.45, x0 = half ? (R() < 0.5 ? 0 : w / 2) : 0; x.fillStyle = `rgba(${v},${v},${v + 3},${0.35 + R() * 0.3})`; wrapY(y0, y => x.fillRect(x0, y, half ? w / 2 : w, hh)); }
    // centre gommé, bords poussiéreux
    let gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(150,145,130,.16)'); gr.addColorStop(0.16, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.26)'); gr.addColorStop(0.84, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(150,145,130,.16)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    // traces de gomme longitudinales
    for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(12,12,14,${0.05 + R() * 0.13})`; x.lineWidth = 3 + R() * 9; const xx = 70 + R() * (w - 140), y0 = R() * h, len = 200 + R() * 900, dx = (R() - 0.5) * 60; wrapY(y0, y => { x.beginPath(); x.moveTo(xx, y); x.bezierCurveTo(xx + dx, y + len * .3, xx - dx, y + len * .7, xx + dx * .5, y + len); x.stroke(); }); }
    // joints de bitume, fissures colmatées
    for (let i = 0; i < 14; i++) { x.strokeStyle = `rgba(10,10,12,${0.35 + R() * 0.3})`; x.lineWidth = 1.5 + R() * 1.5; let xx = R() * w, y0 = R() * h; wrapY(y0, y => { x.beginPath(); x.moveTo(xx, y); let px = xx, py = y; for (let k = 0; k < 9; k++) { px += (R() - 0.5) * 34; py += 18 + R() * 40; x.lineTo(px, py); } x.stroke(); }); }
    for (let i = 0; i < 5; i++) { const y = R() * h; x.fillStyle = 'rgba(12,12,14,.4)'; x.fillRect(0, y, w, 2.5); }
    x.fillStyle = 'rgba(10,10,12,.3)'; x.fillRect(w / 2 - 1, 0, 2, h);
    // taches d'huile
    for (let i = 0; i < 16; i++) { const px = 60 + R() * (w - 120), py = R() * h, rr = 8 + R() * 26; wrapY(py, y => { const g2 = x.createRadialGradient(px, y, 0, px, y, rr); g2.addColorStop(0, 'rgba(8,8,10,.35)'); g2.addColorStop(1, 'rgba(8,8,10,0)'); x.fillStyle = g2; x.fillRect(px - rr, y - rr, rr * 2, rr * 2); }); }
    // lignes blanches de bord, usées
    x.fillStyle = '#e9e9e4'; x.fillRect(7, 0, 8, h); x.fillRect(w - 15, 0, 8, h);
    for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(52,54,58,${0.25 + R() * 0.5})`; x.fillRect((R() < 0.5 ? 6 : w - 16) + R() * 8, R() * h, 1 + R() * 3, 2 + R() * 14); }
  });
  asphTex.wrapT = THREE.RepeatWrapping; asphTex.anisotropy = 16;
  const asphaltMat = detail(new THREE.MeshStandardMaterial({ map: asphTex, roughness: 0.86, metalness: 0.0, vertexColors: true }), grainTex(), { scale: 0.33, amt: 0.55, bump: 0.07, rough: 0.22, far: 0.09 });
  const vrep = Math.max(1, Math.round(n * tr.ds / 48));
  { const pos = [], uv = [], idx = [], acol = [], sect = new Float32Array(n); { let i = 0; while (i < n) { const len = 25 + ((rnd() * 70) | 0), tn = 0.8 + rnd() * 0.3; for (let q = 0; q < len && i < n; q++, i++) sect[i] = tn; } }
    for (let i = 0; i <= n; i++) { const k = i % n, a = pt(k, HW, .03), b = pt(k, -HW, .03); pos.push(...a, ...b); { const rub = 1 - 0.2 * sst(0.004, 0.022, Math.abs(tr.kw[k])), v = sect[k] * rub, wm = sect[k] > 0.98 ? 1.03 : 1; acol.push(v * wm, v, v / wm, v * wm, v, v / wm); } uv.push(0, i / n * vrep, 1, i / n * vrep); if (i < n) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(acol, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, asphaltMat); m.receiveShadow = true; group.add(m); }
  // ligne d'arrivée, grille
  const fin = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 11.6), new THREE.MeshStandardMaterial({ map: canvasTex(32, 128, (x) => { for (let r = 0; r < 16; r++) for (let c = 0; c < 4; c++) { x.fillStyle = (r + c) % 2 ? '#111' : '#fff'; x.fillRect(c * 8, r * 8, 8, 8); } }), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  fin.rotation.x = -Math.PI / 2; fin.position.set(95 + 2.6, 0.045, 105); group.add(fin);
  for (let k = 0; k < entries.length; k++) { const r = -6 - k * 3.75 + 2.7, d = k % 2 ? -2.4 : 2.4; gg.box(95 + r, .045, 105 - d, .22, .02, 2.5, white); gg.box(95 + r - .6, .045, 105 - d - 1.25, 1.2, .02, .16, white); gg.box(95 + r - .6, .045, 105 - d + 1.25, 1.2, .02, .16, white); }
  for (const r of [-225, 30]) gg.box(95 + r, .04, 105 - 13.5, .4, .02, 9, white);

  // --- bâtiments des stands
  const teams = Math.ceil(entries.length / 2), gx0 = 95 + PIT.box0 - 4.4, gx1 = 95 + PIT.box0 + PIT.boxStep * 19 + 4.4, gcx = (gx0 + gx1) / 2, glen = gx1 - gx0;
  gg.box(gcx + 32, 0.0, 105 - 33, glen + 100, 0.06, 23, C(0x6a6d70)); // dalle paddock
  gb.box(gcx, 5.3, 79.5, glen + 1, 0.6, 10.5, C(0xe6e6e2)); gb.box(gcx, 2.6, 74.6, glen, 5.2, 0.4, C(0xcfd2d6)); gb.box(gcx, 0.03, 79.5, glen, 0.05, 9.4, C(0x33363a));
  for (let b = 0; b <= 20; b++) gb.box(gx0 + b * PIT.boxStep, 2.6, 79.5, 0.35, 5.2, 9.6, C(0xdadde0));
  for (let b = 0; b < 20; b++) { const e = entries[b * 2]; gb.box(gx0 + (b + 0.5) * PIT.boxStep, 4.5, 84.35, PIT.boxStep - 0.4, 1.0, 0.25, e ? C(e.c1) : C(0x777a80)); if (e) gb.box(gx0 + (b + 0.5) * PIT.boxStep, 3.85, 84.36, PIT.boxStep - 0.4, 0.25, 0.25, C(e.c2)); }
  gb.box(gcx, 6.1, 84.3, glen, 1.0, 0.12, C(0x9aa0a8)); // garde-corps terrasse
  for (let b = 0; b < 20; b++) { const e = entries[b * 2], e2 = entries[b * 2 + 1]; if (!e) continue; const cx = gx0 + (b + 0.5) * PIT.boxStep;
    const tx = canvasTex(256, 32, (x, w, h) => { x.fillStyle = e.c1; x.fillRect(0, 0, w, h); const lum = new THREE.Color(e.c1).getHSL({}).l; x.fillStyle = lum > 0.6 ? '#111' : '#fff'; x.font = '900 19px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((e.num + ' ' + e.name + (e2 ? '  ·  ' + e2.num + ' ' + e2.name : '')).toUpperCase(), w / 2, h / 2 + 1, w - 10); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(PIT.boxStep - 0.5, 0.95), new THREE.MeshBasicMaterial({ map: tx })); pl.position.set(cx, 4.5, 84.5); group.add(pl);
    const c1 = C(e.c1); for (const [ox, sx, oz, sz] of [[0, 8.2, -1.4, .14], [0, 8.2, 1.4, .14], [-4.1, .14, 0, 2.9], [4.1, .14, 0, 2.9]]) gg.box(cx + ox, .09, 87 + oz, sx, .02, sz, c1);
    gb.box(cx, 5.15, 86.2, .14, .14, 3.8, C(0x3a3d43)); gb.box(cx, 4.5, 88, .1, 1.3, .1, C(0x3a3d43)); lg.box(cx, 3.8, 88, .5, .12, .5, white);
    for (const ox of [-3.6, 3.6]) { gb.box(cx + ox, .36, 84.9, .74, .72, .36, C(0x101010)); gb.box(cx + ox, .9, 84.9, .74, .36, .36, C(0x101010)); } }
  for (const zz of [105 - 11.1, 105 - 15.9]) gg.box(95 - 98, .085, zz, 255, .02, .16, white);
  // tour de contrôle
  gb.box(76, 6, 79.5, 20, 12, 9, C(0xe9e9e6)); gb.box(76, 13.4, 79.5, 23, 2.6, 12, C(0x1b2630)); gb.box(76, 15, 79.5, 25, 0.6, 14, C(0xd0281e)); gb.box(82, 19, 77, 0.3, 8, 0.3, C(0x999999));
  // podium
  gb.box(95 - 22, 0.5, 85.3, 3, 1.0, 1.9, C(0xf2c84b)); gb.box(95 - 25.2, 0.35, 85.3, 3, 0.7, 1.9, C(0xc9ced3)); gb.box(95 - 18.8, 0.25, 85.3, 3, 0.5, 1.9, C(0xc98a4b));
  const podTex = canvasTex(256, 96, (x, w, h) => { x.fillStyle = '#12151c'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd166'; x.font = 'italic 900 44px Arial'; x.textAlign = 'center'; x.fillText('MICRO GP', w / 2, 50); x.fillStyle = '#fff'; x.font = '700 18px Arial'; x.fillText(def.name.toUpperCase(), w / 2, 78); });
  const pod = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.4), new THREE.MeshBasicMaterial({ map: podTex })); pod.position.set(73, 3.4, 84.05); group.add(pod);
  // portique de départ + feux
  gb.box(97.5, 3.9, 96.2, .5, 7.8, .5, C(0x2a2d33)); gb.box(97.5, 3.9, 115.4, .5, 7.8, .5, C(0x2a2d33)); gb.box(97.5, 7.6, 105.8, .7, .9, 19.6, C(0x2a2d33));
  const pods = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: 0x300000 })); m.position.set(97.0, 7.0, 102.6 + i * 1.6); group.add(m); pods.push(m); }
  // camions du paddock
  for (let b = 0; b < 20; b += 1) { const e = entries[b * 2]; if (!e || b % 2) continue; gb.box(gx0 + (b + 1) * PIT.boxStep, 1.9, 66, 12, 3.4, 3.4, C(e.c1)); gb.box(gx0 + (b + 1) * PIT.boxStep + 7.6, 1.4, 66, 2.6, 2.6, 3.2, C(0xeeeeee)); gb.box(gx0 + (b + 1) * PIT.boxStep, 3.7, 66, 12, 0.2, 3.4, C(e.c2)); }

  // --- tribunes
  const seats = [], freeSeats = [];
  for (const s of stands) {
    const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), W = (lx, ly, lz) => [s.cx + lx * cs + lz * sn, s.y + ly, s.cz - lx * sn + lz * cs], sc = C(s.col), sc2 = sc.clone().multiplyScalar(0.8);
    for (let r = 0; r < s.rows; r++) { const p = W(0, (r + 1) * 0.35, r * 1.2 + 0.6); gb.box(p[0], p[1], p[2], s.len, (r + 1) * 0.7, 1.2, r % 2 ? sc : sc2, s.yaw); }
    const bz = s.rows * 1.2, bh = s.rows * 0.7;
    { const p = W(0, (bh + 2) / 2, bz + 0.2); gb.box(p[0], p[1], p[2], s.len, bh + 2, 0.4, C(0xd9dcdf), s.yaw); }
    if (s.roof) { for (let x = -s.len / 2 + 1; x <= s.len / 2; x += 12) { const p = W(x, (bh + 6) / 2, bz + 0.6); gb.box(p[0], p[1], p[2], 0.5, bh + 6, 0.5, C(0x8a9098), s.yaw); } const p = W(0, bh + 6, bz / 2 + 0.5); gb.box(p[0], p[1], p[2], s.len + 2, 0.35, bz + 3, C(0xf0f0ee), s.yaw);
      for (let x = -s.len / 2 + 6; x < s.len / 2; x += 12) { const q = W(x, bh + 5.6, 0.2); lg.box(q[0], q[1], q[2], 1.6, 0.3, 0.6, white, s.yaw); } }
    for (let r = 0; r < s.rows; r++) for (let x = -s.len / 2 + 0.7; x < s.len / 2 - 0.5; x += 0.95) {
      if (Math.abs(((x + s.len / 2) % 24) - 12) < 1.0) continue;
      const p = W(x, (r + 1) * 0.7, r * 1.2 + 0.55); const st = { x: p[0], y: p[1], z: p[2], rot: s.yaw + Math.PI };
      if (rnd() < 0.8) seats.push(st); else if (s.main) freeSeats.push(st);
    }
    s.view = W(0, (s.rows * 0.55 + 1) * 0.7 + 1.25, s.rows * 0.55 * 1.2);
    s.poles = []; if (s.main || s.roof) for (let x = -s.len / 2; x <= s.len / 2; x += s.main ? 24 : 17) s.poles.push(W(x, bh + (s.roof ? 6.2 : 2), bz + 0.4));
  }
  for (let x = gx0 + 1; x < gx1; x += 1.3) for (let z = 76.5; z < 83.5; z += 1.5) if (rnd() < 0.3) seats.push({ x: x + rnd() * 0.5, y: 5.9, z, rot: 0, stand: true });

  // --- éclairage, commissaires, caméras, panneaux
  const marshals = [], camSpots = [], poleC = C(0x70757c);
  for (let i = 0; i < n; i += 44) {
    const r = tr.rel(i), k = (i / 44) | 0, side = k % 2 ? 1 : -1; if (tr.bridge[i]) continue;
    if (!(r > -270 && r < 75)) {
      const ext = side > 0 ? tr.extL[i] : tr.extR[i], p = pt(i, side * (ext + 2.2), 0), ya = Math.atan2(-tr.tz[i], tr.tx[i]);
      gb.box(p[0], p[1] + 6.5, p[2], .35, 13, .35, poleC); const q = pt(i, side * (ext + 1.2), 13); lg.box(q[0], q[1], q[2], 1.8, .45, 1.2, white, ya);
      const o = -side, e2 = o > 0 ? tr.extL[i] : tr.extR[i], hp = pt(i, o * (e2 + 1.6), 0); gb.box(hp[0], hp[1] + 1.1, hp[2], 1.7, 2.2, 1.7, C(0xe8641e), ya); gb.box(hp[0], hp[1] + 2.3, hp[2], 2.0, 0.2, 2.0, white, ya);
      const mp = pt((i + 1) % n, o * (e2 + 1.3), 0); const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), new THREE.MeshBasicMaterial({ color: 0xffe100, side: THREE.DoubleSide })); flag.position.set(hp[0], hp[1] + 3.4, hp[2]); flag.visible = false; group.add(flag);
      marshals.push({ x: mp[0], y: mp[1], z: mp[2], s: i * tr.ds, flag });
    }
    const cside = -side, ce = cside > 0 ? tr.extL[i] : tr.extR[i], cp = pt(i, cside * Math.min(ce + 3.5, 20), 4.2 + (r > -270 && r < 75 ? 3 : 0)); camSpots.push({ x: cp[0], y: cp[1], z: cp[2], s: i * tr.ds });
  }
  for (let x = gx0; x <= gx1; x += 22) lg.box(x, 5.75, 84.6, 1.6, 0.25, 0.5, white);
  const sponsors = [['TURBO CAFÉ', '#b3261e', '#fff'], ['PNEUS LUNE', '#f2c84b', '#111'], ['ÉCLAIR OIL', '#1565c0', '#fff'], ['MICRO GP', '#111', '#ffd166'], ['VITESSE+', '#2e7d32', '#fff'], ['BOLIDE COLA', '#fff', '#c2185b']];
  const bbMats = sponsors.map(([t, bg, fg]) => new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = 'italic 900 34px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, h / 2 + 2); }), roughness: 0.6, side: THREE.DoubleSide }));
  const bbGeo = new THREE.PlaneGeometry(11, 2.75);
  for (let b = 0; b < 11; b++) {
    const i = Math.floor((b + 0.35) / 11 * n), r = tr.rel(i); if ((r > -280 && r < 90) || tr.bridge[i]) continue;
    const side = tr.kw[i] > 0.003 ? -1 : tr.kw[i] < -0.003 ? 1 : (b % 2 ? 1 : -1), ext = side > 0 ? tr.extL[i] : tr.extR[i], p = pt(i, side * (ext + 1.6), 0);
    const m = new THREE.Mesh(bbGeo, bbMats[b % 6]); m.position.set(p[0], p[1] + 2.9, p[2]); m.rotation.y = Math.atan2(-tr.tz[i], tr.tx[i]) + (side > 0 ? 0 : Math.PI); m.castShadow = true; group.add(m);
    for (const o of [-4.5, 4.5]) { const q = pt(i, side * (ext + 1.75), 0); gb.box(q[0] + o * tr.tx[i], q[1] + 0.8, q[2] + o * tr.tz[i], .25, 1.6, .25, poleC); }
  }
  // grillage ligne droite
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(292, 3.4), new THREE.MeshBasicMaterial({ map: canvasTex(32, 32, (x) => { x.clearRect(0, 0, 32, 32); x.strokeStyle = 'rgba(210,215,220,.9)'; x.lineWidth = 2; x.strokeRect(0, 0, 32, 32); x.beginPath(); x.moveTo(0, 0); x.lineTo(32, 32); x.moveTo(32, 0); x.lineTo(0, 32); x.stroke(); }, [420, 5]), transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 }));
  fence.position.set(-1, 2.75, 105 + 9.7); group.add(fence);

  // --- village : grande roue, tentes
  if (village) {
    const vy = village.y, wh = new THREE.Group(), R = Math.min(11, village.r * 0.42); wh.position.set(village.x, vy + R + 2.5, village.z);
    const steel = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, metalness: 0.5 });
    for (const zz of [-0.9, 0.9]) { const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.18, 6, 40), steel); t.position.z = zz; wh.add(t); }
    const cabs = [];
    for (let a = 0; a < 10; a++) { const an = a / 10 * Math.PI * 2, sp = new THREE.Mesh(new THREE.BoxGeometry(R * 2, 0.1, 0.1), steel); sp.rotation.z = an; if (a < 5) wh.add(sp);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.5), new THREE.MeshStandardMaterial({ color: [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0x9b59b6][a % 5], roughness: 0.5 })); cab.position.set(Math.cos(an) * R, Math.sin(an) * R - 0.9, 0); cab.castShadow = true; wh.add(cab); cabs.push(cab); }
    group.add(wh); anim.push((dt) => { wh.rotation.z += dt * 0.22; for (const c of cabs) c.rotation.z = -wh.rotation.z; });
    for (const zz of [-1.4, 1.4]) for (const xx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, R + 3.5, 0.4), steel); leg.position.set(village.x + xx * R * 0.3, vy + (R + 2.5) / 2, village.z + zz); leg.rotation.z = -xx * 0.28; leg.castShadow = true; group.add(leg); }
    const tentCols = [0xe74c3c, 0x3498db, 0xf1c40f, 0xffffff, 0x2ecc71, 0xff8a3d];
    for (let t = 0; t < 7; t++) { const an = t / 7 * Math.PI * 2 + 0.4, rr = village.r * 0.72, x = village.x + Math.cos(an) * rr, z = village.z + Math.sin(an) * rr; const c = C(tentCols[t % 6]);
      gb.box(x, vy + 0.9, z, 4, 1.8, 4, white, an); const cone = new THREE.Mesh(new THREE.ConeGeometry(3.3, 2.4, 4), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })); cone.position.set(x, vy + 3.0, z); cone.rotation.y = an + Math.PI / 4; cone.castShadow = true; group.add(cone); }
  }

  // --- végétation, rochers, immeubles
  const blocked = (x, z, mm) => {
    if (Math.abs(x) > DW - 3 || Math.abs(z) > DH - 3) return true;
    const q = tr.nearest(x, z); if (q.m < mm || q.bridgeDist < 13) return true;
    if (lake && Math.hypot(x - lake.x, z - lake.z) < lake.r * 0.95) return true;
    for (const p of pads) if (Math.hypot(x - p.x, z - p.z) < p.r * 0.95) return true;
    for (const q of rects) if (x > q.x0 - 3 && x < q.x1 + 3 && z > q.z0 - 3 && z < q.z1 + 3) return true;
    if (Math.hypot(x - 150, z - 68) < 16) return true;
    return false;
  };
  const builds = [];
  if (th.buildings) {
    const winTex = canvasTex(64, 64, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { x.fillStyle = '#2b3b4d'; x.fillRect(c * 16 + 3, r * 16 + 4, 10, 9); } }, [1, 1]);
    const emTex = canvasTex(64, 64, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if ((r * 7 + c * 5) % 3) { x.fillStyle = '#fff'; x.fillRect(c * 16 + 3, r * 16 + 4, 10, 9); } }, [1, 1]);
    const geos = [], pal = [0xe8dccb, 0xd9c4a8, 0xcfd6dc, 0xe6b89c, 0xf0e6d6, 0xb9c7cf];
    for (let a = 0; a < 1500 && builds.length < 75; a++) {
      const x = (rnd() * 2 - 1) * DW, z = (rnd() * 2 - 1) * DH, sx = 9 + rnd() * 9, sz = 9 + rnd() * 9; if (blocked(x, z, 13) || builds.some(b => Math.hypot(b.x - x, b.z - z) < 17)) continue;
      const hh = 7 + Math.pow(rnd(), 2) * 30, y0 = heightAt(x, z) - 1, g = new THREE.BoxGeometry(sx, hh, sz); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(sx / 5), uv.getY(i) * Math.round(hh / 4));
      g.translate(x, y0 + hh / 2, z); const c = C(pal[(rnd() * 6) | 0]), ca = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); geos.push(g); builds.push({ x, z });
    }
    if (geos.length) { var winMat = new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: emTex, emissive: 0xffd9a0, emissiveIntensity: 0, vertexColors: true, roughness: 0.7 }); const m = new THREE.Mesh(mergeGeometries(geos), winMat); m.castShadow = m.receiveShadow = true; group.add(m); }
  }
  { const types = th.trees, tw = types.reduce((a, t) => a + t.w, 0), lists = types.map(() => []), trunks = [];
    const target = Math.round(1500 * th.density);
    for (let a = 0, placed = 0; a < target * 6 && placed < target; a++) {
      const x = (rnd() * 2 - 1) * DW, z = (rnd() * 2 - 1) * DH; if (fbm(x * 0.03, z * 0.03, seed + 21) < 0.42 && rnd() > 0.22) continue;
      if (blocked(x, z, 2.5) || builds.some(b => Math.hypot(b.x - x, b.z - z) < 11)) continue;
      const y = heightAt(x, z); if (lake && y < waterY + 0.3 && Math.hypot(x - lake.x, z - lake.z) < lake.r * 1.35) continue;
      let r = rnd() * tw, ti = 0; while (r > types[ti].w) { r -= types[ti].w; ti++; }
      const sc = 5 + rnd() * 5; lists[ti].push({ x, y: y - 0.2, z, sc, rot: rnd() * 6.28, col: types[ti].c[(rnd() * types[ti].c.length) | 0] }); if (types[ti].g !== 'cactus') trunks.push({ x, y: y - 0.2, z, sc, g: types[ti].g }); placed++;
    }
    const lump = (g, amp, f) => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amp * (Math.sin(x * f + y * f * 1.7) * Math.cos(z * f * 1.3 + y * f) + (hash2(x * 31, z * 17 + y * 13, 5) - 0.5) * 0.8); p.setXYZ(i, x * k, y, z * k); } g.computeVertexNormals(); return g; };
    const fol = {
      cone: () => mergeGeometries([lump(new THREE.ConeGeometry(.44, .66, 14, 3).translate(0, .52, 0), 0.16, 14), lump(new THREE.ConeGeometry(.35, .56, 14, 3).translate(0, .85, 0), 0.16, 17), lump(new THREE.ConeGeometry(.22, .46, 12, 2).translate(0, 1.14, 0), 0.14, 21)]),
      ball: () => mergeGeometries([lump(new THREE.IcosahedronGeometry(.38, 3).scale(1, .85, 1).translate(0, .72, 0), 0.16, 9), lump(new THREE.IcosahedronGeometry(.27, 2).translate(.2, .95, .1), 0.15, 12), lump(new THREE.IcosahedronGeometry(.25, 2).translate(-.2, .58, -.15), 0.15, 13), lump(new THREE.IcosahedronGeometry(.22, 2).translate(.05, .62, .24), 0.15, 15)]),
      palm: () => mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.ConeGeometry(.12, .7, 4).rotateZ(1.9).translate(.3, 0, 0).rotateY(i * 1.256).translate(0, 1.0, 0))),
      cactus: () => mergeGeometries([new THREE.CylinderGeometry(.09, .1, .8, 8).translate(0, .4, 0), new THREE.CylinderGeometry(.06, .06, .3, 6).translate(.2, .55, 0), new THREE.CylinderGeometry(.06, .06, .16, 6).rotateZ(1.57).translate(.12, .42, 0), new THREE.CylinderGeometry(.06, .06, .24, 6).translate(-.19, .44, 0), new THREE.CylinderGeometry(.06, .06, .14, 6).rotateZ(1.57).translate(-.12, .34, 0)]),
    };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), cc = new THREE.Color();
    types.forEach((t, ti) => {
      const L = lists[ti]; if (!L.length) return; const soft = t.g === 'cone' || t.g === 'ball', im = new THREE.InstancedMesh(fol[t.g](), soft ? detail(new THREE.MeshStandardMaterial({ roughness: 0.92 }), grassTex(), { scale: 2.6, amt: 0.9, bump: 0.02, local: true, far: 0.3 }) : new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), L.length);
      L.forEach((o, i) => { Q.setFromAxisAngle(up, o.rot); M.compose(V.set(o.x, o.y, o.z), Q, S.set(o.sc, o.sc * (0.85 + (i % 7) * 0.05), o.sc)); im.setMatrixAt(i, M); cc.set(o.col).multiplyScalar(0.85 + (i % 5) * 0.06); im.setColorAt(i, cc); });
      im.castShadow = true; im.receiveShadow = true; group.add(im);
    });
    if (trunks.length) { const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.05, .07, 1, 6).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), trunks.length);
      trunks.forEach((o, i) => { Q.identity(); M.compose(V.set(o.x, o.y, o.z), Q, S.set(o.sc, o.sc * (o.g === 'palm' ? 1.0 : o.g === 'ball' ? 0.55 : 0.4), o.sc)); im.setMatrixAt(i, M); }); im.castShadow = true; group.add(im); }
    // rochers
    const rocks = []; for (let a = 0; a < 500 && rocks.length < 90; a++) { const x = (rnd() * 2 - 1) * DW, z = (rnd() * 2 - 1) * DH; if (!blocked(x, z, 4)) rocks.push({ x, z }); }
    const rim = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: th.rock, roughness: 1, flatShading: true }), rocks.length);
    rocks.forEach((o, i) => { Q.setFromAxisAngle(up, rnd() * 6); const s = 0.6 + rnd() * rnd() * 3.2; M.compose(V.set(o.x, heightAt(o.x, o.z) + s * 0.2, o.z), Q, S.set(s, s * 0.7, s * 1.2)); rim.setMatrixAt(i, M); }); rim.castShadow = rim.receiveShadow = true; group.add(rim);
  }

  // --- détails : parking, écran géant, garages, muret, repères, véhicules de service, oiseaux, public au bord
  gg.box(10, -0.1, 156.5, 252, 0.1, 17.5, C(0x5b5e62));
  { const tn = (g, v) => { const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(v); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }, wl = (x, z) => tn(new THREE.CylinderGeometry(.36, .36, .26, 12).rotateX(Math.PI / 2).translate(x, .36, z), 0.05);
    const geo = mergeGeometries([tn(new THREE.BoxGeometry(4.2, .62, 1.8).translate(0, .66, 0), 1), tn(new THREE.BoxGeometry(3.9, .16, 1.7).translate(0, .3, 0), 0.08), tn(new THREE.BoxGeometry(2.3, .46, 1.62).translate(-.2, 1.2, 0), 0.07), tn(new THREE.BoxGeometry(2.1, .08, 1.56).translate(-.2, 1.46, 0), 1), tn(new THREE.BoxGeometry(.5, .5, 1.5).translate(.95, 1.16, 0).rotateZ(0), 1).translate(0, -0.42, 0),
      tn(new THREE.BoxGeometry(.06, .14, 1.5).translate(2.1, .78, 0), 3), tn(new THREE.BoxGeometry(.06, .12, 1.5).translate(-2.1, .8, 0), 0.5), wl(1.35, .82), wl(1.35, -.82), wl(-1.35, .82), wl(-1.35, -.82)]), spots = [];
    for (const z of [151.5, 156.5, 161.5]) for (let x = -112; x < 132; x += 2.6) if (rnd() < 0.7) spots.push([x, z]);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4, vertexColors: true }), spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), cc = new THREE.Color(), pc = [0xf2f2f2, 0x1b1b1f, 0x8a8f96, 0xb3261e, 0x1e4fa3, 0xd9d9d9, 0x2e7d32, 0xf2c84b, 0x3b3f46];
    spots.forEach((p, i) => { p[2] = Math.PI / 2 + (rnd() < 0.5 ? Math.PI : 0) + (rnd() - .5) * 0.08; Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[2]); M.compose(new THREE.Vector3(p[0], 0, p[1]), Q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, cc.set(pc[(rnd() * pc.length) | 0])); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im); P.park = { im, spots }; }
  // snacks : kiosques avec auvent rayé, enseigne, mange-debout
  const snacks = []; { const names = [['SNACK', '#c0392b'], ['FRITES', '#e0a020'], ['GLACES', '#2b8fc0'], ['CAFÉ', '#6b4226'], ['BURGERS', '#2e8b57']];
    names.forEach(([nm, colr], k) => { const x = -86 + k * 45, z = 146.3, cc = C(colr), wh = C(0xf4f1ea);
      gb.box(x, 1.25, z, 5.2, 2.5, 2.3, wh); gb.box(x, 0.55, z - 1.2, 5.2, 1.1, 0.25, cc); gb.box(x, 2.62, z, 5.5, 0.16, 2.6, C(0x2a2d33));
      for (let q = 0; q < 8; q++) gb.box(x - 2.45 + q * 0.7, 2.35, z - 1.75, 0.7, 0.07, 1.3, q % 2 ? wh : cc);
      gb.box(x, 1.55, z - 1.13, 4.2, 0.9, 0.06, C(0x15171c));
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.0), new THREE.MeshBasicMaterial({ map: canvasTex(256, 56, (c2, w, h) => { c2.fillStyle = colr; c2.fillRect(0, 0, w, h); c2.fillStyle = '#fff'; c2.font = 'italic 900 40px Arial'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(nm, w / 2, h / 2 + 3); }) })); sg.rotation.y = Math.PI; sg.position.set(x, 3.25, z - 1.2); group.add(sg); gb.box(x, 3.25, z - 1.12, 4.8, 1.15, 0.1, C(0x2a2d33));
      for (const ox of [-4.2, 4.2]) { gb.box(x + ox, 0.55, z - 0.6, 0.12, 1.1, 0.12, C(0x8a8f96)); gb.box(x + ox, 1.12, z - 0.6, 0.9, 0.06, 0.9, wh); gb.box(x + ox, 1.9, z - 0.6, 0.06, 1.6, 0.06, C(0x8a8f96)); gb.box(x + ox, 2.7, z - 0.6, 2.0, 0.08, 2.0, k % 2 ? cc : wh); }
      snacks.push({ x, z: z - 2.0 }); }); }
  const scrC = document.createElement('canvas'); scrC.width = 512; scrC.height = 256; const scrTex = new THREE.CanvasTexture(scrC); scrTex.colorSpace = THREE.SRGBColorSpace;
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshBasicMaterial({ map: scrTex })); m.position.set(150, 12.5, 68.5); group.add(m);
    gb.box(150, 12.5, 67.9, 27.4, 14.4, 0.9, C(0x15171c)); gb.box(140, 3, 67.9, .8, 6, .8, C(0x2a2d33)); gb.box(160, 3, 67.9, .8, 6, .8, C(0x2a2d33)); }
  for (let b = 0; b < 20; b++) { const e = entries[b * 2]; if (!e) continue; const x0 = gx0 + b * PIT.boxStep, dk = C(0x18181b);
    gb.box(x0 + 1.0, .7, 75.5, .85, 1.4, .85, dk); gb.box(x0 + 2.0, .45, 75.5, .85, .9, .85, dk); gb.box(x0 + PIT.boxStep - 1.3, .55, 75.5, 1.5, 1.1, .7, C(e.c1)); lg.box(x0 + PIT.boxStep / 2, 3.0, 74.95, 1.8, 1.0, .1, C(0x9fd0ff));
    if (b % 2 === 0) { const x = x0 + PIT.boxStep / 2; gb.box(x, 2.7, 95.4, 3.4, .15, 1.7, C(e.c1)); gb.box(x - 1.5, 1.35, 95.4, .12, 2.7, .12, poleC); gb.box(x + 1.5, 1.35, 95.4, .12, 2.7, .12, poleC); gb.box(x, .95, 95.9, 3, .5, .5, white); lg.box(x, 1.5, 95.95, 2.4, .5, .08, C(0x9fd0ff)); } }
  for (let i = 1; i < n; i++) if (tr.curb[i] && !tr.curb[i - 1] && Math.abs(tr.k1[(i + 8) % n]) > 0.012) for (const [dist, nb] of [[50, 1], [100, 2]]) {
    const j = (i - Math.round(dist / tr.ds) + n) % n, r = tr.rel(j); if (tr.bridge[j] || (r > -270 && r < 75)) continue;
    const side = tr.kw[(i + 8) % n] > 0 ? -1 : 1, ext = side > 0 ? tr.wallL[j] : tr.wallR[j]; if (!(ext > 9)) continue; const p = pt(j, side * (ext - 0.9), 0), ya = Math.atan2(-tr.tz[j], tr.tx[j]);
    gb.box(p[0], p[1] + 0.9, p[2], .14, 1.0, 1.5, white, ya); for (let q = 0; q < nb; q++) gb.box(p[0], p[1] + 0.9, p[2], .16, 1.0, .22, red, ya + 0.0001 + q * 0); gb.box(p[0], p[1] + 0.25, p[2], .1, .5, .1, poleC, ya); }
  { const sv = C(0xc9ced3), dk = C(0x15171c);
    gb.box(100, .55, 80, 4.4, .7, 1.9, sv); gb.box(99.8, 1.15, 80, 2.2, .55, 1.7, dk); lg.box(99.8, 1.5, 80, .3, .16, 1.2, C(0xffa020));
    gb.box(108.5, 1.25, 80, 5.2, 2.1, 2.1, white); gb.box(108.5, 1.0, 80, 5.25, .35, 2.15, red); gb.box(111.6, .9, 80, 1.2, 1.4, 2.0, white); lg.box(108.5, 2.4, 80, .5, .2, 1.4, C(0x4aa0ff));
    gb.box(117.5, .7, 80, 5.6, .8, 2.1, C(0xf2c84b)); gb.box(119.3, 1.5, 80, 1.8, 1.0, 2.0, C(0xf2c84b)); gb.box(116, 1.8, 80, .2, 1.6, .2, dk); lg.box(119.3, 2.1, 80, .3, .16, 1.2, C(0xffa020)); }
  { const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -.5, 0, .9, .25, 0, .1, 0, 0, 0, -.5, 0, -.9, .25, 0, -.1], 3)); const bm = new THREE.MeshBasicMaterial({ color: 0x22252b, side: THREE.DoubleSide });
    for (let b = 0; b < 12; b++) { const m = new THREE.Mesh(bg, bm), cx = (rnd() * 2 - 1) * 120, cz = (rnd() * 2 - 1) * 60, rr = 30 + rnd() * 60, hh = 30 + rnd() * 16, sp = (0.12 + rnd() * 0.1) * (b % 2 ? 1 : -1), ph = rnd() * 6; group.add(m);
      anim.push((dt, t) => { const a = t * sp + ph; m.position.set(cx + Math.cos(a) * rr, hh + Math.sin(t * 0.7 + ph) * 2, cz + Math.sin(a) * rr); m.rotation.y = -a + (sp > 0 ? -Math.PI / 2 : Math.PI / 2); m.scale.y = 1; m.scale.z = 0.55 + Math.abs(Math.sin(t * 9 + ph)) * 0.6; }); } }
  for (let i = 0; i < n; i += 2) { const r = tr.rel(i); if (tr.bridge[i] || (r > -300 && r < 110)) continue;
    for (const side of [1, -1]) { if (rnd() > 0.2) continue; const ext = side > 0 ? tr.wallL[i] : tr.wallR[i]; if (!(ext > 12)) continue; const p = pt(i, side * (ext + 1.6 + rnd() * 4.5), 0), q = tr.nearest(p[0], p[2]);
      if (q.dist < ext + 1.2 || q.bridgeDist < 13 || Math.abs(p[0]) > DW - 4 || Math.abs(p[2]) > DH - 4 || (lake && Math.hypot(p[0] - lake.x, p[2] - lake.z) < lake.r)) continue;
      seats.push({ x: p[0], y: heightAt(p[0], p[2]) + 0.3, z: p[2], rot: Math.atan2(-side * tr.tx[i], -side * tr.tz[i]) + Math.PI / 2, stand: true }); } }
  { const pos = [], idx = []; let v = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (!tr.curb[i] || !tr.curb[j]) continue; const a = tr.line[i], b = tr.line[j];
      pos.push(...pt(i, a + .9, .042), ...pt(i, a - .9, .042), ...pt(j, b + .9, .042), ...pt(j, b - .9, .042)); idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); v += 4; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); group.add(m); }

  // --- chemins piétons le long de la piste
  const paths = [];
  for (const side of [1, -1]) { let cur = [];
    const close = () => { if (cur.length >= 9) { let len = 0; for (let q = 1; q < cur.length; q++) len += Math.hypot(cur[q][0] - cur[q - 1][0], cur[q][1] - cur[q - 1][1]); paths.push({ pts: cur, count: Math.max(3, Math.round(len / 7)), w: 1.3 }); } cur = []; };
    for (let i = 0; i < n; i += 3) { const r = tr.rel(i), ext = side > 0 ? tr.wallL[i] : tr.wallR[i]; let ok = !tr.bridge[i] && !(r > -290 && r < 100) && ext > 9;
      if (ok) { const p = pt(i, side * (ext + 4.2), 0), q = tr.nearest(p[0], p[2]); ok = q.dist >= ext + 3.4 && q.bridgeDist > 14 && Math.abs(p[0]) < DW - 5 && Math.abs(p[2]) < DH - 5 && !(lake && Math.hypot(p[0] - lake.x, p[2] - lake.z) < lake.r * 0.95); if (ok) cur.push([p[0], p[2]]); }
      if (!ok) close(); }
    close(); }

  // --- drapeaux
  const flagCols = [0xd0281e, 0xffffff, 0x1565c0, 0xf2c84b];
  let fi = 0; for (const s of stands) for (const p of s.poles) {
    gb.box(p[0], p[1] + 2, p[2], .12, 4, .12, poleC);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4, 6, 1), new THREE.MeshStandardMaterial({ color: flagCols[fi % 4], side: THREE.DoubleSide, roughness: 0.8 })); f.geometry.translate(1.2, 0, 0); f.position.set(p[0], p[1] + 3.2, p[2]); group.add(f);
    const ph = fi++ * 1.3, pa = f.geometry.attributes.position, bx = Float32Array.from(pa.array);
    anim.push((dt, t) => { for (let i = 0; i < pa.count; i++) { const x = bx[i * 3]; pa.array[i * 3 + 2] = Math.sin(x * 2.4 - t * 6 + ph) * 0.18 * x; } pa.needsUpdate = true; f.rotation.y = 0.3 + Math.sin(t * 0.3 + ph) * 0.25; });
  }
  // plaque
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(150, 17), new THREE.MeshStandardMaterial({ map: canvasTex(1024, 116, (x, w, h) => { x.fillStyle = '#0d0f14'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a54a'; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16); x.fillStyle = '#e2c064'; x.font = 'italic 900 54px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MICRO GP  ·  ' + def.name.toUpperCase(), w / 2, h / 2 + 3); }), roughness: 0.35, metalness: 0.6 }));
  plaque.rotation.x = -Math.PI / 2; plaque.position.set(0, TABLE_Y + 0.15, DH + 22); group.add(plaque);

  const structMat = detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), rockTex(), { scale: 0.45, amt: 0.16, far: 0.21 });
  const sm = new THREE.Mesh(gb.build(), structMat); sm.castShadow = sm.receiveShadow = true; group.add(sm);
  const gm = new THREE.Mesh(gg.build(), detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), grainTex(), { scale: 0.5, amt: 0.5, bump: 0.12, far: 0.1 })); gm.receiveShadow = true; group.add(gm);
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x555555 });
  group.add(new THREE.Mesh(lg.build(), lampMat));

  // boucles de marche
  const loops = [
    { pts: [[-114, 123], [134, 123], [134, 144], [-114, 144]], y: 0, count: 150, w: 1.6, main: true },
    { pts: [[gx0, 72], [gx1 + 26, 72], [gx1 + 26, 70.4], [gx0, 70.4]], y: 0.06, count: 55, w: 1.0 },
  ];
  loops[1].count = 75; loops.push({ pts: [[-112, 154], [130, 154], [130, 159], [-112, 159]], y: 0.02, count: 40, w: 0.7, park: true });
  if (village) { const pp = []; for (let a = 0; a < 12; a++) pp.push([village.x + Math.cos(a / 12 * 6.283) * village.r * 0.45, village.z + Math.sin(a / 12 * 6.283) * village.r * 0.45]); loops.push({ pts: pp, y: village.y - 0.2, count: 60, w: 2.5 }); }

  if (bann.pos.length) { const sp = [['VELOCE', '#c0392b', '#fff'], ['NOVA', '#11151c', '#ffd166'], ['KRONOS', '#f4f1ea', '#11151c'], ['ZEPHYR', '#1e6fb8', '#fff'], ['ORBITAL', '#e0a020', '#11151c'], ['PULSAR', '#2e8b57', '#fff'], ['MICRO GP', '#e63946', '#fff'], ['ALTAIR', '#5b2a86', '#fff']];
    const bt = canvasTex(1024, 512, (x, w, h) => { sp.forEach(([t, bg, fg], r) => { x.fillStyle = bg; x.fillRect(0, r * 64, w, 64); x.fillStyle = fg; x.font = 'italic 900 46px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let q = 0; q < 2; q++) x.fillText(t, w * (0.25 + q * 0.5), r * 64 + 35); }); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bann.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(bann.uv, 2)); g.computeVertexNormals();
    const bm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bt, roughness: 0.6, side: THREE.DoubleSide })); bm.receiveShadow = true; group.add(bm); }
  // --- au-delà de la maquette : campagne jusqu'à l'horizon (décor « ciel réel »)
  const outer = new THREE.Group(); outer.visible = false; group.add(outer);
  { const oh = (x, z) => { const bx = clamp(x, -DW, DW), bz = clamp(z, -DH, DH), d = Math.hypot(x - bx, z - bz);
      const far = -1 + (fbm(x * 0.0035, z * 0.0035, seed + 3) - 0.38) * (60 + th.hill * 9) * sst(140, 1300, d) + (fbm(x * 0.02, z * 0.02, seed + 4) - 0.4) * 7 * sst(0, 90, d);
      return lerp(heightAt(bx, bz), far, sst(0, 110, d)); };
    const bp = []; for (let x = -DW; x < DW - 1; x += 3) bp.push([x, -DH]); for (let z = -DH; z < DH - 1; z += 3) bp.push([DW, z]); for (let x = DW; x > -DW + 1; x -= 3) bp.push([x, DH]); for (let z = DH; z > -DH + 1; z -= 3) bp.push([-DW, z]);
    const F = [1, 1.02, 1.06, 1.13, 1.26, 1.5, 1.9, 2.6, 3.8, 6, 10], N = bp.length, pos = [], col = [], idx = [], cc = new THREE.Color(), flat = def.theme === 'desert' || th.snow;
    for (let k = 0; k < F.length; k++) for (let i = 0; i < N; i++) {
      const x = bp[i][0] * F[k], z = bp[i][1] * F[k]; pos.push(x, k ? oh(x, z) : heightAt(x, z), z);
      cc.copy(grassA).lerp(grassB, sst(0.3, 0.7, fbm(x * 0.03, z * 0.03, seed + 5)));
      if (k > 1 && !flat) cc.multiplyScalar(0.8 + 0.4 * hash2(Math.floor(x / 110), Math.floor(z / 80), seed)); else cc.multiplyScalar(0.94 + hash2(i, k, seed) * 0.12);
      col.push(cc.r, cc.g, cc.b);
      if (k < F.length - 1) { const a = k * N + i, b = k * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const om = new THREE.Mesh(g, detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide }), flat ? rockTex() : grassTex(), { scale: flat ? 0.12 : 0.2, amt: 0.5, far: 0.11 })); om.receiveShadow = true; outer.add(om);
    if (def.theme !== 'desert') { const TN = 900, im = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 2.8, 6).translate(0, 1.6, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), TN), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), tc = new THREE.Color(), dark = grassB.clone().multiplyScalar(th.snow ? 0.35 : 0.55); let c = 0;
      for (let a = 0; a < 9000 && c < TN; a++) { const x = (rnd() * 2 - 1) * 1500, z = (rnd() * 2 - 1) * 1100, d = Math.max(Math.abs(x) - DW, Math.abs(z) - DH); if (d < 5 || rnd() > Math.exp(-d / 420) || fbm(x * 0.012, z * 0.012, seed + 8) < 0.42) continue;
        const sc = 2.4 + rnd() * 2.4; M.compose(new THREE.Vector3(x, oh(x, z) - 0.4, z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(sc, sc * (0.9 + rnd() * 0.5), sc)); im.setMatrixAt(c, M); im.setColorAt(c, tc.copy(dark).multiplyScalar(0.75 + rnd() * 0.5)); c++; }
      im.count = c; im.castShadow = false; outer.add(im); }
  }
  return { paths, screen: { c: scrC, tex: scrTex }, group, outer, park: P.park, snacks, tr, anim, asphaltMat, lampMat, winMat: typeof winMat !== 'undefined' ? winMat : null, water, heightAt, stands, seats, freeSeats, loops, marshals, camSpots, village, pods, gx0,
    update(dt, t) { for (const f of anim) f(dt, t); },
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { for (const k of ['map', 'emissiveMap']) if (m[k]) m[k].dispose(); m.dispose(); } } }); } };
}
