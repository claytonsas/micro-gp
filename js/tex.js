// Textures procédurales (grain, herbe, carbone) et détail projeté dans l'espace monde
import * as THREE from 'three';

function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

// bruit de valeur périodique
function pnoise(size, per, seed) {
  const r = rng(seed), L = new Float32Array(per * per), out = new Float32Array(size * size), f = per / size;
  for (let i = 0; i < L.length; i++) L[i] = r();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x * f, fy = y * f, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = L[iy * per + ix], b = L[iy * per + (ix + 1) % per], c = L[((iy + 1) % per) * per + ix], d = L[((iy + 1) % per) * per + (ix + 1) % per];
    out[y * size + x] = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  return out;
}
function finish(c) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t;
}
function fromField(size, fn, after) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = Math.max(0, Math.min(255, fn(i) * 255)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); if (after) after(x, size); return finish(c);
}
const wrapDraw = (size, px, py, fn) => { for (const ox of [0, -size]) for (const oy of [0, -size]) fn(px + ox, py + oy); };

let _grain, _grass, _carbon, _rock;
// granulat fin : bitume, gravier, béton
export function grainTex() {
  if (_grain) return _grain; const S = 512, a = pnoise(S, 256, 1), b = pnoise(S, 64, 2), c = pnoise(S, 16, 3), r = rng(7);
  return (_grain = fromField(S, i => 0.5 + (a[i] - 0.5) * 0.75 + (b[i] - 0.5) * 0.45 + (c[i] - 0.5) * 0.35 + (r() - 0.5) * 0.3, (x, s) => {
    const q = rng(11); for (let k = 0; k < 2600; k++) { const px = q() * s, py = q() * s, rr = 0.6 + q() * 1.5, v = q() < 0.55 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${0.18 + q() * 0.3})`; wrapDraw(s, px, py, (X, Y) => { x.beginPath(); x.arc(X, Y, rr, 0, 7); x.fill(); }); }
  }));
}
// herbe : touffes et brins
export function grassTex() {
  if (_grass) return _grass; const S = 512, a = pnoise(S, 128, 21), b = pnoise(S, 24, 22), c = pnoise(S, 6, 23);
  return (_grass = fromField(S, i => 0.5 + (a[i] - 0.5) * 0.5 + (b[i] - 0.5) * 0.5 + (c[i] - 0.5) * 0.3, (x, s) => {
    const q = rng(31); x.lineCap = 'round';
    for (let k = 0; k < 9000; k++) { const px = q() * s, py = q() * s, an = -Math.PI / 2 + (q() - 0.5) * 1.5, len = 3 + q() * 6, v = q() < 0.5 ? 255 : 0; x.strokeStyle = `rgba(${v},${v},${v},${0.1 + q() * 0.22})`; x.lineWidth = 0.7 + q() * 0.8;
      wrapDraw(s, px, py, (X, Y) => { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(an) * len, Y + Math.sin(an) * len); x.stroke(); }); }
  }));
}
// roche / terre / crépi
export function rockTex() {
  if (_rock) return _rock; const S = 256, a = pnoise(S, 64, 41), b = pnoise(S, 16, 42), c = pnoise(S, 4, 43);
  return (_rock = fromField(S, i => 0.5 + (a[i] - 0.5) * 0.5 + (b[i] - 0.5) * 0.6 + (c[i] - 0.5) * 0.4));
}
// tissage carbone (sergé 2x2)
export function carbonTex() {
  if (_carbon) return _carbon; const S = 64, cell = 8;
  return (_carbon = fromField(S, i => { const x = i % S, y = (i / S) | 0, cx = (x / cell) | 0, cy = (y / cell) | 0, h = ((cx + cy) & 3) < 2, t = ((h ? x : y) % cell) / cell; return (h ? 0.62 : 0.4) + Math.sin(t * Math.PI) * 0.16 - 0.08; }));
}

// Ajoute à un matériau standard un détail projeté (monde ou local) : teinte, relief, rugosité.
export function detail(mat, tex, o) {
  const u = { uDT: { value: tex }, uDS: { value: o.scale }, uDA: { value: o.amt ?? 0.3 }, uDB: { value: o.bump || 0 }, uDR: { value: o.rough || 0 }, uDF: { value: o.far ?? 0.137 } };
  mat.userData.detail = u;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vDW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vDW = ' + (o.local ? 'transformed' : '(modelMatrix * vec4(transformed, 1.0)).xyz') + ';');
    sh.fragmentShader = 'varying vec3 vDW; uniform sampler2D uDT; uniform float uDS, uDA, uDB, uDR, uDF; float dHH = 0.5;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 dn = abs(normalize(cross(dFdx(vDW), dFdy(vDW))));
        vec2 duv = dn.y > 0.5 ? vDW.xz : (dn.x > dn.z ? vDW.zy : vDW.xy);
        float dA = texture2D(uDT, duv * uDS).r, dB = texture2D(uDT, duv * uDS * uDF + 0.31).r;
        dHH = dA; diffuseColor.rgb *= max(0.0, 1.0 + uDA * (dA + dB - 1.0)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + uDR * (dHH - 0.5), 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uDB > 0.0) { vec2 dH = vec2(dFdx(dHH), dFdy(dHH)) * uDB; vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);
        vec3 R1 = cross(sY, normal), R2 = cross(normal, sX); float fD = dot(sX, R1) * faceDirection;
        normal = normalize(abs(fD) * normal - sign(fD) * (dH.x * R1 + dH.y * R2)); }`);
  };
  mat.customProgramCacheKey = () => 'dt' + (o.local ? 1 : 0);
  return mat;
}
