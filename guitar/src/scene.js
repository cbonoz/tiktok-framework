import * as THREE from '/node_modules/three/build/three.module.js';
import {
  NOTES, T0, LOOP, LOOPS, DURATION, BEAT,
} from '/chart.mjs';

const q = new URLSearchParams(location.search);
const QN = (k, d) => q.has(k) ? parseFloat(q.get(k)) : d;
const W = 1080, H = 1920;
const SCALE_LEN = 24;       // world units, nut -> bridge
const NUT_X = 0;
const END_X = 27;
const BOARD_HALF = 2.2;

const STR_Z = { G: -1.65, D: -0.55, A: 0.55, E: 1.65 };
const STR_R = { G: 0.04, D: 0.052, A: 0.066, E: 0.078 };
const STR_ORDER = ['G', 'D', 'A', 'E'];

const fretPos = (n) => SCALE_LEN * (1 - Math.pow(2, -n / 12));
const fretCenter = (n) => n <= 0 ? 0.55 : (fretPos(n - 1) + fretPos(n)) / 2;
const fingerPos = (note) => ({
  x: fretCenter(note.fret),
  z: STR_Z[note.string],
});

// ------------------------------------------------------------------ renderer
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 220);
// camera set per-frame in updateCamera

// ------------------------------------------------------------------ lights
scene.add(new THREE.HemisphereLight(0x9fb6ff, 0x1a1730, 0.95));

const key = new THREE.DirectionalLight(0xfff0d8, 2.15);
key.position.set(-9, 22, 14);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -22; key.shadow.camera.right = 22;
key.shadow.camera.top = 22; key.shadow.camera.bottom = -22;
key.shadow.camera.near = 1; key.shadow.camera.far = 70;
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.02;
scene.add(key);

const fill = new THREE.DirectionalLight(0x7d9bff, 0.85);
fill.position.set(16, 10, -8);
scene.add(fill);

const rim = new THREE.PointLight(0xffb347, 40, 26, 2);
rim.position.set(-4, 6, 8);
scene.add(rim);

// ------------------------------------------------------------------ guitar
const guitar = new THREE.Group();
guitar.rotation.set(QN('rx', 0.03), QN('ry', -0.95), QN('rz', 0));
guitar.position.set(QN('gx', 0), 0, QN('gz', 0));
scene.add(guitar);

function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 512, 512);
  let sd = 987654321;
  const rr = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  for (let i = 0; i < 130; i++) {
    const y = rr() * 512;
    const th = 0.6 + rr() * 2.2;
    const dark = rr() < 0.6;
    g.strokeStyle = dark ? `rgba(120,74,20,${0.05 + rr() * 0.09})` : `rgba(255,235,180,${0.06 + rr() * 0.08})`;
    g.lineWidth = th;
    g.beginPath();
    g.moveTo(-10, y);
    for (let x = 0; x <= 522; x += 32) {
      g.lineTo(x, y + Math.sin(x * 0.012 + i) * 2.2 + (rr() - 0.5) * 0.8);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
const woodTex = makeWoodTexture();
const woodMat = new THREE.MeshStandardMaterial({ color: 0xc28d2c, roughness: 0.66, metalness: 0.08, map: woodTex });
const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0xa5771f, roughness: 0.7, metalness: 0.05, map: woodTex });
const bindingMat = new THREE.MeshStandardMaterial({ color: 0xf2e5c2, roughness: 0.5, metalness: 0.05 });
const fretMat = new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.3, metalness: 0.55 });
const inlayMat = new THREE.MeshStandardMaterial({ color: 0x4a381a, roughness: 0.8 });
const pegMat = new THREE.MeshStandardMaterial({ color: 0x1e3c45, roughness: 0.5, metalness: 0.25 });

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  guitar.add(m);
  return m;
}

// fretboard body
const boardLen = END_X - NUT_X + 0.4;
mesh(new THREE.BoxGeometry(boardLen, 0.62, BOARD_HALF * 2), woodMat, (END_X + NUT_X) / 2, -0.31, 0);
// slightly darker side rail
mesh(new THREE.BoxGeometry(boardLen, 0.34, BOARD_HALF * 2 + 0.22), woodDarkMat, (END_X + NUT_X) / 2, -0.5, 0);
// cream binding strips
mesh(new THREE.BoxGeometry(boardLen, 0.1, 0.16), bindingMat, (END_X + NUT_X) / 2, 0.01, BOARD_HALF - 0.08);
mesh(new THREE.BoxGeometry(boardLen, 0.1, 0.16), bindingMat, (END_X + NUT_X) / 2, 0.01, -BOARD_HALF + 0.08);

// nut
mesh(new THREE.BoxGeometry(0.34, 0.26, BOARD_HALF * 2 + 0.1), bindingMat, -0.27, 0.13, 0);

// frets
const FRET_COUNT = 18;
for (let n = 1; n <= FRET_COUNT; n++) {
  mesh(new THREE.BoxGeometry(0.085, 0.11, BOARD_HALF * 2 - 0.06), fretMat, fretPos(n), 0.055, 0);
}

// inlays
const inlayGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.03, 28);
for (const n of [3, 5, 7, 9, 15, 17]) {
  mesh(inlayGeo, inlayMat, fretCenter(n), 0.012, 0);
}
mesh(inlayGeo, inlayMat, fretCenter(12), 0.012, -1.0);
mesh(inlayGeo, inlayMat, fretCenter(12), 0.012, 1.0);

// ---------------------------------------------------------------- headstock
const hs = new THREE.Shape();
const pts = [
  [0, 2.3], [-0.7, 2.45], [-1.1, 3.15], [-4.9, 3.55], [-7.6, 2.9],
  [-8.7, 1.6], [-8.3, 0.3], [-7.05, 0.15], [-7.6, -1.3], [-8.6, -2.2],
  [-7.5, -3.0], [-5.2, -3.05], [-1.0, -2.55], [-0.5, -2.3], [0, -2.3],
];
hs.moveTo(pts[0][0], pts[0][1]);
for (let i = 1; i < pts.length; i++) hs.lineTo(pts[i][0], pts[i][1]);
hs.lineTo(0, 2.3);
const hsGeo = new THREE.ExtrudeGeometry(hs, {
  depth: 0.42, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.08, bevelSegments: 2, curveSegments: 4,
});
hsGeo.rotateX(-Math.PI / 2);
const headstock = mesh(hsGeo, woodMat, 0, -0.42, 0);
headstock.castShadow = true;

// tuning pegs + posts
const PEGS = {
  G: { x: -1.95, z: -2.62 },
  D: { x: -4.35, z: -2.55 },
  A: { x: -3.25, z: 2.62 },
  E: { x: -5.65, z: 2.58 },
};
for (const s of STR_ORDER) {
  const p = PEGS[s];
  mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 20), pegMat, p.x, 0.14, p.z);
  const key = mesh(new THREE.BoxGeometry(0.5, 0.5, 1.05), pegMat, p.x - 0.1, 0.06, p.z + (p.z > 0 ? 0.42 : -0.42));
  key.rotation.y = p.z > 0 ? -0.35 : 0.35;
  key.rotation.x = 0.25;
}

// ------------------------------------------------------------------ strings
function segment(a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 12);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  m.castShadow = true;
  guitar.add(m);
  return m;
}

const stringBaseColor = new THREE.Color(0xa8853f);
const stringActiveColor = new THREE.Color(0xffe159);
const stringMats = {};
const stringMeshes = {};
const STRING_Y = 0.36;
for (const s of STR_ORDER) {
  const mat = new THREE.MeshStandardMaterial({
    color: stringBaseColor.clone(), roughness: 0.34, metalness: 0.55,
    emissive: stringActiveColor.clone(), emissiveIntensity: 0,
  });
  stringMats[s] = mat;
  const z = STR_Z[s];
  const neckStr = segment(
    new THREE.Vector3(0.0, STRING_Y, z),
    new THREE.Vector3(END_X, STRING_Y, z),
    STR_R[s], mat,
  );
  stringMeshes[s] = neckStr;
  // headstock string to its peg
  segment(
    new THREE.Vector3(-0.2, STRING_Y, z),
    new THREE.Vector3(PEGS[s].x, 0.36, PEGS[s].z),
    STR_R[s] * 0.9, mat,
  );
}

// ------------------------------------------------------- 3D fret numbers
function textTexture(text) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.font = '600 86px "Helvetica Neue", Helvetica, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.82)';
  g.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
const numGeo = new THREE.PlaneGeometry(0.62, 0.62);
numGeo.rotateX(-Math.PI / 2);
for (let n = 1; n <= 12; n++) {
  const mat = new THREE.MeshBasicMaterial({ map: textTexture(String(n)), transparent: true, depthWrite: false, opacity: 0.62 });
  const m = new THREE.Mesh(numGeo, mat);
  m.position.set(fretPos(n) - 0.3, 0.05, -2.62);
  guitar.add(m);
}

// ------------------------------------------------------------ glow texture
function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,235,160,0.85)');
  grd.addColorStop(0.55, 'rgba(255,190,70,0.30)');
  grd.addColorStop(1, 'rgba(255,170,40,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const glowTex = makeGlowTexture();

// ------------------------------------------------------------ finger marker
const finger = new THREE.Group();
guitar.add(finger);

const fingerBodyMat = new THREE.MeshStandardMaterial({
  color: 0xfffdf4, roughness: 0.28, metalness: 0.0,
  emissive: 0xffd27a, emissiveIntensity: 0.15,
});
const fingerBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), fingerBodyMat);
fingerBody.scale.set(0.82, 1.12, 0.82);
fingerBody.position.y = 0.42;
fingerBody.castShadow = true;
finger.add(fingerBody);

const fingerTip = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), fingerBodyMat);
fingerTip.scale.set(0.85, 1.05, 0.85);
fingerTip.position.y = 0.84;
fingerTip.castShadow = true;
finger.add(fingerTip);

const fingerGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0xffb347, transparent: true, opacity: 0.4,
  blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
}));
fingerGlow.scale.set(2.5, 2.5, 1);
fingerGlow.position.y = 0.25;
finger.add(fingerGlow);

// press ring on the fretboard
const ringMat = new THREE.MeshBasicMaterial({
  color: 0xffc94a, transparent: true, opacity: 0.0, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const pressRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.62, 48), ringMat);
pressRing.rotation.x = -Math.PI / 2;
pressRing.position.y = 0.04;
finger.add(pressRing);

// ghost trail markers
const ghostCount = 5;
const ghosts = [];
for (let i = 0; i < ghostCount; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false,
  });
  const g = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 16), mat);
  g.scale.set(0.82, 1.1, 0.82);
  g.position.y = 0.44;
  g.visible = false;
  guitar.add(g);
  ghosts.push(g);
}

// warm point light that follows the finger
const fingerLight = new THREE.PointLight(0xffc95e, 10, 9, 2);
guitar.add(fingerLight);
fingerLight.position.set(0, 1.4, 0);

// ------------------------------------------------------------- animation math
const noteStarts = NOTES.map(n => n.t);
function easeInOut(x) {
  x = Math.max(0, Math.min(1, x));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}
function noteIndexAt(tt) {
  let lo = 0, hi = notesStartLen();
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (noteStarts[mid] <= tt) lo = mid + 1; else hi = mid;
  }
  return lo - 1;
}
function notesStartLen() { return NOTES.length; }

function fingerAt(tt) {
  const i = noteIndexAt(tt);
  if (i < 0) {
    const p = fingerPos(NOTES[0]);
    return { x: p.x, z: p.z };
  }
  const cur = NOTES[i];
  const curP = fingerPos(cur);
  if (i === 0) return curP;
  const prevP = fingerPos(NOTES[i - 1]);
  const moveStart = cur.t - 0.085;
  const moveEnd = cur.t - 0.005;
  const k = easeInOut((tt - moveStart) / (moveEnd - moveStart));
  return {
    x: prevP.x + (curP.x - prevP.x) * k,
    z: prevP.z + (curP.z - prevP.z) * k,
  };
}

function activeState(tt) {
  let best = null;
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (n.t > tt + 0.02) break;
    if (tt >= n.t - 0.015 && tt <= n.t + n.dur + 0.14) {
      const attack = Math.min(1, Math.max(0, (tt - (n.t - 0.015)) / 0.035));
      const relStart = n.t + n.dur;
      let env = attack;
      if (tt > relStart) env *= Math.max(0, 1 - (tt - relStart) / 0.14);
      best = { note: n, env, since: tt - n.t };
    }
  }
  return best;
}

// ------------------------------------------------------------------ camera
const camTarget = new THREE.Vector3();
function updateCamera(t) {
  const sway = QN('sway', 1);
  camera.position.set(
    QN('cx', 1.6) + Math.sin(t * 0.17) * 0.55 * sway,
    QN('cy', 32.2) + Math.sin(t * 0.11 + 1.0) * 0.55 * sway,
    QN('cz', 29.2) + Math.sin(t * 0.13 + 2.0) * 0.65 * sway,
  );
  camTarget.set(QN('tx', 0.5) + Math.sin(t * 0.09 + 0.5) * 0.3 * sway, QN('ty', 0), QN('tz', 0.8));
  camera.lookAt(camTarget);
}

// ------------------------------------------------------------------ 3D update
function updateScene(t) {
  updateCamera(t);

  // finger + ghosts
  const pos = fingerAt(t);
  finger.position.set(pos.x, 0.0, pos.z);
  const act = activeState(t);
  if (act) {
    const pulse = Math.exp(-Math.max(0, act.since) * 16);
    const press = 1 - 0.09 * pulse; // dip when plucking
    fingerBodyMat.emissiveIntensity = 0.12 + act.env * 0.22 + pulse * 0.25;
    finger.scale.set(1, press, 1);
    pressRing.material.opacity = 0.16 + 0.42 * act.env;
    const rs = 1 + 0.35 * pulse;
    pressRing.scale.set(rs, rs, rs);
    fingerGlow.material.opacity = 0.22 + 0.22 * act.env + 0.15 * pulse;
    fingerLight.intensity = 5 + 9 * act.env + 8 * pulse;
  } else {
    fingerBodyMat.emissiveIntensity = 0.12;
    finger.scale.set(0.94, 0.94, 0.94);
    pressRing.material.opacity = 0;
    fingerGlow.material.opacity = 0.1;
    fingerLight.intensity = 3;
  }
  fingerLight.position.set(pos.x, 1.8, pos.z);

  for (let i = 0; i < ghostCount; i++) {
    const gt = t - 0.028 * (i + 1);
    const gp = fingerAt(gt);
    const g = ghosts[i];
    g.position.set(gp.x, 0.0, gp.z);
    const actG = activeState(gt);
    const moving = Math.abs(gp.x - pos.x) + Math.abs(gp.z - pos.z) > 0.01;
    g.visible = moving && !!actG;
    g.material.opacity = actG ? 0.34 * (1 - i / ghostCount) * (0.4 + 0.6 * actG.env) : 0;
  }

  // strings
  const activeStr = act ? act.note.string : null;
  for (const s of STR_ORDER) {
    const mat = stringMats[s];
    let k = 0;
    if (act) {
      if (s === activeStr) k = 0.25 + 0.75 * act.env;
      else k = 0.12 * act.env;
    }
    mat.emissiveIntensity = k * 1.85;
    mat.color.copy(stringBaseColor).lerp(stringActiveColor, Math.min(0.9, k * 1.1));
  }
}

// ------------------------------------------------------------------ overlay
const tabLines = document.getElementById('tab-lines');
const tabNotes = document.getElementById('tab-notes');
const playhead = document.getElementById('playhead');

const TAB_LINE_Y = { G: 44, D: 100, A: 156, E: 212 };
const TAB_PAD_X = 52;
const PPS = 182;          // pixels per second for scrolling tab
const PLAY_X = 210;       // playhead x inside #tab

for (const s of STR_ORDER) {
  const lab = document.createElement('div');
  lab.className = 'tab-label';
  lab.textContent = s;
  lab.style.top = (TAB_LINE_Y[s] - 13) + 'px';
  tabLines.appendChild(lab);
  const line = document.createElement('div');
  line.className = 'tab-line';
  line.style.top = (TAB_LINE_Y[s] - 1) + 'px';
  tabLines.appendChild(line);
}
playhead.style.left = (PLAY_X - 2) + 'px';

const noteEls = NOTES.map((n) => {
  const el = document.createElement('div');
  el.className = 'tnote';
  el.textContent = String(n.fret);
  el.style.top = TAB_LINE_Y[n.string] + 'px';
  tabNotes.appendChild(el);
  return el;
});

const titleEl = document.getElementById('title');

function updateOverlay(t) {
  // title fade-in
  titleEl.style.opacity = Math.min(1, Math.max(0, t / 0.5)).toFixed(3);

  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    const x = PLAY_X + (n.t - t) * PPS;
    const el = noteEls[i];
    if (x < 62 || x > 930) { el.style.display = 'none'; continue; }
    el.style.display = 'block';
    el.style.left = x.toFixed(1) + 'px';
    const active = t >= n.t && t < n.t + n.dur;
    if (active) {
      el.style.color = '#ffdc45';
      el.style.fontWeight = '700';
      el.style.opacity = '1';
      el.style.textShadow = '0 0 18px rgba(255,220,69,0.85)';
      el.style.transform = 'translate(-50%, -50%) scale(1.22)';
    } else if (t >= n.t + n.dur) {
      const past = t - (n.t + n.dur);
      el.style.color = 'rgba(255,255,255,0.8)';
      el.style.fontWeight = '500';
      el.style.opacity = Math.max(0.12, 0.45 - past * 0.4).toFixed(2);
      el.style.textShadow = 'none';
      el.style.transform = 'translate(-50%, -50%) scale(1)';
    } else {
      const soon = Math.max(0, 1 - (n.t - t) / 1.2);
      el.style.color = `rgba(255,255,255,${(0.42 + 0.34 * soon).toFixed(2)})`;
      el.style.fontWeight = '500';
      el.style.opacity = '1';
      el.style.textShadow = 'none';
      el.style.transform = 'translate(-50%, -50%) scale(1)';
    }
  }
}

// ------------------------------------------------------------------ API
function renderAt(t) {
  updateScene(t);
  updateOverlay(t);
  renderer.render(scene, camera);
}
window.renderAt = renderAt;
window.DURATION = DURATION;

// debug: ?t=12.3 render a single still
renderAt(q.has('t') ? parseFloat(q.get('t')) : 0);
window.__READY__ = true;
