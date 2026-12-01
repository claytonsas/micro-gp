// Circuits : définitions, spline, géométrie de référence (aucune dépendance 3D)
export const HW = 6; // demi-largeur de piste
export const PIT = { entry: -250, laneIn: -225, laneOut: 30, exit: 55, laneD: 13.5, boxD: 18, garD: 25.5, speed: 22, box0: -208, boxStep: 8.75, wallD: 8.3 };
export const FINISH = [95, 105];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function hash2(x, z, seed = 0) { const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, z, seed = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed), c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, seed = 0) { return vnoise(x, z, seed) * 0.55 + vnoise(x * 2.1, z * 2.1, seed + 3) * 0.28 + vnoise(x * 4.3, z * 4.3, seed + 7) * 0.17; }

export const THEMES = {
  prairie: { grass: [0x6aa84f, 0x4f8f3a], rock: 0x8a8578, gravel: 0xd8c9a0, soil: 0x6b4a32, water: 0x3a86c8, hill: 8, density: 1,
    trees: [{ g: 'ball', c: [0x3f8a35, 0x56a043, 0x2f7030], w: 3 }, { g: 'cone', c: [0x2d6a3a, 0x24583a], w: 1 }] },
  baie: { grass: [0x86bd62, 0x66a44e], rock: 0xb7a98c, gravel: 0xe6d6a8, soil: 0x7a5a3a, water: 0x2f9fd0, hill: 4, density: 0.7,
    trees: [{ g: 'palm', c: [0x3d9a48, 0x4fae52], w: 2 }, { g: 'ball', c: [0x4a9a40, 0x62b04e], w: 2 }] },
  sapins: { grass: [0x4c7a3d, 0x3a6631], rock: 0x77756f, gravel: 0xcbbd98, soil: 0x4f3a28, water: 0x356f9f, hill: 14, density: 1.7,
    trees: [{ g: 'cone', c: [0x1f5a34, 0x2a6b3d, 0x184a2c, 0x356f3a], w: 5 }, { g: 'ball', c: [0x4a8a3a], w: 1 }] },
  ville: { grass: [0x8b9a8a, 0x7b8a7d], rock: 0x8c8c8c, gravel: 0xcfc6b0, soil: 0x5a5148, water: 0x2a7fb5, hill: 2, density: 0.45, buildings: true,
    trees: [{ g: 'ball', c: [0x4d9440, 0x5fa64c], w: 2 }, { g: 'palm', c: [0x3d9a48], w: 1 }] },
  desert: { grass: [0xdcb97c, 0xc9a366], rock: 0xa5673f, gravel: 0xecd9a6, soil: 0x9a6a40, water: 0x3aa0b8, hill: 11, density: 0.4,
    trees: [{ g: 'cactus', c: [0x4f8a4a, 0x5d9a52], w: 3 }, { g: 'palm', c: [0x6a9a4a], w: 1 }] },
  neige: { grass: [0xf2f5f8, 0xdde6ee], rock: 0x8d939a, gravel: 0xc9d2da, soil: 0x6a6e74, water: 0x8fc4e0, hill: 18, density: 1.3, snow: true,
    trees: [{ g: 'cone', c: [0xe8f0f0, 0x9db7ae, 0x5d7f74, 0xcfdede], w: 4 }] },
  sakura: { grass: [0x79b35a, 0x5e9a47], rock: 0x8a857c, gravel: 0xddd0aa, soil: 0x6b4a32, water: 0x4a9fd0, hill: 9, density: 1.1,
    trees: [{ g: 'ball', c: [0xf6b7cf, 0xf08fb4, 0xfad1df, 0xf7a8c4], w: 4 }, { g: 'cone', c: [0x2d6a3a], w: 1 }, { g: 'ball', c: [0x4f9a42], w: 1 }] },
};

const ST = [[-140, 105, 0], [0, 105, 0], [140, 105, 0], [175, 105, 0]]; // ligne droite des stands commune
const END = [[-175, 105, 0]];

export const TRACKS = [
  { id: 'valdor', name: "Circuit du Val d'Or", place: 'Bourgogne', flag: '🇫🇷', theme: 'prairie', desc: 'Rapide et fluide, avec son célèbre pont en bretzel.',
    pts: [...ST, [218, 82, 0], [228, 20, 1], [208, -55, 2], [160, -108, 3], [60, -118, 3], [-40, -116, 2], [-100, -102, 1], [-120, -60, 0], [-112, -15, 0], [-76, 16, 0], [-25, 16, 1], [6, -18, 3], [-12, -55, 6], [-60, -66, 8], [-120, -62, 8.5], [-178, -56, 7], [-214, -10, 4], [-216, 45, 1], [-206, 85, 0], ...END] },
  { id: 'baie', name: 'Autodrome de la Baie', place: 'Côte Bleue', flag: '🇲🇨', theme: 'baie', desc: 'Tout plat autour du lac, chicanes et grandes courbes.', lake: { x: 0, z: 5, r: 52 },
    pts: [...ST, [220, 84, 0], [226, 34, 0], [194, 2, 0], [164, -30, 0.5], [194, -64, 1], [190, -104, 1], [144, -122, 1], [60, -112, 0.5], [0, -86, 0], [-60, -112, 0.5], [-130, -122, 1], [-196, -102, 1], [-224, -52, 0.5], [-204, 0, 0], [-220, 50, 0], [-208, 88, 0], ...END] },
  { id: 'sapins', name: 'Ring des Sapins', place: 'Forêt-Noire', flag: '🇩🇪', theme: 'sapins', desc: 'Un toboggan vallonné au cœur de la forêt.',
    pts: [...ST, [218, 86, 1], [228, 42, 4], [198, 6, 7], [142, 8, 9], [100, 34, 8], [56, 22, 7], [40, -26, 9], [80, -62, 12], [140, -62, 14], [192, -86, 13], [172, -122, 11], [100, -126, 9], [0, -116, 7], [-60, -82, 6], [-112, -110, 7], [-172, -122, 6], [-218, -88, 4], [-218, -32, 3], [-172, -2, 3], [-122, -22, 4], [-82, 6, 4], [-88, 38, 2], [-140, 40, 1], [-200, 52, 0], [-208, 88, 0], ...END] },
  { id: 'portazur', name: 'Grand Prix de Port-Azur', place: 'Riviera', flag: '🇮🇹', theme: 'ville', desc: 'Circuit urbain sinueux entre les immeubles.', lake: { x: -160, z: -50, r: 26 },
    pts: [...ST, [214, 96, 0], [226, 62, 0], [206, 32, 0], [150, 36, 1], [120, 8, 2], [150, -22, 3], [206, -26, 3], [224, -62, 4], [200, -106, 5], [140, -116, 5], [90, -92, 4], [40, -116, 4], [-20, -116, 3], [-50, -80, 3], [-20, -42, 2], [30, -32, 2], [52, 6, 1], [10, 36, 1], [-60, 30, 1], [-110, -10, 2], [-100, -70, 2], [-140, -112, 2], [-196, -102, 1], [-222, -52, 1], [-192, 0, 0], [-218, 50, 0], [-208, 88, 0], ...END] },
  { id: 'desert', name: 'Speedway du Désert', place: 'Arizona', flag: '🇺🇸', theme: 'desert', desc: 'Ultra rapide : aspiration et pelotons serrés.',
    pts: [...ST, [222, 78, 1], [232, 10, 2], [218, -60, 3], [172, -112, 4], [100, -126, 4], [40, -100, 3], [0, -58, 3], [-40, -100, 4], [-100, -126, 5], [-172, -112, 5], [-218, -60, 4], [-232, 10, 2], [-222, 78, 1], ...END] },
  { id: 'neiges', name: 'Circuit des Neiges', place: 'Alpes', flag: '🇨🇭', theme: 'neige', desc: 'Montagne, viaduc et adhérence précaire.',
    pts: [...ST, [218, 82, 0], [226, 32, 1], [192, -8, 2], [130, -20, 2], [62, -20, 2], [22, -42, 2.5], [10, -86, 3], [50, -118, 5], [110, -112, 8], [132, -70, 10], [130, -20, 10.5], [124, 22, 8], [88, 40, 5], [30, 38, 3], [-30, 18, 3], [-90, 30, 4], [-132, -10, 6], [-112, -60, 8], [-150, -106, 9], [-200, -92, 8], [-224, -40, 6], [-218, 30, 3], [-208, 86, 0], ...END] },
  { id: 'sakura', name: 'Circuit Impérial Sakura', place: 'Honshū', flag: '🇯🇵', theme: 'sakura', desc: 'Finale technique sous les cerisiers en fleurs.', lake: { x: -195, z: -75, r: 30 },
    pts: [...ST, [218, 82, 0], [218, 32, 1], [172, 6, 2], [120, 34, 2], [70, 6, 2], [20, 34, 2], [-30, 6, 3], [-62, -26, 4], [-50, -70, 5], [10, -62, 6], [70, -52, 6], [130, -46, 7], [186, -52, 7], [224, -82, 6], [192, -122, 5], [100, -116, 5], [0, -120, 4], [-100, -116, 3], [-132, -70, 3], [-130, -20, 2], [-152, 20, 2], [-206, 14, 1], [-228, 50, 0], [-208, 88, 0], ...END] },
];

function cr(p0, p1, p2, p3, u) { // Catmull-Rom centripète
  const kd = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5));
  const t0 = 0, t1 = t0 + kd(p0, p1), t2 = t1 + kd(p1, p2), t3 = t2 + kd(p2, p3);
  const t = t1 + u * (t2 - t1); const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c];
    const A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c];
    const A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
    const B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2;
    const B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
    out[c] = (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2;
  }
  return out;
}

function smoothArr(a, w, passes = 1) {
  const n = a.length; let src = a;
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -w; j <= w; j++) s += src[(i + j + n * 4) % n]; dst[i] = s / (2 * w + 1); }
    src = dst;
  }
  return src;
}

export function buildTrack(def) {
  const P = def.pts, m = P.length, poly = [];
  for (let i = 0; i < m; i++) {
    const p0 = P[(i - 1 + m) % m], p1 = P[i], p2 = P[(i + 1) % m], p3 = P[(i + 2) % m];
    for (let u = 0; u < 24; u++) poly.push(cr(p0, p1, p2, p3, u / 24));
  }
  const M = poly.length, cum = [0];
  for (let i = 0; i < M; i++) { const a = poly[i], b = poly[(i + 1) % M]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = cum[M], n = Math.round(total / 2), ds = total / n;
  let rx = new Float32Array(n), rz = new Float32Array(n), ry = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const t = i * ds; while (cum[j + 1] < t) j++;
    const u = (t - cum[j]) / (cum[j + 1] - cum[j]), a = poly[j], b = poly[(j + 1) % M];
    rx[i] = a[0] + (b[0] - a[0]) * u; rz[i] = a[1] + (b[1] - a[1]) * u; ry[i] = a[2] + (b[2] - a[2]) * u;
  }
  // rotation : index 0 = ligne d'arrivée
  let best = 0, bd = 1e9;
  for (let i = 0; i < n; i++) { const d = Math.hypot(rx[i] - FINISH[0], rz[i] - FINISH[1]); if (d < bd) { bd = d; best = i; } }
  const rot = a => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[(i + best) % n]; return o; };
  const x = rot(rx), z = rot(rz); let y = smoothArr(rot(ry), 3, 2);
  const L = total, rel = i => (i * ds > L / 2 ? i * ds - L : i * ds);
  for (let i = 0; i < n; i++) { const r = rel(i); if (r > -262 && r < 70) y[i] = 0; }
  y = smoothArr(y, 3, 1);
  const tx = new Float32Array(n), tz = new Float32Array(n), sl = new Float32Array(n), kr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n; const dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz);
    tx[i] = dx / l; tz[i] = dz / l; sl[i] = (y[b] - y[a]) / (2 * ds);
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    let dh = Math.atan2(tz[b], tx[b]) - Math.atan2(tz[a], tx[a]);
    while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    kr[i] = -dh / (2 * ds); // virage à gauche = positif
  }
  const k = smoothArr(kr, 2, 2), k1 = smoothArr(k, 3, 1), k2 = smoothArr(k, 30, 1), kw = smoothArr(k, 12, 1);

  // ponts (croisements)
  const bridge = new Uint8Array(n), crossings = [];
  for (let i = 0; i < n; i++) for (let j = i + 45; j < n; j++) {
    if (i + n - j < 45) continue;
    if (Math.hypot(x[i] - x[j], z[i] - z[j]) < 2.2 && !crossings.some(c => Math.abs(c[0] - i) < 25)) crossings.push([i, j]);
  }
  for (const [i, j] of crossings) {
    const up = y[i] > y[j] ? i : j, lo = up === i ? j : i;
    for (let a = -80; a <= 80; a++) {
      const u = (up + a + n) % n; let md = 1e9;
      for (let b = -80; b <= 80; b++) { const q = (lo + b + n) % n; const d = Math.hypot(x[u] - x[q], z[u] - z[q]); if (d < md) md = d; }
      if (md < 46) bridge[u] = 1;
    }
  }
  // bords
  const baseL = new Float32Array(n), baseR = new Float32Array(n), flat = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = rel(i);
    baseL[i] = baseR[i] = bridge[i] ? 7.6 : 15;
    if (r > -245 && r < 52) baseR[i] = 9.5;
    flat[i] = r > -262 && r < 70 ? 42 : 21;
  }
  const sL = smoothArr(baseL, 5, 2), sR = smoothArr(baseR, 5, 2);
  const eL = new Float32Array(n), eR = new Float32Array(n), extL = new Float32Array(n), extR = new Float32Array(n);
  const wallL = new Float32Array(n), wallR = new Float32Array(n);
  const surfL = new Uint8Array(n), surfR = new Uint8Array(n), wtL = new Uint8Array(n), wtR = new Uint8Array(n), curb = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rel(i);
    eL[i] = extL[i] = wallL[i] = sL[i]; eR[i] = extR[i] = wallR[i] = sR[i];
    surfL[i] = bridge[i] ? 2 : kw[i] < -0.006 ? 1 : 0; surfR[i] = bridge[i] ? 2 : kw[i] > 0.006 ? 1 : 0;
    wtL[i] = bridge[i] ? 2 : surfL[i] === 1 ? 1 : 0; wtR[i] = bridge[i] ? 2 : surfR[i] === 1 ? 1 : 0;
    if (r > -247 && r < 54) { surfR[i] = 2; wtR[i] = 2; }
    if (r >= -262 && r <= 66) {
      surfL[i] = 3;
      if (r >= -222 && r <= 28) { extL[i] = 21.5; wallL[i] = PIT.wallD; wtL[i] = 3; }
      else { extL[i] = 16.5; wallL[i] = 16.5; wtL[i] = 0; }
      if (r >= PIT.entry && r <= PIT.exit) eL[i] = PIT.wallD;
    }
    curb[i] = Math.abs(k1[i]) > 0.0045 ? 1 : 0;
  }
  // trajectoire idéale + vitesses limites
  let line = new Float32Array(n); const ke = new Float32Array(n), vc = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    line[i] = clamp(260 * k1[i] - 150 * k2[i], -4.3, 4.3);
    ke[i] = Math.abs(k1[i]) * 0.8; vc[i] = Math.min(95, Math.sqrt(24 / Math.max(ke[i], 1e-5)));
  }
  line = smoothArr(line, 4, 1);
  const cx = [], cz = [], cy = [], cf = [], bridgePts = [];
  for (let i = 0; i < n; i += 2) { if (bridge[i]) bridgePts.push([x[i], z[i], y[i]]); else { cx.push(x[i]); cz.push(z[i]); cy.push(y[i]); cf.push(flat[i]); } }
  const tr = { def, n, ds, L, x, y, z, tx, tz, sl, k, k1, kw, ke, vc, line, bridge, crossings, eL, eR, extL, extR, wallL, wallR, surfL, surfR, wtL, wtR, curb, flat, rel, bridgePts,
    coarse: { x: cx, z: cz, y: cy, f: cf } };
  tr.nearest = (px, pz) => {
    let m = 1e9, dist = 1e9, yy = 0;
    for (let i = 0; i < cx.length; i++) { const d = Math.hypot(px - cx[i], pz - cz[i]); if (d - cf[i] < m) { m = d - cf[i]; yy = cy[i]; } if (d < dist) dist = d; }
    let db = 1e9; for (const b of bridgePts) { const d = Math.hypot(px - b[0], pz - b[1]); if (d < db) db = d; }
    return { m, dist, y: yy, bridgeDist: db };
  };
  return tr;
}

export function trackPos(tr, s, d, out) {
  const L = tr.L; s = ((s % L) + L) % L; const f = s / tr.ds; let i = Math.floor(f); const u = f - i; if (i >= tr.n) i = 0; const j = (i + 1) % tr.n;
  const tx = tr.tx[i] + (tr.tx[j] - tr.tx[i]) * u, tz = tr.tz[i] + (tr.tz[j] - tr.tz[i]) * u;
  out.x = tr.x[i] + (tr.x[j] - tr.x[i]) * u + d * tz; out.z = tr.z[i] + (tr.z[j] - tr.z[i]) * u - d * tx;
  out.y = tr.y[i] + (tr.y[j] - tr.y[i]) * u; out.tx = tx; out.tz = tz; out.sl = tr.sl[i]; out.k = tr.k[i]; out.i = i;
  return out;
}

export function minimapPath(tr, w, h, pad = 8) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); z0 = Math.min(z0, tr.z[i]); z1 = Math.max(z1, tr.z[i]); }
  const sc = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (z1 - z0));
  const ox = (w - (x1 - x0) * sc) / 2 - x0 * sc, oz = (h - (z1 - z0) * sc) / 2 - z0 * sc;
  let p = '';
  for (let i = 0; i < tr.n; i += 2) p += (i ? 'L' : 'M') + (tr.x[i] * sc + ox).toFixed(1) + ' ' + (tr.z[i] * sc + oz).toFixed(1);
  return { d: p + 'Z', sc, ox, oz };
}
