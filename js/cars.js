// Modèles de voitures procéduraux (7 carrosseries, livrées personnalisables)
import * as THREE from 'three';
import { carbonTex, grainTex, detail } from './tex.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CAR_TYPES = [
  { id: 'f1', name: 'Monoplace' }, { id: 'gt', name: 'GT' }, { id: 'proto', name: 'Prototype' }, { id: 'stock', name: 'Stock-car' },
  { id: 'rally', name: 'Rallye' }, { id: 'retro', name: 'Rétro' }, { id: 'pickup', name: 'Pick-up' },
];
export const LIVERIES = ['Uni', 'Bande centrale', 'Bicolore', 'Nez & queue'];

const SPEC = {
  f1: { n: 2.6, body: [[-2.35, .16, .3, .5], [-1.9, .3, .2, .62], [-1.3, .36, .16, .96], [-0.7, .38, .14, .92], [-0.2, .36, .14, .72], [0.5, .33, .16, .6], [1.2, .24, .2, .5], [2.0, .15, .26, .42], [2.78, .09, .24, .34]],
    wheels: { r: .36, w: .34, rw: .44, fx: 1.75, rx: -1.65, z: .8 }, num: [1.42, .49, .3], open: [-0.05, .8] },
  gt: { n: 4, body: [[-2.25, .78, .36, .84], [-2.0, .92, .26, .96], [-1.1, .96, .2, 1.0], [0, .96, .2, .93], [1.0, .95, .2, .84], [1.8, .9, .22, .7], [2.2, .76, .3, .56]],
    cabin: [[-1.55, .55, .9, .98], [-1.0, .74, .9, 1.27], [-0.15, .76, .88, 1.3], [0.65, .68, .84, .98]], ct: .3, cn: 3.5,
    wheels: { r: .36, w: .3, fx: 1.38, rx: -1.36, z: .84 }, num: [-0.55, 1.305, .7] },
  proto: { n: 5, body: [[-2.45, .9, .3, .75], [-2.0, .98, .2, .82], [-1.0, .98, .18, .8], [0.2, .98, .18, .74], [1.3, .97, .18, .66], [2.1, .92, .2, .52], [2.45, .8, .26, .42]],
    cabin: [[-1.4, .4, .74, .8], [-0.8, .52, .72, 1.08], [0, .54, .7, 1.1], [0.8, .46, .66, .74]], ct: .45, cn: 2.5,
    wheels: { r: .38, w: .36, fx: 1.5, rx: -1.5, z: .86 }, num: [1.5, .665, .7] },
  stock: { n: 6, body: [[-2.5, .88, .4, .95], [-2.2, .95, .3, 1.02], [-1, .97, .26, 1.05], [0.2, .97, .26, 1.04], [1.4, .96, .26, .98], [2.2, .93, .28, .9], [2.5, .86, .36, .78]],
    cabin: [[-1.7, .66, 1.0, 1.06], [-1.1, .8, 1.0, 1.42], [0.1, .8, 1.0, 1.44], [0.9, .72, .98, 1.04]], ct: .22, cn: 5,
    wheels: { r: .38, w: .34, fx: 1.5, rx: -1.5, z: .86 }, num: [-0.5, 1.445, .95] },
  rally: { n: 5, body: [[-2.0, .84, .42, 1.0], [-1.8, .9, .34, 1.08], [-0.8, .92, .3, 1.08], [0.3, .92, .3, 1.0], [1.2, .9, .3, .9], [1.75, .86, .32, .8], [2.0, .76, .4, .66]],
    cabin: [[-1.85, .7, 1.04, 1.3], [-1.5, .78, 1.04, 1.5], [-0.3, .78, 1.02, 1.52], [0.5, .7, 1.0, 1.06]], ct: .2, cn: 4.5,
    wheels: { r: .37, w: .3, fx: 1.25, rx: -1.25, z: .84 }, num: [-1.0, 1.525, .8] },
  retro: { n: 2, body: [[-2.15, .2, .5, .75], [-1.6, .5, .34, .95], [-0.6, .62, .3, 1.0], [0.4, .6, .3, .92], [1.3, .48, .34, .82], [1.9, .34, .4, .74], [2.15, .22, .46, .68]],
    wheels: { r: .44, w: .22, fx: 1.45, rx: -1.4, z: .84 }, num: [1.1, .86, .55], open: [-0.55, 1.1] },
  pickup: { n: 7, body: [[-2.5, .9, .45, 1.0], [-2.3, .95, .36, 1.05], [-1, .96, .32, 1.05], [0.3, .96, .32, 1.08], [1.4, .96, .32, 1.08], [2.2, .94, .34, 1.02], [2.5, .88, .42, .9]],
    cabin: [[-0.5, .74, 1.04, 1.1], [-0.3, .82, 1.04, 1.62], [0.7, .82, 1.04, 1.62], [1.3, .74, 1.02, 1.1]], ct: .15, cn: 6,
    wheels: { r: .46, w: .36, fx: 1.5, rx: -1.5, z: .88 }, num: [0.2, 1.625, .9] },
};

const paintMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.04, roughness: 0.34, metalness: 0.4, side: THREE.DoubleSide });
const darkMat = detail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.15, side: THREE.DoubleSide }), carbonTex(), { scale: 7, amt: 0.9, local: true, far: 1 });
const wheelMat = detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }), grainTex(), { scale: 2.2, amt: 0.35, local: true, far: 0.3 });
const decalMats = {};
const SPONSORS = ['VELOCE', 'NOVA', 'KRONOS', 'ZEPHYR', 'ORBITAL', 'PULSAR', 'ALTAIR', 'TURBINA', 'MISTRAL', 'VORTEX', 'HELIOS', 'BOREAL'];
function decalMat(text, col) {
  const key = text + col; if (decalMats[key]) return decalMats[key];
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = col; g.font = 'italic 900 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 34, 244);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (decalMats[key] = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
}
export const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6dd });
export const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1cc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
let beamTex = null;
function getBeamTex() {
  if (beamTex) return beamTex; const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(8, 32, 2, 8, 32, 56); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  beamTex = new THREE.CanvasTexture(c); beamMat.map = beamTex; return beamTex;
}

function tint(geo, col) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo;
}
const box = (sx, sy, sz, x, y, z, col) => tint(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), col);

function loft(st, n, taper, colFn) {
  const seg = 18, pos = [], col = [], idx = [], N = st.length, x0 = st[0][0], x1 = st[N - 1][0];
  for (let i = 0; i < N; i++) {
    const [x, w, y0, y1] = st[i], cy = (y0 + y1) / 2, hh = (y1 - y0) / 2;
    for (let a = 0; a < seg; a++) {
      const ang = (a / seg) * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
      const px = Math.sign(cs) * Math.pow(Math.abs(cs), 2 / n), py = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      const zz = w * px * (py > 0 ? 1 - taper * py : 1);
      pos.push(x, cy + hh * py, zz);
      const c = colFn((x - x0) / (x1 - x0), py, zz / Math.max(w, 0.01)); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < N - 1; i++) for (let a = 0; a < seg; a++) {
    const b = (a + 1) % seg, p = i * seg, q = (i + 1) * seg; idx.push(p + a, q + a, q + b, p + a, q + b, p + b);
  }
  for (const [i, flip] of [[0, false], [N - 1, true]]) {
    const [x, , y0, y1] = st[i], c = colFn(i ? 1 : 0, 0, 0), ci = pos.length / 3; pos.push(x, (y0 + y1) / 2, 0); col.push(c.r, c.g, c.b);
    for (let a = 0; a < seg; a++) { const b = (a + 1) % seg; if (flip) idx.push(ci, i * seg + a, i * seg + b); else idx.push(ci, i * seg + b, i * seg + a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const wheelCache = {}, ringCache = {};
function wheelGeo(r, w) {
  const key = r + '_' + w; if (wheelCache[key]) return wheelCache[key];
  const tyre = tint(new THREE.CylinderGeometry(r, r, w * 0.82, 22).rotateX(Math.PI / 2), new THREE.Color(0x101010));
  const sh1 = tint(new THREE.CylinderGeometry(r * 0.94, r, w * 0.09, 22).rotateX(Math.PI / 2).translate(0, 0, w * 0.455), new THREE.Color(0x0c0c0c)), sh2 = tint(new THREE.CylinderGeometry(r, r * 0.94, w * 0.09, 22).rotateX(Math.PI / 2).translate(0, 0, -w * 0.455), new THREE.Color(0x0c0c0c));
  const rim = tint(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.03, 16).rotateX(Math.PI / 2), new THREE.Color(0x24262b));
  const hub = tint(new THREE.CylinderGeometry(r * 0.16, r * 0.16, w + 0.07, 8).rotateX(Math.PI / 2), new THREE.Color(0xc8ccd4));
  const parts = [tyre, sh1, sh2, rim, hub];
  for (let i = 0; i < 5; i++) parts.push(tint(new THREE.BoxGeometry(r * 1.1, r * 0.1, w + 0.045).rotateZ(i * Math.PI / 5), new THREE.Color(0x9aa0aa)));
  return (wheelCache[key] = mergeGeometries(parts));
}
function ringGeo(r, w) { const key = r + '_' + w; return ringCache[key] || (ringCache[key] = new THREE.CylinderGeometry(r * 0.79, r * 0.79, w + 0.012, 22, 1, true).rotateX(Math.PI / 2)); }
export const TYRE_COL = { S: 0xe10600, M: 0xffd200, H: 0xf2f2f2, P: 0x1e6fff };
export const ringMats = Object.fromEntries(Object.entries(TYRE_COL).map(([k, c]) => [k, new THREE.MeshBasicMaterial({ color: c })]));
const capGeoCache = {};
function capGeo(r, w) { const key = r + '_' + w; return capGeoCache[key] || (capGeoCache[key] = mergeGeometries([new THREE.RingGeometry(r * 0.62, r * 0.8, 22).translate(0, 0, w / 2 + 0.008), new THREE.RingGeometry(r * 0.62, r * 0.8, 22).rotateY(Math.PI).translate(0, 0, -w / 2 - 0.008)])); }

function numberTex(num, c1) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#111'; g.stroke();
  g.fillStyle = '#111'; g.font = '900 ' + (String(num).length > 1 ? 34 : 42) + 'px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 32, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeCar(e) {
  getBeamTex();
  const sp = SPEC[e.type] || SPEC.gt, c1 = new THREE.Color(e.c1), c2 = new THREE.Color(e.c2), c3 = new THREE.Color(e.c3);
  const carbon = new THREE.Color(0x15171a), glass = new THREE.Color(0x070b10), silver = new THREE.Color(0xb0b4bc);
  const lv = e.livery || 0;
  const colFn = (u, py, zn) => {
    if (lv === 1 && py > 0.25 && Math.abs(zn) < 0.3) return c2;
    if (lv === 2 && py < -0.05) return c2;
    if (lv === 3 && (u > 0.72 || u < 0.16)) return c2;
    return c1;
  };
  const paint = [loft(sp.body, sp.n, 0, colFn)], dark = [];
  if (sp.cabin) dark.push(loft(sp.cabin, sp.cn, sp.ct, () => glass));
  const t = e.type;
  let fwG = null, rwG = null;
  if (t === 'f1') {
    const pod = [[-1.75, .2, .14, .42], [-1.1, .3, .12, .58], [-0.3, .33, .12, .62], [0.35, .3, .14, .6], [0.62, .22, .2, .54]];
    paint.push(loft(pod, 3, 0, colFn).translate(0, 0, .56), loft(pod, 3, 0, colFn).translate(0, 0, -.56));
    paint.push(box(.5, .12, .5, -.35, .76, 0, c1));
    for (const sd of [1, -1]) { paint.push(box(.14, .08, .2, .38, .74, sd * .44, c2)); dark.push(box(.03, .03, .16, .38, .7, sd * .36, carbon)); dark.push(box(.06, .22, .32, .66, .37, sd * .56, glass)); }
    dark.push(box(3.5, .04, 1.5, -.25, .1, 0, carbon), box(.55, .2, 1.1, -2.3, .22, 0, carbon), box(.78, .09, .36, .02, .705, 0, carbon), box(.16, .12, .2, -.98, .98, 0, glass), box(.12, .07, .07, -1.25, 1.02, 0, carbon));
    dark.push(tint(new THREE.TorusGeometry(.27, .032, 6, 14, Math.PI).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(.1, .87, 0), carbon), box(.05, .2, .05, .37, .78, 0, carbon));
    for (const [ax, zz] of [[1.75, .5], [-1.65, .52]]) for (const sd of [1, -1]) { dark.push(box(.05, .03, .62, ax + .12, .42, sd * zz, carbon), box(.05, .03, .62, ax - .14, .3, sd * zz, carbon), box(.04, .03, .62, ax, .36, sd * zz, carbon)); }
    const fw = [box(.55, .03, 1.86, 2.62, .14, 0, c2), box(.6, .2, .03, 2.58, .22, .93, c1), box(.6, .2, .03, 2.58, .22, -.93, c1)];
    for (const sd of [1, -1]) fw.push(box(.24, .025, .78, 2.46, .2, sd * .53, c1), box(.2, .025, .74, 2.38, .26, sd * .55, c2));
    const rw = [box(.36, .04, 1.0, -2.3, 1.0, 0, c2), box(.2, .035, 1.0, -2.46, .9, 0, c1), box(.62, .52, .03, -2.32, .8, .5, c1), box(.62, .52, .03, -2.32, .8, -.5, c1), box(.22, .03, .9, -2.3, .5, 0, c2), box(.07, .42, .07, -2.18, .72, 0, carbon)];
    fwG = mergeGeometries(fw); rwG = mergeGeometries(rw);
  } else if (t === 'gt') {
    dark.push(box(.38, .05, 1.7, -2.12, 1.22, 0, carbon), box(.06, .26, .05, -2.05, 1.08, .6, carbon), box(.06, .26, .05, -2.05, 1.08, -.6, carbon), box(.3, .04, 1.8, 2.15, .24, 0, carbon), box(.3, .2, 1.4, -2.2, .34, 0, carbon));
  } else if (t === 'proto') {
    paint.push(box(1.7, .5, .05, -1.45, 1.02, 0, c2), box(.5, .05, 1.92, -2.35, 1.16, 0, c2), box(.6, .5, .05, -2.35, .95, .95, c1), box(.6, .5, .05, -2.35, .95, -.95, c1));
    paint.push(loft([[.9, .2, .5, .7], [1.5, .26, .46, .86], [2.1, .2, .4, .66]].map(s => s), 2, 0, () => c1).translate(0, 0, .72), loft([[.9, .2, .5, .7], [1.5, .26, .46, .86], [2.1, .2, .4, .66]], 2, 0, () => c1).translate(0, 0, -.72));
    dark.push(box(.3, .04, 1.9, 2.4, .22, 0, carbon));
  } else if (t === 'stock') {
    dark.push(box(.1, .3, 1.7, -2.44, 1.1, 0, carbon), box(.12, .22, 1.5, 2.5, .5, 0, carbon), box(.12, .22, 1.5, -2.5, .56, 0, carbon));
  } else if (t === 'rally') {
    paint.push(box(.34, .06, 1.5, -1.95, 1.62, 0, c2), box(.06, .16, .06, -1.9, 1.54, .6, c1), box(.06, .16, .06, -1.9, 1.54, -.6, c1));
    dark.push(box(.4, .1, .36, -.3, 1.57, 0, carbon), box(.04, .3, .32, -1.6, .28, .82, new THREE.Color(0xb01818)), box(.04, .3, .32, -1.6, .28, -.82, new THREE.Color(0xb01818)), box(.14, .2, 1.5, 2.0, .46, 0, carbon));
  } else if (t === 'retro') {
    dark.push(box(.8, .08, .7, -.55, .99, 0, carbon), box(.04, .26, .8, -.02, 1.08, 0, glass), box(.06, .3, .4, 2.17, .57, 0, carbon));
    dark.push(tint(new THREE.CylinderGeometry(.06, .06, 2.2, 8).rotateZ(Math.PI / 2).translate(-.9, .5, .66), silver), tint(new THREE.CylinderGeometry(.06, .06, 2.2, 8).rotateZ(Math.PI / 2).translate(-.9, .5, -.66), silver));
  } else if (t === 'pickup') {
    dark.push(box(1.85, .12, 1.62, -1.5, 1.04, 0, carbon), box(.1, .6, 1.7, -.62, 1.34, 0, carbon), box(.16, .34, 1.8, 2.52, .6, 0, silver), box(.16, .2, 1.8, -2.52, .5, 0, silver));
  }
  if (sp.cabin) { const mx = sp.cabin[2][0] + 0.3, my = sp.cabin[1][2] + 0.12, mw = sp.body[3][1];
    for (const sd of [1, -1]) { paint.push(box(.16, .11, .22, mx, my, sd * (mw + .08), c1)); dark.push(box(.03, .09, .18, mx - .08, my, sd * (mw + .08), glass)); }
    dark.push(tint(new THREE.CylinderGeometry(.012, .012, .5, 4).translate(sp.cabin[1][0] + .2, sp.cabin[1][3] + .2, .2), carbon)); }
  if (sp.open) dark.push(tint(new THREE.SphereGeometry(.2, 12, 10).translate(sp.open[0], sp.open[1], 0), c3));
  else dark.push(tint(new THREE.SphereGeometry(.17, 10, 8).translate(sp.cabin[1][0] + .5, sp.cabin[1][3] - .22, .3), c3));
  const g = new THREE.Group(); g.rotation.order = 'YZX';
  const bodyG = new THREE.Group(); g.add(bodyG);
  const pm = new THREE.Mesh(mergeGeometries(paint), paintMat), dm = new THREE.Mesh(mergeGeometries(dark), darkMat);
  pm.castShadow = dm.castShadow = true; pm.receiveShadow = true; bodyG.add(pm, dm);
  let fwM = null, rwM = null, swM = null;
  if (t === 'f1') { // volant et gants
    const gl = new THREE.Color(e.c3).multiplyScalar(0.8);
    swM = new THREE.Mesh(mergeGeometries([box(.03, .15, .3, 0, 0, 0, carbon), box(.035, .09, .12, .004, 0, 0, glass), box(.04, .13, .05, 0, 0, .15, carbon), box(.04, .13, .05, 0, 0, -.15, carbon),
      tint(new THREE.SphereGeometry(.05, 8, 6).translate(-.01, 0, .15), gl), tint(new THREE.SphereGeometry(.05, 8, 6).translate(-.01, 0, -.15), gl), box(.2, .05, .05, -.1, -.03, .16, c1), box(.2, .05, .05, -.1, -.03, -.16, c1)]), darkMat);
    swM.position.set(.42, .71, 0); bodyG.add(swM); }
  if (fwG) { fwM = new THREE.Mesh(fwG, paintMat); rwM = new THREE.Mesh(rwG, paintMat); fwM.castShadow = rwM.castShadow = true; bodyG.add(fwM, rwM);
    const lum = c => c.r * 0.3 + c.g * 0.6 + c.b * 0.1, ink = c => (lum(c) > 0.35 ? '#111318' : '#ffffff');
    const hsh = (((e.team ?? e.num) + 3) * 2654435761) >>> 0, sA = SPONSORS[hsh % 12], sB = SPONSORS[(hsh >>> 5) % 12];
    for (const sd of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .29), decalMat(sA, ink(c1))); pl.position.set(-.42, .37, sd * .905); if (sd < 0) pl.rotation.y = Math.PI; bodyG.add(pl);
      const ep = new THREE.Mesh(new THREE.PlaneGeometry(.52, .13), decalMat(sB, ink(c1))); ep.position.set(-2.32, .86, sd * .518); if (sd < 0) ep.rotation.y = Math.PI; rwM.add(ep); }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.9, .3).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), decalMat(sB, ink(c2))); top.position.set(-2.3, 1.023, 0); rwM.add(top);
    const nose = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .3).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), decalMat(sA, ink(c2))); nose.position.set(2.62, .157, 0); fwM.add(nose); }
  // feux
  const fx = sp.body[sp.body.length - 1][0], rxx = sp.body[0][0], fw = sp.body[sp.body.length - 2][1] * 0.7, rw = sp.body[1][1] * 0.75;
  const fy = (sp.body[sp.body.length - 1][2] + sp.body[sp.body.length - 1][3]) / 2 + 0.03, ryy = (sp.body[0][2] + sp.body[0][3]) / 2 + 0.05;
  if (t !== 'f1' && t !== 'retro') {
    const hl = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(.08, .1, .3).translate(fx - .12, fy, fw), new THREE.BoxGeometry(.08, .1, .3).translate(fx - .12, fy, -fw)]), headMat); bodyG.add(hl);
  }
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x550000 });
  const tl = t === 'f1' ? new THREE.BoxGeometry(.06, .14, .14).translate(rxx - .02, .42, 0)
    : mergeGeometries([new THREE.BoxGeometry(.06, .09, .34).translate(rxx - .01, ryy, rw * .8), new THREE.BoxGeometry(.06, .09, .34).translate(rxx - .01, ryy, -rw * .8)]);
  bodyG.add(new THREE.Mesh(tl, tailMat));
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 5).rotateX(-Math.PI / 2).translate(fx + 4.3, 0.07, 0), beamMat); beam.renderOrder = 2; g.add(beam);
  // numéro
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(sp.num[2], sp.num[2]).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: numberTex(e.num), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  nm.position.set(sp.num[0], sp.num[1] + 0.012, 0); bodyG.add(nm);
  if (sp.cabin && sp.n >= 4) { const b3 = sp.body[3], sz = Math.min(0.5, (b3[3] - b3[2]) * 0.62), sy = (b3[2] + b3[3]) / 2 + 0.02;
    for (const sd of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), nm.material); pl.position.set(-0.15, sy, sd * (b3[1] + 0.012)); if (sd < 0) pl.rotation.y = Math.PI; bodyG.add(pl); } }
  // roues
  const w = sp.wheels, wheels = [], rings = [];
  for (const [x, z, front] of [[w.fx, w.z, 1], [w.fx, -w.z, 1], [w.rx, w.z, 0], [w.rx, -w.z, 0]]) {
    const ww = front ? w.w : (w.rw || w.w), piv = new THREE.Group(); piv.position.set(x, w.r, z); const m = new THREE.Mesh(wheelGeo(w.r, ww), wheelMat); m.castShadow = true;
    const ring = new THREE.Mesh(capGeo(w.r, ww), ringMats.M); m.add(ring); rings.push(ring); piv.add(m); g.add(piv); wheels.push({ piv, m, front });
  }
  g.userData = { rings, sw: swM, fw: fwM, rw: rwM, tyre: 'M', wheels, body: bodyG, tailMat, r: w.r, beam, numTex: nm.material.map, len: fx - rxx };
  return g;
}

export function disposeCar(g) { g.userData.tailMat.dispose(); g.userData.numTex.dispose(); g.traverse(o => { if (o.geometry && !o.geometry.userData.keep && !Object.values(wheelCache).includes(o.geometry) && !Object.values(capGeoCache).includes(o.geometry)) o.geometry.dispose(); }); }

// Pilote à pied
const suitMatCache = {};
export function makePilot(e) {
  const g = new THREE.Group(), suit = new THREE.MeshStandardMaterial({ color: e.c1, roughness: 0.7 }), helm = new THREE.MeshStandardMaterial({ color: e.c3, roughness: 0.25, metalness: 0.2 }), dk = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.21, .3, 3, 10).scale(.75, 1, 1.05).translate(0, 1.1, 0), suit);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10).translate(0, 1.58, 0), helm), visor = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .28).translate(.16, 1.6, 0), dk);
  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(.095, .6, 3, 8).translate(0, -.39, 0), suit); l.position.set(0, .78, s * .12); legs.push(l);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .46, 3, 8).translate(0, -.3, 0), suit); a.position.set(0, 1.36, s * .31); arms.push(a);
  }
  g.add(torso, head, visor, ...legs, ...arms); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legs, arms }; return g;
}
