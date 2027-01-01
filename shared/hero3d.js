/**
 * MIND ARENA — Homepage Live 3D Geometric Crystal Core (Three.js ES Module)
 * Hiển thị khối tinh thể Icosahedron phát sáng & 2 vòng năng lượng Torus xoay mượt
 * ở nền Hero, phản ứng theo góc di chuột (parallax) và tự nghỉ khi ẩn tab.
 */
import * as THREE from 'three';

(function () {
  'use strict';

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  var host = document.getElementById('hero-3d-canvas-wrap');
  if (!host) return;

  try {
    var w = Math.max(host.clientWidth, 320);
    var h = Math.max(host.clientHeight, 320);

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h);
    host.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 0, 9.2);

    var root = new THREE.Group();
    scene.add(root);

    // Core glowing wireframe icosahedron
    var icoGeo = new THREE.IcosahedronGeometry(2.1, 1);
    var icoWire = new THREE.LineSegments(
      new THREE.WireframeGeometry(icoGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34 })
    );
    root.add(icoWire);

    // Inner translucent faceted crystal
    var innerGeo = new THREE.OctahedronGeometry(1.15, 0);
    var innerMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      wireframe: true,
      transparent: true,
      opacity: 0.42
    });
    var innerCrystal = new THREE.Mesh(innerGeo, innerMat);
    root.add(innerCrystal);

    // Orbiting Neon Torus Rings
    var ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(3.15, 0.032, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.42 })
    );
    ring1.rotation.x = Math.PI * 0.38;
    ring1.rotation.y = Math.PI * 0.12;
    root.add(ring1);

    var ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(3.7, 0.025, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.34 })
    );
    ring2.rotation.x = -Math.PI * 0.32;
    ring2.rotation.y = Math.PI * 0.42;
    root.add(ring2);

    // Orbiting energy node particles
    var pCount = 120;
    var pPos = new Float32Array(pCount * 3);
    var pCol = new Float32Array(pCount * 3);
    var cA = new THREE.Color(0x22d3ee);
    var cB = new THREE.Color(0xa855f7);
    var cC = new THREE.Color(0xec4899);
    for (var i = 0; i < pCount; i++) {
      var r = 2.6 + Math.random() * 3.6;
      var th = Math.random() * Math.PI * 2;
      var ph = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pPos[i * 3 + 1] = r * Math.cos(ph) * 0.72;
      pPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      var col = i % 3 === 0 ? cA : (i % 3 === 1 ? cB : cC);
      pCol[i * 3] = col.r; pCol[i * 3 + 1] = col.g; pCol[i * 3 + 2] = col.b;
    }
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    var pts = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ size: 0.085, vertexColors: true, transparent: true, opacity: 0.78 })
    );
    root.add(pts);

    var targetRotX = 0;
    var targetRotY = 0;
    document.addEventListener('pointermove', function (e) {
      var nx = e.clientX / window.innerWidth - 0.5;
      var ny = e.clientY / window.innerHeight - 0.5;
      targetRotY = nx * 0.55;
      targetRotX = ny * 0.38;
    }, { passive: true });

    var rafId = null;
    var last = performance.now();

    function animate(now) {
      rafId = requestAnimationFrame(animate);
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      icoWire.rotation.y += dt * 0.18;
      icoWire.rotation.x += dt * 0.09;
      innerCrystal.rotation.y -= dt * 0.35;
      innerCrystal.rotation.z += dt * 0.22;
      ring1.rotation.z += dt * 0.22;
      ring2.rotation.z -= dt * 0.16;
      pts.rotation.y += dt * 0.06;

      root.rotation.y += (targetRotY - root.rotation.y) * Math.min(1, dt * 3);
      root.rotation.x += (targetRotX - root.rotation.x) * Math.min(1, dt * 3);
      renderer.render(scene, camera);
    }

    function onResize() {
      var nw = Math.max(host.clientWidth, 240);
      var nh = Math.max(host.clientHeight, 240);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    }

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && rafId === null) {
        last = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    });

    rafId = requestAnimationFrame(animate);
  } catch (err) {
    // Graceful silent skip if WebGL unavailable
  }
})();
