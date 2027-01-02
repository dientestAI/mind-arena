/**
 * MIND ARENA — Sudoku Zen 9x9 Real-Time 3D Engine (Three.js + UnrealBloomPass)
 *  - Phiến đá obsidian viền vàng hổ phách 9x9 nổi trên vòng mandala ánh sáng xoay chậm
 *  - 4 thanh vàng 3D nổi tách bạch 9 khối 3x3 + 4 trụ đèn góc phát sáng
 *  - 81 ô phím nổi 3D dùng CanvasTexture động 128x128 (hỗ trợ số đề bài, người điền, gợi ý, lỗi, và ghi chú 3x3!)
 *  - Chọn ô -> phím nâng lên nhẹ + rọi PointLight vàng + nâng ô trùng số + tô sáng hàng/cột/khối
 *  - Điền đúng: nảy phím + vòng sóng + tia lửa vàng | Điền sai: rung ngang 3D + rung camera nhẹ
 *  - Hoàn thành hàng/cột/khối: sóng vàng lan 9 ô | Thắng: pháo hoa 3D 3 đợt
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

var CELL = 1.0;
var BOX_GAP = 0.14;
var REST_Y = 0.08;

var CAMERA_PRESETS = {
  '3d':   { pos: new THREE.Vector3(0, 12.2, 10.2), target: new THREE.Vector3(0, 0, 0.3), label: '3D Nghiêng' },
  'high': { pos: new THREE.Vector3(0, 14.0, 4.8),  target: new THREE.Vector3(0, 0, 0),   label: '3D Cao' },
  'top':  { pos: new THREE.Vector3(0, 15.6, 0.01), target: new THREE.Vector3(0, 0, 0),   label: 'Trên cao' }
};
var PRESET_ORDER = ['3d', 'high', 'top'];

function idxToCoord(idx) {
  // idx: 0..8 -> world center with extra gap separating 3x3 boxes
  var box = (idx / 3) | 0;
  return (idx - 4) * CELL + (box - 1) * BOX_GAP;
}

function boxIndex(r, c) {
  return ((r / 3) | 0) * 3 + ((c / 3) | 0);
}

var Sudoku3DEngine = {
  ready: false,
  failed: false,
  container: null,
  callbacks: null,
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  composer: null,
  bloomPass: null,
  raycaster: new THREE.Raycaster(),
  pointerNDC: new THREE.Vector2(),
  cellMeshes: [],
  cells: [], // 9x9 matrix of { mesh, canvas, ctx, tex, targetY, y, shakeTimer, waveTimer, pulseBoost }
  shockwaves: [],
  sparks: [],
  fireworks: [],
  fwTimers: [],
  mandalaGroup: null,
  fireflies: null,
  selLight: null,
  presetName: '3d',
  camLerpActive: false,
  desiredCamPos: new THREE.Vector3(),
  desiredTarget: new THREE.Vector3(),
  shakePower: 0,
  pointerDown: { x: 0, y: 0 },
  baseOffset: new THREE.Vector3(),
  rafId: null,
  lastTime: 0,
  clockTime: 0,
  resizeObserver: null,
  shared: {},
  lastState: null,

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

      var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);
      this.renderer = renderer;

      var scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x070a14, 0.02);
      this.scene = scene;

      var camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 90);
      camera.position.copy(CAMERA_PRESETS['3d'].pos);
      this.camera = camera;

      var controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 7.5;
      controls.maxDistance = 20;
      controls.maxPolarAngle = Math.PI * 0.45;
      controls.minPolarAngle = 0.02;
      controls.target.copy(CAMERA_PRESETS['3d'].target);
      controls.addEventListener('start', () => { this.camLerpActive = false; });
      this.controls = controls;

      var composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      var bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.4, 0.44);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;

      this.shared = {
        cellGeo: new THREE.BoxGeometry(0.92, 0.14, 0.92),
        sparkGeo: new THREE.OctahedronGeometry(0.055, 0),
        fwGeo: new THREE.BoxGeometry(0.11, 0.11, 0.11),
        waveGeo: new THREE.RingGeometry(0.32, 0.46, 28)
      };

      this._buildLighting();
      this._buildTabletAndCells();
      this._buildEnvironment();
      this._bindEvents();

      this.ready = true;
      this.lastTime = performance.now();
      this._loop(this.lastTime);
      return true;
    } catch (err) {
      console.warn('[Sudoku3D] WebGL init failed, falling back to 2D:', err);
      this.failed = true;
      return false;
    }
  },

  _buildLighting: function () {
    var scene = this.scene;
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.62));
    scene.add(new THREE.HemisphereLight(0xfde68a, 0x0f172a, 0.52));

    var key = new THREE.DirectionalLight(0xfffbeb, 1.15);
    key.position.set(8, 14, 10);
    scene.add(key);

    var rimAmber = new THREE.DirectionalLight(0xf59e0b, 0.55);
    rimAmber.position.set(-10, 6, -8);
    scene.add(rimAmber);

    this.selLight = new THREE.PointLight(0xfbbf24, 1.8, 5.5, 1.5);
    this.selLight.position.set(0, 1.6, 0);
    scene.add(this.selLight);
  },

  _buildTabletAndCells: function () {
    var scene = this.scene;
    var tablet = new THREE.Group();

    // Sculpted obsidian tablet slab
    var span = 9 * CELL + 2 * BOX_GAP + 0.62;
    var slab = new THREE.Mesh(
      new THREE.BoxGeometry(span, 0.44, span),
      new THREE.MeshPhysicalMaterial({ color: 0x0d1221, metalness: 0.42, roughness: 0.28, clearcoat: 0.65 })
    );
    slab.position.y = -0.22;
    tablet.add(slab);

    var plinth = new THREE.Mesh(
      new THREE.BoxGeometry(span + 0.56, 0.36, span + 0.56),
      new THREE.MeshStandardMaterial({ color: 0x060812, metalness: 0.78, roughness: 0.36 })
    );
    plinth.position.y = -0.58;
    tablet.add(plinth);

    // Glowing gold outer rails
    var goldMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    var half = span / 2 + 0.04;
    var rN = new THREE.Mesh(new THREE.BoxGeometry(span + 0.14, 0.07, 0.07), goldMat); rN.position.set(0, 0.02, -half);
    var rS = new THREE.Mesh(new THREE.BoxGeometry(span + 0.14, 0.07, 0.07), goldMat); rS.position.set(0, 0.02, half);
    var rW = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, span + 0.14), goldMat); rW.position.set(-half, 0.02, 0);
    var rE = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, span + 0.14), goldMat); rE.position.set(half, 0.02, 0);
    tablet.add(rN, rS, rW, rE);

    // Raised glowing gold dividers separating 3x3 blocks
    var divMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0.72, metalness: 0.85, roughness: 0.2 });
    var divLen = 9 * CELL + 2 * BOX_GAP + 0.12;
    [-1.5 - BOX_GAP * 0.5, 1.5 + BOX_GAP * 0.5].forEach(function (coord) {
      var v = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.18, divLen), divMat);
      v.position.set(coord, 0.08, 0);
      var h = new THREE.Mesh(new THREE.BoxGeometry(divLen, 0.18, 0.085), divMat);
      h.position.set(0, 0.08, coord);
      tablet.add(v, h);
    });

    // 4 Corner golden lantern pylons
    var pyGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.62, 6);
    var pCoord = half + 0.08;
    [[-pCoord, -pCoord], [pCoord, -pCoord], [-pCoord, pCoord], [pCoord, pCoord]].forEach(function (pt) {
      var p = new THREE.Mesh(pyGeo, divMat);
      p.position.set(pt[0], -0.14, pt[1]);
      tablet.add(p);
    });

    // 81 tactile keycap cells with individual dynamic CanvasTexture
    this.cells = [];
    this.cellMeshes = [];
    var sideBaseMat = new THREE.MeshStandardMaterial({ color: 0x131b31, metalness: 0.35, roughness: 0.45 });

    for (var r = 0; r < 9; r++) {
      var row = [];
      for (var c = 0; c < 9; c++) {
        var canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        var ctx = canvas.getContext('2d');
        var tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;

        var topMat = new THREE.MeshBasicMaterial({ map: tex });
        var mesh = new THREE.Mesh(this.shared.cellGeo, [sideBaseMat, sideBaseMat, topMat, sideBaseMat, sideBaseMat, sideBaseMat]);
        var wx = idxToCoord(c);
        var wz = idxToCoord(r);
        mesh.position.set(wx, REST_Y, wz);
        mesh.userData = { r: r, c: c };
        tablet.add(mesh);
        this.cellMeshes.push(mesh);

        row.push({
          r: r, c: c, wx: wx, wz: wz,
          mesh: mesh, canvas: canvas, ctx: ctx, tex: tex,
          targetY: REST_Y, y: REST_Y,
          shakeTimer: 0, waveTimer: 0
        });
      }
      this.cells.push(row);
    }

    scene.add(tablet);
  },

  _buildEnvironment: function () {
    var mandala = new THREE.Group();
    mandala.position.y = -2.1;
    var r1 = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 6.96, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
    );
    r1.rotation.x = -Math.PI / 2;
    var r2 = new THREE.Mesh(
      new THREE.RingGeometry(8.2, 8.34, 6),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide, transparent: true, opacity: 0.16 })
    );
    r2.rotation.x = -Math.PI / 2;
    mandala.add(r1, r2);
    this.mandalaGroup = mandala;
    this.scene.add(mandala);

    // Warm golden zen fireflies
    var count = 170;
    var pos = new Float32Array(count * 3);
    var col = new Float32Array(count * 3);
    var cA = new THREE.Color(0xfbbf24), cB = new THREE.Color(0x34d399), cC = new THREE.Color(0xfde68a);
    for (var i = 0; i < count; i++) {
      var rad = 7 + Math.random() * 14;
      var ang = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = (Math.random() - 0.3) * 11;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      var cc = i % 3 === 0 ? cA : (i % 3 === 1 ? cB : cC);
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.fireflies = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.72 }));
    this.scene.add(this.fireflies);
  },

  _paintCell: function (cell, info) {
    var ctx = cell.ctx;
    var bg = info.boxAlt ? '#11182c' : '#0b1020';
    var border = 'rgba(148,163,255,0.18)';

    if (info.isError) {
      bg = '#3b0f22';
      border = '#fb7185';
    } else if (info.isSelected) {
      bg = '#4a3006';
      border = '#fde047';
    } else if (info.isSame) {
      bg = '#382509';
      border = '#f59e0b';
    } else if (info.isPeer) {
      bg = '#1c1d30';
      border = 'rgba(245,158,11,0.34)';
    }

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);

    // Subtle top sheen
    var g = ctx.createLinearGradient(0, 0, 0, 56);
    g.addColorStop(0, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 56);

    ctx.strokeStyle = border;
    ctx.lineWidth = info.isSelected ? 7 : 3;
    ctx.strokeRect(3, 3, 122, 122);

    if (info.paused) {
      ctx.fillStyle = 'rgba(251,191,36,0.35)';
      ctx.beginPath();
      ctx.arc(64, 64, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (info.val > 0) {
      ctx.font = (info.type === 'given' ? '700' : '600') + ' 76px "Space Grotesk", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = info.type === 'error'
        ? '#fda4af'
        : (info.type === 'hint' ? '#6ee7b7' : (info.type === 'given' ? '#f8fafc' : '#fde047'));
      ctx.fillText(String(info.val), 64, 68);
    } else if (info.notes > 0) {
      ctx.font = '700 24px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var d = 1; d <= 9; d++) {
        if (!(info.notes & (1 << (d - 1)))) continue;
        var nr = ((d - 1) / 3) | 0;
        var nc = (d - 1) % 3;
        ctx.fillStyle = info.matchDigit === d ? '#fde047' : 'rgba(148,163,184,0.78)';
        ctx.fillText(String(d), 24 + nc * 40, 26 + nr * 39);
      }
    }

    cell.tex.needsUpdate = true;
  },

  syncBoard: function (state) {
    if (!this.ready || !state) return;
    this.lastState = state;
    var sr = state.selected.r;
    var sc = state.selected.c;
    var hasSel = sr >= 0 && sc >= 0;
    var selBox = hasSel ? boxIndex(sr, sc) : -1;
    var matchDigit = hasSel ? state.board[sr][sc] : 0;

    if (this.selLight) {
      if (hasSel && !state.paused) {
        var scell = this.cells[sr][sc];
        this.selLight.position.set(scell.wx, 1.45, scell.wz);
        this.selLight.color.setHex(state.cellType[sr][sc] === 'error' ? 0xfb7185 : 0xfbbf24);
        this.selLight.intensity = 1.8;
      } else {
        this.selLight.intensity = 0;
      }
    }

    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var cell = this.cells[r][c];
        var isSel = hasSel && r === sr && c === sc;
        var isPeer = hasSel && !isSel && (r === sr || c === sc || boxIndex(r, c) === selBox);
        var isSame = hasSel && !isSel && matchDigit > 0 && state.board[r][c] === matchDigit;
        var isError = state.cellType[r][c] === 'error';

        this._paintCell(cell, {
          val: state.board[r][c],
          type: state.cellType[r][c],
          notes: state.notes[r][c],
          matchDigit: matchDigit,
          isSelected: isSel,
          isPeer: isPeer,
          isSame: isSame,
          isError: isError,
          boxAlt: boxIndex(r, c) % 2 === 1,
          paused: state.paused
        });

        cell.targetY = isSel ? REST_Y + 0.16 : (isSame ? REST_Y + 0.08 : (isPeer ? REST_Y + 0.02 : REST_Y));
      }
    }
  },

  pulseCell: function (r, c, kind) {
    if (!this.ready || r < 0 || r > 8 || c < 0 || c > 8) return;
    var cell = this.cells[r][c];
    if (kind === 'error') {
      cell.shakeTimer = 0.36;
      this.shakePower = Math.max(this.shakePower, 0.16);
    } else if (kind === 'placed') {
      cell.y = REST_Y + 0.36;
      this._spawnShockwave(cell.wx, cell.wz, 0xfbbf24);
      this._spawnSparks(cell.wx, cell.wz, 0xfde047, 10);
    } else if (kind === 'group') {
      cell.waveTimer = 0.45;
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
    var palette = [0xfbbf24, 0x34d399, 0x38bdf8, 0xfde68a, 0xffffff];
    [0, 320, 680].forEach((delay, idx) => {
      var tid = setTimeout(() => {
        if (!this.ready) return;
        var ox = (idx - 1) * 2.2;
        var oz = (Math.random() - 0.5) * 2;
        for (var i = 0; i < 55; i++) {
          var mat = new THREE.MeshBasicMaterial({ color: palette[i % palette.length], transparent: true, opacity: 1 });
          var m = new THREE.Mesh(this.shared.fwGeo, mat);
          m.position.set(ox, 2.3, oz);
          var th = Math.random() * Math.PI * 2;
          var ph = Math.acos(2 * Math.random() - 1);
          var spd = 2.8 + Math.random() * 4.8;
          this.scene.add(m);
          this.fireworks.push({
            mesh: m, mat: mat,
            vx: Math.sin(ph) * Math.cos(th) * spd, vy: Math.cos(ph) * spd + 1.8, vz: Math.sin(ph) * Math.sin(th) * spd,
            age: 0, life: 1.2 + Math.random() * 0.5
          });
        }
      }, delay);
      this.fwTimers.push(tid);
    });
  },

  _spawnShockwave: function (x, z, color) {
    var mat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
    var mesh = new THREE.Mesh(this.shared.waveGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.2, z);
    mesh.scale.set(0.4, 0.4, 1);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh: mesh, mat: mat, age: 0, life: 0.42 });
  },

  _spawnSparks: function (x, z, color, count) {
    for (var i = 0; i < count; i++) {
      var mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffffff : color, transparent: true, opacity: 1 });
      var mesh = new THREE.Mesh(this.shared.sparkGeo, mat);
      mesh.position.set(x, 0.28, z);
      var ang = Math.random() * Math.PI * 2;
      var spd = 1.6 + Math.random() * 2.8;
      this.scene.add(mesh);
      this.sparks.push({
        mesh: mesh, mat: mat,
        vx: Math.cos(ang) * spd, vy: 2.0 + Math.random() * 3.0, vz: Math.sin(ang) * spd,
        age: 0, life: 0.42 + Math.random() * 0.24
      });
    }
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
    if (!this.container || !this.renderer || !this.camera || !this.composer) return;
    var w = Math.max(this.container.clientWidth, 200);
    var h = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
  },

  _bindEvents: function () {
    var dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.pointerDown = { x: e.clientX, y: e.clientY };
    });
    dom.addEventListener('pointerup', (e) => {
      var dist = Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y);
      if (dist >= 7) return;
      var rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      var hits = this.raycaster.intersectObjects(this.cellMeshes);
      if (hits.length > 0 && this.callbacks.onCellSelect) {
        var ud = hits[0].object.userData;
        this.callbacks.onCellSelect(ud.r, ud.c);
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

    if (this.mandalaGroup) this.mandalaGroup.rotation.z += dt * 0.06;
    if (this.fireflies) this.fireflies.rotation.y -= dt * 0.03;

    // Animate 81 tactile keycap cells
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var cell = this.cells[r][c];
        var goalY = cell.targetY;
        if (cell.waveTimer > 0) {
          cell.waveTimer = Math.max(0, cell.waveTimer - dt);
          goalY += Math.sin(cell.waveTimer / 0.45 * Math.PI) * 0.28;
        }
        cell.y += (goalY - cell.y) * Math.min(1, dt * 14);
        cell.mesh.position.y = cell.y;

        if (cell.shakeTimer > 0) {
          cell.shakeTimer = Math.max(0, cell.shakeTimer - dt);
          cell.mesh.position.x = cell.wx + Math.sin(this.clockTime * 55) * 0.09 * (cell.shakeTimer / 0.36);
        } else {
          cell.mesh.position.x = cell.wx;
        }
      }
    }

    // Shockwaves
    for (var i = this.shockwaves.length - 1; i >= 0; i--) {
      var wv = this.shockwaves[i];
      wv.age += dt;
      var k = wv.age / wv.life;
      if (k >= 1) { this.scene.remove(wv.mesh); wv.mat.dispose(); this.shockwaves.splice(i, 1); continue; }
      var s = 0.4 + k * 2.2;
      wv.mesh.scale.set(s, s, 1);
      wv.mat.opacity = (1 - k) * 0.9;
    }

    // Sparks
    for (var j = this.sparks.length - 1; j >= 0; j--) {
      var sp = this.sparks[j];
      sp.age += dt;
      if (sp.age >= sp.life) { this.scene.remove(sp.mesh); sp.mat.dispose(); this.sparks.splice(j, 1); continue; }
      sp.vy -= 12 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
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
      fw.mat.opacity = 1 - fw.age / fw.life;
    }

    if (this.camLerpActive) {
      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 6));
      this.controls.target.lerp(this.desiredTarget, Math.min(1, dt * 6));
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.06) this.camLerpActive = false;
    }
    this.controls.update();

    if (this.shakePower > 0.004) {
      this.baseOffset.set((Math.random() - 0.5) * this.shakePower, (Math.random() - 0.5) * this.shakePower, 0);
      this.camera.position.add(this.baseOffset);
      this.composer.render();
      this.camera.position.sub(this.baseOffset);
      this.shakePower *= Math.pow(0.05, dt);
    } else {
      this.shakePower = 0;
      this.composer.render();
    }
  }
};

window.Sudoku3D = Sudoku3DEngine;
window.dispatchEvent(new Event('sudoku3d:ready'));
