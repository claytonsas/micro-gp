import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TRACKS, buildTrack, trackPos, minimapPath } from './tracks.js';
import { Sim, fmt, POINTS } from './sim.js';
import { makeCar, makePilot, disposeCar, CAR_TYPES, LIVERIES, headMat, beamMat, ringMats, TYRE_COL } from './cars.js';
import { buildRoom, buildWorld } from './world.js';
import { Particles, Rain, Clouds, Heli, makeBalloons } from './fx.js';
import { People } from './people.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- état persistant ----------
const NAMES = ['Léo', 'Jade', 'Hugo', 'Emma', 'Lucas', 'Louise', 'Nathan', 'Alice', 'Enzo', 'Chloé', 'Louis', 'Lina', 'Gabriel', 'Mia', 'Jules', 'Rose', 'Arthur', 'Anna', 'Adam', 'Léa', 'Raphaël', 'Inès', 'Maël', 'Zoé', 'Noah', 'Manon', 'Ethan', 'Camille', 'Tom', 'Sarah', 'Théo', 'Eva', 'Sacha', 'Nina', 'Paul', 'Clara', 'Victor', 'Lola', 'Axel', 'Juliette'];
const TEAMS = [['#e10600', '#ffffff'], ['#00d2be', '#111111'], ['#1e41ff', '#ffd166'], ['#ff8700', '#1a1a1a'], ['#006f62', '#cedc00'], ['#0090ff', '#ff5aa8'], ['#f5f5f5', '#d0281e'], ['#2b2b2b', '#ffd400'], ['#900000', '#f0e6d0'], ['#52e252', '#111111'],
  ['#7b2cff', '#ffffff'], ['#ffd400', '#1e41ff'], ['#ff4f9a', '#ffffff'], ['#0b3d91', '#ffffff'], ['#c0c0c8', '#00a0e0'], ['#5a3b1e', '#ffb347'], ['#00a878', '#ffffff'], ['#ff5f1f', '#0b0b0b'], ['#3ad6ff', '#12224a'], ['#b5121b', '#f2c84b']];
const HELM = ['#ffd400', '#ffffff', '#ff3b30', '#00c2ff', '#7dff5a', '#ff8ad8', '#ff8a00', '#b084ff'];
function defaults() {
  const entries = NAMES.map((name, i) => { const t = i >> 1; return { id: i, name, num: i + 1, team: t, slot: i & 1, type: CAR_TYPES[t % CAR_TYPES.length].id, c1: TEAMS[t][0], c2: TEAMS[t][1], c3: HELM[(i * 3) % HELM.length], livery: (t + (i & 1)) % 4, base: (Math.random() + Math.random() - 1) * 0.004, points: 0, wins: 0 }; });
  return { v: 1, entries, settings: { count: 30, laps: 8, practice: 120, quali: 180, chaos: 1, weather: 'variable', bloom: true, shadows: true }, champ: { results: TRACKS.map(() => null) }, sel: 0, fav: 0 };
}
let S; try { S = JSON.parse(localStorage.getItem('microgp-v1')); } catch (e) { }
if (!S || S.v !== 1 || !S.entries || S.entries.length !== 40) S = defaults();
if (!S.settings.cat) S.settings.cat = 'f1';
if (!S.settings.decor) S.settings.decor = 'ciel';
if (S.coins == null) S.coins = 100;
const STAKE = 20;
const save = () => { try { localStorage.setItem('microgp-v1', JSON.stringify(S)); } catch (e) { } };

// ---------- rendu ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14161c);
const camera = new THREE.PerspectiveCamera(38, 1, 1, 6000); camera.position.set(-60, 300, 470);
const controls = new OrbitControls(camera, canvas); controls.target.set(0, 0, 15); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = 1.52; controls.minDistance = 5; controls.maxDistance = 1500; controls.zoomToCursor = true; controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }; controls.panSpeed = 1.3; controls.zoomSpeed = 1.4; controls.screenSpacePanning = false;
const pmrem = new THREE.PMREMGenerator(renderer);
// ciel procédural pour les reflets (zénith bleu, horizon clair, sol sombre, soleil, nuages)
function skyEnv() {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(60, 48, 24), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), zen = new THREE.Color(0.16, 0.36, 0.85), hor = new THREE.Color(0.95, 1.0, 1.08), gnd = new THREE.Color(0.13, 0.14, 0.12);
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 60; if (t >= 0) c.copy(hor).lerp(zen, Math.pow(t, 0.45)); else c.copy(hor).multiplyScalar(0.5).lerp(gnd, Math.min(1, -t * 5)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sm = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 54, 44) })); sm.position.set(-26, 40, 22); s.add(sm);
  const cm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.5, 1.55) });
  for (let i = 0; i < 14; i++) { const a = i * 2.4, e = 0.25 + (i % 5) * 0.11, b = new THREE.Mesh(new THREE.SphereGeometry(4 + (i % 3) * 2.5, 10, 8), cm); b.scale.set(2.2, 0.5, 1.2); b.position.set(Math.cos(a) * Math.cos(e) * 52, Math.sin(e) * 52, Math.sin(a) * Math.cos(e) * 52); b.lookAt(0, 0, 0); s.add(b); }
  const t = pmrem.fromScene(s, 0.015).texture; g.dispose(); return t;
}
const envTex = skyEnv(); scene.environment = envTex;
const sun = new THREE.DirectionalLight(0xfff2dd, 3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -330, right: 330, top: 330, bottom: -330, near: 50, far: 1100 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x5a5040, 0.8); scene.add(hemi);
const flood = new THREE.DirectionalLight(0xdfe8ff, 0); flood.position.set(40, 300, 80); scene.add(flood);
const room = buildRoom(scene);
// ciel réel : dôme (dégradé, soleil, nuages, étoiles) + brume d'horizon
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uCloud: { value: 0 }, uNight: { value: 0 }, uT: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uTop, uHor, uSun, uSunC; uniform float uCloud, uNight, uT; varying vec3 vD;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    float fb(vec2 p){ return n2(p) * .5 + n2(p * 2.1) * .27 + n2(p * 4.3) * .15 + n2(p * 8.7) * .08; }
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.0);
      vec3 c = mix(uHor, uTop, pow(y, 0.42)); if (d.y < 0.0) c = uHor * (1.0 + d.y * 1.5);
      float sd = max(dot(d, uSun), 0.0); c += uSunC * (pow(sd, 900.0) * 14.0 + pow(sd, 40.0) * 0.35 + pow(sd, 6.0) * 0.12);
      if (d.y > 0.01) { vec2 q = d.xz / (d.y + 0.12) * 1.6 + vec2(uT * 0.004, 0.0); float cl = smoothstep(0.62 - uCloud * 0.45, 0.9 - uCloud * 0.35, fb(q)) * smoothstep(0.01, 0.16, d.y);
        vec3 cc = mix(uHor * 1.15 + uSunC * 0.25, uHor * 0.45, uCloud * 0.8); c = mix(c, cc, cl * (0.75 + uCloud * 0.25));
        vec3 g = floor(d * 220.0); float st = step(0.9975, h2(g.xy + g.z * 7.3)); c += st * uNight * (1.0 - cl) * 1.2; }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
const fog = new THREE.Fog(0xbfd4ea, 420, 3200);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.25, 0.5, 1.0); composer.addPass(bloom);
// étalonnage : netteté, contraste, saturation, vignettage
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1, 1) }, uSharp: { value: 0.35 }, uSat: { value: 1.12 }, uCon: { value: 1.06 }, uVig: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uSharp, uSat, uCon, uVig; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv + vec2(0., uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., uPx.y)).rgb;
      c = max(vec3(0.), c + clamp(c - n * 0.25, -0.25, 0.25) * uSharp);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);
      c = pow(c / 0.18, vec3(uCon)) * 0.18;
      vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
      gl_FragColor = vec4(c, 1.0); }` });
composer.addPass(grade); composer.addPass(new OutputPass());
function resize() { const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight); renderer.setSize(w, h, false); composer.setSize(w, h); grade.uniforms.uPx.value.set(1 / (w * renderer.getPixelRatio()), 1 / (h * renderer.getPixelRatio())); camera.aspect = w / h; camera.updateProjectionMatrix(); particles.mat.uniforms.uScale.value = h * 0.5 / Math.tan(camera.fov * Math.PI / 360); }
const particles = new Particles(6000), rain = new Rain(), clouds = new Clouds(), heli = new Heli(), balloons = makeBalloons();
scene.add(particles.obj, rain.obj, clouds.group, heli.group, balloons.group);
const debris = []; { const g0 = new THREE.BoxGeometry(1.3, 0.06, 0.45), g1 = new THREE.CylinderGeometry(0.36, 0.36, 0.36, 16).rotateX(Math.PI / 2);
  for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(i % 2 ? g1 : g0, new THREE.MeshStandardMaterial({ roughness: 0.6 })); m.visible = false; m.castShadow = true; scene.add(m); debris.push({ m, kind: i % 2, life: 0, v: new THREE.Vector3(), w: new THREE.Vector3(), gy: 0 }); } }
function spawnDebris(x, y, z, hd, v, col, kind) {
  const d = debris.find(o => o.kind === kind && o.life <= 0) || debris.find(o => o.kind === kind); d.life = 14; d.m.visible = true; d.m.position.set(x, y, z); d.m.material.color.set(col); d.gy = y - 0.35;
  const a = hd + (Math.random() - .5) * 1.4, sp = Math.max(4, v * (0.35 + Math.random() * 0.4)); d.v.set(Math.cos(a) * sp, 4 + Math.random() * 5, -Math.sin(a) * sp); d.w.set(Math.random() * 12, Math.random() * 6, Math.random() * 12);
}
function updateDebris(dt) { for (const d of debris) { if (d.life <= 0) continue; d.life -= dt; const p = d.m.position; if (d.life <= 0) { d.m.visible = false; continue; }
  d.v.y -= 22 * dt; p.addScaledVector(d.v, dt); d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
  const fl = d.gy + (d.kind ? 0.36 : 0.05); if (p.y < fl) { p.y = fl; if (Math.abs(d.v.y) > 2) { d.v.y *= -0.4; d.v.x *= 0.7; d.v.z *= 0.7; d.w.multiplyScalar(0.6); } else { d.v.set(0, 0, 0); d.w.set(0, 0, 0); if (!d.kind) d.m.rotation.set(0, d.m.rotation.y, 0); } } } }
const SKN = 700, skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 0.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), SKN * 2);
skids.frustumCulled = false; skids.count = 0; scene.add(skids); let skI = 0; const skM = new THREE.Matrix4(), skQ = new THREE.Quaternion(), skS = new THREE.Vector3(1, 1, 1), skUp = new THREE.Vector3(0, 1, 0);
function addSkid(x, y, z, hd) { const cs = Math.cos(hd), sn = Math.sin(hd); skQ.setFromAxisAngle(skUp, hd); for (const o of [0.78, -0.78]) { skM.compose(V3b.set(x + sn * o, y + 0.05, z + cs * o), skQ, skS); skids.setMatrixAt(skI % (SKN * 2), skM); skI++; } skids.count = Math.min(skI, SKN * 2); skids.instanceMatrix.needsUpdate = true; }
addEventListener('resize', resize); resize();

// ---------- scène courante ----------
const trackCache = {}; const getTrack = i => trackCache[i] || (trackCache[i] = buildTrack(TRACKS[i]));
let world = null, worldKey = '', people = null, sim = null, tr = null, carViews = [], pilotViews = [], entries = [];
let mode = 'menu', sessType = 'practice', demo = true, weekendGrid = null, selCar = 0, camMode = 'libre', speed = 1, paused = false, simAcc = 0, T = 0;
const env = { hour: 14, rainT: 0, rain: 0, cloud: 0, auto: false, autoT: 30, day: 1 };
const P = {}, V3 = new THREE.Vector3(), V3b = new THREE.Vector3();

function setup(type, isDemo) {
  const ti = S.sel; tr = getTrack(ti); entries = S.entries.slice(0, S.settings.count).map(e => (S.settings.cat === 'f1' ? { ...e, type: 'f1' } : e));
  const key = ti + '|' + entries.map(e => e.c1 + e.c2 + e.name + e.num).join('');
  if (key !== worldKey) { if (world) { scene.remove(world.group); world.dispose(); } world = buildWorld(tr, entries); world.asphaltMat.envMap = envTex; scene.add(world.group); worldKey = key; }
  for (const g of carViews) { scene.remove(g); disposeCar(g); } for (const g of pilotViews) scene.remove(g);
  if (people) { scene.remove(people.group); people.dispose(); }
  sessType = type; demo = isDemo;
  const o = { type, chaos: S.settings.chaos, wet: env.rain > 0.3 ? env.rain : 0 };
  if (type === 'race') { o.laps = S.settings.laps; o.grid = weekendGrid && weekendGrid.length === entries.length ? weekendGrid : entries.map((e, i) => i).sort(() => Math.random() - 0.5); }
  else o.duration = isDemo ? 1e7 : type === 'practice' ? S.settings.practice : S.settings.quali;
  for (const d of debris) { d.life = 0; d.m.visible = false; }
  sim = new Sim(tr, entries, o); simAcc = 0; skI = 0; skids.count = 0; scrT = 0;
  carViews = entries.map((e, i) => { const g = makeCar(e); g.userData.ci = i; g.userData.spinA = 0; scene.add(g); return g; });
  pilotViews = entries.map(e => { const g = makePilot(e); scene.add(g); return g; });
  people = new People(world, sim, entries); scene.add(people.group);
  selCar = Math.min(S.fav, entries.length - 1); lastEv = null; $('#ticker').innerHTML = ''; resultsShown = false; $('#results').classList.add('hidden');
}

// ---------- météo / lumière ----------
const V3c = new THREE.Color(), V3d = new THREE.Color(); let camFar = 0;
const cDay = new THREE.Color(0xfff2dd), cDusk = new THREE.Color(0xff9455), cNight = new THREE.Color(0x8fa8ff), skyD = new THREE.Color(0xcfe4ff), skyN = new THREE.Color(0x1a2440), skyG = new THREE.Color(0x8a909a), bgD = new THREE.Color(0x1d2129), bgN = new THREE.Color(0x07080c);
function updateEnv(dtSim, dt) {
  if (env.auto && mode === 'session') { env.autoT -= dtSim; if (env.autoT <= 0) { env.autoT = 35 + Math.random() * 60; const r = Math.random(); env.rainT = r < 0.5 ? 0 : r < 0.75 ? 0.35 + Math.random() * 0.2 : 0.7 + Math.random() * 0.3; $('#rain').value = env.rainT * 100; } }
  const cT = Math.min(1, env.rainT * 1.6 + (env.rainT > 0.02 ? 0.25 : 0));
  env.cloud += (cT - env.cloud) * Math.min(1, (dtSim + dt) * 0.25); env.rain += ((env.cloud > 0.5 || env.rainT < env.rain ? env.rainT : 0) - env.rain) * Math.min(1, (dtSim + dt) * 0.3);
  if (sim) { if (env.rain > sim.wet) sim.wet += (env.rain - sim.wet) * Math.min(1, dtSim / 10); else sim.wet = Math.max(env.rain, sim.wet - dtSim / 40); }
  const h = env.hour, a = Math.PI * (h - 5.5) / 15.5, elev = h > 5.5 && h < 21 ? Math.sin(a) : -0.2, day = env.day = clamp(elev * 1.7 + 0.08, 0, 1), night = 1 - day, cl = env.cloud;
  // ombres : le cadre suit la caméra et se resserre quand on zoome (ombres nettes de près)
  { const tg = controls.target, dist = camera.position.distanceTo(tg), R = clamp(dist * 0.75, 45, 330), tx = R > 300 ? 0 : clamp(tg.x, -270, 270), tz = R > 300 ? 0 : clamp(tg.z, -168, 168), sc = sun.shadow.camera;
    if (Math.abs(sc.right - R) > R * 0.12) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.updateProjectionMatrix(); sun.shadow.normalBias = 0.06 + R * 0.0014; }
    const st = sc.right / 2048 * 8; sun.target.position.set(Math.round(tx / st) * st, 0, Math.round(tz / st) * st);
    sun.position.set(sun.target.position.x - Math.cos(a) * 380, Math.max(elev, 0.16) * 420 + 30, sun.target.position.z + 160 + Math.sin(a) * 60); }
  sun.color.copy(day > 0.05 ? cDusk : cNight).lerp(day > 0.05 ? cDay : cNight, sst(0.15, 0.6, elev)); sun.intensity = 2.3 * day * (1 - 0.7 * cl) + 0.18 * night;
  hemi.color.copy(skyN).lerp(skyD, day).lerp(skyG, cl * 0.6 * day); hemi.intensity = 0.16 + 0.42 * day * (1 - 0.35 * cl); flood.intensity = night * 1.1;
  scene.environmentIntensity = 0.25 + 0.6 * day * (1 - 0.45 * cl); scene.background.copy(bgN).lerp(bgD, day);
  { const real = S.settings.decor !== 'salon'; room.visible = !real; sky.visible = real; if (world) world.outer.visible = real; scene.fog = real ? fog : null; camera.far = real ? 9000 : 6000;
    const dusk = sst(0.45, 0.0, elev) * day;
    skyU.uTop.value.setRGB(0.008, 0.012, 0.035).lerp(V3c.setRGB(0.1, 0.27, 0.72), day).lerp(V3d.setRGB(0.3, 0.33, 0.38), cl * 0.85 * day);
    skyU.uHor.value.setRGB(0.02, 0.03, 0.06).lerp(V3c.setRGB(0.6, 0.76, 0.95), day).lerp(V3d.setRGB(1.0, 0.5, 0.24), dusk * 0.7).lerp(V3d.setRGB(0.5, 0.53, 0.58).multiplyScalar(0.25 + 0.75 * day), cl * 0.85);
    skyU.uSun.value.copy(sun.position).sub(sun.target.position).normalize(); skyU.uSunC.value.copy(sun.color).multiplyScalar((day > 0.05 ? 1 : 0.25) * (1 - 0.8 * cl));
    skyU.uCloud.value = cl; skyU.uNight.value = night; skyU.uT.value = T; fog.color.copy(skyU.uHor.value); fog.near = lerp(420, 160, env.rain); fog.far = lerp(3200, 1100, env.rain);
    if (camera.far !== camFar) { camFar = camera.far; camera.updateProjectionMatrix(); } }
  if (world) {
    world.lampMat.color.setScalar(0.3 + night * 2.4); if (world.winMat) world.winMat.emissiveIntensity = night * 1.6;
    const wet = sim ? sim.wet : 0, m = world.asphaltMat; m.roughness = lerp(0.88, 0.08, wet); m.color.setScalar(lerp(1, 0.45, wet)); m.envMapIntensity = scene.environmentIntensity * lerp(1, 2.6, wet); m.metalness = wet * 0.25; m.userData.detail.uDR.value = lerp(0.2, 0.5, wet);
  }
  headMat.color.setScalar(0.6 + night * 2.2); beamMat.opacity = night * 0.42;
  rain.update(T, env.rain); clouds.update(dt, env.cloud, env.rain, day);
}

// ---------- vues voitures ----------
function updateCars(dt, dtSim) {
  const wet = sim.wet, night = 1 - env.day;
  for (let i = 0; i < sim.cars.length; i++) {
    const c = sim.cars[i], g = carViews[i], ud = g.userData;
    if (c.removed) { g.visible = false; continue; } g.visible = true;
    trackPos(tr, c.s, c.d, P); const yawR = c.yaw + c.spin, hd = Math.atan2(-P.tz, P.tx) + yawR;
    const sink = c.state === 'out' && c.outT > 13 ? (c.outT - 13) * 0.6 : 0;
    g.position.set(P.x, P.y + 0.035 - sink + c.hop + (1 - Math.cos(c.rollA)) * 0.55, P.z); g.rotation.set(c.rollA + Math.sin(T * 34 + i) * 0.07 * c.wob, hd, Math.atan(P.sl) * Math.cos(yawR));
    const latA = c.v * c.v * P.k, b = ud.body; b.rotation.x += (clamp(latA * 0.0035, -0.09, 0.09) - b.rotation.x) * Math.min(1, dt * 8); b.rotation.z += (clamp(-c.ax * 0.0028, -0.05, 0.05) - b.rotation.z) * Math.min(1, dt * 8);
    b.position.y = c.v > 5 ? Math.sin(T * 40 + i) * 0.006 : 0;
    ud.spinA += c.v * dtSim / ud.r; for (const w of ud.wheels) { w.m.rotation.z = -ud.spinA; if (w.front) w.piv.rotation.y = c.steer; } if (ud.sw) ud.sw.rotation.x = -c.steer * 3.2;
    let stopP = -1; if (c.state === 'box' && sim.type === 'race' && !c.finished) stopP = 1 - Math.max(0, c.boxT) / c.boxT0;
    if (stopP >= 0) { const off = stopP > 0.22 && stopP < 0.68; for (const w of ud.wheels) w.piv.visible = !off; g.position.y += stopP > 0.08 && stopP < 0.9 ? 0.13 : 0; if (off && Math.random() < dtSim * 6) particles.emit(P.x + (Math.random() - .5) * 3, P.y + 0.4, P.z + (Math.random() - .5) * 2, (Math.random() - .5) * 6, 2 + Math.random() * 3, (Math.random() - .5) * 6, 0.3, 0.25, 0, 1, 0.8, 0.3, 1, 12, 0.5); }
    else if (c.state !== 'out') for (const w of ud.wheels) w.piv.visible = true;
    if (ud.tyre !== c.tyre && (stopP < 0 || stopP > 0.68)) { ud.tyre = c.tyre; for (const r of ud.rings) r.material = ringMats[c.tyre]; }
    const fwOn = c.damage < 0.3, rwOn = c.damage < 0.72 && !(c.state === 'out' && ud.lostRw);
    if (ud.fw) { if (ud.fw.visible && !fwOn) spawnDebris(P.x, P.y + 0.3, P.z, hd, c.v, c.e.c2, 0); if (ud.rw.visible && !rwOn) spawnDebris(P.x, P.y + 1, P.z, hd, c.v, c.e.c1, 0); ud.fw.visible = fwOn; ud.rw.visible = rwOn; }
    if (c.state === 'out') { if (!ud.lostW) { ud.lostW = true; ud.lostRw = Math.random() < 0.6; const k = (Math.random() * 4) | 0; ud.wheels[k].piv.visible = false; spawnDebris(P.x, P.y + 0.4, P.z, hd, c.v + 6, 0x111111, 1); } } else ud.lostW = false;
    ud.tailMat.color.setHex(c.brake && c.v > 1 ? 0xff2413 : night > 0.5 ? 0x8a0f0a : 0x4a0000); if (c.brake) ud.tailMat.color.multiplyScalar(1.8);
    ud.beam.visible = night > 0.3 && c.state !== 'garage' && c.state !== 'out';
    if (dtSim <= 0) continue;
    const bx = P.x - Math.cos(hd) * 2.4, bz = P.z + Math.sin(hd) * 2.4;
    if (wet > 0.12 && c.v > 14 && Math.random() < dtSim * 40 * wet) particles.emit(bx, P.y + 0.4, bz, (Math.random() - .5) * 2, 1.5 + Math.random() * 2, (Math.random() - .5) * 2, 0.9, 1.2, 4.5, .85, .9, .95, 0.1 + wet * 0.16, 1, 1.5);
    if (c.state === 'out' ? Math.random() < dtSim * 14 : (c.damage > 0.45 && Math.random() < dtSim * 8 * c.damage)) {
      const k = c.state === 'out' ? 0.08 : 0.35; particles.emit(P.x, P.y + 0.9, P.z, (Math.random() - .5), 2.5 + Math.random() * 2, (Math.random() - .5), 2.4, 1.2, 6, k, k, k, 0.5, -0.4, 0.4);
      if (c.state === 'out' && c.outT < 9 && Math.random() < 0.35) particles.emit(P.x, P.y + 0.7, P.z, (Math.random() - .5) * 1.5, 2 + Math.random() * 2, (Math.random() - .5) * 1.5, 0.5, 1.3, 0.5, 1, 0.5 + Math.random() * 0.3, 0.1, 0.9, -1, 1);
    }
  }
  for (const f of sim.fx) {
    trackPos(tr, f.s, f.d, P); const x = P.x, y = P.y, z = P.z, R = () => Math.random() - .5;
    if (f.t === 'smoke') particles.emit(x + R(), y + 0.3, z + R(), R() * 2, 1 + Math.random(), R() * 2, 1.6, 1.4, 5, .9, .9, .9, 0.32, 0, 1);
    else if (f.t === 'skid') addSkid(x, y, z, Math.atan2(-P.tz, P.tx) + f.x);
    else if (f.t === 'dust') particles.emit(x + R(), y + 0.3, z + R(), R() * 4, 1.5 + Math.random() * 2, R() * 4, 1.5, 1.4, 5, .8, .72, .55, 0.4, 0.5, 1.2);
    else if (f.t === 'grass') particles.emit(x + R(), y + 0.2, z + R(), R() * 5, 2 + Math.random() * 3, R() * 5, 0.8, 0.45, 0, .3, .5, .2, 0.9, 9, 0.5);
    else if (f.t === 'spark') for (let k = 0; k < f.n; k++) particles.emit(x, y + 0.5, z, R() * 14, 2 + Math.random() * 6, R() * 14, 0.35 + Math.random() * 0.3, 0.32, 0, 1, 0.75, 0.25, 1, 14, 0.5);
    else if (f.t === 'debris') for (let k = 0; k < f.n; k++) { particles.emit(x, y + 0.6, z, R() * 12, 3 + Math.random() * 7, R() * 12, 1 + Math.random(), 0.4, 0, .1, .1, .12, 1, 16, 0.3); particles.emit(x + R() * 2, y + 0.6, z + R() * 2, R() * 3, 2 + Math.random() * 2, R() * 3, 2.2, 2, 7, .6, .6, .6, 0.45, 0, 0.8); }
    else if (f.t === 'confetti') for (let k = 0; k < 40; k++) { const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.6); particles.emit(x + R() * 6, y + 3, z + R() * 2, R() * 6, 5 + Math.random() * 6, R() * 6, 2.5 + Math.random(), 0.4, 0, c.r, c.g, c.b, 1, 6, 1.2); }
  }
  sim.fx.length = 0;
  for (let i = 0; i < sim.cars.length; i++) {
    const p = sim.cars[i].pilot, g = pilotViews[i]; g.visible = p.vis; if (!p.vis) continue;
    trackPos(tr, p.r, p.d, P); g.position.set(P.x, P.y + p.y, P.z); const moving = p.st === 'board' || p.st === 'exit' || p.st === 'walk';
    g.rotation.y = Math.atan2(-P.tz, P.tx) + (p.st === 'board' ? Math.atan2(sim.cars[i].d - p.d, 0.01) : p.face);
    const sw = moving ? Math.sin(p.walk) * 0.7 : 0, ud = g.userData; ud.legs[0].rotation.z = sw; ud.legs[1].rotation.z = -sw;
    const up = p.st === 'podium' ? 2.7 + Math.sin(T * 10) * 0.3 : 0; ud.arms[0].rotation.z = up || -sw * 0.8; ud.arms[1].rotation.z = up || sw * 0.8;
    if (p.st === 'podium' && Math.random() < dtSim * 1.2) sim.fx.push({ t: 'confetti', s: tr.L - 22, d: 19.5 });
  }
}

// ---------- caméra ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), prevTarget = new THREE.Vector3(); let camInit = false, tvSpot = null, tvT = 0;
const pov = { yaw: 0, pitch: 0, fov: 80, drag: false }, povE = new THREE.Euler(), povQ = new THREE.Quaternion();
function carWorld(i, out) { const c = sim.cars[i]; trackPos(tr, c.s, c.d, P); out.set(P.x, P.y + 0.6, P.z); return c; }
function updateCamera(dt) {
  if (!sim) return;
  if (sim.cars[selCar].removed && camMode !== 'libre') { const o = sim.order.find(c => !c.removed); if (o) selCar = o.i; }
  const c = carWorld(selCar, V3); controls.enabled = camMode === 'libre' || camMode === 'suivi';
  let fov = 38;
  if (camMode === 'suivi') { if (camInit) { V3b.copy(V3).sub(prevTarget); if (V3b.length() < 60) { camera.position.add(V3b); controls.target.add(V3b); } else { controls.target.copy(V3); } } else { const d = camera.position.distanceTo(controls.target); if (suiviReset) camera.position.set(V3.x - 22, V3.y + 20, V3.z + 30); else if (d > 90) { camera.position.sub(controls.target).setLength(55).add(V3); } controls.target.copy(V3); camInit = true; suiviReset = false; } prevTarget.copy(V3); }
  else if (camMode === 'tv') {
    tvT -= dt; let best = null, bd = 1e9; for (const s of world.camSpots) { let g = s.s - c.s; if (g < -40) g += tr.L; if (g > tr.L - 40) g -= tr.L; const sc = Math.abs(g - 25); if (sc < bd) { bd = sc; best = s; } }
    if (best !== tvSpot && (tvT <= 0 || !tvSpot || Math.hypot(tvSpot.x - V3.x, tvSpot.z - V3.z) > 130)) { tvSpot = best; tvT = 2.5; }
    camera.position.set(tvSpot.x, tvSpot.y, tvSpot.z); const d = camera.position.distanceTo(V3); fov = clamp(2 * Math.atan(7 / d) * 57.3, 6, 46);
    camLook.lerp(V3, camInit ? Math.min(1, dt * 10) : 1); camInit = true; camera.lookAt(camLook);
  } else if (camMode === 'chase') {
    const hd = Math.atan2(-P.tz, P.tx) + c.yaw; V3b.set(V3.x - Math.cos(hd) * 8.5, V3.y + 2.8, V3.z + Math.sin(hd) * 8.5);
    camPos.lerp(V3b, camInit ? Math.min(1, dt * 6) : 1); camInit = true; camera.position.copy(camPos); camLook.set(V3.x + Math.cos(hd) * 6, V3.y + 0.6, V3.z - Math.sin(hd) * 6); camera.lookAt(camLook); fov = 62;
  } else if (camMode === 'pov') {
    const b = carViews[selCar].userData.body; b.updateWorldMatrix(true, false); camera.position.set(0.19, 0.9, 0).applyMatrix4(b.matrixWorld); b.getWorldQuaternion(camera.quaternion);
    const kr = (keys.has('KeyQ') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyE') || keys.has('ArrowRight') ? 1 : 0), kp = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    pov.yaw = clamp(pov.yaw + kr * dt * 1.8, -2.7, 2.7); pov.pitch = clamp(pov.pitch + kp * dt * 1.2, -0.6, 0.7);
    const sh = c.v * 0.00006; povE.set(pov.pitch + (Math.random() - .5) * sh, -Math.PI / 2 + pov.yaw + (Math.random() - .5) * sh, 0, 'YXZ'); camera.quaternion.multiply(povQ.setFromEuler(povE)); fov = pov.fov; camInit = true;
  } else if (camMode === 'tribune') {

    const st = world.stands[standI % world.stands.length]; let tgt = V3; if (Math.hypot(V3.x - st.view[0], V3.z - st.view[2]) > 170) { let bd = 1e9; for (const o of sim.cars) { if (o.removed || o.state === 'garage') continue; trackPos(tr, o.s, o.d, P); const dd = Math.hypot(P.x - st.view[0], P.z - st.view[2]); if (dd < bd) { bd = dd; V3b.set(P.x, P.y + 0.6, P.z); } } if (bd < 1e9) tgt = V3b; }
    camera.position.set(st.view[0], st.view[1], st.view[2]); camLook.lerp(tgt, camInit ? Math.min(1, dt * 4) : 1); camInit = true; camera.lookAt(camLook); fov = clamp(2 * Math.atan(14 / camera.position.distanceTo(camLook)) * 57.3, 16, 58);
  } else if (camMode === 'heli') { camera.position.copy(heli.group.position).y -= 2; camLook.lerp(V3, camInit ? Math.min(1, dt * 5) : 1); camInit = true; camera.lookAt(camLook); fov = 30; }
  { const nr = camMode === 'pov' ? 0.12 : 1; if (camera.near !== nr) { camera.near = nr; camera.updateProjectionMatrix(); } const ph = $('#povHud'), on = camMode === 'pov' && mode === 'session'; if (ph.classList.contains('hidden') === on) ph.classList.toggle('hidden', !on);
    if (on) { const g = c.v < 2 ? 'N' : 1 + Math.min(7, Math.floor(clamp(c.v / 92, 0, 0.999) * 8)); $('#povGear').textContent = g; $('#povKmh').textContent = Math.round(c.v * 3.6); } }
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
  if (fly) { fly.t = Math.min(1, fly.t + dt * 1.3); const u = fly.t * fly.t * (3 - 2 * fly.t); controls.target.lerpVectors(fly.t0, fly.t1, u); camera.position.lerpVectors(fly.p0, fly.p1, u); if (fly.t >= 1 || camMode !== 'libre') fly = null; }
  if (controls.enabled && mode === 'session') keyCam(dt);
  if (controls.enabled) { if (mode === 'menu') { controls.autoRotate = true; controls.autoRotateSpeed = 0.35; } else controls.autoRotate = false; controls.update(); }
}
let suiviReset = false, standI = 0;
const keys = new Set();
function keyCam(dt) {
  if (!keys.size) return; fly = null; const off = V3b.copy(camera.position).sub(controls.target), d = off.length();
  let fx = -off.x, fz = -off.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl; const sp = Math.max(14, d * 0.9) * dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.5 : 1);
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) { mx += fx; mz += fz; } if (keys.has('KeyS') || keys.has('ArrowDown')) { mx -= fx; mz -= fz; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { mx -= fz; mz += fx; } if (keys.has('KeyA') || keys.has('ArrowLeft')) { mx += fz; mz -= fx; }
  if ((mx || mz) && camMode === 'libre') { const nx = clamp(controls.target.x + mx * sp, -300, 300) - controls.target.x, nz = clamp(controls.target.z + mz * sp, -200, 200) - controls.target.z; controls.target.x += nx; controls.target.z += nz; camera.position.x += nx; camera.position.z += nz; }
  const rot = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0), zm = (keys.has('KeyR') || keys.has('Equal') || keys.has('NumpadAdd') ? 1 : 0) - (keys.has('KeyF') || keys.has('Minus') || keys.has('NumpadSubtract') ? 1 : 0);
  if (rot || zm) { off.copy(camera.position).sub(controls.target); if (rot) off.applyAxisAngle(skUp, rot * 1.3 * dt); if (zm) off.multiplyScalar(Math.exp(-zm * 1.4 * dt)); if (off.length() > 6 && off.length() < 1400) camera.position.copy(controls.target).add(off); }
}
let fly = null;
function flyTo(tx, ty, tz, px, py, pz) { setCam('libre'); fly = { t: 0, t0: controls.target.clone(), p0: camera.position.clone(), t1: new THREE.Vector3(tx, ty, tz), p1: new THREE.Vector3(px, py, pz) }; }
function overview() { flyTo(0, 0, 15, -60, 300, 470); }
const VIEWS = { all: overview, pits: () => flyTo(-30, 1, 88, -55, 26, 128), grid: () => flyTo(60, 0, 104, 118, 16, 126), t1: () => { const i = tr.curb.findIndex((c, k) => c && k > 30); flyTo(tr.x[i], tr.y[i], tr.z[i], tr.x[i] + 30, tr.y[i] + 34, tr.z[i] + 46); } };
function setCam(m) { if (m === 'tribune' && camMode === 'tribune') standI++; if (m === 'suivi' && camMode !== 'libre' && camMode !== 'suivi') suiviReset = true; if (m === 'pov') { pov.yaw = 0; pov.pitch = 0; } const fromAuto = camMode === 'tv' || camMode === 'pov' || camMode === 'chase' || camMode === 'heli' || camMode === 'tribune'; camMode = m; camInit = false; tvSpot = null; $$('.cam').forEach(b => b.classList.toggle('on', b.dataset.cam === m)); if (m === 'libre') { camera.fov = 38; camera.updateProjectionMatrix(); if (fromAuto || camera.position.y < 8 || camera.position.distanceTo(controls.target) < 12) { controls.target.set(0, 0, 15); camera.position.set(-60, 300, 470); } } }

// ---------- HUD ----------
const SESS = { practice: 'Essais libres', quali: 'Qualifications', race: 'Course' };
let lastEv = null, hudT = 0, resultsShown = false, lastPhase = '';
function gapStr(c, lead, i) {
  if (sim.type !== 'race') return c.best ? (i === 0 ? fmt(c.best) : '+' + (c.best - lead.best).toFixed(3)) : '—';
  if (c.state === 'out' || c.removed) return 'ABD'; if (i === 0) return sim.phase === 'grid' || sim.phase === 'boarding' || sim.phase === 'lights' ? 'POLE' : 'T' + Math.min(sim.o.laps, Math.max(1, c.laps + 1));
  const dl = Math.floor((lead.dist - c.dist) / tr.L); if (dl >= 1 && lead.laps > c.laps) return '+' + dl + ' T';
  return '+' + ((lead.dist - c.dist) / Math.max(30, (lead.v + c.v) / 2 + 20)).toFixed(1);
}
// ---------- carte en direct ----------
let miniTr = null, miniP = null, miniF = null;
function drawMini() {
  const cv = $('#mini'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
  if (miniTr !== tr) { miniTr = tr; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); z0 = Math.min(z0, tr.z[i]); z1 = Math.max(z1, tr.z[i]); }
    const sc = Math.min((W - 36) / (x1 - x0), (H - 36) / (z1 - z0)), ox = (W - (x1 - x0) * sc) / 2 - x0 * sc, oz = (H - (z1 - z0) * sc) / 2 - z0 * sc; miniF = (px, pz) => [px * sc + ox, pz * sc + oz];
    miniP = new Path2D(); for (let i = 0; i < tr.n; i += 2) { const [a, b] = miniF(tr.x[i], tr.z[i]); if (i) miniP.lineTo(a, b); else miniP.moveTo(a, b); } miniP.closePath(); }
  x.clearRect(0, 0, W, H); x.lineJoin = 'round'; x.strokeStyle = 'rgba(8,10,14,.7)'; x.lineWidth = 13; x.stroke(miniP); x.strokeStyle = sim.vsc ? '#ffd166' : '#eef0f3'; x.lineWidth = 5; x.stroke(miniP);
  const [fx, fz] = miniF(95, 105); x.fillStyle = '#e63946'; x.fillRect(fx - 2, fz - 9, 4, 18);
  for (let i = sim.order.length - 1; i >= 0; i--) { const c = sim.order[i]; if (c.removed || c.state === 'garage') continue; trackPos(tr, c.s, c.d, P); const [a, b] = miniF(P.x, P.z), sel = c.i === selCar, fav = c.e.id === S.fav;
    x.beginPath(); x.arc(a, b, sel ? 10 : fav ? 8 : 6, 0, 7); x.fillStyle = c.state === 'out' ? '#555' : c.e.c1; x.fill(); x.lineWidth = sel || fav ? 3 : 1.5; x.strokeStyle = sel ? '#fff' : fav ? '#ffd166' : '#0a0c10'; x.stroke(); }
}
// ---------- son (moteur du pilote suivi, peloton, public, chocs) ----------
let AC = null, snd = null, sndOn = false;
function initSound() {
  AC = new (window.AudioContext || window.webkitAudioContext)(); const master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
  const nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const osc = (type) => { const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = type; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(master); o.start(); return { o, f, g }; };
  const noise = (ft, fq, q) => { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = nb; s.loop = true; f.type = ft; f.frequency.value = fq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master); s.start(); return { f, g }; };
  snd = { master, nb, e1: osc('sawtooth'), e2: osc('square'), pack: noise('bandpass', 900, 0.8), crowd: noise('bandpass', 1500, 0.4), rain: noise('highpass', 4000, 0.3) };
}
function thud(vol) { if (!snd || !sndOn) return; const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), t0 = AC.currentTime; s.buffer = snd.nb; f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5); s.connect(f); f.connect(g); g.connect(snd.master); s.start(t0, Math.random()); s.stop(t0 + 0.55); }
function updateSound() {
  if (!snd) return; const t0 = AC.currentTime, on = sndOn && mode === 'session' && !paused && sim, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t0, k);
  if (!on) { for (const n of [snd.e1, snd.e2, snd.pack, snd.crowd, snd.rain]) set(n.g.gain, 0, 0.1); return; }
  const c = sim.cars[selCar], run = c && !c.removed && c.state !== 'garage' && c.state !== 'out' && c.state !== 'box'; trackPos(tr, c.s, c.d, P);
  const att = clamp(70 / Math.max(1, camera.position.distanceTo(V3.set(P.x, P.y, P.z))), 0.12, 1), vn = clamp(c.v / 92, 0, 0.999) * 8, gear = Math.floor(vn), rpm = c.v < 2 ? 0.12 : 0.4 + 0.6 * (vn - gear) * (gear ? 1 : 0.6) + gear * 0.02, fq = 55 + rpm * 250;
  set(snd.e1.o.frequency, fq, 0.03); set(snd.e2.o.frequency, fq * 0.5, 0.03); set(snd.e1.f.frequency, 500 + rpm * 3200); set(snd.e2.f.frequency, 400 + rpm * 1500);
  set(snd.e1.g.gain, run ? (0.05 + rpm * 0.07) * att * speed ** 0 : 0); set(snd.e2.g.gain, run ? (0.05 + rpm * 0.04) * att : 0);
  let near = 0; const tg = controls.target; for (const o of sim.cars) { if (o.removed || o.v < 8) continue; trackPos(tr, o.s, o.d, P); const dd = Math.hypot(P.x - tg.x, P.z - tg.z); if (dd < 90) near += (1 - dd / 90) * o.v / 80; }
  set(snd.pack.g.gain, Math.min(0.22, near * 0.035), 0.15); set(snd.pack.f.frequency, 500 + Math.min(1, near / 5) * 900, 0.2);
  set(snd.crowd.g.gain, 0.02 + (people ? people.cheer : 0) * 0.14, 0.3); set(snd.rain.g.gain, env.rain * 0.09, 0.4);
}
function updateHud(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.2;
  $('#sessName').textContent = SESS[sim.type]; $('#sessTrack').textContent = TRACKS[S.sel].name;
  const fb = $('#flagBox'); let cl = '', ft = '', ck = '';
  if (sim.type === 'race') {
    const lead = sim.order[0]; ck = sim.phase === 'grid' ? 'Grille de départ' : sim.phase === 'boarding' ? 'En voiture !' : sim.phase === 'lights' ? 'Feux…' : `Tour ${Math.min(sim.o.laps, Math.max(1, lead.laps + 1))} / ${sim.o.laps}`;
    if (sim.flag) { cl = 'chk'; ft = 'ARRIVÉE'; } else if (sim.vsc) { cl = 'yellow'; ft = 'VOITURE DE SÉCURITÉ VIRTUELLE'; } else if (sim.haz.length) { cl = 'yellow'; ft = 'DRAPEAU JAUNE'; } else if (sim.phase === 'green') { cl = 'green'; ft = 'PISTE LIBRE'; }
  } else { const m = Math.floor(sim.clock / 60), s = Math.floor(sim.clock % 60); ck = m + ':' + (s < 10 ? '0' : '') + s; if (sim.flag) { cl = 'chk'; ft = 'FIN'; } else if (sim.haz.length) { cl = 'yellow'; ft = 'DRAPEAU JAUNE'; } else { cl = 'green'; ft = 'PISTE LIBRE'; } }
  $('#clock').textContent = ck; fb.className = cl; fb.textContent = ft;
  const lead = sim.order[0]; let h = '';
  sim.order.forEach((c, i) => {
    const out = c.state === 'out' || c.removed, pit = c.state === 'pitin' || c.state === 'box' || c.state === 'pitout' || c.state === 'garage';
    h += `<div class="trow${c.i === selCar ? ' sel' : ''}${c.e.id === S.fav ? ' fav' : ''}${out ? ' out' : ''}" data-ci="${c.i}"><span class="p">${i + 1}</span><span class="bar" style="background:${c.e.c1}"></span><span class="nm">${c.e.id === S.fav ? '★ ' : ''}${esc(c.e.name)}</span><span class="gap">${gapStr(c, lead, i)}</span><span class="ty ${out ? 'out' : pit ? 'pit' : 'c' + c.tyre}">${out ? '✕' : pit ? 'PIT' : c.tyre}</span></div>`;
  });
  $('#tower').innerHTML = h;
  const c = sim.cars[selCar], e = c.e, stt = { garage: 'Au garage', grid: 'Sur la grille', track: 'En piste', pitin: 'Entrée des stands', box: 'Arrêt au stand', pitout: 'Sortie des stands', spin: 'Tête-à-queue !', out: 'Abandon' }[c.state];
  $('#card').innerHTML = `<div class="hd"><div class="num" style="background:${e.c1}">${e.num}</div><div><div class="nm">${esc(e.name)}${e.id === S.fav ? ' ★' : ''}</div><div class="mod">${CAR_TYPES.find(t => t.id === e.type).name} · ${stt}</div></div></div>
  <div class="kv"><div><span>Position</span><b>P${c.pos}</b></div><div><span>Vitesse</span><b>${Math.round(c.v * 3.6)} km/h</b></div><div><span>Dernier tour</span><b>${fmt(c.last)}</b></div><div><span>Meilleur tour</span><b>${fmt(c.best)}</b></div><div><span>Pneus</span><b>${{ S: 'Tendres', M: 'Médiums', H: 'Durs', P: 'Pluie' }[c.tyre]} ${Math.round((1 - Math.min(1, c.wear)) * 100)}%</b></div><div><span>Points</span><b>${e.points}</b></div></div><div class="dmg"><i style="width:${Math.round(Math.min(1, c.damage) * 100)}%"></i></div>${sim.type === 'race' && sim.phase === 'grid' && e.id !== S.fav ? `<button class="betBtn">★ Miser ${STAKE} 🪙 sur ${esc(e.name)}</button>` : ''}`;
  // événements
  const evs = sim.events, start = lastEv ? evs.indexOf(lastEv) + 1 : 0, tk = $('#ticker');
  for (let i = start; i < evs.length; i++) {
    const ev = evs[i]; if (ev.type === 'start') big('DÉPART !'); else if (ev.type === 'win') { big('🏁 ' + esc(ev.car.e.name), 'remporte la course'); people.cheer = 1; }
    if (ev.type === 'crash' || ev.type === 'out') thud(0.5); else if (ev.type === 'spin') thud(0.2);
    if (ev.type === 'start' || ev.type === 'lead' || ev.type === 'crash' || ev.type === 'out') people.cheer = Math.max(people.cheer, 0.7);
    const d = document.createElement('div'); d.className = 'tk ' + ev.type; d.textContent = ev.text; tk.appendChild(d); setTimeout(() => d.remove(), 6500); while (tk.children.length > 5) tk.firstChild.remove();
  }
  if (evs.length) lastEv = evs[evs.length - 1];
  const L = $('#lights'); L.classList.toggle('show', sim.phase === 'lights'); [...L.children].forEach((el, i) => el.classList.toggle('on', i < sim.lights));
  $('#goBtn').classList.toggle('hidden', !(sim.type === 'race' && sim.phase === 'grid'));
  if (sim.done && !resultsShown) { resultsShown = true; setTimeout(showResults, sim.type === 'race' ? 3500 : 800); }
}
function big(t, sub) { const b = $('#bigmsg'); b.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

function showResults() {
  if (mode !== 'session' || !sim.done) return;
  const res = sim.results(), R = $('#results'); let h = `<h2>${SESS[sim.type]} — ${esc(TRACKS[S.sel].name)}</h2>`;
  if (sim.type === 'race') {
    if (!sim.scored) {
      sim.scored = true; res.forEach((r, i) => { const e = S.entries[r.id]; if (i < POINTS.length && !(r.out && !r.finished)) e.points += POINTS[i]; if (i === 0) e.wins = (e.wins || 0) + 1; });
      if (sim.fastest) S.entries[sim.fastest.car.e.id].points += 1;
      { const fi = res.findIndex(r => r.id === S.fav), r = res[fi], ok = fi >= 0 && !(r.out && !r.finished), gain = !ok ? 0 : fi === 0 ? 200 : fi === 1 ? 100 : fi === 2 ? 60 : fi < 10 ? STAKE : 0; if (fi >= 0) { S.coins = Math.max(0, S.coins - STAKE + gain); sim.bet = { fi, ok, net: gain - STAKE, refill: S.coins < STAKE }; if (S.coins < STAKE) S.coins = 60; } }
      S.champ.results[S.sel] = { top: res.slice(0, 3).map(r => r.id), winner: res[0].name }; save();
    }
    if (sim.bet) { const b = sim.bet; h += `<div class="bet">🎟️ Ta mise de ${STAKE} 🪙 sur ★ ${esc(S.entries[S.fav].name)} : ${b.ok ? 'P' + (b.fi + 1) : 'abandon'} → <b>${b.net >= 0 ? '+' : ''}${b.net} 🪙</b> · Solde : <b>${S.coins} 🪙</b>${b.refill ? ' (la banque t\'offre 60 🪙 pour repartir)' : ''}</div>`; }
    h += `<div class="pod">${res.slice(0, 3).map((r, i) => `<div>${['🥇', '🥈', '🥉'][i]} ${esc(r.name)}<small>+${POINTS[i]} pts</small></div>`).join('')}</div>`;
    h += `<div class="scroll"><table><tr><th>Pos</th><th>Pilote</th><th class="r">Tours</th><th class="r">Meilleur tour</th><th class="r">Arrêts</th><th class="r">Pts</th></tr>` + res.map((r, i) => `<tr class="${r.id === S.fav ? 'fav' : ''}"><td>${r.out && !r.finished ? 'ABD' : i + 1}</td><td>${esc(r.name)}</td><td class="r">${r.laps}</td><td class="r">${fmt(r.best)}${sim.fastest && sim.fastest.car.e.id === r.id ? ' 🟣' : ''}</td><td class="r">${r.pits}</td><td class="r">${i < POINTS.length && !(r.out && !r.finished) ? POINTS[i] : ''}</td></tr>`).join('') + '</table></div>';
    const next = S.champ.results.findIndex(r => !r);
    h += `<div class="btns"><button class="ghost" id="rClose">Regarder la piste</button><button class="ghost" id="rMenu">Menu</button>${next >= 0 ? `<button class="cta" id="rNext">Circuit suivant ▶</button>` : `<button class="cta" id="rMenu2">Voir le champion 🏆</button>`}</div>`;
  } else {
    if (sim.type === 'quali') weekendGrid = res.map(r => r.id).filter(id => id < entries.length).map(id => entries.findIndex(e => e.id === id));
    h += `<div class="scroll"><table><tr><th>Pos</th><th>Pilote</th><th class="r">Meilleur tour</th><th class="r">Écart</th></tr>` + res.map((r, i) => `<tr class="${r.id === S.fav ? 'fav' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td class="r">${fmt(r.best)}</td><td class="r">${r.best && i ? '+' + (r.best - res[0].best).toFixed(3) : ''}</td></tr>`).join('') + '</table></div>';
    h += `<div class="btns"><button class="ghost" id="rClose">Regarder la piste</button><button class="ghost" id="rMenu">Menu</button><button class="cta" id="rNext">${sim.type === 'practice' ? 'Qualifications ▶' : 'Vers la grille ▶'}</button></div>`;
  }
  R.innerHTML = h; R.classList.remove('hidden');
  const cur = sim.type;
  $('#rClose').onclick = () => R.classList.add('hidden');
  ($('#rMenu') || {}).onclick = () => openMenu(); if ($('#rMenu2')) $('#rMenu2').onclick = () => openMenu('classement');
  if ($('#rNext')) $('#rNext').onclick = () => { if (cur === 'race') { S.sel = S.champ.results.findIndex(r => !r); save(); weekendGrid = null; startSession('practice'); } else startSession(cur === 'practice' ? 'quali' : 'race'); };
}

// ---------- flux ----------
function startSession(type) {
  mode = 'session'; $('#menu').classList.add('hidden'); $('#hud').classList.remove('hidden');
  if (type === 'practice') { const w = S.settings.weather; env.auto = w === 'variable'; env.rainT = w === 'pluie' ? 0.8 : 0; env.autoT = 40 + Math.random() * 60; $('#autoW').checked = env.auto; $('#rain').value = env.rainT * 100; }
  setup(type, false); paused = false; $('#bPause').textContent = '⏸'; setSpeed(1); hudT = 0;
  setCam(type === 'race' ? 'libre' : camMode === 'libre' ? 'libre' : camMode);
  if (type === 'race') { controls.target.set(45, 0, 100); camera.position.set(-20, 70, 215); }
  big(SESS[type], TRACKS[S.sel].name);
}
function openMenu(tab) { mode = 'menu'; $('#hud').classList.add('hidden'); $('#menu').classList.remove('hidden'); setCam('libre'); controls.target.set(0, 0, 15); camera.position.set(-60, 300, 470); setSpeed(1); paused = false; setup('practice', true); renderTab(tab || 'gp'); }
function setSpeed(s) { speed = s; $$('.sp').forEach(b => b.classList.toggle('on', +b.dataset.sp === s)); }

// ---------- menus ----------
let curTab = 'gp', edSel = S.fav, prev = null;
function renderTab(t) {
  curTab = t; $$('#menu nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); const el = $('#tab');
  if (t === 'gp') {
    const doneN = S.champ.results.filter(Boolean).length;
    el.innerHTML = `<h2>Calendrier — ${doneN}/7 manches disputées</h2><div class="cards">` + TRACKS.map((d, i) => { const tk = getTrack(i), mp = minimapPath(tk, 220, 110), r = S.champ.results[i];
      return `<div class="tcard glass${i === S.sel ? ' sel' : ''}" data-i="${i}"><div class="rd"><span>Manche ${i + 1} · ${d.flag} ${d.place}</span><span>${(tk.L / 1000 * 3).toFixed(2)} km</span></div><h3>${d.name}</h3><svg viewBox="0 0 220 110"><path d="${mp.d}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="7" stroke-linejoin="round"/><path d="${mp.d}" fill="none" stroke="${i === S.sel ? '#ff3b30' : '#fff'}" stroke-width="2.4" stroke-linejoin="round"/></svg><p>${d.desc}</p><div class="win">${r ? '🏆 ' + esc(r.winner) : '&nbsp;'}</div></div>`; }).join('') +
      `</div><div class="launch"><button class="cta" id="goWk">Démarrer le week-end ▶</button><button class="ghost" id="goQ">Qualifications directes</button><button class="ghost" id="goR">Course directe</button><span class="hint">${S.settings.count} voitures · ${S.settings.laps} tours · ta mise : ★ ${esc(S.entries[S.fav].name)} · 🪙 ${S.coins}</span></div>`;
    $$('.tcard').forEach(c => c.onclick = () => { S.sel = +c.dataset.i; save(); setup('practice', true); renderTab('gp'); });
    $('#goWk').onclick = () => { weekendGrid = null; startSession('practice'); }; $('#goQ').onclick = () => { weekendGrid = null; startSession('quali'); }; $('#goR').onclick = () => { weekendGrid = null; startSession('race'); };
  } else if (t === 'pilotes') {
    el.innerHTML = `<div class="pil"><div><h2>Les 40 engagés <span class="hint" style="text-transform:none;font-style:normal;font-weight:500"> — cliquez pour modifier</span></h2><div class="plist" id="plist"></div><div class="launch"><button class="ghost" id="rndCol">Couleurs aléatoires</button><button class="ghost" id="rstNames">Prénoms par défaut</button></div></div><div class="editor glass" id="editor"></div></div>`;
    renderPlist(); renderEditor();
    $('#rndCol').onclick = () => { for (let t2 = 0; t2 < 20; t2++) { const c1 = '#' + new THREE.Color().setHSL(Math.random(), 0.6 + Math.random() * 0.4, 0.3 + Math.random() * 0.35).getHexString(), c2 = '#' + new THREE.Color().setHSL(Math.random(), 0.7, Math.random() < 0.4 ? 0.92 : 0.5).getHexString(); for (const e of S.entries) if (e.team === t2) { e.c1 = c1; e.c2 = c2; e.livery = (Math.random() * 4) | 0; } } save(); renderPlist(); renderEditor(); };
    $('#rstNames').onclick = () => { S.entries.forEach((e, i) => e.name = NAMES[i]); save(); renderPlist(); renderEditor(); };
  } else if (t === 'classement') {
    const st = S.entries.slice().sort((a, b) => b.points - a.points || (b.wins || 0) - (a.wins || 0) || a.id - b.id), all = S.champ.results.every(Boolean);
    el.innerHTML = `<div class="panel glass"><h2>${all ? '🏆 Champion : ' + esc(st[0].name) : 'Classement du championnat'}</h2><p class="hint">Chaque point marqué rend le pilote un chouïa plus rapide à la course suivante… mais le hasard a toujours son mot à dire.</p><table><tr><th>Pos</th><th></th><th>Pilote</th><th>Voiture</th><th class="r">Victoires</th><th class="r">Points</th></tr>` +
      st.map((e, i) => `<tr><td>${i + 1}</td><td><span class="chip" style="display:inline-block;background:${e.c1}"></span></td><td>${e.id === S.fav ? '★ ' : ''}${esc(e.name)}</td><td>${CAR_TYPES.find(x => x.id === e.type).name}</td><td class="r">${e.wins || 0}</td><td class="r"><b>${e.points}</b></td></tr>`).join('') + `</table><div class="launch"><button class="ghost" id="rstCh">Nouveau championnat (remise à zéro)</button></div></div>`;
    $('#rstCh').onclick = () => { if (!confirm('Remettre les points et le calendrier à zéro ?')) return; S.entries.forEach(e => { e.points = 0; e.wins = 0; e.base = (Math.random() + Math.random() - 1) * 0.004; }); S.champ.results = TRACKS.map(() => null); S.sel = 0; save(); setup('practice', true); renderTab('classement'); };
  } else {
    const s = S.settings, row = (k, lbl, min, max, step, f) => `<div class="set"><label>${lbl}</label><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"><b id="v_${k}">${f(s[k])}</b></div>`;
    const fm = { count: v => v, laps: v => v, practice: v => (v / 60).toFixed(1) + ' min', quali: v => (v / 60).toFixed(1) + ' min', chaos: v => Math.round(v * 100) + ' %' };
    el.innerHTML = `<div class="panel glass"><h2>Réglages</h2>${row('count', 'Nombre de voitures', 2, 40, 1, fm.count)}${row('laps', 'Tours de course', 2, 30, 1, fm.laps)}${row('practice', 'Durée des essais libres', 30, 600, 30, fm.practice)}${row('quali', 'Durée des qualifications', 60, 600, 30, fm.quali)}${row('chaos', 'Fréquence des accidents', 0, 3, 0.1, fm.chaos)}
      <div class="set"><label>Plateau</label><select id="sC"><option value="f1">Formule 1 (toutes)</option><option value="mixte">Mixte (modèle de chaque écurie)</option></select><b></b></div>
      <div class="set"><label>Décor</label><select id="sD"><option value="ciel">Ciel réel (horizon, campagne)</option><option value="salon">Maquette sur la table basse</option></select><b></b></div>
      <div class="set"><label>Météo du week-end</label><select id="sW"><option value="sec">Sec</option><option value="variable">Variable (aléatoire)</option><option value="pluie">Pluie</option></select><b></b></div>
      <div class="set"><label>Halo lumineux (bloom)</label><input type="checkbox" id="sB" ${s.bloom ? 'checked' : ''} style="justify-self:start"><b></b></div>
      <div class="set"><label>Ombres</label><input type="checkbox" id="sS" ${s.shadows ? 'checked' : ''} style="justify-self:start"><b></b></div>
      <p class="hint">Pendant une session : molette pour zoomer jusqu'aux pilotes, clic sur une voiture pour la suivre, Espace = pause, touches 1-4 = vitesse du temps.</p></div>`;
    $('#sC').value = s.cat; $('#sC').onchange = e => { s.cat = e.target.value; save(); setup('practice', true); };
    $('#sD').value = s.decor; $('#sD').onchange = e => { s.decor = e.target.value; save(); };
    $('#sW').value = s.weather; $('#sW').onchange = e => { s.weather = e.target.value; save(); };
    $('#sB').onchange = e => { s.bloom = e.target.checked; save(); }; $('#sS').onchange = e => { s.shadows = e.target.checked; sun.castShadow = s.shadows; save(); };
    $$('.set input[type=range]').forEach(inp => inp.oninput = () => { const k = inp.dataset.k; s[k] = +inp.value; $('#v_' + k).textContent = fm[k](s[k]); save(); if (k === 'count') { clearTimeout(renderTab._t); renderTab._t = setTimeout(() => { if (mode === 'menu') setup('practice', true); }, 500); } });
  }
}
function renderPlist() { $('#plist').innerHTML = S.entries.map((e, i) => `<div class="prow${i === edSel ? ' sel' : ''}${i >= S.settings.count ? ' off' : ''}" data-i="${i}"><span class="n">${e.num}</span><span class="chip" style="background:linear-gradient(135deg,${e.c1} 55%,${e.c2} 55%)"></span><span class="nm">${esc(e.name)}</span><span class="st">${i === S.fav ? '★' : ''}</span></div>`).join(''); $$('.prow').forEach(r => r.onclick = () => { edSel = +r.dataset.i; renderPlist(); renderEditor(); }); }
function renderEditor() {
  const e = S.entries[edSel], ed = $('#editor');
  ed.innerHTML = `<canvas id="prev" width="760" height="440"></canvas>
    <div class="fld"><label>Prénom</label><input type="text" id="eName" maxlength="14" value="${esc(e.name)}"></div>
    <div class="fld"><label>Numéro</label><input type="number" id="eNum" min="0" max="99" value="${e.num}"></div>
    <div class="fld"><label>Modèle</label><div class="opts" id="eType">${CAR_TYPES.map(t => `<button data-v="${t.id}" class="${t.id === e.type ? 'on' : ''}">${t.name}</button>`).join('')}</div></div>
    <div class="fld"><label>Livrée</label><div class="opts" id="eLiv">${LIVERIES.map((t, i) => `<button data-v="${i}" class="${i === e.livery ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="fld"><label>Couleurs</label><div class="opts"><input type="color" id="eC1" value="${e.c1}" title="Carrosserie"><input type="color" id="eC2" value="${e.c2}" title="Secondaire"><input type="color" id="eC3" value="${e.c3}" title="Casque"><span class="hint">carrosserie · déco · casque</span></div></div>
    <div class="launch" style="margin-top:14px"><button id="eFav" class="${edSel === S.fav ? 'on' : ''}">★ ${edSel === S.fav ? 'C\'est mon favori' : 'Choisir comme favori'}</button><span class="hint">Écurie n°${e.team + 1} · ${e.points} pts</span></div>`;
  const upd = (full) => { save(); worldKey = ''; renderPlist(); if (full) renderEditor(); else setPreview(); clearTimeout(upd._t); upd._t = setTimeout(() => { if (mode === 'menu') setup('practice', true); }, 900); };
  $('#eName').oninput = ev => { e.name = ev.target.value || NAMES[edSel]; save(); renderPlist(); };
  $('#eNum').oninput = ev => { e.num = clamp(+ev.target.value | 0, 0, 99); upd(false); };
  $$('#eType button').forEach(b => b.onclick = () => { e.type = b.dataset.v; upd(true); }); $$('#eLiv button').forEach(b => b.onclick = () => { e.livery = +b.dataset.v; upd(true); });
  $('#eC1').oninput = ev => { e.c1 = ev.target.value; upd(false); }; $('#eC2').oninput = ev => { e.c2 = ev.target.value; upd(false); }; $('#eC3').oninput = ev => { e.c3 = ev.target.value; upd(false); };
  $('#eFav').onclick = () => { S.fav = edSel; save(); renderPlist(); renderEditor(); };
  initPreview(); setPreview();
}
function initPreview() {
  const cv = $('#prev'); if (prev) { prev.r.dispose(); }
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(1); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
  const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(30, 760 / 440, 0.1, 100); cam.position.set(4.6, 2.5, 5.4); cam.lookAt(0, 0.45, 0);
  const l = new THREE.DirectionalLight(0xffffff, 2.5); l.position.set(4, 8, 3); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); sc.add(l);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(5, 48), new THREE.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.35, metalness: 0.2 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
  prev = { r, sc, cam, car: null };
}
function setPreview() { if (!prev) return; if (prev.car) { prev.sc.remove(prev.car); disposeCar(prev.car); } prev.car = makeCar(S.entries[edSel]); prev.car.userData.beam.visible = false; prev.sc.add(prev.car); }

// ---------- entrées ----------
$$('#menu nav button').forEach(b => b.onclick = () => renderTab(b.dataset.tab));
$$('.sp').forEach(b => b.onclick = () => setSpeed(+b.dataset.sp)); $$('.cam').forEach(b => b.onclick = () => setCam(b.dataset.cam));
$('#bPause').onclick = () => { paused = !paused; $('#bPause').textContent = paused ? '▶' : '⏸'; };
$('#rain').oninput = e => { env.rainT = e.target.value / 100; }; $('#autoW').onchange = e => { env.auto = e.target.checked; };
$('#hour').oninput = e => { env.hour = +e.target.value; const h = Math.floor(env.hour) % 24, m = Math.round((env.hour % 1) * 60); $('#hourLbl').textContent = h + 'h' + (m ? (m < 10 ? '0' : '') + m : ''); };
$('#bMenu').onclick = () => openMenu(); $$('.view').forEach(b => b.onclick = () => VIEWS[b.dataset.v]()); canvas.addEventListener('pointerdown', () => { fly = null; }); canvas.addEventListener('wheel', () => { fly = null; }, { passive: true }); $('#bHelp').onclick = () => $('#help').classList.toggle('hidden'); $('#goBtn').onclick = () => { sim.startRace(); $('#goBtn').classList.add('hidden'); };
$('#card').addEventListener('pointerdown', ev => { if (ev.target.classList.contains('betBtn') && sim) { S.fav = sim.cars[selCar].e.id; save(); hudT = 0; } });
canvas.addEventListener('pointerdown', e => { if (camMode === 'pov') { pov.drag = true; pov.px = e.clientX; pov.py = e.clientY; } });
canvas.addEventListener('pointermove', e => { if (!pov.drag || camMode !== 'pov') return; pov.yaw = clamp(pov.yaw - (e.clientX - pov.px) * 0.005, -2.7, 2.7); pov.pitch = clamp(pov.pitch - (e.clientY - pov.py) * 0.004, -0.6, 0.7); pov.px = e.clientX; pov.py = e.clientY; });
addEventListener('pointerup', () => { pov.drag = false; });
canvas.addEventListener('wheel', e => { if (camMode === 'pov') { pov.fov = clamp(pov.fov + Math.sign(e.deltaY) * 4, 45, 100); e.preventDefault(); } }, { passive: false });
canvas.addEventListener('dblclick', () => { if (camMode === 'pov') { pov.yaw = 0; pov.pitch = 0; } });
$('#bSnd').onclick = () => { if (!AC) initSound(); sndOn = !sndOn; if (sndOn) AC.resume(); $('#bSnd').textContent = sndOn ? '🔊' : '🔇'; };
$('#bSkip').onclick = () => { if (!sim || sim.done) return; big('Avance rapide…'); setTimeout(() => { sim.skip(); hudT = 0; }, 60); };
$('#tower').onclick = e => { const r = e.target.closest('.trow'); if (r) { selCar = +r.dataset.ci; camInit = false; if (camMode === 'libre') setCam('suivi'); hudT = 0; } };
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || mode !== 'session') return; keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); if (e.code === 'Space') { e.preventDefault(); $('#bPause').click(); } const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0) setSpeed([1, 2, 4, 8][i]); if (e.code === 'KeyV') overview(); if (e.code === 'KeyC') { const m = ['libre', 'suivi', 'tv', 'chase', 'pov', 'tribune', 'heli']; setCam(m[(m.indexOf(camMode) + 1) % m.length]); } });
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let downX = 0, downY = 0;
canvas.addEventListener('pointerdown', e => { downX = e.clientX; downY = e.clientY; });
canvas.addEventListener('dblclick', e => {
  if (mode !== 'session' || !world) return; mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(world.group.children, false)[0]; if (!hit) return; if (camMode !== 'libre') setCam('libre');
  const off = camera.position.clone().sub(controls.target); if (off.length() > 70) off.setLength(Math.max(40, off.length() * 0.45)); const q = hit.point.clone().add(off); flyTo(hit.point.x, hit.point.y, hit.point.z, q.x, q.y, q.z);
});
canvas.addEventListener('pointerup', e => {
  if (mode !== 'session' || Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(carViews, true)[0]; if (!hit) return; let o = hit.object; while (o && o.userData.ci === undefined) o = o.parent;
  if (o) { selCar = o.userData.ci; camInit = false; if (camMode === 'libre') setCam('suivi'); hudT = 0; }
});

// ---------- boucle ----------
let scrT = 0;
function drawScreen() {
  const cv = world.screen.c, x = cv.getContext('2d'); x.fillStyle = '#0b0e15'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#e3162b'; x.fillRect(0, 0, 512, 44);
  x.fillStyle = '#fff'; x.font = 'italic 900 28px Arial'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(SESS[sim.type].toUpperCase(), 14, 23); x.textAlign = 'right'; x.font = '700 22px Arial';
  x.fillText(sim.type === 'race' ? 'TOUR ' + Math.min(sim.o.laps, Math.max(1, sim.order[0].laps + 1)) + '/' + sim.o.laps : (demo ? 'MICRO GP' : Math.floor(sim.clock / 60) + ':' + String(Math.floor(sim.clock % 60)).padStart(2, '0')), 498, 23);
  sim.order.slice(0, 6).forEach((c, i) => { const y = 62 + i * 33; x.fillStyle = i % 2 ? '#141925' : '#1a2030'; x.fillRect(0, y - 15, 512, 31); x.fillStyle = c.e.c1; x.fillRect(48, y - 11, 8, 23); x.fillStyle = '#ffd166'; x.textAlign = 'left'; x.font = '900 24px Arial'; x.fillText(i + 1, 14, y + 1); x.fillStyle = '#fff'; x.font = '700 23px Arial'; x.fillText(c.e.name, 68, y + 1); x.textAlign = 'right'; x.fillStyle = '#9fb0c8'; x.font = '600 20px Arial'; x.fillText(sim.type === 'race' ? (i ? gapStr(c, sim.order[0], i) : 'LEADER') : fmt(c.best), 498, y + 1); });
  world.screen.tex.needsUpdate = true;
}
const clock = new THREE.Clock(), H = 1 / 60;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05); T += dt; let dtSim = 0;
  if (sim && !paused) { simAcc += dt * (mode === 'menu' ? 1 : speed); let n = 0; while (simAcc >= H && n < 20) { sim.step(H); simAcc -= H; n++; } if (n === 20) simAcc = 0; dtSim = n * H; }
  updateEnv(dtSim, dt);
  if (sim) {
    updateCars(dt, dtSim); people.update(dtSim || 0, T, sim); world.update(dt, T);
    for (let i = 0; i < 5; i++) world.pods[i].material.color.setHex(i < sim.lights ? 0xff1a10 : 0x300000).multiplyScalar(i < sim.lights ? 3 : 1);
    const lead = sim.order.find(c => !c.removed && c.state !== 'garage') || sim.cars[0]; trackPos(tr, lead.s, lead.d, P); heli.update(dt, V3.set(P.x, P.y, P.z));
    if (mode === 'session') { updateHud(dt); drawMini(); } updateSound();
    scrT -= dt; if (scrT <= 0) { scrT = 1; drawScreen(); }
  }
  balloons.update(T); particles.update(dt); updateDebris(Math.min(dt * (paused ? 0 : speed), 0.1)); updateCamera(dt);
  if (S.settings.bloom) { bloom.strength = 0.12 + (1 - env.day) * 0.4; composer.render(); } else renderer.render(scene, camera);
  if (prev && mode === 'menu' && curTab === 'pilotes' && prev.car) { prev.car.rotation.y += dt * 0.6; prev.r.render(prev.sc, prev.cam); }
}
sun.castShadow = S.settings.shadows;
openMenu('gp'); frame();
setTimeout(() => { $('#loading').classList.add('fade'); }, 300);
window.__gp = { scene, renderer, get people() { return people; }, get world() { return world; }, get sim() { return sim; }, S, env, startSession, setCam, camera, controls };
