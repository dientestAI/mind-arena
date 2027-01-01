/**
 * MIND ARENA — Cờ Caro 15x15 Real-Time 3D Engine (Three.js + UnrealBloomPass)
 * Tính năng 3D AAA:
 *  - Bàn cờ obsidian vát cạnh 15x15 với dải viền Neon Cyan/Hồng phát sáng & 5 điểm hoshi
 *  - Quân X (tinh thể kiếm chéo Cyan) & Quân O (vòng plasma Hồng Neon) có bloom thật
 *  - Raycast hover hologram + phân biệt mượt kéo xoay camera vs click đặt quân
 *  - Rơi theo trọng lực + nảy bật 2 nhịp + vòng sóng xung kích + 24 tia lửa 3D + rung camera nhẹ
 *  - Cột sáng & khung xoay đánh dấu nước đi cuối
 *  - Tia laser trụ 3D nối 5 quân thắng + nâng quân chiến thắng + pháo hoa 3D 3 đợt
 *  - 3 góc camera mượt mà: '3d' (nghiêng), 'high' (3D cao), 'top' (nhìn thẳng)
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

var SIZE = 15;
var CELL = 1.0;
var HALF = (SIZE - 1) / 2; // 7
var PIECE_REST_Y = 0.14;

var COLOR_X = 0x22d3ee;
var COLOR_X_CORE = 0xe0ffff;
var COLOR_O = 0xff4d94;
var COLOR_O_CORE = 0xfff0f6;

var CAMERA_PRESETS = {
  '3d':   { pos: new THREE.Vector3(0, 12.6, 13.8), target: new THREE.Vector3(0, 0, 0.2), label: '3D Nghiêng' },
  'high': { pos: new THREE.Vector3(0, 18.2, 6.2),  target: new THREE.Vector3(0, 0, 0),   label: '3D Cao' },
  'top':  { pos: new THREE.Vector3(0, 21.8, 0.01), target: new THREE.Vector3(0, 0, 0),   label: 'Trên cao' }
};
var PRESET_ORDER = ['3d', 'high', 'top'];

function rcToWorld(r, c) {
  return { x: (c - HALF) * CELL, z: (r - HALF) * CELL };
}

function worldToRc(x, z) {
  var c = Math.round(x / CELL + HALF);
  var r = Math.round(z / CELL + HALF);
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return null;
  return { r: r, c: c };
}

var Caro3DEngine = {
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
  hitPlane: null,

  // Scene groups & objects
  piecesMap: new Map(), // 'r,c' -> { group, player, r, c, vy, y, settled, isWinner, phase }
  fallingPieces: [],
  shockwaves: [],
  sparks: [],
  fireworks: [],
  winGroup: null,
  winCellsSet: new Set(),
  winAnimActive: false,
  hoverCell: null,
  ghostX: null,
  ghostO: null,
  hoverTile: null,
  lastMoveGroup: null,
  lastMoveMat: null,
  starField: null,
  ringHalo: null,
  impactLightX: null,
  impactLightO: null,
  impactFlashX: 0,
  impactFlashO: 0,

  // Camera transition & shake
  presetName: '3d',
  cameraLerpActive: false,
  desiredCamPos: new THREE.Vector3(),
  desiredTarget: new THREE.Vector3(),
  shakePower: 0,
  baseCamOffset: new THREE.Vector3(),
  pointerDownPos: { x: 0, y: 0 },
  pointerMoved: false,
  rafId: null,
  lastTime: 0,
  clockTime: 0,
  resizeObserver: null,
  currentTurn: 'X',

  // Shared geometries & materials for blazing performance
  shared: {},

  isReady: function () {
    return this.ready;
  },

  mount: function (containerEl, callbacks) {
    if (!containerEl) return false;
    if (this.ready && this.container === containerEl) {
      this.callbacks = callbacks || this.callbacks;
      this.resize();
      return true;
    }

    this.container = containerEl;
    this.callbacks = callbacks || {};

    try {
      var width = Math.max(containerEl.clientWidth, 300);
      var height = Math.max(containerEl.clientHeight, 300);

      var renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: true
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = false;
      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);
      this.renderer = renderer;

      var scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x060913, 0.017);
      this.scene = scene;

      var camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 140);
      camera.position.copy(CAMERA_PRESETS['3d'].pos);
      this.camera = camera;

      var controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = 8.5;
      controls.maxDistance = 28;
      controls.maxPolarAngle = Math.PI * 0.46; // không cho camera lặn xuống dưới bàn
      controls.minPolarAngle = 0.02;
      controls.target.copy(CAMERA_PRESETS['3d'].target);
      controls.addEventListener('start', () => {
        this.cameraLerpActive = false;
      });
      this.controls = controls;

      // Post-processing: REAL GPU Bloom for Neon Glow!
      var composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      var bloom = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.72,  // strength
        0.48,  // radius
        0.24   // threshold
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;

      this._initSharedAssets();
      this._buildLighting();
      this._buildBoard();
      this._buildEnvironmentFX();
      this._buildHoverAndBeacon();
      this._bindEvents();

      this.winGroup = new THREE.Group();
      scene.add(this.winGroup);

      this.ready = true;
      this.lastTime = performance.now();
      this._loop(this.lastTime);
      return true;
    } catch (err) {
      console.warn('[Caro3D] WebGL init failed, falling back to 2D board:', err);
      this.failed = true;
      return false;
    }
  },

  _initSharedAssets: function () {
    this.shared = {
      xBarGeo: new THREE.BoxGeometry(0.78, 0.2, 0.19),
      xCoreGeo: new THREE.BoxGeometry(0.74, 0.23, 0.07),
      oTorusGeo: new THREE.TorusGeometry(0.295, 0.092, 16, 36),
      oCoreGeo: new THREE.TorusGeometry(0.295, 0.036, 10, 32),
      sparkGeo: new THREE.OctahedronGeometry(0.065, 0),
      fwGeo: new THREE.BoxGeometry(0.11, 0.11, 0.11),
      waveGeo: new THREE.RingGeometry(0.32, 0.44, 32),

      xMat: new THREE.MeshStandardMaterial({
        color: COLOR_X,
        emissive: COLOR_X,
        emissiveIntensity: 0.9,
        metalness: 0.55,
        roughness: 0.22
      }),
      xCoreMat: new THREE.MeshBasicMaterial({ color: COLOR_X_CORE }),
      xWinMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),

      oMat: new THREE.MeshStandardMaterial({
        color: COLOR_O,
        emissive: COLOR_O,
        emissiveIntensity: 0.95,
        metalness: 0.55,
        roughness: 0.22
      }),
      oCoreMat: new THREE.MeshBasicMaterial({ color: COLOR_O_CORE }),
      oWinMat: new THREE.MeshBasicMaterial({ color: 0xffffff })
    };
  },

  _buildLighting: function () {
    var scene = this.scene;
    scene.add(new THREE.AmbientLight(0x8fa8ff, 0.48));
    scene.add(new THREE.HemisphereLight(0x67e8f9, 0x1e1b4b, 0.55));

    var key = new THREE.DirectionalLight(0xe0e7ff, 1.1);
    key.position.set(10, 18, 12);
    scene.add(key);

    var rimCyan = new THREE.DirectionalLight(COLOR_X, 0.65);
    rimCyan.position.set(-14, 7, -10);
    scene.add(rimCyan);

    var rimPink = new THREE.DirectionalLight(COLOR_O, 0.65);
    rimPink.position.set(14, 7, 10);
    scene.add(rimPink);

    // Dynamic impact point lights moving to latest drop / hover
    this.impactLightX = new THREE.PointLight(COLOR_X, 0, 7, 1.6);
    this.impactLightX.position.set(-4, 1.6, -4);
    scene.add(this.impactLightX);

    this.impactLightO = new THREE.PointLight(COLOR_O, 0, 7, 1.6);
    this.impactLightO.position.set(4, 1.6, 4);
    scene.add(this.impactLightO);
  },

  _buildBoard: function () {
    var scene = this.scene;
    var boardGroup = new THREE.Group();

    // Main glossy obsidian slab
    var topGeo = new THREE.BoxGeometry(15.6, 0.38, 15.6);
    var topMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1224,
      metalness: 0.35,
      roughness: 0.24,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18
    });
    var topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.y = -0.19;
    boardGroup.add(topMesh);

    // Lower armored bevel base
    var baseGeo = new THREE.BoxGeometry(16.45, 0.55, 16.45);
    var baseMat = new THREE.MeshStandardMaterial({
      color: 0x070a15,
      metalness: 0.72,
      roughness: 0.35
    });
    var baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.64;
    boardGroup.add(baseMesh);

    // Glowing Neon Edge Rails (Cyan left/top, Neon Pink right/bottom)
    var railMatX = new THREE.MeshBasicMaterial({ color: COLOR_X });
    var railMatO = new THREE.MeshBasicMaterial({ color: COLOR_O });

    var railN = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.1, 0.1), railMatX);
    railN.position.set(0, -0.02, -7.85);
    var railW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 16.0), railMatX);
    railW.position.set(-7.85, -0.02, 0);
    var railS = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.1, 0.1), railMatO);
    railS.position.set(0, -0.02, 7.85);
    var railE = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 16.0), railMatO);
    railE.position.set(7.85, -0.02, 0);
    boardGroup.add(railN, railW, railS, railE);

    // Corner energy pylons
    var pylonGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.72, 6);
    var corners = [
      [-8.05, -8.05, COLOR_X],
      [8.05, -8.05, 0x818cf8],
      [-8.05, 8.05, 0xa855f7],
      [8.05, 8.05, COLOR_O]
    ];
    corners.forEach(function (pt) {
      var pMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: pt[2],
        emissiveIntensity: 0.75,
        metalness: 0.8,
        roughness: 0.2
      });
      var p = new THREE.Mesh(pylonGeo, pMat);
      p.position.set(pt[0], -0.22, pt[1]);
      boardGroup.add(p);
    });

    // Etched glowing grid lines (15x15 cells -> 16 boundary lines)
    var linePositions = [];
    for (var i = 0; i <= SIZE; i++) {
      var pos = -7.5 + i * CELL;
      // Vertical Z lines
      linePositions.push(pos, 0.014, -7.5, pos, 0.014, 7.5);
      // Horizontal X lines
      linePositions.push(-7.5, 0.014, pos, 7.5, 0.014, pos);
    }
    var lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    var lineMat = new THREE.LineBasicMaterial({
      color: 0x5c7cfa,
      transparent: true,
      opacity: 0.42
    });
    boardGroup.add(new THREE.LineSegments(lineGeo, lineMat));

    // 5 Glowing Hoshi star intersections
    var hoshiGeo = new THREE.RingGeometry(0.11, 0.17, 20);
    var hoshiMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8
    });
    var hoshiPts = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];
    hoshiPts.forEach(function (rc) {
      var w = rcToWorld(rc[0], rc[1]);
      var h = new THREE.Mesh(hoshiGeo, hoshiMat);
      h.rotation.x = -Math.PI / 2;
      h.position.set(w.x, 0.018, w.z);
      boardGroup.add(h);
    });

    // Invisible raycast hit plane exactly covering playable 15x15 surface
    var hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 15),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.y = 0.02;
    this.hitPlane = hitPlane;
    boardGroup.add(hitPlane);

    scene.add(boardGroup);
  },

  _buildEnvironmentFX: function () {
    var scene = this.scene;

    // Holographic concentric ring floating below the arena
    var haloGroup = new THREE.Group();
    haloGroup.position.y = -2.3;
    var r1 = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 11.62, 64),
      new THREE.MeshBasicMaterial({ color: COLOR_X, side: THREE.DoubleSide, transparent: true, opacity: 0.25 })
    );
    r1.rotation.x = -Math.PI / 2;
    var r2 = new THREE.Mesh(
      new THREE.RingGeometry(14.0, 14.18, 64),
      new THREE.MeshBasicMaterial({ color: COLOR_O, side: THREE.DoubleSide, transparent: true, opacity: 0.2 })
    );
    r2.rotation.x = -Math.PI / 2;
    haloGroup.add(r1, r2);
    this.ringHalo = haloGroup;
    scene.add(haloGroup);

    // Floating 3D cosmic dust starfield around board
    var starCount = 260;
    var positions = new Float32Array(starCount * 3);
    var colors = new Float32Array(starCount * 3);
    var cCyan = new THREE.Color(COLOR_X);
    var cPink = new THREE.Color(COLOR_O);
    var cViolet = new THREE.Color(0xa855f7);

    for (var i = 0; i < starCount; i++) {
      var rad = 12 + Math.random() * 28;
      var theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * rad;
      positions[i * 3 + 1] = (Math.random() - 0.35) * 20;
      positions[i * 3 + 2] = Math.sin(theta) * rad;

      var c = i % 3 === 0 ? cCyan : (i % 3 === 1 ? cPink : cViolet);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    var starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var starMat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.72
    });
    this.starField = new THREE.Points(starGeo, starMat);
    scene.add(this.starField);
  },

  _buildPieceMesh: function (player, isGhost) {
    var group = new THREE.Group();
    if (player === 'X') {
      var mat = isGhost
        ? new THREE.MeshBasicMaterial({ color: COLOR_X, transparent: true, opacity: 0.42 })
        : this.shared.xMat;
      var b1 = new THREE.Mesh(this.shared.xBarGeo, mat);
      b1.rotation.y = Math.PI / 4;
      var b2 = new THREE.Mesh(this.shared.xBarGeo, mat);
      b2.rotation.y = -Math.PI / 4;
      group.add(b1, b2);
      if (!isGhost) {
        var c1 = new THREE.Mesh(this.shared.xCoreGeo, this.shared.xCoreMat);
        c1.rotation.y = Math.PI / 4;
        var c2 = new THREE.Mesh(this.shared.xCoreGeo, this.shared.xCoreMat);
        c2.rotation.y = -Math.PI / 4;
        group.add(c1, c2);
      }
    } else {
      var oMat = isGhost
        ? new THREE.MeshBasicMaterial({ color: COLOR_O, transparent: true, opacity: 0.42 })
        : this.shared.oMat;
      var torus = new THREE.Mesh(this.shared.oTorusGeo, oMat);
      torus.rotation.x = Math.PI / 2;
      group.add(torus);
      if (!isGhost) {
        var inner = new THREE.Mesh(this.shared.oCoreGeo, this.shared.oCoreMat);
        inner.rotation.x = Math.PI / 2;
        group.add(inner);
      }
    }
    return group;
  },

  _buildHoverAndBeacon: function () {
    this.ghostX = this._buildPieceMesh('X', true);
    this.ghostX.visible = false;
    this.ghostO = this._buildPieceMesh('O', true);
    this.ghostO.visible = false;
    this.scene.add(this.ghostX, this.ghostO);

    var tileGeo = new THREE.PlaneGeometry(0.94, 0.94);
    this.hoverTile = new THREE.Mesh(
      tileGeo,
      new THREE.MeshBasicMaterial({
        color: COLOR_X,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide
      })
    );
    this.hoverTile.rotation.x = -Math.PI / 2;
    this.hoverTile.position.y = 0.025;
    this.hoverTile.visible = false;
    this.scene.add(this.hoverTile);

    // Last move rotating halo & subtle light pillar
    var lmGroup = new THREE.Group();
    lmGroup.visible = false;
    var lmRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.56, 4),
      new THREE.MeshBasicMaterial({ color: COLOR_X, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    lmRing.rotation.x = -Math.PI / 2;
    lmRing.position.y = 0.03;

    var lmPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.36, 1.5, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: COLOR_X, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    lmPillar.position.y = 0.78;
    lmGroup.add(lmRing, lmPillar);
    this.lastMoveGroup = lmGroup;
    this.lastMoveMat = { ring: lmRing.material, pillar: lmPillar.material };
    this.scene.add(lmGroup);
  },

  _spawnShockwave: function (x, z, color) {
    var mat = new THREE.MeshBasicMaterial({
      color: color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    var mesh = new THREE.Mesh(this.shared.waveGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.032, z);
    mesh.scale.set(0.35, 0.35, 1);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh: mesh, mat: mat, age: 0, life: 0.52 });
  },

  _spawnSparks: function (x, z, color, count) {
    for (var i = 0; i < count; i++) {
      var mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 1
      });
      var mesh = new THREE.Mesh(this.shared.sparkGeo, mat);
      mesh.position.set(x, 0.16, z);
      var ang = Math.random() * Math.PI * 2;
      var spd = 2.2 + Math.random() * 4.2;
      this.scene.add(mesh);
      this.sparks.push({
        mesh: mesh,
        mat: mat,
        vx: Math.cos(ang) * spd,
        vy: 2.8 + Math.random() * 4.6,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: 0.48 + Math.random() * 0.34
      });
    }
  },

  _spawnFireworks: function (cx, cz, winnerColor) {
    var palette = [winnerColor, 0xffffff, 0xfbbf24, 0xa855f7, 0x38bdf8];
    var waves = [0, 320, 680];
    waves.forEach((delay, wi) => {
      setTimeout(() => {
        if (!this.winAnimActive || !this.scene) return;
        var ox = cx + (wi - 1) * 2.2;
        var oz = cz + (Math.random() - 0.5) * 2.0;
        var oy = 2.4 + Math.random() * 1.4;
        for (var i = 0; i < 60; i++) {
          var col = palette[i % palette.length];
          var mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
          var mesh = new THREE.Mesh(this.shared.fwGeo, mat);
          mesh.position.set(ox, oy, oz);
          var theta = Math.random() * Math.PI * 2;
          var phi = Math.acos(2 * Math.random() - 1);
          var spd = 3.2 + Math.random() * 5.2;
          this.scene.add(mesh);
          this.fireworks.push({
            mesh: mesh,
            mat: mat,
            vx: Math.sin(phi) * Math.cos(theta) * spd,
            vy: Math.cos(phi) * spd + 1.8,
            vz: Math.sin(phi) * Math.sin(theta) * spd,
            age: 0,
            life: 1.15 + Math.random() * 0.65
          });
        }
      }, delay);
    });
  },

  placePiece: function (r, c, player, animate) {
    if (!this.ready) return;
    var key = r + ',' + c;
    if (this.piecesMap.has(key)) this.removePiece(r, c);

    var w = rcToWorld(r, c);
    var group = this._buildPieceMesh(player, false);
    var startY = animate ? 3.2 : PIECE_REST_Y;
    group.position.set(w.x, startY, w.z);
    if (animate) group.rotation.y = Math.PI * 0.65;
    this.scene.add(group);

    var entry = {
      key: key,
      r: r,
      c: c,
      player: player,
      group: group,
      y: startY,
      vy: 0,
      bounced: 0,
      settled: !animate,
      impacted: !animate,
      phase: Math.random() * Math.PI * 2
    };
    this.piecesMap.set(key, entry);
    if (animate) this.fallingPieces.push(entry);

    // Move dynamic light immediately to this spot
    if (player === 'X') {
      this.impactLightX.position.set(w.x, 1.35, w.z);
      if (!animate) this.impactFlashX = 1.6;
    } else {
      this.impactLightO.position.set(w.x, 1.35, w.z);
      if (!animate) this.impactFlashO = 1.6;
    }
  },

  removePiece: function (r, c) {
    var key = r + ',' + c;
    var entry = this.piecesMap.get(key);
    if (!entry) return;
    this.scene.remove(entry.group);
    this.piecesMap.delete(key);
    this.fallingPieces = this.fallingPieces.filter(function (fp) { return fp.key !== key; });
  },

  clearBoard: function () {
    if (!this.ready) return;
    this.piecesMap.forEach((entry) => {
      this.scene.remove(entry.group);
    });
    this.piecesMap.clear();
    this.fallingPieces = [];
    this.clearWin();
    if (this.lastMoveGroup) this.lastMoveGroup.visible = false;
  },

  setLastMove: function (r, c, player) {
    if (!this.ready || !this.lastMoveGroup) return;
    if (r === null || c === null || r < 0) {
      this.lastMoveGroup.visible = false;
      return;
    }
    var w = rcToWorld(r, c);
    var col = player === 'O' ? COLOR_O : COLOR_X;
    this.lastMoveGroup.position.set(w.x, 0, w.z);
    this.lastMoveMat.ring.color.setHex(col);
    this.lastMoveMat.pillar.color.setHex(col);
    this.lastMoveGroup.visible = true;
  },

  setTurn: function (player) {
    this.currentTurn = player === 'O' ? 'O' : 'X';
  },

  clearWin: function () {
    this.winAnimActive = false;
    this.winCellsSet.clear();
    if (this.winGroup) {
      while (this.winGroup.children.length > 0) {
        this.winGroup.remove(this.winGroup.children[0]);
      }
    }
    this.piecesMap.forEach(function (entry) {
      entry.group.position.y = PIECE_REST_Y;
    });
  },

  showWin: function (winCells, winner) {
    if (!this.ready || !winCells || winCells.length < 2) return;
    this.clearWin();
    this.winAnimActive = true;
    winCells.forEach((cell) => this.winCellsSet.add(cell.r + ',' + cell.c));

    var p1 = rcToWorld(winCells[0].r, winCells[0].c);
    var p2 = rcToWorld(winCells[winCells.length - 1].r, winCells[winCells.length - 1].c);
    var startVec = new THREE.Vector3(p1.x, 0.42, p1.z);
    var endVec = new THREE.Vector3(p2.x, 0.42, p2.z);
    var dir = new THREE.Vector3().subVectors(endVec, startVec);
    var len = dir.length() + 0.55;
    var mid = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
    var col = winner === 'O' ? COLOR_O : COLOR_X;

    // 3D Dual-Layer Energy Laser Cylinder
    var outerGeo = new THREE.CylinderGeometry(0.11, 0.11, len, 14);
    var outerMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 });
    var outerBeam = new THREE.Mesh(outerGeo, outerMat);

    var coreGeo = new THREE.CylinderGeometry(0.045, 0.045, len + 0.05, 10);
    var coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var coreBeam = new THREE.Mesh(coreGeo, coreMat);

    var up = new THREE.Vector3(0, 1, 0);
    var quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    outerBeam.quaternion.copy(quat);
    outerBeam.position.copy(mid);
    coreBeam.quaternion.copy(quat);
    coreBeam.position.copy(mid);

    this.winGroup.add(outerBeam, coreBeam);

    // Big impact shake + 3D fireworks burst!
    this.shakePower = 0.28;
    this._spawnFireworks(mid.x, mid.z, col);
  },

  setCameraPreset: function (name) {
    if (!CAMERA_PRESETS[name] || !this.camera) return;
    this.presetName = name;
    this.desiredCamPos.copy(CAMERA_PRESETS[name].pos);
    this.desiredTarget.copy(CAMERA_PRESETS[name].target);
    this.cameraLerpActive = true;
    return CAMERA_PRESETS[name].label;
  },

  cycleCamera: function () {
    var idx = (PRESET_ORDER.indexOf(this.presetName) + 1) % PRESET_ORDER.length;
    var next = PRESET_ORDER[idx];
    return { key: next, label: this.setCameraPreset(next) };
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

  _updateRaycast: function (clientX, clientY) {
    if (!this.renderer || !this.hitPlane) return null;
    var rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    var hits = this.raycaster.intersectObject(this.hitPlane);
    if (hits.length === 0) return null;
    return worldToRc(hits[0].point.x, hits[0].point.z);
  },

  _bindEvents: function () {
    var dom = this.renderer.domElement;

    dom.addEventListener('pointermove', (e) => {
      if (this.callbacks.isLocked && this.callbacks.isLocked()) {
        this.ghostX.visible = false;
        this.ghostO.visible = false;
        this.hoverTile.visible = false;
        return;
      }
      var rc = this._updateRaycast(e.clientX, e.clientY);
      if (rc && (!this.callbacks.getCellValue || !this.callbacks.getCellValue(rc.r, rc.c))) {
        this.hoverCell = rc;
        var w = rcToWorld(rc.r, rc.c);
        var isX = this.currentTurn === 'X';
        this.ghostX.visible = isX;
        this.ghostO.visible = !isX;
        var g = isX ? this.ghostX : this.ghostO;
        g.position.set(w.x, 0.24, w.z);
        this.hoverTile.visible = true;
        this.hoverTile.position.set(w.x, 0.025, w.z);
        this.hoverTile.material.color.setHex(isX ? COLOR_X : COLOR_O);
        dom.style.cursor = 'pointer';
      } else {
        this.hoverCell = null;
        this.ghostX.visible = false;
        this.ghostO.visible = false;
        this.hoverTile.visible = false;
        dom.style.cursor = 'grab';
      }
    });

    dom.addEventListener('pointerleave', () => {
      this.ghostX.visible = false;
      this.ghostO.visible = false;
      this.hoverTile.visible = false;
    });

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.pointerMoved = false;
    });

    dom.addEventListener('pointerup', (e) => {
      var dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist >= 7) return; // Người chơi đang xoay camera, không đặt quân!
      if (this.callbacks.isLocked && this.callbacks.isLocked()) return;
      var rc = this._updateRaycast(e.clientX, e.clientY);
      if (rc && this.callbacks.onCellClick) {
        this.callbacks.onCellClick(rc.r, rc.c);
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

    // Gentle environment drift
    if (this.starField) this.starField.rotation.y += dt * 0.032;
    if (this.ringHalo) this.ringHalo.rotation.z -= dt * 0.08;

    // Rotating last-move beacon
    if (this.lastMoveGroup && this.lastMoveGroup.visible) {
      this.lastMoveGroup.children[0].rotation.z += dt * 1.4;
      this.lastMoveMat.pillar.opacity = 0.14 + Math.sin(this.clockTime * 4) * 0.06;
    }

    // Hover ghost gentle spin & float
    if (this.ghostX && this.ghostX.visible) {
      this.ghostX.rotation.y += dt * 1.8;
      this.ghostX.position.y = 0.25 + Math.sin(this.clockTime * 4.5) * 0.06;
    }
    if (this.ghostO && this.ghostO.visible) {
      this.ghostO.rotation.z += dt * 1.6;
      this.ghostO.position.y = 0.25 + Math.sin(this.clockTime * 4.5) * 0.06;
    }

    // Falling bounce physics for placed stones
    for (var i = this.fallingPieces.length - 1; i >= 0; i--) {
      var fp = this.fallingPieces[i];
      fp.vy -= 30 * dt;
      fp.y += fp.vy * dt;
      fp.group.rotation.y *= 0.86;

      if (fp.y <= PIECE_REST_Y) {
        fp.y = PIECE_REST_Y;
        if (!fp.impacted) {
          fp.impacted = true;
          var wPos = rcToWorld(fp.r, fp.c);
          var pCol = fp.player === 'O' ? COLOR_O : COLOR_X;
          this._spawnShockwave(wPos.x, wPos.z, pCol);
          this._spawnSparks(wPos.x, wPos.z, pCol, 24);
          this.shakePower = Math.max(this.shakePower, 0.12);
          if (fp.player === 'X') this.impactFlashX = 3.2;
          else this.impactFlashO = 3.2;
        }
        if (Math.abs(fp.vy) > 1.8 && fp.bounced < 2) {
          fp.vy = -fp.vy * 0.36;
          fp.bounced++;
        } else {
          fp.vy = 0;
          fp.settled = true;
          fp.group.rotation.y = 0;
          this.fallingPieces.splice(i, 1);
        }
      }
      fp.group.position.y = fp.y;
    }

    // Winning stones levitation bob
    if (this.winAnimActive) {
      this.winCellsSet.forEach((k) => {
        var pe = this.piecesMap.get(k);
        if (pe && pe.settled) {
          pe.group.position.y = 0.36 + Math.sin(this.clockTime * 5 + pe.phase) * 0.1;
        }
      });
    }

    // Shockwaves update
    for (var sw = this.shockwaves.length - 1; sw >= 0; sw--) {
      var wave = this.shockwaves[sw];
      wave.age += dt;
      var t = wave.age / wave.life;
      if (t >= 1) {
        this.scene.remove(wave.mesh);
        wave.mat.dispose();
        this.shockwaves.splice(sw, 1);
        continue;
      }
      var s = 0.35 + t * 2.4;
      wave.mesh.scale.set(s, s, 1);
      wave.mat.opacity = (1 - t) * 0.9;
    }

    // Sparks update
    for (var sp = this.sparks.length - 1; sp >= 0; sp--) {
      var sk = this.sparks[sp];
      sk.age += dt;
      if (sk.age >= sk.life) {
        this.scene.remove(sk.mesh);
        sk.mat.dispose();
        this.sparks.splice(sp, 1);
        continue;
      }
      sk.vy -= 14 * dt;
      sk.mesh.position.x += sk.vx * dt;
      sk.mesh.position.y += sk.vy * dt;
      sk.mesh.position.z += sk.vz * dt;
      sk.mesh.rotation.x += dt * 8;
      sk.mesh.rotation.y += dt * 7;
      sk.mat.opacity = 1 - sk.age / sk.life;
      if (sk.mesh.position.y < 0.04) {
        sk.mesh.position.y = 0.04;
        sk.vy = -sk.vy * 0.35;
      }
    }

    // 3D Fireworks update
    for (var fw = this.fireworks.length - 1; fw >= 0; fw--) {
      var f = this.fireworks[fw];
      f.age += dt;
      if (f.age >= f.life) {
        this.scene.remove(f.mesh);
        f.mat.dispose();
        this.fireworks.splice(fw, 1);
        continue;
      }
      f.vy -= 7.5 * dt;
      f.vx *= 0.985;
      f.vz *= 0.985;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += dt * 6;
      f.mesh.rotation.z += dt * 5;
      f.mat.opacity = Math.max(0, 1 - f.age / f.life);
    }

    // Decay impact lights
    this.impactFlashX = Math.max(0.45, this.impactFlashX - dt * 5.2);
    this.impactFlashO = Math.max(0.45, this.impactFlashO - dt * 5.2);
    if (this.impactLightX) this.impactLightX.intensity = this.impactFlashX;
    if (this.impactLightO) this.impactLightO.intensity = this.impactFlashO;

    // Smooth camera preset easing
    if (this.cameraLerpActive) {
      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 6));
      this.controls.target.lerp(this.desiredTarget, Math.min(1, dt * 6));
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.08) {
        this.cameraLerpActive = false;
      }
    }

    this.controls.update();

    // Micro camera shake overlay without permanently drifting OrbitControls
    if (this.shakePower > 0.005) {
      this.baseCamOffset.set(
        (Math.random() - 0.5) * this.shakePower,
        (Math.random() - 0.5) * this.shakePower,
        (Math.random() - 0.5) * this.shakePower
      );
      this.camera.position.add(this.baseCamOffset);
      this.composer.render();
      this.camera.position.sub(this.baseCamOffset);
      this.shakePower *= Math.pow(0.06, dt);
    } else {
      this.shakePower = 0;
      this.composer.render();
    }
  }
};

window.Caro3D = Caro3DEngine;
window.dispatchEvent(new Event('caro3d:ready'));
