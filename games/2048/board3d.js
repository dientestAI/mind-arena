/**
 * MIND ARENA — 2048 Neon Real-Time 3D Engine (Three.js + UnrealBloomPass)
 *  - Bàn cờ 4x4 obsidian-violet nổi có viền neon Tím/Cyan & 4 trụ năng lượng
 *  - Mỗi ô là 1 khối 3D phát sáng, chiều cao tăng dần theo giá trị (2 -> 2048 monolith!)
 *  - Số sắc nét vẽ bằng CanvasTexture 256x256 trên mặt trên từng khối
 *  - Trượt 3D mượt mà, nảy sinh ô mới, vòng sóng xung kích + tia lửa 3D + rung camera nhẹ khi gộp
 *  - Pháo hoa 3D khi chạm mốc 2048!
 *  - 3 góc camera: '3d', 'high', 'top' + parallax nhẹ theo chuột (không xung đột thao tác vuốt chơi)
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

var SIZE = 4;
var STEP = 1.68;
var OFFSET = (SIZE - 1) * STEP / 2;

var CAMERA_PRESETS = {
  '3d':   { pos: new THREE.Vector3(0, 8.2, 6.9),  look: new THREE.Vector3(0, -0.2, 0.25), label: '3D Nghiêng' },
  'high': { pos: new THREE.Vector3(0, 10.6, 3.6), look: new THREE.Vector3(0, 0, 0),       label: '3D Cao' },
  'top':  { pos: new THREE.Vector3(0, 11.4, 0.01), look: new THREE.Vector3(0, 0, 0),      label: 'Trên cao' }
};
var PRESET_ORDER = ['3d', 'high', 'top'];

var TILE_STYLES = {
  2:    { top: '#334155', side: 0x1e293b, emissive: 0x38bdf8, emInt: 0.12, text: '#e2e8f0', h: 0.36 },
  4:    { top: '#3730a3', side: 0x1e1b4b, emissive: 0x6366f1, emInt: 0.28, text: '#e0e7ff', h: 0.42 },
  8:    { top: '#0891b2', side: 0x164e63, emissive: 0x22d3ee, emInt: 0.46, text: '#ecfeff', h: 0.48 },
  16:   { top: '#2563eb', side: 0x1e3a8a, emissive: 0x38bdf8, emInt: 0.56, text: '#ffffff', h: 0.55 },
  32:   { top: '#7e22ce', side: 0x4c1d95, emissive: 0xa855f7, emInt: 0.65, text: '#ffffff', h: 0.62 },
  64:   { top: '#c026d3', side: 0x701a75, emissive: 0xe879f9, emInt: 0.72, text: '#ffffff', h: 0.70 },
  128:  { top: '#db2777', side: 0x831843, emissive: 0xf472b6, emInt: 0.78, text: '#ffffff', h: 0.78 },
  256:  { top: '#ea580c', side: 0x7c2d12, emissive: 0xfb923c, emInt: 0.82, text: '#ffffff', h: 0.86 },
  512:  { top: '#d97706', side: 0x78350f, emissive: 0xfbbf24, emInt: 0.90, text: '#fffbeb', h: 0.94 },
  1024: { top: '#eab308', side: 0x854d0e, emissive: 0xfde047, emInt: 0.96, text: '#1c1917', h: 1.02 },
  2048: { top: '#a855f7', side: 0x0e7490, emissive: 0xf0abfc, emInt: 1.12, text: '#ffffff', h: 1.15 }
};

function getTileStyle(val) {
  return TILE_STYLES[val] || { top: '#ec4899', side: 0x22d3ee, emissive: 0xffffff, emInt: 1.18, text: '#090d1a', h: 1.24 };
}

function rcToWorld(r, c) {
  return { x: c * STEP - OFFSET, z: r * STEP - OFFSET };
}

function makeTopTexture(value) {
  var st = getTileStyle(value);
  var canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  var ctx = canvas.getContext('2d');

  // Rich radial glass face
  var grad = ctx.createLinearGradient(0, 0, 256, 256);
  if (value === 2048) {
    grad.addColorStop(0, '#f0abfc');
    grad.addColorStop(0.5, '#8b5cf6');
    grad.addColorStop(1, '#22d3ee');
  } else if (value > 2048) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#67e8f9');
    grad.addColorStop(1, '#f472b6');
  } else {
    grad.addColorStop(0, st.top);
    grad.addColorStop(1, '#0b1020');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle top glossy highlight band
  var gloss = ctx.createLinearGradient(0, 0, 0, 120);
  gloss.addColorStop(0, 'rgba(255,255,255,0.34)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(10, 10, 236, 108);

  // Crisp glowing inner border frame
  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 236);

  // Sharp bold number
  var str = String(value);
  var fontSize = str.length <= 2 ? 124 : (str.length === 3 ? 98 : 74);
  ctx.font = '700 ' + fontSize + 'px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = value === 2048 ? '#090d1a' : st.text;
  ctx.fillText(str, 128, 134);

  var tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

var Neon20483D = {
  ready: false,
  failed: false,
  container: null,
  renderer: null,
  scene: null,
  camera: null,
  composer: null,
  bloomPass: null,
  texCache: new Map(),
  matCache: new Map(),
  tilesMap: new Map(), // id -> { id, mesh, value, targetX, targetZ, h, scale, bobPhase }
  shockwaves: [],
  sparks: [],
  fireworks: [],
  fwTimers: [],
  starField: null,
  ringHalo: null,
  impactLight: null,
  impactFlash: 0,
  presetName: '3d',
  camPosCur: new THREE.Vector3(),
  camLookCur: new THREE.Vector3(),
  mouseParallax: { x: 0, y: 0 },
  shakePower: 0,
  rafId: null,
  lastTime: 0,
  clockTime: 0,
  resizeObserver: null,
  _eventsBound: false,
  shared: {},

  isReady: function () { return this.ready; },

  mount: function (containerEl) {
    if (!containerEl || this.failed) return false;
    if (this.ready && this.container === containerEl) { this.resize(); return true; }
    this.container = containerEl;

    try {
      var w = Math.max(containerEl.clientWidth, 280);
      var h = Math.max(containerEl.clientHeight, 280);

      var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);
      this.renderer = renderer;

      var scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x060812, 0.025);
      this.scene = scene;

      var camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 80);
      this.camPosCur.copy(CAMERA_PRESETS['3d'].pos);
      this.camLookCur.copy(CAMERA_PRESETS['3d'].look);
      camera.position.copy(this.camPosCur);
      camera.lookAt(this.camLookCur);
      this.camera = camera;

      var composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      var bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.52, 0.42, 0.36);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;

      this.shared = {
        cubeGeo: new THREE.BoxGeometry(1.48, 1, 1.48),
        sparkGeo: new THREE.OctahedronGeometry(0.065, 0),
        fwGeo: new THREE.BoxGeometry(0.11, 0.11, 0.11),
        waveGeo: new THREE.RingGeometry(0.45, 0.62, 32)
      };

      this._buildLighting();
      this._buildBoard();
      this._buildEnvFX();

      if (!this._eventsBound) {
        this._eventsBound = true;
        document.addEventListener('pointermove', (e) => {
          this.mouseParallax.x = (e.clientX / window.innerWidth - 0.5) * 0.9;
          this.mouseParallax.y = (e.clientY / window.innerHeight - 0.5) * 0.55;
        }, { passive: true });
        window.addEventListener('resize', () => this.resize());
      }
      if (this.resizeObserver) { this.resizeObserver.disconnect(); }
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(containerEl);
      }

      this.ready = true;
      this.lastTime = performance.now();
      this._loop(this.lastTime);
      return true;
    } catch (err) {
      console.warn('[Neon20483D] WebGL failed, fallback 2D:', err);
      this.failed = true;
      return false;
    }
  },

  _getTexture: function (val) {
    if (!this.texCache.has(val)) {
      this.texCache.set(val, makeTopTexture(val));
    }
    return this.texCache.get(val);
  },

  _buildLighting: function () {
    var scene = this.scene;
    scene.add(new THREE.AmbientLight(0xb4c6fc, 0.58));
    scene.add(new THREE.HemisphereLight(0xe879f9, 0x0f172a, 0.55));
    var key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(6, 12, 8);
    scene.add(key);
    var rimA = new THREE.DirectionalLight(0xa855f7, 0.72);
    rimA.position.set(-8, 5, -5);
    scene.add(rimA);
    var rimB = new THREE.DirectionalLight(0x22d3ee, 0.65);
    rimB.position.set(8, 5, 5);
    scene.add(rimB);

    this.impactLight = new THREE.PointLight(0xe879f9, 0.4, 8, 1.5);
    this.impactLight.position.set(0, 1.8, 0);
    scene.add(this.impactLight);
  },

  _buildBoard: function () {
    var board = new THREE.Group();

    // Main obsidian-violet slab
    var slab = new THREE.Mesh(
      new THREE.BoxGeometry(7.35, 0.46, 7.35),
      new THREE.MeshPhysicalMaterial({ color: 0x0c1022, metalness: 0.45, roughness: 0.25, clearcoat: 0.7 })
    );
    slab.position.y = -0.23;
    board.add(slab);

    var base = new THREE.Mesh(
      new THREE.BoxGeometry(7.85, 0.42, 7.85),
      new THREE.MeshStandardMaterial({ color: 0x060812, metalness: 0.8, roughness: 0.35 })
    );
    base.position.y = -0.62;
    board.add(base);

    // Neon purple/cyan edge rails
    var railP = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    var railC = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    var rN = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 0.08), railP); rN.position.set(0, -0.01, -3.72);
    var rW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 7.6), railP); rW.position.set(-3.72, -0.01, 0);
    var rS = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 0.08), railC); rS.position.set(0, -0.01, 3.72);
    var rE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 7.6), railC); rE.position.set(3.72, -0.01, 0);
    board.add(rN, rW, rS, rE);

    // Corner pylons
    var pyGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.56, 6);
    [[-3.82, -3.82, 0xa855f7], [3.82, -3.82, 0xec4899], [-3.82, 3.82, 0x6366f1], [3.82, 3.82, 0x22d3ee]].forEach(function (c) {
      var p = new THREE.Mesh(pyGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: c[2], emissiveIntensity: 0.9, metalness: 0.85, roughness: 0.2 }));
      p.position.set(c[0], -0.22, c[1]);
      board.add(p);
    });

    // 16 recessed dark wells
    var wellGeo = new THREE.BoxGeometry(1.52, 0.04, 1.52);
    var wellMat = new THREE.MeshStandardMaterial({ color: 0x050814, roughness: 0.55, metalness: 0.25 });
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var w = rcToWorld(r, c);
        var well = new THREE.Mesh(wellGeo, wellMat);
        well.position.set(w.x, 0.005, w.z);
        board.add(well);
      }
    }

    this.scene.add(board);
  },

  _buildEnvFX: function () {
    var halo = new THREE.Group();
    halo.position.y = -1.7;
    var r1 = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 5.76, 64),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
    );
    r1.rotation.x = -Math.PI / 2;
    var r2 = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 6.92, 64),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.22 })
    );
    r2.rotation.x = -Math.PI / 2;
    halo.add(r1, r2);
    this.ringHalo = halo;
    this.scene.add(halo);

    var n = 190;
    var pos = new Float32Array(n * 3);
    var cols = new Float32Array(n * 3);
    var cA = new THREE.Color(0xa855f7), cB = new THREE.Color(0x22d3ee), cC = new THREE.Color(0xec4899);
    for (var i = 0; i < n; i++) {
      var rad = 6 + Math.random() * 14;
      var ang = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = (Math.random() - 0.35) * 12;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      var col = i % 3 === 0 ? cA : (i % 3 === 1 ? cB : cC);
      cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.starField = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.72 }));
    this.scene.add(this.starField);
  },

  _makeMaterials: function (value) {
    if (this.matCache.has(value)) return this.matCache.get(value);
    var st = getTileStyle(value);
    var sideMat = new THREE.MeshStandardMaterial({
      color: st.side,
      emissive: st.emissive,
      emissiveIntensity: st.emInt * 0.72,
      metalness: 0.55,
      roughness: 0.25
    });
    var tex = this._getTexture(value);
    var topMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: Math.min(0.55, st.emInt * 0.38),
      metalness: 0.2,
      roughness: 0.18
    });
    var mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    this.matCache.set(value, mats);
    return mats;
  },

  syncTiles: function (tiles) {
    if (!this.ready) return;
    var aliveIds = new Set();

    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      aliveIds.add(t.id);
      var w = rcToWorld(t.r, t.c);
      var st = getTileStyle(t.value);
      var existing = this.tilesMap.get(t.id);

      if (!existing) {
        var mesh = new THREE.Mesh(this.shared.cubeGeo, this._makeMaterials(t.value));
        var startScale = t.isNew ? 0.18 : (t.isMerged ? 1.28 : 1);
        mesh.scale.set(startScale, st.h * startScale, startScale);
        mesh.position.set(w.x, t.isNew ? st.h * 0.5 + 0.5 : st.h * 0.5, w.z);
        this.scene.add(mesh);

        existing = {
          id: t.id,
          mesh: mesh,
          value: t.value,
          h: st.h,
          targetX: w.x,
          targetZ: w.z,
          scale: startScale,
          bobPhase: Math.random() * Math.PI * 2
        };
        this.tilesMap.set(t.id, existing);

        if (t.isMerged) {
          this._spawnMergeFX(w.x, w.z, st.emissive, t.value);
        }
      } else {
        existing.targetX = w.x;
        existing.targetZ = w.z;
        if (existing.value !== t.value) {
          existing.value = t.value;
          existing.h = st.h;
          existing.mesh.material = this._makeMaterials(t.value);
        }
      }
    }

    // Remove gone tiles
    this.tilesMap.forEach((entry, id) => {
      if (!aliveIds.has(id)) {
        this.scene.remove(entry.mesh);
        this.tilesMap.delete(id);
      }
    });
  },

  _spawnMergeFX: function (x, z, color, value) {
    // Shockwave ring
    var mat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
    var ring = new THREE.Mesh(this.shared.waveGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.06, z);
    ring.scale.set(0.5, 0.5, 1);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, mat: mat, age: 0, life: 0.48 });

    // Sparks
    var count = value >= 128 ? 22 : 12;
    for (var i = 0; i < count; i++) {
      var sm = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffffff : color, transparent: true, opacity: 1 });
      var sp = new THREE.Mesh(this.shared.sparkGeo, sm);
      sp.position.set(x, 0.45, z);
      var ang = Math.random() * Math.PI * 2;
      var spd = 2.0 + Math.random() * 3.8;
      this.scene.add(sp);
      this.sparks.push({
        mesh: sp, mat: sm,
        vx: Math.cos(ang) * spd, vy: 2.5 + Math.random() * 4.2, vz: Math.sin(ang) * spd,
        age: 0, life: 0.45 + Math.random() * 0.28
      });
    }

    if (this.impactLight) {
      this.impactLight.position.set(x, 1.9, z);
      this.impactLight.color.setHex(color);
      this.impactFlash = value >= 128 ? 4.2 : 2.5;
    }
    if (value >= 64) {
      this.shakePower = Math.max(this.shakePower, Math.min(0.24, 0.08 + Math.log2(value) * 0.015));
    }
  },

  clearFireworks: function () {
    for (var i = 0; i < this.fwTimers.length; i++) clearTimeout(this.fwTimers[i]);
    this.fwTimers = [];
    for (var f = this.fireworks.length - 1; f >= 0; f--) {
      this.scene.remove(this.fireworks[f].mesh);
      this.fireworks[f].mat.dispose();
    }
    this.fireworks = [];
  },

  triggerWinFireworks: function () {
    if (!this.ready) return;
    this.clearFireworks();
    var palette = [0xf0abfc, 0x22d3ee, 0xfbbf24, 0xa855f7, 0xffffff];
    [0, 320, 650].forEach((delay, idx) => {
      var tid = setTimeout(() => {
        if (!this.ready) return;
        var ox = (idx - 1) * 1.8;
        var oz = (Math.random() - 0.5) * 1.5;
        for (var i = 0; i < 55; i++) {
          var mat = new THREE.MeshBasicMaterial({ color: palette[i % palette.length], transparent: true, opacity: 1 });
          var m = new THREE.Mesh(this.shared.fwGeo, mat);
          m.position.set(ox, 2.2, oz);
          var th = Math.random() * Math.PI * 2;
          var ph = Math.acos(2 * Math.random() - 1);
          var spd = 2.8 + Math.random() * 4.6;
          this.scene.add(m);
          this.fireworks.push({
            mesh: m, mat: mat,
            vx: Math.sin(ph) * Math.cos(th) * spd, vy: Math.cos(ph) * spd + 1.6, vz: Math.sin(ph) * Math.sin(th) * spd,
            age: 0, life: 1.2 + Math.random() * 0.5
          });
        }
      }, delay);
      this.fwTimers.push(tid);
    });
  },

  cycleCamera: function () {
    var idx = (PRESET_ORDER.indexOf(this.presetName) + 1) % PRESET_ORDER.length;
    this.presetName = PRESET_ORDER[idx];
    return { key: this.presetName, label: CAMERA_PRESETS[this.presetName].label };
  },

  resize: function () {
    if (!this.container || !this.renderer || !this.camera || !this.composer) return;
    var w = Math.max(this.container.clientWidth, 200);
    var h = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
  },

  _loop: function (now) {
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    var dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.clockTime += dt;

    if (this.starField) this.starField.rotation.y += dt * 0.035;
    if (this.ringHalo) this.ringHalo.rotation.z -= dt * 0.08;

    // Smooth slide + spawn/merge scale ease + subtle bob for high tiles
    var lerpK = Math.min(1, dt * 18);
    this.tilesMap.forEach((t) => {
      t.mesh.position.x += (t.targetX - t.mesh.position.x) * lerpK;
      t.mesh.position.z += (t.targetZ - t.mesh.position.z) * lerpK;
      t.scale += (1 - t.scale) * Math.min(1, dt * 12);
      var bob = t.value >= 512 ? Math.sin(this.clockTime * 3.8 + t.bobPhase) * 0.045 : 0;
      t.mesh.scale.set(t.scale, t.h * t.scale, t.scale);
      t.mesh.position.y += ((t.h * t.scale * 0.5 + 0.02 + bob) - t.mesh.position.y) * Math.min(1, dt * 14);
    });

    // Shockwaves
    for (var i = this.shockwaves.length - 1; i >= 0; i--) {
      var wv = this.shockwaves[i];
      wv.age += dt;
      var k = wv.age / wv.life;
      if (k >= 1) { this.scene.remove(wv.mesh); wv.mat.dispose(); this.shockwaves.splice(i, 1); continue; }
      var s = 0.6 + k * 2.5;
      wv.mesh.scale.set(s, s, 1);
      wv.mat.opacity = (1 - k) * 0.9;
    }

    // Sparks
    for (var j = this.sparks.length - 1; j >= 0; j--) {
      var sp = this.sparks[j];
      sp.age += dt;
      if (sp.age >= sp.life) { this.scene.remove(sp.mesh); sp.mat.dispose(); this.sparks.splice(j, 1); continue; }
      sp.vy -= 13 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * 7;
      sp.mesh.rotation.y += dt * 6;
      sp.mat.opacity = 1 - sp.age / sp.life;
    }

    // Fireworks
    for (var f = this.fireworks.length - 1; f >= 0; f--) {
      var fw = this.fireworks[f];
      fw.age += dt;
      if (fw.age >= fw.life) { this.scene.remove(fw.mesh); fw.mat.dispose(); this.fireworks.splice(f, 1); continue; }
      fw.vy -= 7 * dt;
      fw.mesh.position.x += fw.vx * dt;
      fw.mesh.position.y += fw.vy * dt;
      fw.mesh.position.z += fw.vz * dt;
      fw.mesh.rotation.x += dt * 6;
      fw.mat.opacity = 1 - fw.age / fw.life;
    }

    this.impactFlash = Math.max(0.35, this.impactFlash - dt * 5.5);
    if (this.impactLight) this.impactLight.intensity = this.impactFlash;

    // Smooth camera preset + subtle mouse parallax + micro shake
    var p = CAMERA_PRESETS[this.presetName];
    var targetPos = new THREE.Vector3(
      p.pos.x + (this.presetName === 'top' ? 0 : this.mouseParallax.x),
      p.pos.y,
      p.pos.z + (this.presetName === 'top' ? 0 : this.mouseParallax.y)
    );
    this.camPosCur.lerp(targetPos, Math.min(1, dt * 6));
    this.camLookCur.lerp(p.look, Math.min(1, dt * 6));

    this.camera.position.copy(this.camPosCur);
    if (this.shakePower > 0.004) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakePower;
      this.camera.position.y += (Math.random() - 0.5) * this.shakePower;
      this.shakePower *= Math.pow(0.05, dt);
    } else {
      this.shakePower = 0;
    }
    this.camera.lookAt(this.camLookCur);

    this.composer.render();
  }
};

window.Neon20483D = Neon20483D;
window.dispatchEvent(new Event('neon20483d:ready'));
