/**
 * MIND ARENA — Ô Ăn Quan 3D Engine (Three.js — Daylight Vietnamese Courtyard)
 *  - Sân gạch Bát Tràng nắng ấm (3 sân: 'brick' Sân gạch, 'mat' Chiếu đỏ, 'wood' Gỗ sơn mài)
 *  - 2 Ông Quan 3D (mũ cánh chuồn, áo xanh lam & đỏ son) + sỏi gốm 3D nhiều màu bóng mịn
 *  - 2 mẹt tre hứng quân ăn được + nhân vật đối thủ 3D (Tí / Chị Na / Ông Đồ) biểu cảm sống động
 *  - Bàn tay 3D di chuyển rải từng hạt kèm cánh hoa đào rơi nhẹ & bóng đổ mềm PCFSoftShadowMap
 *  - Số đếm bằng phấn trắng viết thẳng trên mặt sân + 2 mũi tên chọn hướng trực tiếp trong 3D
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

var PIT_W = 1.62;
var PIT_D = 1.76;

var CAMERA_PRESETS = {
  '3d':   { pos: new THREE.Vector3(0, 9.6, 8.8),  target: new THREE.Vector3(0, 0, -0.3), label: '3D Nghiêng' },
  'high': { pos: new THREE.Vector3(0, 12.2, 4.4), target: new THREE.Vector3(0, 0, -0.1), label: '3D Cao' },
  'top':  { pos: new THREE.Vector3(0, 13.8, 0.01), target: new THREE.Vector3(0, 0, 0),   label: 'Trên cao' }
};
var PRESET_ORDER = ['3d', 'high', 'top'];

// Exact 12-pit clockwise world centers
// 0: Left Quan | 1..5: Top Row (L->R, AI/P2) | 6: Right Quan | 7..11: Bottom Row (R->L, P1)
var PIT_POS = (function () {
  var arr = [];
  arr[0] = new THREE.Vector3(-5.05, 0, 0);
  for (var i = 0; i < 5; i++) arr[1 + i] = new THREE.Vector3((i - 2) * PIT_W, 0, -PIT_D * 0.5);
  arr[6] = new THREE.Vector3(5.05, 0, 0);
  for (var j = 0; j < 5; j++) arr[7 + j] = new THREE.Vector3((2 - j) * PIT_W, 0, PIT_D * 0.5);
  return arr;
})();

var PEBBLE_PALETTE = [0xfef3c7, 0x93c5fd, 0xfca5a5, 0x6ee7b7, 0xd6d3d1, 0xfcd34d, 0x64748b, 0xfdba74];

// ---------- Procedural Canvas Textures ----------
function makeBrickTexture() {
  var c = document.createElement('canvas'); c.width = 512; c.height = 512;
  var ctx = c.getContext('2d');
  ctx.fillStyle = '#9e472d';
  ctx.fillRect(0, 0, 512, 512);
  var tiles = 4, sz = 512 / tiles;
  for (var r = 0; r < tiles; r++) {
    for (var col = 0; col < tiles; col++) {
      var tone = (r + col) % 2 === 0 ? 10 : -8;
      var jitter = ((r * 7 + col * 13) % 11) - 5;
      var red = Math.min(255, Math.max(0, 174 + tone + jitter));
      var grn = Math.min(255, Math.max(0, 84 + tone * 0.6 + jitter * 0.5));
      var blu = Math.min(255, Math.max(0, 56 + tone * 0.5 + jitter * 0.4));
      ctx.fillStyle = 'rgb(' + red + ',' + grn + ',' + blu + ')';
      ctx.fillRect(col * sz + 4, r * sz + 4, sz - 8, sz - 8);
      // Warm clay glaze variation
      ctx.fillStyle = 'rgba(255,232,200,0.06)';
      ctx.fillRect(col * sz + 8, r * sz + 8, sz - 16, 18);
      ctx.fillStyle = 'rgba(55,22,12,0.14)';
      ctx.fillRect(col * sz + 8, (r + 1) * sz - 18, sz - 16, 12);
    }
  }
  // Dusty specks
  for (var i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,224,0.06)' : 'rgba(40,16,8,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  var tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBoardOverlayTexture(theme) {
  var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  var ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 512);

  if (theme === 'mat') {
    // Crimson festive woven mat (Chiếu đỏ)
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(24, 32, 976, 448);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 44, 952, 424);
    ctx.strokeStyle = 'rgba(253,224,71,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(52, 60, 920, 392);
    // Woven rush horizontal lines
    for (var y = 40; y < 476; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(24, y, 976, 2);
    }
  } else if (theme === 'wood') {
    // Carved warm teak lacquer board
    var g = ctx.createLinearGradient(0, 0, 1024, 512);
    g.addColorStop(0, '#5a2812');
    g.addColorStop(0.5, '#3d190c');
    g.addColorStop(1, '#5a2812');
    ctx.fillStyle = g;
    roundRectPath(ctx, 26, 36, 972, 440, 210);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.stroke();
  }

  // Chalk / gold grid outline matching exact world coordinates!
  var strokeCol = theme === 'wood' ? 'rgba(254,240,138,0.88)' : 'rgba(255,250,235,0.92)';
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // World span mapping: X [-6.2, 6.2] -> [0, 1024], Z [-3.1, 3.1] -> [0, 512]
  var toX = function (wx) { return ((wx + 6.2) / 12.4) * 1024; };
  var toY = function (wz) { return ((wz + 3.1) / 6.2) * 512; };

  var xL = toX(-PIT_W * 2.5);
  var xR = toX(PIT_W * 2.5);
  var yT = toY(-PIT_D);
  var yM = toY(0);
  var yB = toY(PIT_D);
  var rad = (PIT_D / 6.2) * 512;

  // Outer stadium outline (rectangle + left/right semi-circles!)
  ctx.beginPath();
  ctx.moveTo(xL, yT);
  ctx.lineTo(xR, yT);
  ctx.arc(xR, yM, rad, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(xL, yB);
  ctx.arc(xL, yM, rad, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
  if (theme === 'brick') {
    ctx.fillStyle = 'rgba(255,248,232,0.06)';
    ctx.fill();
  }
  ctx.stroke();

  // Middle divider
  ctx.beginPath();
  ctx.moveTo(xL, yM); ctx.lineTo(xR, yM);
  ctx.stroke();

  // Vertical pit dividers
  for (var i = 0; i <= 5; i++) {
    var gx = toX((i - 2.5) * PIT_W);
    ctx.beginPath();
    ctx.moveTo(gx, yT); ctx.lineTo(gx, yB);
    ctx.stroke();
  }

  var tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeBasketTexture() {
  var c = document.createElement('canvas'); c.width = 256; c.height = 256;
  var ctx = c.getContext('2d');
  ctx.fillStyle = '#c29252';
  ctx.fillRect(0, 0, 256, 256);
  for (var r = 10; r < 130; r += 9) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 18 === 0 ? '#9c6e33' : '#e0b776';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  var tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChalkNumberTex(text, color) {
  var c = document.createElement('canvas'); c.width = 128; c.height = 128;
  var ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  if (text) {
    ctx.font = '800 72px "Space Grotesk", "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = color || '#fffdf5';
    ctx.fillText(text, 64, 68);
  }
  var tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- 3D Builders ----------
function buildQuanFigurine(robeColor) {
  var g = new THREE.Group();
  // Tapered robe
  var robe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.42, 0.85, 16),
    new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.48, metalness: 0.08 })
  );
  robe.position.y = 0.425;
  robe.castShadow = true;
  g.add(robe);

  // Gold chest sash
  var belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.055, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.4 })
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.38;
  g.add(belt);

  // Gold collar
  var collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.1, 16),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
  );
  collar.position.y = 0.84;
  g.add(collar);

  // Head
  var head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 16),
    new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.55 })
  );
  head.position.y = 1.1;
  head.castShadow = true;
  g.add(head);

  // Beard
  var beard = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.3, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
  );
  beard.rotation.x = Math.PI;
  beard.position.set(0, 0.91, 0.23);
  g.add(beard);

  // Winged mandarin hat (mũ cánh chuồn)
  var hatMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
  var hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.26, 16), hatMat);
  hatCrown.position.y = 1.36;
  hatCrown.castShadow = true;
  g.add(hatCrown);
  var wingGeo = new THREE.BoxGeometry(0.42, 0.04, 0.12);
  var wL = new THREE.Mesh(wingGeo, hatMat); wL.position.set(-0.38, 1.32, 0); wL.rotation.z = 0.12;
  var wR = new THREE.Mesh(wingGeo, hatMat); wR.position.set(0.38, 1.32, 0); wR.rotation.z = -0.12;
  g.add(wL, wR);

  // Little happy eyes
  var eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  var eL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat); eL.position.set(-0.09, 1.13, 0.25);
  var eR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat); eR.position.set(0.09, 1.13, 0.25);
  g.add(eL, eR);

  return g;
}

function buildPottedTree(isPeach) {
  var g = new THREE.Group();
  var pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.52, 0.95, 16),
    new THREE.MeshStandardMaterial({ color: isPeach ? 0xb91c1c : 0x0f766e, roughness: 0.42 })
  );
  pot.position.y = 0.475; pot.castShadow = true; pot.receiveShadow = true;
  g.add(pot);
  var rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.07, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35 })
  );
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.95; g.add(rim);

  var trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.18, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.85 })
  );
  trunk.position.y = 1.85; trunk.castShadow = true; g.add(trunk);

  // Blossom / foliage puffs
  var mainCol = isPeach ? 0xf9a8d4 : 0x15803d;
  var puffs = [[0, 2.9, 0, 0.95], [-0.65, 2.5, 0.3, 0.7], [0.65, 2.6, -0.25, 0.72], [0.1, 3.45, -0.2, 0.65]];
  puffs.forEach(function (pf) {
    var m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(pf[3], 1),
      new THREE.MeshStandardMaterial({ color: mainCol, roughness: 0.75 })
    );
    m.position.set(pf[0], pf[1], pf[2]); m.castShadow = true; g.add(m);
  });

  // Ornaments: kumquat oranges or bright peach flowers
  var dotGeo = new THREE.SphereGeometry(isPeach ? 0.12 : 0.14, 10, 10);
  var dotMat = new THREE.MeshStandardMaterial({ color: isPeach ? 0xf43f5e : 0xf97316, emissive: isPeach ? 0xfda4af : 0xea580c, emissiveIntensity: 0.25, roughness: 0.35 });
  for (var i = 0; i < 12; i++) {
    var ang = (i / 12) * Math.PI * 2;
    var rad = 0.5 + (i % 3) * 0.22;
    var dot = new THREE.Mesh(dotGeo, dotMat);
    dot.position.set(Math.cos(ang) * rad, 2.3 + (i % 4) * 0.36, Math.sin(ang) * rad);
    g.add(dot);
  }
  return g;
}

function buildLantern() {
  var g = new THREE.Group();
  var body = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.65, roughness: 0.4 })
  );
  body.scale.set(1, 0.85, 1); g.add(body);
  var capMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.5, roughness: 0.3 });
  var top = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.1, 12), capMat); top.position.y = 0.39;
  var bot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.1, 12), capMat); bot.position.y = -0.39;
  var tas = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 8), capMat); tas.position.y = -0.66; tas.rotation.x = Math.PI;
  g.add(top, bot, tas);
  return g;
}

function buildOpponentAvatar(diff) {
  var g = new THREE.Group();
  // Round seat cushion
  var cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.05, 0.22, 24),
    new THREE.MeshStandardMaterial({ color: diff === 'hard' ? 0x991b1b : (diff === 'easy' ? 0x15803d : 0xbe185d), roughness: 0.7 })
  );
  cushion.position.y = 0.11; cushion.receiveShadow = true; cushion.castShadow = true;
  g.add(cushion);

  // Seated body
  var bodyCol = diff === 'hard' ? 0xb45309 : (diff === 'easy' ? 0x059669 : 0xec4899);
  var torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.72, 1.15, 18),
    new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.52 })
  );
  torso.position.y = 0.76; torso.castShadow = true; g.add(torso);

  // Head
  var head = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 22, 18),
    new THREE.MeshStandardMaterial({ color: 0xfde2c4, roughness: 0.5 })
  );
  head.position.y = 1.68; head.castShadow = true; g.add(head);

  // Rosy cheeks
  var cheekGeo = new THREE.SphereGeometry(0.09, 10, 10);
  var cheekMat = new THREE.MeshBasicMaterial({ color: 0xfda4af });
  var cL = new THREE.Mesh(cheekGeo, cheekMat); cL.position.set(-0.28, 1.62, 0.41);
  var cR = new THREE.Mesh(cheekGeo, cheekMat); cR.position.set(0.28, 1.62, 0.41);
  g.add(cL, cR);

  // Eyes (facing +Z toward player!)
  var eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  var eL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eyeMat); eL.position.set(-0.16, 1.72, 0.46);
  var eR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eyeMat); eR.position.set(0.16, 1.72, 0.46);
  g.add(eL, eR);

  // Distinct hair / hat per difficulty
  if (diff === 'hard') {
    // Ông đồ: black khăn đóng turban + white beard!
    var turban = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 10, 24), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
    turban.rotation.x = Math.PI / 2; turban.position.y = 1.98; g.add(turban);
    var beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
    beard.rotation.x = Math.PI; beard.position.set(0, 1.24, 0.36); g.add(beard);
  } else if (diff === 'medium') {
    // Chị Na: dark bob hair + red ribbon bow
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.54, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.6 }));
    hair.position.y = 1.73; g.add(hair);
    var bow = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 }));
    bow.position.set(0.32, 2.15, 0.15); g.add(bow);
  } else {
    // Tí: playful tuft hair
    var cap = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
    cap.position.y = 1.78; g.add(cap);
    var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    tuft.position.set(0, 2.24, 0.15); tuft.rotation.x = 0.45; g.add(tuft);
  }

  g.userData = { head: head, torso: torso };
  return g;
}

function buildScoopHand() {
  var g = new THREE.Group();
  var skinMat = new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.48 });
  var sleeveMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 });
  var sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.8, 14), sleeveMat);
  sleeve.rotation.x = Math.PI / 2; sleeve.position.z = 0.68; sleeve.castShadow = true; g.add(sleeve);
  var palm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.62), skinMat);
  palm.position.z = 0.05; palm.castShadow = true; g.add(palm);
  for (var i = 0; i < 4; i++) {
    var f = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 4, 8), skinMat);
    f.rotation.x = Math.PI / 2;
    f.position.set(-0.2 + i * 0.135, 0.02, -0.36);
    g.add(f);
  }
  var orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  orb.position.set(0, 0.22, -0.05);
  orb.visible = false;
  g.add(orb);
  g.userData = { orb: orb };
  g.visible = false;
  return g;
}

// ---------- Main Engine ----------
var OAQ3D = {
  ready: false,
  failed: false,
  container: null,
  callbacks: null,
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  raycaster: new THREE.Raycaster(),
  pointerNDC: new THREE.Vector2(),
  theme: 'brick',
  boardOverlayMesh: null,
  pitHitMeshes: [],
  pitDecals: [],
  pitStoneGroups: [],
  quanMeshes: [null, null], // left 0, right 6
  basketGroups: { p1: null, p2: null },
  scoreDecals: { p1: null, p2: null },
  selectHighlight: null,
  opponentGroup: null,
  opponentDiff: 'medium',
  opponentMood: 'idle',
  opponentMoodTimer: 0,
  handGroup: null,
  handTarget: new THREE.Vector3(0, 1.4, 2.5),
  handActive: false,
  petals: [],
  lanterns: [],
  shared: {},
  pointerDown: { x: 0, y: 0 },
  presetName: '3d',
  camLerpActive: false,
  desiredCamPos: new THREE.Vector3(),
  desiredTarget: new THREE.Vector3(),
  shakePower: 0,
  rafId: null,
  lastTime: 0,
  clockTime: 0,
  resizeObserver: null,

  isReady: function () { return this.ready; },

  mount: function (containerEl, callbacks) {
    if (!containerEl || this.failed) return false;
    if (this.ready && this.container === containerEl) {
      this.callbacks = callbacks || this.callbacks;
      this.resize();
      return true;
    }

    this.container = containerEl;
    this.callbacks = callbacks || {};

    try {
      var w = Math.max(containerEl.clientWidth, 300);
      var h = Math.max(containerEl.clientHeight, 300);

      var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);
      this.renderer = renderer;

      var scene = new THREE.Scene();
      scene.background = new THREE.Color(0xeed3b0);
      scene.fog = new THREE.FogExp2(0xeed3b0, 0.022);
      this.scene = scene;

      var camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 85);
      camera.position.copy(CAMERA_PRESETS['3d'].pos);
      this.camera = camera;

      var controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 7;
      controls.maxDistance = 19;
      controls.maxPolarAngle = Math.PI * 0.44;
      controls.minPolarAngle = 0.04;
      controls.target.copy(CAMERA_PRESETS['3d'].target);
      controls.addEventListener('start', () => { this.camLerpActive = false; });
      this.controls = controls;

      this.shared = {
        pebbleGeo: new THREE.SphereGeometry(0.19, 14, 12),
        pebbleMats: PEBBLE_PALETTE.map(function (col) {
          return new THREE.MeshStandardMaterial({ color: col, roughness: 0.36, metalness: 0.08 });
        })
      };

      this._buildLighting();
      this._buildCourtyard();
      this._buildBoard();
      this._buildProps();
      this._bindEvents();

      this.ready = true;
      this.lastTime = performance.now();
      this._loop(this.lastTime);
      return true;
    } catch (err) {
      console.warn('[OAQ3D] WebGL fallback to 2D:', err);
      this.failed = true;
      return false;
    }
  },

  _buildLighting: function () {
    var scene = this.scene;
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x7c3f26, 0.92));

    var sun = new THREE.DirectionalLight(0xfff6e3, 1.55);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 36;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0008;
    scene.add(sun);

    var fill = new THREE.DirectionalLight(0xffedd5, 0.42);
    fill.position.set(-10, 6, -6);
    scene.add(fill);
  },

  _buildCourtyard: function () {
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 48),
      new THREE.MeshStandardMaterial({ map: makeBrickTexture(), roughness: 0.88 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Traditional communal house wall backdrop + red tiled eaves
    var wall = new THREE.Mesh(
      new THREE.BoxGeometry(30, 5.2, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xdfd3be, roughness: 0.9 })
    );
    wall.position.set(0, 2.6, -9.2);
    wall.receiveShadow = true;
    this.scene.add(wall);

    var roof = new THREE.Mesh(
      new THREE.BoxGeometry(31, 0.65, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 })
    );
    roof.position.set(0, 5.3, -8.5);
    roof.rotation.x = 0.25;
    roof.castShadow = true;
    this.scene.add(roof);

    // Two swaying red festival lanterns
    [-4.5, 4.5].forEach((lx) => {
      var l = buildLantern();
      l.position.set(lx, 4.35, -7.6);
      this.scene.add(l);
      this.lanterns.push(l);
    });

    // Potted Tết peach blossom & kumquat trees
    var peach = buildPottedTree(true); peach.position.set(-7.8, 0, -5.8); this.scene.add(peach);
    var kumq = buildPottedTree(false); kumq.position.set(7.8, 0, -5.8); this.scene.add(kumq);

    // Drifting peach blossom petals
    var pGeo = new THREE.CircleGeometry(0.11, 5);
    var pMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    for (var i = 0; i < 65; i++) {
      var m = new THREE.Mesh(pGeo, pMat);
      m.position.set((Math.random() - 0.5) * 20, Math.random() * 8 + 0.5, (Math.random() - 0.5) * 14);
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.scene.add(m);
      this.petals.push({ mesh: m, spdY: 0.45 + Math.random() * 0.45, sway: Math.random() * 6.28 });
    }
  },

  _buildBoard: function () {
    // Board overlay decal plane (exact world coordinate ratio 12.4 x 6.2)
    this.boardOverlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(12.4, 6.2),
      new THREE.MeshBasicMaterial({ map: makeBoardOverlayTexture(this.theme), transparent: true, depthWrite: false })
    );
    this.boardOverlayMesh.rotation.x = -Math.PI / 2;
    this.boardOverlayMesh.position.y = 0.02;
    this.scene.add(this.boardOverlayMesh);

    // Cream highlight plane for selected pit
    this.selectHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(PIT_W - 0.14, PIT_D - 0.14),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.36, depthWrite: false })
    );
    this.selectHighlight.rotation.x = -Math.PI / 2;
    this.selectHighlight.position.y = 0.025;
    this.selectHighlight.visible = false;
    this.scene.add(this.selectHighlight);

    // Hit planes, stone clusters & chalk count decals
    this.pitHitMeshes = [];
    this.pitStoneGroups = [];
    this.pitDecals = [];

    for (var i = 0; i < 12; i++) {
      var pos = PIT_POS[i];
      if (i !== 0 && i !== 6) {
        var hit = new THREE.Mesh(
          new THREE.PlaneGeometry(PIT_W - 0.08, PIT_D - 0.08),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.rotation.x = -Math.PI / 2;
        hit.position.set(pos.x, 0.08, pos.z);
        hit.userData = { pit: i };
        this.scene.add(hit);
        this.pitHitMeshes.push(hit);
      }

      var sg = new THREE.Group();
      sg.position.set(pos.x, 0.04, pos.z);
      this.scene.add(sg);
      this.pitStoneGroups.push(sg);

      // Chalk number right outside each pit
      var dMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.95),
        new THREE.MeshBasicMaterial({ map: makeChalkNumberTex('', '#fffdf5'), transparent: true, depthWrite: false })
      );
      dMesh.rotation.x = -Math.PI / 2;
      var dz = i === 0 || i === 6 ? 2.15 : (i <= 5 ? -1.4 : 1.4);
      dMesh.position.set(pos.x, 0.03, pos.z + dz);
      this.scene.add(dMesh);
      this.pitDecals.push(dMesh);
    }

    // Two Mandarin Quan figurines
    var qL = buildQuanFigurine(0x1d4ed8); // Cobalt blue
    qL.position.set(PIT_POS[0].x, 0.02, PIT_POS[0].z);
    this.scene.add(qL);
    this.quanMeshes[0] = qL;

    var qR = buildQuanFigurine(0xdc2626); // Imperial crimson
    qR.position.set(PIT_POS[6].x, 0.02, PIT_POS[6].z);
    this.scene.add(qR);
    this.quanMeshes[1] = qR;
  },

  _buildProps: function () {
    // Two woven bamboo baskets (mẹt tre) collecting captured stones
    var bTex = makeBasketTexture();
    var makeBasket = function (zPos) {
      var bg = new THREE.Group();
      var dish = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.88, 0.12, 28), new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.78 }));
      dish.position.y = 0.06; dish.receiveShadow = true; dish.castShadow = true;
      var rim = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.07, 8, 28), new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.65 }));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.12;
      var pile = new THREE.Group(); pile.position.y = 0.15;
      bg.add(dish, rim, pile);
      bg.position.set(0, 0, zPos);
      bg.userData = { pile: pile };
      return bg;
    };
    this.basketGroups.p1 = makeBasket(3.75);
    this.basketGroups.p2 = makeBasket(-3.75);
    this.scene.add(this.basketGroups.p1, this.basketGroups.p2);

    // Chalk score decals right beside baskets
    var mkScore = function (zPos, col) {
      var m = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 1.1),
        new THREE.MeshBasicMaterial({ map: makeChalkNumberTex('0', col), transparent: true, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(1.75, 0.03, zPos);
      return m;
    };
    this.scoreDecals.p1 = mkScore(3.75, '#fef08a');
    this.scoreDecals.p2 = mkScore(-3.75, '#bae6fd');
    this.scene.add(this.scoreDecals.p1, this.scoreDecals.p2);

    // Opponent seated 3D character
    this.setOpponentStyle(this.opponentDiff);

    // Animated 3D scooping hand
    this.handGroup = buildScoopHand();
    this.scene.add(this.handGroup);
  },

  setTheme: function (theme) {
    if (!this.ready || !this.boardOverlayMesh) return;
    this.theme = theme;
    if (this.boardOverlayMesh.material.map) this.boardOverlayMesh.material.map.dispose();
    this.boardOverlayMesh.material.map = makeBoardOverlayTexture(theme);
    this.boardOverlayMesh.material.needsUpdate = true;
  },

  setOpponentStyle: function (diff) {
    this.opponentDiff = diff || 'medium';
    if (this.opponentGroup) this.scene.remove(this.opponentGroup);
    this.opponentGroup = buildOpponentAvatar(this.opponentDiff);
    this.opponentGroup.position.set(0, 0, -5.85);
    this.scene.add(this.opponentGroup);
  },

  setOpponentMood: function (mood, sec) {
    this.opponentMood = mood || 'idle';
    this.opponentMoodTimer = sec || 2.0;
  },

  moveHandTo: function (pitIdx, holding) {
    if (!this.handGroup || pitIdx < 0 || pitIdx > 11) return;
    this.handGroup.visible = true;
    this.handActive = true;
    var p = PIT_POS[pitIdx];
    this.handTarget.set(p.x, 1.05, p.z + 0.35);
    this.handGroup.userData.orb.visible = Boolean(holding);
  },

  hideHand: function () {
    this.handActive = false;
    if (this.handGroup) this.handGroup.visible = false;
  },

  shakeBoard: function (power) {
    this.shakePower = Math.max(this.shakePower, power || 0.22);
  },

  _fillCluster: function (group, count, isBasket) {
    group.clear();
    var show = Math.min(count, isBasket ? 28 : 16);
    for (var i = 0; i < show; i++) {
      var m = new THREE.Mesh(this.shared.pebbleGeo, this.shared.pebbleMats[i % this.shared.pebbleMats.length]);
      var ang = i * 2.39996;
      var rad = isBasket ? Math.sqrt(i / Math.max(show, 1)) * 0.65 : (i === 0 ? 0 : Math.min(0.56, 0.24 + Math.sqrt(i) * 0.14));
      m.position.set(Math.cos(ang) * rad, 0.12 + Math.floor(i / 8) * 0.14, Math.sin(ang) * rad);
      m.scale.set(1.0 + (i % 3) * 0.08, 0.68, 0.88 + (i % 2) * 0.12);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  },

  syncState: function (state) {
    if (!this.ready || !state) return;
    for (var i = 0; i < 12; i++) {
      var p = state.pits[i];
      this._fillCluster(this.pitStoneGroups[i], p.dan, false);
      // Update chalk count decal
      var label = (i === 0 || i === 6) ? (p.quan ? (p.dan > 0 ? 'Q+' + p.dan : '') : (p.dan > 0 ? String(p.dan) : '')) : (p.dan > 0 ? String(p.dan) : '');
      var decal = this.pitDecals[i];
      if (decal.material.map) decal.material.map.dispose();
      decal.material.map = makeChalkNumberTex(label, '#fffdf5');
      decal.material.needsUpdate = true;
    }

    // Quan figurine visibility (or jump to winner side!)
    this.quanMeshes[0].visible = state.pits[0].quan;
    this.quanMeshes[1].visible = state.pits[6].quan;

    // Baskets & score decals
    var p1Tot = state.scores.p1.dan + state.scores.p1.quan * 10 - state.scores.p1.debt;
    var p2Tot = state.scores.p2.dan + state.scores.p2.quan * 10 - state.scores.p2.debt;
    this._fillCluster(this.basketGroups.p1.userData.pile, state.scores.p1.dan + state.scores.p1.quan * 4, true);
    this._fillCluster(this.basketGroups.p2.userData.pile, state.scores.p2.dan + state.scores.p2.quan * 4, true);

    if (this.scoreDecals.p1.material.map) this.scoreDecals.p1.material.map.dispose();
    this.scoreDecals.p1.material.map = makeChalkNumberTex(String(p1Tot), '#fef08a');
    this.scoreDecals.p1.material.needsUpdate = true;
    if (this.scoreDecals.p2.material.map) this.scoreDecals.p2.material.map.dispose();
    this.scoreDecals.p2.material.map = makeChalkNumberTex(String(p2Tot), '#bae6fd');
    this.scoreDecals.p2.material.needsUpdate = true;

    // Selection highlight
    if (state.selectedPit >= 0 && state.selectedPit < 12 && state.selectedPit !== 0 && state.selectedPit !== 6) {
      var sp = PIT_POS[state.selectedPit];
      this.selectHighlight.position.set(sp.x, 0.025, sp.z);
      this.selectHighlight.visible = true;
    } else {
      this.selectHighlight.visible = false;
    }
  },

  projectPitToViewport: function (pitIdx, yOffset) {
    if (!this.ready || !this.container || !this.camera) return null;
    var p = pitIdx === 'ai' ? new THREE.Vector3(0, 2.55, -5.85) : PIT_POS[pitIdx].clone().add(new THREE.Vector3(0, yOffset || 0.4, 0));
    var v = p.project(this.camera);
    var rect = this.container.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height
    };
  },

  cycleCamera: function () {
    var idx = (PRESET_ORDER.indexOf(this.presetName) + 1) % PRESET_ORDER.length;
    this.presetName = PRESET_ORDER[idx];
    this.desiredCamPos.copy(CAMERA_PRESETS[this.presetName].pos);
    this.desiredTarget.copy(CAMERA_PRESETS[this.presetName].target);
    this.camLerpActive = true;
    return { key: this.presetName, label: CAMERA_PRESETS[this.presetName].label };
  },

  resize: function () {
    if (!this.container || !this.renderer || !this.camera) return;
    var w = Math.max(this.container.clientWidth, 200);
    var h = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  },

  _bindEvents: function () {
    var dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => { this.pointerDown = { x: e.clientX, y: e.clientY }; });
    dom.addEventListener('pointerup', (e) => {
      var dist = Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y);
      if (dist >= 7) return;
      var rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      var hits = this.raycaster.intersectObjects(this.pitHitMeshes);
      if (hits.length > 0 && this.callbacks.onPitClick) {
        this.callbacks.onPitClick(hits[0].object.userData.pit);
      }
    });
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }
  },

  _loop: function (now) {
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    var dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.clockTime += dt;

    // Gentle swaying lanterns
    for (var l = 0; l < this.lanterns.length; l++) {
      this.lanterns[l].rotation.z = Math.sin(this.clockTime * 1.6 + l * 1.8) * 0.08;
    }

    // Drifting pink peach blossom petals
    for (var i = 0; i < this.petals.length; i++) {
      var pt = this.petals[i];
      pt.mesh.position.y -= pt.spdY * dt;
      pt.mesh.position.x += Math.sin(this.clockTime * 1.4 + pt.sway) * 0.35 * dt;
      pt.mesh.rotation.x += dt * 1.4;
      pt.mesh.rotation.y += dt * 1.1;
      if (pt.mesh.position.y < 0.05) {
        pt.mesh.position.y = 7.5 + Math.random() * 2;
        pt.mesh.position.x = (Math.random() - 0.5) * 18;
      }
    }

    // Alive opponent character animation
    if (this.opponentGroup) {
      if (this.opponentMoodTimer > 0) {
        this.opponentMoodTimer -= dt;
        if (this.opponentMoodTimer <= 0) this.opponentMood = 'idle';
      }
      var head = this.opponentGroup.userData.head;
      if (this.opponentMood === 'happy' || this.opponentMood === 'hype') {
        this.opponentGroup.position.y = Math.abs(Math.sin(this.clockTime * 11)) * 0.42;
        head.rotation.z = Math.sin(this.clockTime * 8) * 0.14;
      } else if (this.opponentMood === 'shock' || this.opponentMood === 'sad') {
        this.opponentGroup.position.y = 0;
        head.rotation.y = Math.sin(this.clockTime * 22) * 0.18;
        head.rotation.x = 0.22;
      } else if (this.opponentMood === 'think') {
        this.opponentGroup.position.y = 0;
        head.rotation.z = Math.sin(this.clockTime * 3.5) * 0.15;
        head.rotation.x = 0.18;
      } else {
        this.opponentGroup.position.y = Math.sin(this.clockTime * 2.2) * 0.04;
        head.rotation.set(0.06, Math.sin(this.clockTime * 0.9) * 0.08, 0);
      }
    }

    // Quan subtle joyful breathe
    for (var q = 0; q < 2; q++) {
      if (this.quanMeshes[q] && this.quanMeshes[q].visible) {
        this.quanMeshes[q].rotation.y = Math.sin(this.clockTime * 1.4 + q * 3) * 0.25;
      }
    }

    // Smooth scooping 3D hand glide
    if (this.handGroup && this.handActive) {
      this.handGroup.position.lerp(this.handTarget, Math.min(1, dt * 16));
      this.handGroup.position.y += Math.sin(this.clockTime * 10) * 0.03;
    }

    if (this.camLerpActive) {
      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 6));
      this.controls.target.lerp(this.desiredTarget, Math.min(1, dt * 6));
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.05) this.camLerpActive = false;
    }
    this.controls.update();

    if (this.shakePower > 0.005) {
      var ox = (Math.random() - 0.5) * this.shakePower;
      var oy = (Math.random() - 0.5) * this.shakePower;
      this.camera.position.x += ox;
      this.camera.position.y += oy;
      this.renderer.render(this.scene, this.camera);
      this.camera.position.x -= ox;
      this.camera.position.y -= oy;
      this.shakePower *= Math.pow(0.04, dt);
    } else {
      this.shakePower = 0;
      this.renderer.render(this.scene, this.camera);
    }
  }
};

window.OAQ3D = OAQ3D;
window.dispatchEvent(new Event('oaq3d:ready'));
