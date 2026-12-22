import * as THREE from './three.module.js';
import { GLTFLoader } from './jsm/loaders/GLTFLoader.js';

const canvas = document.getElementById('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);

function studioEnv() {
  const W = 512, H = 256, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.42, '#eef3f8');
  grd.addColorStop(0.60, '#cfd9e3'); grd.addColorStop(1, '#93a0ad');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const blob = (x, y, r, col, a) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(' + col + ',' + a + ')'); rg.addColorStop(1, 'rgba(' + col + ',0)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  blob(110, 52, 128, '255,255,255', 1);
  blob(370, 34, 108, '240,250,255', 0.95);
  blob(300, 196, 150, '150,170,192', 0.55);
  const tex = new THREE.CanvasTexture(cv);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  pm.dispose(); tex.dispose();
  return env;
}
const LITE = /(?:^|[?&])lite=1/.test(location.search);
scene.environment = LITE ? null : studioEnv();

scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x93a3b3, 0.5));
const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(2.4, 4.2, 3.4); scene.add(key);
const fill = new THREE.DirectionalLight(0xe6f0f8, 0.45); fill.position.set(-2.6, 1.6, 3.0); scene.add(fill);
const rim = new THREE.DirectionalLight(0x8fe6ff, 0.9); rim.position.set(-1.6, 2.4, -3.2); scene.add(rim);

const GLOW = /glow|eye|smile|ear_light|antenna_tip|inner|light/i;
const VISOR = /visor/i;
const BODY = LITE ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.08 }) : new THREE.MeshPhysicalMaterial({
  vertexColors: true, color: 0xffffff, roughness: 0.35, metalness: 0.1,
  clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 1.15
});
const GLASS = new THREE.MeshPhysicalMaterial({
  color: 0x07121e,
  vertexColors: true, color: 0xffffff, roughness: 0.06, metalness: 0.2,
  clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.6,
  transparent: true, opacity: 0.92, depthWrite: false
});
const NEON = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true });

const QS = new URLSearchParams(location.search);
if (QS.get('flip')==='1') window.__FLIPX = true;
const nodes = {};
let faceMesh = null, faceMat = null, faceMouth = -1;
let model = null;
const group = new THREE.Group();
scene.add(group);

new GLTFLoader().load('./rovy.glb', (gltf) => {
  model = gltf.scene;
  model.traverse((o) => {
    if (o.name) nodes[o.name] = o;
    if (o.isMesh) {
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const n = o.name || '';
      if (GLOW.test(n)) { o.material = NEON; o.renderOrder = 3; }
      else if (VISOR.test(n)) o.material = GLASS;
      else o.material = BODY;
    }
  });
  model.rotation.x = -Math.PI / 2;
  if (window.__FLIPX) model.scale.x = -1;
  group.add(model);

  faceMat = new THREE.MeshBasicMaterial({ map: faceTexture(0), transparent: true, depthWrite: false, toneMapped: false });
  const faceGeo = new THREE.PlaneGeometry(1.10, 0.70);
  faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.set(0.02, 2.70, 0.53);
  faceMesh.renderOrder = 6;
  group.add(faceMesh);

  ['eye','smile'].forEach((n) => { if (nodes[n]) nodes[n].visible = false; });
  const LET = /^(R_vertical|R_top|R_mid|R_diag|O_side|O_top|O_bottom|V_left|V_right|Y_left|Y_right|Y_stem)$/;
  const letMat = new THREE.MeshBasicMaterial({ color: 0xeaf8f5, depthTest: false, transparent: true, toneMapped: false });
  Object.keys(nodes).forEach((n) => {
    if (!LET.test(n)) return;
    const o = nodes[n];
    o.visible = false;
  });
  const wmMat = new THREE.MeshBasicMaterial({ map: wordmarkTexture(), transparent: true, depthWrite: false, toneMapped: false });
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.37), wmMat);
  wm.position.set(0, 1.63, 0.50);
  wm.renderOrder = 5;
  group.add(wm);
  group.updateMatrixWorld(true);
  const mir = new THREE.Matrix4().makeScale(-1, 1, 1);
  ['hand','thumb'].forEach((n) => {
    const o = nodes[n]; if (!o || window.__FLIPX) return;
    const c = o.clone(true);
    c.matrixAutoUpdate = false;
    c.matrix.copy(mir).multiply(o.matrixWorld);
    c.traverse((m) => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.side = THREE.DoubleSide; } });
    group.add(c);
  });
  window.__face = (m, closed) => { if (faceMat) { faceMat.map.dispose(); faceMat.map = faceTexture(m, closed); faceMat.needsUpdate = true; faceMouth = m; } };
  fit();
  window.__ready = true;
}, undefined, (e) => { window.__err = String(e); });


// ---- face + wordmark overlays drawn to match the reference sticker ----
function faceTexture(mouth, closed) {
  const W = 512, H = 320, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#00d4ff'; g.fillStyle = '#00d4ff';
  g.shadowColor = '#38e6ff'; g.shadowBlur = 18;
  // two crescent eyes
  const eye = (cx, cy, w, h, rot) => {
    g.save(); g.translate(cx, cy); g.rotate(rot);
    g.lineWidth = 24; g.lineCap = 'round';
    if (closed) { g.beginPath(); g.arc(0, -h * 0.5, h * 1.15, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
    else { g.beginPath(); g.arc(0, 0, h, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    g.restore();
  };
  eye(160, 128, 52, 34, 0.14);
  eye(352, 128, 52, 34, -0.14);
  // smile
  g.lineWidth = 22; g.lineCap = 'round';
  g.beginPath();
  g.arc(256, 176, 72 + mouth * 8, Math.PI * (0.18 - mouth * 0.06), Math.PI * (0.82 + mouth * 0.06));
  g.stroke();
  if (mouth > 0.02) {
    g.beginPath();
    g.ellipse(256, 232, 34 + mouth * 8, 10 + mouth * 26, 0, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wordmarkTexture() {
  const W = 1024, H = 512, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#eaf8f5';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 225px "Helvetica Neue", Helvetica, Arial, sans-serif';
  const word = 'ROVY';
  const sp = 40;
  const widths = word.split('').map((c) => g.measureText(c).width);
  const total = widths.reduce((s, w) => s + w, 0) + sp * (word.length - 1);
  let x = W / 2 - total / 2;
  word.split('').forEach((c, i) => {
    g.fillText(c, x + widths[i] / 2, H / 2 + 6);
    x += widths[i] + sp;
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const box = new THREE.Box3();
const size = new THREE.Vector3(1, 1, 1), center = new THREE.Vector3();

function fit() {
  box.setFromObject(group);
  box.getSize(size); box.getCenter(center);
  const h = Math.max(size.y, 0.001);
  const TAN = Math.tan((camera.fov * Math.PI) / 360);
  const dH = h / (2 * TAN);
  const dW = Math.max(size.x, size.z) / (2 * TAN * camera.aspect);
  const Z = window.__ROVY_ZOOM || 0.82;
  const dist = Math.max(dH, dW) * 1.22 * Z;
  camera.position.set(center.x, center.y + h * 0.10, center.z + dist);
  camera.lookAt(center.x, center.y + h * 0.12, center.z);
  window.__info = { size: size.toArray(), center: center.toArray(), dist: dist };
}

function resize() {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  renderer.setPixelRatio(/(?:^|[?&])lite=1/.test(location.search) ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (window.__ready) fit();
}
window.addEventListener('resize', resize);
resize();

const S = { t: 0, amp: 0, walk: 0, listen: 0 };
const base = {};
function remember() {
  ['torso', 'head', 'neck', 'antenna_stem', 'L_thigh', 'R_thigh', 'L_shin', 'R_shin',
   'L_foot', 'R_foot', 'L_shoulder', 'R_shoulder', 'arm', 'chest_glow', 'ear_light', 'smile', 'eye'].forEach((n) => {
    const o = nodes[n];
    if (o) base[n] = { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() };
  });
}
const ease = (a, b, k, dt) => a + (b - a) * Math.min(1, k * dt);

function update(dt) {
  S.t += dt;
  const t = S.t, amp = S.amp, walk = S.walk, listen = S.listen;
  if (nodes.torso && base.torso) {
    nodes.torso.position.y = base.torso.p.y + Math.sin(t * 1.6) * size.y * 0.0022;
  }
  if (nodes.head && base.head) {
    nodes.head.rotation.z = ease(nodes.head.rotation.z, Math.sin(t * 0.9) * 0.035, 4, dt);
    nodes.head.rotation.y = ease(nodes.head.rotation.y, Math.sin(t * 0.55) * 0.10, 3, dt);
  }
  if (nodes.antenna_stem && base.antenna_stem) {
    nodes.antenna_stem.rotation.z = base.antenna_stem.r.z + Math.sin(t * 2.4) * 0.10;
  }
  const phase = t * 7.0;
  if (nodes.L_thigh && base.L_thigh) nodes.L_thigh.rotation.x = base.L_thigh.r.x + Math.sin(phase) * 0.45 * walk;
  if (nodes.R_thigh && base.R_thigh) nodes.R_thigh.rotation.x = base.R_thigh.r.x - Math.sin(phase) * 0.45 * walk;
  if (nodes.L_shin && base.L_shin) nodes.L_shin.rotation.x = base.L_shin.r.x + Math.max(0, Math.sin(phase + 1.2)) * 0.5 * walk;
  if (nodes.R_shin && base.R_shin) nodes.R_shin.rotation.x = base.R_shin.r.x - Math.max(0, Math.sin(phase + 1.2)) * 0.5 * walk;
  if (nodes.L_shoulder && base.L_shoulder) nodes.L_shoulder.rotation.x = base.L_shoulder.r.x - Math.sin(phase) * 0.35 * walk;
  if (nodes.R_shoulder && base.R_shoulder) nodes.R_shoulder.rotation.x = base.R_shoulder.r.x + Math.sin(phase) * 0.35 * walk;
  group.position.y = Math.abs(Math.sin(phase)) * 0.01 * walk * size.y * 0.1;

  const boost = 1 + listen * 0.9 + amp * 0.6;
  ['chest_glow', 'eye', 'smile', 'ear_light', 'antenna_tip', 'chest_inner'].forEach((n) => {
    const o = nodes[n];
    if (o && o.material && o.material.color) {
      const c = 0.75 + 0.25 * boost;
      o.material.color.setScalar(Math.min(1.6, c));
    }
  });
  if (faceMat) {
    const m = amp > 0.02 ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 13.5) * Math.sin(t * 7.3)) * amp : 0;
    if (Math.abs(m - faceMouth) > 0.07) { faceMat.map.dispose(); faceMat.map = faceTexture(m); faceMat.needsUpdate = true; faceMouth = m; }
    const g2 = 0.85 + 0.35 * (listen * 0.8 + amp);
    faceMat.color.setScalar(Math.min(1.5, g2));
  }
}

let running = false, last = 0;
function frame(ts) {
  if (!running) return;
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
  last = ts;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
window.__start = () => { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } };
window.__stop = () => { running = false; };
window.__cap = (dt) => { update(dt); renderer.render(scene, camera); };
const smooth = (x) => x * x * (3 - 2 * x);
window.__demo = (dur) => {
  const t0 = performance.now();
  const seg = (a, b) => smooth(Math.max(0, Math.min(1, (performance.now() - t0) / 1000 - a) / (b - a)));
  const step = () => {
    const t = (performance.now() - t0) / 1000;
    S.walk = seg(3.2, 4.0) * (1 - seg(6.6, 7.4));
    S.listen = seg(7.2, 7.9) * (1 - seg(9.0, 9.6));
    S.amp = seg(9.4, 10.0) * (1 - seg(12.4, 13.0));
    update(1 / 60);
    renderer.render(scene, camera);
    if (t < dur) requestAnimationFrame(step); else window.__demoDone = true;
  };
  requestAnimationFrame(step);
};
window.__record = (dur) => {
  const stream = renderer.domElement.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 8000000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = async () => {
    const blob = new Blob(chunks, { type: 'video/webm' });
    try { const r = await fetch('/save', { method: 'POST', body: blob }); window.__saved = await r.text(); }
    catch (e) { window.__err = String(e); }
  };
  rec.start();
  window.__demo(dur);
  setTimeout(() => { try { rec.stop(); } catch (e) { window.__err = String(e); } }, (dur + 0.6) * 1000);
  return true;
};
window.__setAngle = (a) => {
  if (!window.__ready) return;
  const d = window.__info.dist;
  if (a === 'front') camera.position.set(center.x, center.y + size.y * 0.05, center.z + d);
  if (a === 'q34') camera.position.set(center.x + d * 0.62, center.y + size.y * 0.10, center.z + d * 0.78);
  if (a === 'side') camera.position.set(center.x + d * 0.98, center.y + size.y * 0.05, center.z + d * 0.12);
  camera.lookAt(center.x, center.y, center.z);
  renderer.render(scene, camera);
};
window.__letters = () => {
  const out = {};
  ['R_vertical','R_top','R_mid','R_diag','O_side','V_left','V_right','Y_left','Y_stem'].forEach((n) => {
    const o = nodes[n];
    if (o) { const p = new THREE.Vector3(); o.getWorldPosition(p); out[n] = [p.x.toFixed(3), p.y.toFixed(3), p.z.toFixed(3)]; }
  });
  return out;
};
window.__zoom = (t) => {
  const d = window.__info.dist;
  camera.position.set(center.x, center.y + size.y * t, center.z + d * 0.35);
  camera.lookAt(center.x, center.y + size.y * t, center.z);
  renderer.render(scene, camera);
};
window.__az = (deg) => {
  const r = deg * Math.PI / 180, d = window.__info.dist;
  camera.position.set(center.x + Math.sin(r) * d, center.y + size.y * 0.05, center.z + Math.cos(r) * d);
  camera.lookAt(center.x, center.y, center.z);
  renderer.render(scene, camera);
};
window.__set = (o) => { Object.assign(S, o); };
window.__names = () => Object.keys(nodes);
const waitReady = setInterval(() => { if (window.__ready) { clearInterval(waitReady); remember(); window.__start(); } }, 100);

window.__set = (o) => { if (o.amp !== undefined) S.amp = o.amp; if (o.walk !== undefined) S.walk = o.walk; if (o.listen !== undefined) S.listen = o.listen; };
window.__cam = (az, zoom) => {
  if (!window.__ready) return;
  const d = window.__info.dist * (zoom || 1), th = (az || 0) * Math.PI / 180;
  camera.position.set(center.x + Math.sin(th) * d, center.y + size.y * 0.06, center.z + Math.cos(th) * d);
  camera.lookAt(center.x, center.y + size.y * 0.01, center.z);
};

window.__burst = (N, fps) => new Promise(async (res) => {
  const dt = 1 / fps, out = [];
  const sm = (x) => x * x * (3 - 2 * x);
  const seg = (t, a, b) => sm(Math.max(0, Math.min(1, (t - a) / (b - a))));
  window.__setAngle('front');
  for (let i = 0; i < N; i++) {
    const t = i * dt;
    S.walk = seg(t, 3.0, 3.7) * (1 - seg(t, 6.3, 7.0));
    S.listen = seg(t, 7.0, 7.6) * (1 - seg(t, 8.5, 9.1));
    S.amp = seg(t, 9.0, 9.5) * (1 - seg(t, 11.3, 12.0));
    const az = 6 * Math.sin(t * 0.55), zoom = 1.0 - 0.06 * S.listen - 0.05 * S.amp;
    window.__cam(az, zoom);
    update(dt);
    renderer.render(scene, camera);
    out.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
  }
  try { const r = await fetch('/frames', { method: 'POST', body: JSON.stringify(out) }); window.__saved = await r.text(); }
  catch (e) { window.__err = String(e); }
  res(out.length);
});

window.__bust = (zoom) => {
  if (!window.__ready) return;
  const z = zoom || 1.0;
  const hx = center.x, hy = size.y * 0.76, hz = center.z;
  const d = size.y * 0.62 * z;
  camera.position.set(hx, hy + size.y * 0.02, hz + d);
  camera.lookAt(hx, hy - size.y * 0.04, hz);
};
