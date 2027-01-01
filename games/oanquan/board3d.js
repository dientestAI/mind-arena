/**
 * MIND ARENA — Ô Ăn Quan 3D Engine v2.0 (Deluxe Daylight Vietnamese Courtyard)
 *  - Sân gạch Bát Tràng nắng ấm (3 sân: 'brick', 'mat', 'wood') + cờ ngũ sắc phấp phới + tia nắng chéo + hoa đào rơi
 *  - 2 Ông Quan 3D (mũ cánh chuồn, áo xanh lam / đỏ son) biết nhảy vòng cung vào mẹt khi bị ăn!
 *  - Nhân vật đối thủ 3D (Tí / Chị Na / Ông Đồ) có LÔNG MÀY, MIỆNG, NƯỚC MẮT & SAO QUAY biểu cảm thật!
 *  - Bàn tay 3D rải hạt + sóng bụi phấn + tia sáng + cột hào quang + pháo hoa 3D 3 đợt + rung & zoom camera kịch tính!
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

var PIT_W = 1.62;
var PIT_D = 1.76;

var CAMERA_PRESETS = {
  '3d':   { pos: new THREE.Vector3(0, 7.6, 11.4), target: new THREE.Vector3(0, 0.85, -1.25), label: '3D Nghiêng' },
  'high': { pos: new THREE.Vector3(0, 12.2, 5.2), target: new THREE.Vector3(0, 0, -0.35),    label: '3D Cao' },
  'top':  { pos: new THREE.Vector3(0, 14.8, 0.01), target: new THREE.Vector3(0, 0, 0),       label: 'Trên cao' }
};
var PRESET_ORDER = ['3d', 'high', 'top'];

var PIT_POS = (function () {
  var arr = [];
  arr[0] = new THREE.Vector3(-5.05, 0, 0);
  for (var i = 0; i < 5; i++) arr[1 + i] = new THREE.Vector3((i - 2) * PIT_W, 0, -PIT_D * 0.5);
  arr[6] = new THREE.Vector3(5.05, 0, 0);
  for (var j = 0; j < 5; j++) arr[7 + j] = new THREE.Vector3((2 - j) * PIT_W, 0, PIT_D * 0.5);
  return arr;
})();

var PEBBLE_PALETTE = [0xfef3c7, 0x93c5fd, 0xfca5a5, 0x6ee7b7, 0xe7e5e4, 0xfcd34d, 0x64748b, 0xfdba74];

// ---------- Procedural Textures ----------
function makeBrickTexture() {
  var c = document.createElement('canvas'); c.width = 512; c.height = 512;
  var ctx = c.getContext('2d');
  ctx.fillStyle = '#9e472d'; ctx.fillRect(0, 0, 512, 512);
  var tiles = 4, sz = 512 / tiles;
  for (var r = 0; r < tiles; r++) {
    for (var col = 0; col < tiles; col++) {
      var tone = (r + col) % 2 === 0 ? 12 : -8;
      var jitter = ((r * 7 + col * 13) % 11) - 5;
      ctx.fillStyle = 'rgb(' + Math.min(255, Math.max(0, 178 + tone + jitter)) + ',' + Math.min(255, Math.max(0, 86 + tone * 0.6 + jitter * 0.5)) + ',' + Math.min(255, Math.max(0, 56 + tone * 0.5 + jitter * 0.4)) + ')';
      ctx.fillRect(col * sz + 4, r * sz + 4, sz - 8, sz - 8);
      ctx.fillStyle = 'rgba(255,236,205,0.08)';
      ctx.fillRect(col * sz + 8, r * sz + 8, sz - 16, 18);
      ctx.fillStyle = 'rgba(55,22,12,0.16)';
      ctx.fillRect(col * sz + 8, (r + 1) * sz - 18, sz - 16, 12);
    }
  }
  for (var i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,224,0.07)' : 'rgba(40,16,8,0.09)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  var tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

function makeBoardOverlayTexture(theme) {
  var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  var ctx = c.getContext('2d'); ctx.clearRect(0, 0, 1024, 512);

  if (theme === 'mat') {
    ctx.fillStyle = '#8b1e24'; ctx.fillRect(24, 32, 976, 448);
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 10; ctx.strokeRect(36, 44, 952, 424);
    ctx.strokeStyle = 'rgba(253,224,71,0.45)'; ctx.lineWidth = 4; ctx.strokeRect(52, 60, 920, 392);
    for (var y = 40; y < 476; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(24, y, 976, 2);
    }
  } else if (theme === 'wood') {
    var g = ctx.createLinearGradient(0, 0, 1024, 512);
    g.addColorStop(0, '#6a2e14'); g.addColorStop(0.5, '#421c0c'); g.addColorStop(1, '#6a2e14');
    ctx.fillStyle = g; roundRectPath(ctx, 26, 36, 972, 440, 210); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 9; ctx.stroke();
  }

  ctx.strokeStyle = theme === 'wood' ? 'rgba(254,240,138,0.92)' : 'rgba(255,252,240,0.95)';
  ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  var toX = function (wx) { return ((wx + 6.2) / 12.4) * 1024; };
  var toY = function (wz) { return ((wz + 3.1) / 6.2) * 512; };
  var xL = toX(-PIT_W * 2.5), xR = toX(PIT_W * 2.5), yT = toY(-PIT_D), yM = toY(0), yB = toY(PIT_D), rad = (PIT_D / 6.2) * 512;

  ctx.beginPath(); ctx.moveTo(xL, yT); ctx.lineTo(xR, yT);
  ctx.arc(xR, yM, rad, -Math.PI / 2, Math.PI / 2); ctx.lineTo(xL, yB);
  ctx.arc(xL, yM, rad, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
  if (theme === 'brick') { ctx.fillStyle = 'rgba(255,248,232,0.08)'; ctx.fill(); }
  ctx.stroke();

  ctx.beginPath(); ctx.moveTo(xL, yM); ctx.lineTo(xR, yM); ctx.stroke();
  for (var i = 0; i <= 5; i++) {
    var gx = toX((i - 2.5) * PIT_W);
    ctx.beginPath(); ctx.moveTo(gx, yT); ctx.lineTo(gx, yB); ctx.stroke();
  }
  var tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}

function makeBasketTexture() {
  var c = document.createElement('canvas'); c.width = 256; c.height = 256;
  var ctx = c.getContext('2d'); ctx.fillStyle = '#c99754'; ctx.fillRect(0, 0, 256, 256);
  for (var r = 10; r < 130; r += 9) {
    ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 18 === 0 ? '#9c6e33' : '#e6be7d'; ctx.lineWidth = 4; ctx.stroke();
  }
  var tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function makeChalkNumberTex(text, color) {
  var c = document.createElement('canvas'); c.width = 128; c.height = 128;
  var ctx = c.getContext('2d'); ctx.clearRect(0, 0, 128, 128);
  if (text) {
    ctx.font = '800 74px "Space Grotesk", "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.52)'; ctx.shadowBlur = 10;
    ctx.fillStyle = color || '#fffdf5'; ctx.fillText(text, 64, 68);
  }
  var tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

// ---------- 3D Figurine & Environment Builders ----------
function buildQuanFigurine(robeColor) {
  var g = new THREE.Group();
  var robe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.44, 0.88, 18),
    new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.42, metalness: 0.1 })
  );
  robe.position.y = 0.44; robe.castShadow = true; g.add(robe);
  var belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.06, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.28, metalness: 0.55 })
  );
  belt.rotation.x = Math.PI / 2; belt.position.y = 0.4; g.add(belt);
  var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.11, 16), new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 }));
  collar.position.y = 0.86; g.add(collar);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 18, 16), new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.5 }));
  head.position.y = 1.13; head.castShadow = true; g.add(head);
  var beard = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
  beard.rotation.x = Math.PI; beard.position.set(0, 0.93, 0.24); g.add(beard);
  var hatMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35 });
  var hat = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.28, 16), hatMat); hat.position.y = 1.4; hat.castShadow = true; g.add(hat);
  var wingGeo = new THREE.BoxGeometry(0.46, 0.045, 0.13);
  var wL = new THREE.Mesh(wingGeo, hatMat); wL.position.set(-0.4, 1.36, 0); wL.rotation.z = 0.12;
  var wR = new THREE.Mesh(wingGeo, hatMat); wR.position.set(0.4, 1.36, 0); wR.rotation.z = -0.12;
  g.add(wL, wR);
  var eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  var eL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat); eL.position.set(-0.095, 1.16, 0.26);
  var eR = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat); eR.position.set(0.095, 1.16, 0.26);
  g.add(eL, eR);
  return g;
}

function buildPottedTree(isPeach) {
  var g = new THREE.Group();
  var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.54, 0.98, 18), new THREE.MeshStandardMaterial({ color: isPeach ? 0xb91c1c : 0x0f766e, roughness: 0.4 }));
  pot.position.y = 0.49; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
  var rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.075, 8, 22), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.4 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.98; g.add(rim);
  var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 2.25, 8), new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.85 }));
  trunk.position.y = 1.9; trunk.castShadow = true; g.add(trunk);
  var mainCol = isPeach ? 0xf9a8d4 : 0x15803d;
  [[0, 2.95, 0, 1.02], [-0.7, 2.55, 0.32, 0.72], [0.7, 2.65, -0.25, 0.74], [0.1, 3.55, -0.2, 0.68]].forEach(function (pf) {
    var m = new THREE.Mesh(new THREE.IcosahedronGeometry(pf[3], 1), new THREE.MeshStandardMaterial({ color: mainCol, roughness: 0.72 }));
    m.position.set(pf[0], pf[1], pf[2]); m.castShadow = true; g.add(m);
  });
  var dotGeo = new THREE.SphereGeometry(isPeach ? 0.13 : 0.15, 10, 10);
  var dotMat = new THREE.MeshStandardMaterial({ color: isPeach ? 0xf43f5e : 0xf97316, emissive: isPeach ? 0xfda4af : 0xea580c, emissiveIntensity: 0.35, roughness: 0.3 });
  for (var i = 0; i < 14; i++) {
    var ang = (i / 14) * Math.PI * 2, rad = 0.52 + (i % 3) * 0.24;
    var dot = new THREE.Mesh(dotGeo, dotMat);
    dot.position.set(Math.cos(ang) * rad, 2.3 + (i % 4) * 0.38, Math.sin(ang) * rad);
    g.add(dot);
  }
  return g;
}

function buildFestivalFlag(colorHex) {
  var g = new THREE.Group();
  var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.1, 8), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }));
  pole.position.y = 2.05; pole.castShadow = true; g.add(pole);
  var finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.25 }));
  finial.position.y = 4.15; g.add(finial);
  var cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1, 4, 2), new THREE.MeshStandardMaterial({ color: colorHex, side: THREE.DoubleSide, roughness: 0.55 }));
  cloth.position.set(0.6, 3.3, 0); cloth.rotation.z = Math.PI / 4; g.add(cloth);
  g.userData = { cloth: cloth };
  return g;
}

function buildLantern() {
  var g = new THREE.Group();
  var body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.8, roughness: 0.38 }));
  body.scale.set(1, 0.85, 1); g.add(body);
  var capMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.55, roughness: 0.28 });
  var top = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.1, 12), capMat); top.position.y = 0.4;
  var bot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.1, 12), capMat); bot.position.y = -0.4;
  var tas = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.48, 8), capMat); tas.position.y = -0.68; tas.rotation.x = Math.PI;
  g.add(top, bot, tas);
  return g;
}

// ---------- Expressive 3D Opponent with Animated Brows, Mouth, Tears & Stars! ----------
function buildOpponentAvatar(diff) {
  var g = new THREE.Group();
  var cushion = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.1, 0.24, 24), new THREE.MeshStandardMaterial({ color: diff === 'hard' ? 0x991b1b : (diff === 'easy' ? 0x15803d : 0xbe185d), roughness: 0.65 }));
  cushion.position.y = 0.12; cushion.receiveShadow = true; cushion.castShadow = true; g.add(cushion);

  var bodyCol = diff === 'hard' ? 0xb45309 : (diff === 'easy' ? 0x059669 : 0xec4899);
  var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.74, 1.18, 18), new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.48 }));
  torso.position.y = 0.78; torso.castShadow = true; g.add(torso);

  var headGroup = new THREE.Group();
  headGroup.position.y = 1.72;
  g.add(headGroup);

  var head = new THREE.Mesh(new THREE.SphereGeometry(0.54, 24, 20), new THREE.MeshStandardMaterial({ color: 0xfde2c4, roughness: 0.48 }));
  head.castShadow = true; headGroup.add(head);

  // Rosy cheeks
  var cheekGeo = new THREE.SphereGeometry(0.1, 10, 10);
  var cheekMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.72 });
  var cL = new THREE.Mesh(cheekGeo, cheekMat); cL.position.set(-0.3, -0.06, 0.44);
  var cR = new THREE.Mesh(cheekGeo, cheekMat); cR.position.set(0.3, -0.06, 0.44);
  headGroup.add(cL, cR);

  // Eyes
  var eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  var eL = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), eyeMat); eL.position.set(-0.17, 0.05, 0.49);
  var eR = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), eyeMat); eR.position.set(0.17, 0.05, 0.49);
  var hiMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  var hL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), hiMat); hL.position.set(-0.15, 0.07, 0.545);
  var hR = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), hiMat); hR.position.set(0.19, 0.07, 0.545);
  headGroup.add(eL, eR, hL, hR);

  // Movable Eyebrows!
  var browMat = new THREE.MeshBasicMaterial({ color: diff === 'hard' ? 0xe2e8f0 : 0x1e1b4b });
  var browGeo = new THREE.BoxGeometry(0.18, 0.045, 0.04);
  var browL = new THREE.Mesh(browGeo, browMat); browL.position.set(-0.18, 0.19, 0.49);
  var browR = new THREE.Mesh(browGeo, browMat); browR.position.set(0.18, 0.19, 0.49);
  headGroup.add(browL, browR);

  // Expressive Mouths (swap visibility by mood!)
  var smileMouth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 8, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x9f1239 }));
  smileMouth.rotation.z = Math.PI; smileMouth.position.set(0, -0.1, 0.5); headGroup.add(smileMouth);
  var shockMouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 8, 16), new THREE.MeshBasicMaterial({ color: 0x9f1239 }));
  shockMouth.position.set(0, -0.15, 0.5); shockMouth.visible = false; headGroup.add(shockMouth);
  var sadMouth = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.026, 8, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x9f1239 }));
  sadMouth.position.set(0, -0.2, 0.5); sadMouth.visible = false; headGroup.add(sadMouth);

  // 3D Tears (visible when crying/shocked!)
  var tearMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  var tL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), tearMat); tL.position.set(-0.22, -0.05, 0.51); tL.scale.set(0.8, 1.4, 0.8); tL.visible = false;
  var tR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), tearMat); tR.position.set(0.22, -0.05, 0.51); tR.scale.set(0.8, 1.4, 0.8); tR.visible = false;
  headGroup.add(tL, tR);

  // Orbiting hype stars ring!
  var starRing = new THREE.Group();
  starRing.position.y = 0.82;
  starRing.visible = false;
  var stMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (var s = 0; s < 4; s++) {
    var sm = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), stMat);
    var a = (s / 4) * Math.PI * 2;
    sm.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
    starRing.add(sm);
  }
  headGroup.add(starRing);

  // Distinctive hair/hat per character (pulled back so eyes, brows & mouth are ALWAYS 100% visible!)
  if (diff === 'hard') {
    var turban = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.14, 10, 24), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 }));
    turban.rotation.x = Math.PI / 2; turban.position.y = 0.36; headGroup.add(turban);
    var beard = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    beard.rotation.x = Math.PI; beard.position.set(0, -0.45, 0.38); headGroup.add(beard);
  } else if (diff === 'medium') {
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.57, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.48), new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.58 }));
    hair.position.set(0, 0.08, -0.06); hair.rotation.x = -0.62; headGroup.add(hair);
    var bun = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.58 }));
    bun.position.set(0, 0.48, -0.28); headGroup.add(bun);
    var bow = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35 }));
    bow.position.set(0.32, 0.46, 0.06); headGroup.add(bow);
  } else {
    var cap = new THREE.Mesh(new THREE.SphereGeometry(0.53, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 }));
    cap.position.set(0, 0.1, -0.05); cap.rotation.x = -0.58; headGroup.add(cap);
    var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    tuft.position.set(0, 0.56, 0.08); tuft.rotation.x = 0.45; headGroup.add(tuft);
  }

  g.userData = { head: headGroup, browL: browL, browR: browR, smile: smileMouth, shock: shockMouth, sad: sadMouth, tL: tL, tR: tR, starRing: starRing };
  return g;
}

function buildScoopHand() {
  var g = new THREE.Group();
  var skinMat = new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.46 });
  var sleeveMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.5 });
  var sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.86, 14), sleeveMat);
  sleeve.rotation.x = Math.PI / 2; sleeve.position.z = 0.72; sleeve.castShadow = true; g.add(sleeve);
  var palm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.64), skinMat);
  palm.position.z = 0.05; palm.castShadow = true; g.add(palm);
  for (var i = 0; i < 4; i++) {
    var f = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.3, 4, 8), skinMat);
    f.rotation.x = Math.PI / 2; f.position.set(-0.21 + i * 0.14, 0.02, -0.38); g.add(f);
  }
  var orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  orb.position.set(0, 0.24, -0.05); orb.visible = false; g.add(orb);
  g.userData = { orb: orb }; g.visible = false;
  return g;
}

// ---------- Main Engine ----------
var OAQ3D = {
  ready: false, failed: false, container: null, callbacks: null,
  renderer: null, scene: null, camera: null, controls: null,
  raycaster: new THREE.Raycaster(), pointerNDC: new THREE.Vector2(),
  theme: 'brick', boardOverlayMesh: null,
  pitHitMeshes: [], pitDecals: [], pitStoneGroups: [], quanMeshes: [null, null],
  basketGroups: { p1: null, p2: null }, scoreDecals: { p1: null, p2: null },
  selectHighlight: null,
  opponentGroup: null, opponentDiff: 'medium', opponentMood: 'idle', opponentMoodTimer: 0,
  handGroup: null, handTarget: new THREE.Vector3(0, 1.4, 2.5), handActive: false,
  petals: [], lanterns: [], flags: [],
  shockwaves: [], sparks: [], beams: [], fireworks: [], flyingArcs: [], fwTimers: [],
  shared: {}, pointerDown: { x: 0, y: 0 },
  presetName: '3d', camLerpActive: false,
  desiredCamPos: new THREE.Vector3(), desiredTarget: new THREE.Vector3(),
  shakePower: 0, rafId: null, lastTime: 0, clockTime: 0, resizeObserver: null,

  isReady: function () { return this.ready; },

  mount: function (containerEl, callbacks) {
    if (!containerEl || this.failed) return false;
    if (this.ready && this.container === containerEl) { this.callbacks = callbacks || this.callbacks; this.resize(); return true; }
    this.container = containerEl; this.callbacks = callbacks || {};

    try {
      var w = Math.max(containerEl.clientWidth, 300), h = Math.max(containerEl.clientHeight, 300);
      var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      containerEl.innerHTML = ''; containerEl.appendChild(renderer.domElement);
      this.renderer = renderer;

      var scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf3d7b3);
      scene.fog = new THREE.FogExp2(0xf3d7b3, 0.02);
      this.scene = scene;

      var camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 85);
      camera.position.copy(CAMERA_PRESETS['3d'].pos);
      this.camera = camera;

      var controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
      controls.minDistance = 6.5; controls.maxDistance = 19;
      controls.maxPolarAngle = Math.PI * 0.44; controls.minPolarAngle = 0.04;
      controls.target.copy(CAMERA_PRESETS['3d'].target);
      controls.addEventListener('start', () => { this.camLerpActive = false; });
      this.controls = controls;

      this.shared = {
        pebbleGeo: new THREE.SphereGeometry(0.2, 14, 12),
        pebbleMats: PEBBLE_PALETTE.map(function (col) { return new THREE.MeshStandardMaterial({ color: col, roughness: 0.32, metalness: 0.1 }); }),
        waveGeo: new THREE.RingGeometry(0.32, 0.48, 32),
        sparkGeo: new THREE.OctahedronGeometry(0.085, 0),
        fwGeo: new THREE.BoxGeometry(0.14, 0.14, 0.14)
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
      this.failed = true; return false;
    }
  },

  _buildLighting: function () {
    var scene = this.scene;
    scene.add(new THREE.HemisphereLight(0xfff7e6, 0x7c3f26, 0.96));
    var sun = new THREE.DirectionalLight(0xfff6e0, 1.6);
    sun.position.set(8, 16, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2; sun.shadow.camera.far = 38;
    sun.shadow.camera.left = -13; sun.shadow.camera.right = 13;
    sun.shadow.camera.top = 13; sun.shadow.camera.bottom = -13;
    sun.shadow.bias = -0.0008;
    scene.add(sun);
    var fill = new THREE.DirectionalLight(0xffedd5, 0.48);
    fill.position.set(-10, 6, -6); scene.add(fill);
  },

  _buildCourtyard: function () {
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshStandardMaterial({ map: makeBrickTexture(), roughness: 0.86 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.scene.add(ground);

    var wall = new THREE.Mesh(new THREE.BoxGeometry(32, 4.3, 0.6), new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.9 }));
    wall.position.set(0, 2.15, -8.8); wall.receiveShadow = true; this.scene.add(wall);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(33, 0.6, 2.1), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 }));
    roof.position.set(0, 4.35, -8.1); roof.rotation.x = 0.25; roof.castShadow = true; this.scene.add(roof);

    // Subtle warm sunlit volumetric rays slanting across the courtyard!
    var rayMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
    [-3.5, 2.5].forEach((rx) => {
      var ray = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 14), rayMat);
      ray.position.set(rx, 4.5, -2.5); ray.rotation.z = -0.45; ray.rotation.y = 0.2; this.scene.add(ray);
    });

    // Festival five-color flags (cờ ngũ sắc)
    var fCols = [0xef4444, 0xfbbf24, 0x22c55e, 0x3b82f6, 0xec4899];
    [-6.6, -3.3, 0, 3.3, 6.6].forEach((fx, idx) => {
      var fl = buildFestivalFlag(fCols[idx]);
      fl.position.set(fx, 0, -7.7);
      this.scene.add(fl);
      this.flags.push(fl);
    });

    [-4.5, 4.5].forEach((lx) => {
      var l = buildLantern(); l.position.set(lx, 3.45, -7.1); this.scene.add(l); this.lanterns.push(l);
    });

    var peach = buildPottedTree(true); peach.position.set(-8.0, 0, -5.6); this.scene.add(peach);
    var kumq = buildPottedTree(false); kumq.position.set(8.0, 0, -5.6); this.scene.add(kumq);

    var pGeo = new THREE.CircleGeometry(0.12, 5);
    var pMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4, side: THREE.DoubleSide, transparent: true, opacity: 0.88 });
    for (var i = 0; i < 85; i++) {
      var m = new THREE.Mesh(pGeo, pMat);
      m.position.set((Math.random() - 0.5) * 20, Math.random() * 8 + 0.4, (Math.random() - 0.5) * 14);
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.scene.add(m);
      this.petals.push({ mesh: m, spdY: 0.45 + Math.random() * 0.5, sway: Math.random() * 6.28 });
    }
  },

  _buildBoard: function () {
    this.boardOverlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(12.4, 6.2),
      new THREE.MeshBasicMaterial({ map: makeBoardOverlayTexture(this.theme), transparent: true, depthWrite: false })
    );
    this.boardOverlayMesh.rotation.x = -Math.PI / 2; this.boardOverlayMesh.position.y = 0.02;
    this.scene.add(this.boardOverlayMesh);

    this.selectHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(PIT_W - 0.14, PIT_D - 0.14),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.selectHighlight.rotation.x = -Math.PI / 2; this.selectHighlight.position.y = 0.026;
    this.selectHighlight.visible = false; this.scene.add(this.selectHighlight);

    this.pitHitMeshes = []; this.pitStoneGroups = []; this.pitDecals = [];
    for (var i = 0; i < 12; i++) {
      var pos = PIT_POS[i];
      if (i !== 0 && i !== 6) {
        var hit = new THREE.Mesh(new THREE.PlaneGeometry(PIT_W - 0.08, PIT_D - 0.08), new THREE.MeshBasicMaterial({ visible: false }));
        hit.rotation.x = -Math.PI / 2; hit.position.set(pos.x, 0.08, pos.z); hit.userData = { pit: i };
        this.scene.add(hit); this.pitHitMeshes.push(hit);
      }
      var sg = new THREE.Group(); sg.position.set(pos.x, 0.04, pos.z); this.scene.add(sg); this.pitStoneGroups.push(sg);
      var dMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: makeChalkNumberTex('', '#fffdf5'), transparent: true, depthWrite: false }));
      dMesh.rotation.x = -Math.PI / 2;
      var dz = i === 0 || i === 6 ? 2.15 : (i <= 5 ? -1.4 : 1.4);
      dMesh.position.set(pos.x, 0.03, pos.z + dz); this.scene.add(dMesh); this.pitDecals.push(dMesh);
    }

    var qL = buildQuanFigurine(0x1d4ed8); qL.position.set(PIT_POS[0].x - 0.35, 0.02, PIT_POS[0].z - 0.35); this.scene.add(qL); this.quanMeshes[0] = qL;
    var qR = buildQuanFigurine(0xdc2626); qR.position.set(PIT_POS[6].x + 0.35, 0.02, PIT_POS[6].z - 0.35); this.scene.add(qR); this.quanMeshes[1] = qR;
  },

  _buildProps: function () {
    var bTex = makeBasketTexture();
    var makeBasket = function (zPos) {
      var bg = new THREE.Group();
      var dish = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.9, 0.14, 28), new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.78 }));
      dish.position.y = 0.07; dish.receiveShadow = true; dish.castShadow = true;
      var rim = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.075, 8, 28), new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.65 }));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.14;
      var pile = new THREE.Group(); pile.position.y = 0.16;
      bg.add(dish, rim, pile); bg.position.set(0, 0, zPos); bg.userData = { pile: pile };
      return bg;
    };
    this.basketGroups.p1 = makeBasket(3.75); this.basketGroups.p2 = makeBasket(-3.75);
    this.scene.add(this.basketGroups.p1, this.basketGroups.p2);

    var mkScore = function (zPos, col) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: makeChalkNumberTex('0', col), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(1.75, 0.03, zPos); return m;
    };
    this.scoreDecals.p1 = mkScore(3.75, '#fef08a'); this.scoreDecals.p2 = mkScore(-3.75, '#bae6fd');
    this.scene.add(this.scoreDecals.p1, this.scoreDecals.p2);

    this.setOpponentStyle(this.opponentDiff);
    this.handGroup = buildScoopHand(); this.scene.add(this.handGroup);
  },

  // ---------- 3D Juice VFX Spawners ----------
  spawnDropFX: function (pitIdx) {
    if (!this.ready) return;
    var p = PIT_POS[pitIdx];
    var mat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, side: THREE.DoubleSide, transparent: true, opacity: 0.68, depthWrite: false });
    var ring = new THREE.Mesh(this.shared.waveGeo, mat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.05, p.z); ring.scale.set(0.35, 0.35, 1);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, mat: mat, age: 0, life: 0.36, maxScale: 1.75 });
  },

  spawnCaptureFX: function (pitIdx, isQuan) {
    if (!this.ready) return;
    var p = PIT_POS[pitIdx];
    var col = isQuan ? 0xfbbf24 : 0x34d399;

    // Expanding shockwave ring
    var mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false });
    var ring = new THREE.Mesh(this.shared.waveGeo, mat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.08, p.z); ring.scale.set(0.4, 0.4, 1);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, mat: mat, age: 0, life: isQuan ? 0.8 : 0.52, maxScale: isQuan ? 4.8 : 2.8 });

    // Golden rising light pillar on Quan capture!
    if (isQuan) {
      var bMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 9, 20, 1, true), bMat);
      beam.position.set(p.x, 4.5, p.z);
      this.scene.add(beam);
      this.beams.push({ mesh: beam, mat: bMat, age: 0, life: 0.95 });
      this.triggerWinFireworks();
      this.shakeBoard(0.35);
    }

    // 3D Spark explosion!
    var count = isQuan ? 38 : 18;
    var pal = isQuan ? [0xfde047, 0xfb7185, 0xffffff, 0xfb923c] : [0x34d399, 0xfde047, 0x38bdf8, 0xffffff];
    for (var i = 0; i < count; i++) {
      var sm = new THREE.MeshBasicMaterial({ color: pal[i % pal.length], transparent: true, opacity: 1 });
      var sp = new THREE.Mesh(this.shared.sparkGeo, sm);
      sp.position.set(p.x, 0.35, p.z);
      var ang = Math.random() * Math.PI * 2, spd = (isQuan ? 3.2 : 2.0) + Math.random() * 4.5;
      this.scene.add(sp);
      this.sparks.push({ mesh: sp, mat: sm, vx: Math.cos(ang) * spd, vy: 3.5 + Math.random() * 5.2, vz: Math.sin(ang) * spd, age: 0, life: 0.55 + Math.random() * 0.35 });
    }
  },

  flyQuanToBasket: function (pitIdx, toPlayer) {
    if (!this.ready) return;
    var start = PIT_POS[pitIdx].clone(); start.y = 0.2;
    var end = new THREE.Vector3(toPlayer === 'p1' ? -0.3 : 0.3, 0.3, toPlayer === 'p1' ? 3.75 : -3.75);
    var mesh = buildQuanFigurine(pitIdx === 0 ? 0x1d4ed8 : 0xdc2626);
    mesh.position.copy(start); mesh.scale.set(0.85, 0.85, 0.85);
    this.scene.add(mesh);
    this.flyingArcs.push({ mesh: mesh, start: start, end: end, age: 0, life: 0.85 });
  },

  clearFireworks: function () {
    for (var i = 0; i < this.fwTimers.length; i++) clearTimeout(this.fwTimers[i]);
    this.fwTimers = [];
    for (var f = this.fireworks.length - 1; f >= 0; f--) {
      this.scene.remove(this.fireworks[f].mesh); this.fireworks[f].mat.dispose();
    }
    this.fireworks = [];
  },

  triggerWinFireworks: function () {
    if (!this.ready) return;
    var pal = [0xfde047, 0xf43f5e, 0x38bdf8, 0x34d399, 0xfb923c, 0xffffff];
    [0, 320, 680].forEach((delay, idx) => {
      var tid = setTimeout(() => {
        if (!this.ready) return;
        var ox = (idx - 1) * 3.0, oz = -1.5 + Math.random() * 1.6;
        for (var i = 0; i < 48; i++) {
          var mat = new THREE.MeshBasicMaterial({ color: pal[i % pal.length], transparent: true, opacity: 1 });
          var m = new THREE.Mesh(this.shared.fwGeo, mat);
          m.position.set(ox, 4.2, oz);
          var th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), spd = 2.8 + Math.random() * 5.0;
          this.scene.add(m);
          this.fireworks.push({ mesh: m, mat: mat, vx: Math.sin(ph) * Math.cos(th) * spd, vy: Math.cos(ph) * spd + 1.8, vz: Math.sin(ph) * Math.sin(th) * spd, age: 0, life: 1.2 + Math.random() * 0.45 });
        }
      }, delay);
      this.fwTimers.push(tid);
    });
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
    this.opponentMoodTimer = sec || 2.2;
    if (!this.opponentGroup) return;
    var u = this.opponentGroup.userData;
    var isSad = mood === 'sad', isShock = mood === 'shock', isHype = mood === 'hype' || mood === 'happy';
    u.smile.visible = !isSad && !isShock;
    u.shock.visible = isShock;
    u.sad.visible = isSad;
    u.tL.visible = isSad; u.tR.visible = isSad;
    u.starRing.visible = isHype || mood === 'think';
    if (isShock) { u.browL.position.y = 0.27; u.browR.position.y = 0.27; u.browL.rotation.z = 0.15; u.browR.rotation.z = -0.15; }
    else if (isSad) { u.browL.position.y = 0.2; u.browR.position.y = 0.2; u.browL.rotation.z = 0.35; u.browR.rotation.z = -0.35; }
    else if (isHype) { u.browL.position.y = 0.24; u.browR.position.y = 0.24; u.browL.rotation.z = -0.22; u.browR.rotation.z = 0.22; }
    else if (mood === 'think') { u.browL.position.y = 0.23; u.browR.position.y = 0.17; u.browL.rotation.z = 0; u.browR.rotation.z = -0.2; }
    else { u.browL.position.y = 0.19; u.browR.position.y = 0.19; u.browL.rotation.z = 0; u.browR.rotation.z = 0; }
  },

  moveHandTo: function (pitIdx, holding) {
    if (!this.handGroup || pitIdx < 0 || pitIdx > 11) return;
    this.handGroup.visible = true; this.handActive = true;
    var p = PIT_POS[pitIdx];
    this.handTarget.set(p.x, 1.05, p.z + 0.35);
    this.handGroup.userData.orb.visible = Boolean(holding);
  },

  hideHand: function () { this.handActive = false; if (this.handGroup) this.handGroup.visible = false; },
  shakeBoard: function (power) { this.shakePower = Math.max(this.shakePower, power || 0.25); },

  _fillCluster: function (group, count, isBasket, hasQuan) {
    group.clear();
    var show = Math.min(count, isBasket ? 28 : 16);
    for (var i = 0; i < show; i++) {
      var m = new THREE.Mesh(this.shared.pebbleGeo, this.shared.pebbleMats[i % this.shared.pebbleMats.length]);
      var ang = i * 2.39996;
      var rad = isBasket ? Math.sqrt(i / Math.max(show, 1)) * 0.68 : (i === 0 ? 0 : Math.min(0.58, 0.24 + Math.sqrt(i) * 0.14));
      var px = Math.cos(ang) * rad;
      var pz = Math.sin(ang) * rad + (hasQuan ? 0.58 : 0);
      m.position.set(px, 0.13 + Math.floor(i / 8) * 0.14, pz);
      m.scale.set(1.0 + (i % 3) * 0.08, 0.68, 0.88 + (i % 2) * 0.12);
      m.castShadow = true; m.receiveShadow = true; group.add(m);
    }
  },

  syncState: function (state) {
    if (!this.ready || !state) return;
    for (var i = 0; i < 12; i++) {
      var p = state.pits[i];
      this._fillCluster(this.pitStoneGroups[i], p.dan, false, (i === 0 || i === 6) && p.quan);
      var label = (i === 0 || i === 6) ? (p.quan ? (p.dan > 0 ? 'Q+' + p.dan : '') : (p.dan > 0 ? String(p.dan) : '')) : (p.dan > 0 ? String(p.dan) : '');
      var decal = this.pitDecals[i];
      if (decal.material.map) decal.material.map.dispose();
      decal.material.map = makeChalkNumberTex(label, '#fffdf5');
      decal.material.needsUpdate = true;
    }
    this.quanMeshes[0].visible = state.pits[0].quan;
    this.quanMeshes[1].visible = state.pits[6].quan;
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

    if (state.selectedPit >= 0 && state.selectedPit < 12 && state.selectedPit !== 0 && state.selectedPit !== 6) {
      var sp = PIT_POS[state.selectedPit];
      this.selectHighlight.position.set(sp.x, 0.026, sp.z);
      this.selectHighlight.visible = true;
    } else this.selectHighlight.visible = false;
  },

  projectPitToViewport: function (pitIdx, yOffset) {
    if (!this.ready || !this.container || !this.camera) return null;
    var p = pitIdx === 'ai' ? new THREE.Vector3(0, 2.85, -5.85) : PIT_POS[pitIdx].clone().add(new THREE.Vector3(0, yOffset || 0.4, 0));
    var v = p.project(this.camera);
    var rect = this.container.getBoundingClientRect();
    return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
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
    var w = Math.max(this.container.clientWidth, 200), h = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h);
  },

  _bindEvents: function () {
    var dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => { this.pointerDown = { x: e.clientX, y: e.clientY }; });
    dom.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) >= 7) return;
      var rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      var hits = this.raycaster.intersectObjects(this.pitHitMeshes);
      if (hits.length > 0 && this.callbacks.onPitClick) this.callbacks.onPitClick(hits[0].object.userData.pit);
    });
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') { this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(this.container); }
  },

  _loop: function (now) {
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    var dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now; this.clockTime += dt;

    for (var l = 0; l < this.lanterns.length; l++) this.lanterns[l].rotation.z = Math.sin(this.clockTime * 1.6 + l * 1.8) * 0.09;
    for (var fl = 0; fl < this.flags.length; fl++) this.flags[fl].userData.cloth.rotation.y = Math.sin(this.clockTime * 2.8 + fl) * 0.16;

    for (var i = 0; i < this.petals.length; i++) {
      var pt = this.petals[i];
      pt.mesh.position.y -= pt.spdY * dt;
      pt.mesh.position.x += Math.sin(this.clockTime * 1.4 + pt.sway) * 0.4 * dt;
      pt.mesh.rotation.x += dt * 1.5; pt.mesh.rotation.y += dt * 1.2;
      if (pt.mesh.position.y < 0.05) { pt.mesh.position.y = 7.5 + Math.random() * 2; pt.mesh.position.x = (Math.random() - 0.5) * 18; }
    }

    if (this.opponentGroup) {
      if (this.opponentMoodTimer > 0) {
        this.opponentMoodTimer -= dt;
        if (this.opponentMoodTimer <= 0) this.setOpponentMood('idle', 0);
      }
      var u = this.opponentGroup.userData;
      if (u.starRing.visible) u.starRing.rotation.y += dt * 4.5;
      if (this.opponentMood === 'happy' || this.opponentMood === 'hype') {
        this.opponentGroup.position.y = Math.abs(Math.sin(this.clockTime * 12)) * 0.48;
        u.head.rotation.z = Math.sin(this.clockTime * 9) * 0.15;
      } else if (this.opponentMood === 'shock' || this.opponentMood === 'sad') {
        this.opponentGroup.position.y = 0;
        u.head.rotation.y = Math.sin(this.clockTime * 20) * 0.2;
        u.head.rotation.x = this.opponentMood === 'sad' ? 0.28 : -0.15;
      } else if (this.opponentMood === 'think') {
        this.opponentGroup.position.y = 0;
        u.head.rotation.z = Math.sin(this.clockTime * 3.5) * 0.18;
        u.head.rotation.x = 0.18;
      } else {
        this.opponentGroup.position.y = Math.sin(this.clockTime * 2.2) * 0.04;
        u.head.rotation.set(-0.22, Math.sin(this.clockTime * 0.9) * 0.08, 0);
      }
    }

    for (var q = 0; q < 2; q++) if (this.quanMeshes[q] && this.quanMeshes[q].visible) this.quanMeshes[q].rotation.y = Math.sin(this.clockTime * 1.6 + q * 3) * 0.3;
    if (this.handGroup && this.handActive) {
      this.handGroup.position.lerp(this.handTarget, Math.min(1, dt * 16));
      this.handGroup.position.y += Math.sin(this.clockTime * 10) * 0.03;
    }

    // Shockwaves
    for (var w = this.shockwaves.length - 1; w >= 0; w--) {
      var sw = this.shockwaves[w]; sw.age += dt;
      var k = sw.age / sw.life;
      if (k >= 1) { this.scene.remove(sw.mesh); sw.mat.dispose(); this.shockwaves.splice(w, 1); continue; }
      var sc = 0.4 + k * sw.maxScale; sw.mesh.scale.set(sc, sc, 1); sw.mat.opacity = (1 - k) * 0.9;
    }

    // Rising Light Beams
    for (var b = this.beams.length - 1; b >= 0; b--) {
      var bm = this.beams[b]; bm.age += dt;
      var bk = bm.age / bm.life;
      if (bk >= 1) { this.scene.remove(bm.mesh); bm.mesh.geometry.dispose(); bm.mat.dispose(); this.beams.splice(b, 1); continue; }
      bm.mat.opacity = (1 - bk) * 0.58; bm.mesh.scale.set(1 + bk * 0.5, 1, 1 + bk * 0.5);
    }

    // Sparks
    for (var spIdx = this.sparks.length - 1; spIdx >= 0; spIdx--) {
      var sp = this.sparks[spIdx]; sp.age += dt;
      if (sp.age >= sp.life) { this.scene.remove(sp.mesh); sp.mat.dispose(); this.sparks.splice(spIdx, 1); continue; }
      sp.vy -= 14 * dt; sp.mesh.position.x += sp.vx * dt; sp.mesh.position.y += sp.vy * dt; sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * 8; sp.mesh.rotation.y += dt * 6; sp.mat.opacity = 1 - sp.age / sp.life;
    }

    // Fireworks
    for (var f = this.fireworks.length - 1; f >= 0; f--) {
      var fw = this.fireworks[f]; fw.age += dt;
      if (fw.age >= fw.life) { this.scene.remove(fw.mesh); fw.mat.dispose(); this.fireworks.splice(f, 1); continue; }
      fw.vy -= 7.5 * dt; fw.mesh.position.x += fw.vx * dt; fw.mesh.position.y += fw.vy * dt; fw.mesh.position.z += fw.vz * dt;
      fw.mesh.rotation.x += dt * 7; fw.mat.opacity = 1 - fw.age / fw.life;
    }

    // Flying captured Quan parabolic arc into basket!
    for (var a = this.flyingArcs.length - 1; a >= 0; a--) {
      var fa = this.flyingArcs[a]; fa.age += dt;
      var ak = Math.min(1, fa.age / fa.life);
      fa.mesh.position.lerpVectors(fa.start, fa.end, ak);
      fa.mesh.position.y += Math.sin(ak * Math.PI) * 3.8;
      fa.mesh.rotation.y += dt * 10;
      if (ak >= 1) { this.scene.remove(fa.mesh); this.flyingArcs.splice(a, 1); }
    }

    if (this.camLerpActive) {
      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 6));
      this.controls.target.lerp(this.desiredTarget, Math.min(1, dt * 6));
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.05) this.camLerpActive = false;
    }
    this.controls.update();

    if (this.shakePower > 0.005) {
      var ox = (Math.random() - 0.5) * this.shakePower, oy = (Math.random() - 0.5) * this.shakePower;
      this.camera.position.x += ox; this.camera.position.y += oy;
      this.renderer.render(this.scene, this.camera);
      this.camera.position.x -= ox; this.camera.position.y -= oy;
      this.shakePower *= Math.pow(0.04, dt);
    } else {
      this.shakePower = 0; this.renderer.render(this.scene, this.camera);
    }
  }
};

window.OAQ3D = OAQ3D;
window.dispatchEvent(new Event('oaq3d:ready'));
