import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const WORLD_THEMES = {
  concert: { bg: 0x060712, primary: 0xdcb4e8, secondary: 0x38bdf8, floor: 0x0b0d1a },
  garden: { bg: 0x04120c, primary: 0x4ade80, secondary: 0xfde047, floor: 0x0c2918 },
  alley: { bg: 0x070610, primary: 0xf43f5e, secondary: 0x06b6d4, floor: 0x11121c },
  lovers: { bg: 0x16081a, primary: 0xf472b6, secondary: 0xdcb4e8, floor: 0x1e0e26 },
};

const LIGHTING_OVERRIDES = {
  concert: null,
  club: { primary: 0xf472b6, secondary: 0xf97316 },
  calm: { primary: 0x34d399, secondary: 0x60a5fa },
};

export default function ConcertStage3D({
  members = [],
  musicianId,
  lighting = 'concert',
  world = 'concert',
  isPlaying = false,
  audioBandsRef,
  fullscreen = false,
}) {
  const mountRef = useRef(null);
  const [cameraView, setCameraView] = useState('front');
  const camTargetRef = useRef({ x: 0, y: 3.2, z: 9.4, lookY: 1.4 });
  const membersRef = useRef(members);
  const musicianRef = useRef(musicianId);
  const lightingRef = useRef(lighting);
  const worldRef = useRef(world);
  const playingRef = useRef(isPlaying);

  useEffect(() => { membersRef.current = members; }, [members]);
  useEffect(() => { musicianRef.current = musicianId; }, [musicianId]);
  useEffect(() => { lightingRef.current = lighting; }, [lighting]);
  useEffect(() => { worldRef.current = world; }, [world]);
  useEffect(() => { playingRef.current = isPlaying; }, [isPlaying]);

  useEffect(() => {
    if (cameraView === 'front') camTargetRef.current = { x: 0, y: 3.2, z: 9.4, lookY: 1.4 };
    else if (cameraView === 'aerial') camTargetRef.current = { x: 5.5, y: 7.2, z: 10.5, lookY: 1.0 };
    else camTargetRef.current = { x: 0, y: 2.6, z: 4.5, lookY: 1.6 };
  }, [cameraView]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 340;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060712);
    scene.fog = new THREE.FogExp2(0x060712, 0.042);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);
    camera.position.set(0, 3.2, 9.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);

    const spotLeft = new THREE.SpotLight(0xdcb4e8, 45, 35, Math.PI / 5, 0.5);
    spotLeft.position.set(-5, 8, 3);
    scene.add(spotLeft);

    const spotRight = new THREE.SpotLight(0x38bdf8, 45, 35, Math.PI / 5, 0.5);
    spotRight.position.set(5, 8, 3);
    scene.add(spotRight);

    // Stage Floor
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b0d1a, roughness: 0.3, metalness: 0.65 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8.0, 0.4, 48), floorMat);
    floor.position.y = -0.2;
    scene.add(floor);

    const rimMat = new THREE.MeshBasicMaterial({ color: 0xdcb4e8 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(7.52, 0.05, 12, 64), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.02;
    scene.add(rim);

    // 1. Concert Group (DJ Booth + EQ + Lasers)
    const concertGroup = new THREE.Group();
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.2, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x14172b, roughness: 0.3, metalness: 0.6 })
    );
    desk.position.set(0, 0.6, -3.2);
    concertGroup.add(desk);

    const eqBars = [];
    for (let i = 0; i < 10; i++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1, 0.24),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xdcb4e8 : 0x38bdf8 })
      );
      bar.position.set(-2.25 + i * 0.5, 0.5, -4.4);
      concertGroup.add(bar);
      eqBars.push(bar);
    }

    const lasers = [];
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 10, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xdcb4e8 : 0x38bdf8,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      cone.position.set(-4.5 + i * 3, 4.8, -1.8);
      concertGroup.add(cone);
      lasers.push(cone);
    }
    scene.add(concertGroup);

    // 2. Moonlit Garden Group (3D Trees + Glowing Moon)
    const gardenGroup = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
    const treeCoords = [[-4.8, -2.5], [-3.2, -4.2], [3.5, -4.0], [5.0, -2.0], [-5.2, 1.5], [5.4, 1.2]];
    treeCoords.forEach(([tx, tz]) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 8), trunkMat);
      trunk.position.y = 0.8;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 1), leafMat);
      crown.position.y = 2.1;
      tree.add(trunk, crown);
      tree.position.set(tx, 0, tz);
      gardenGroup.add(tree);
    });
    const gardenMoon = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    gardenMoon.position.set(0, 6.2, -12);
    gardenGroup.add(gardenMoon);
    scene.add(gardenGroup);

    // 3. Neon Alley Group (3D Street Buildings + Glowing Neon Signs)
    const alleyGroup = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x181826, roughness: 0.8 });
    [-5.2, 5.2].forEach((wx, idx) => {
      for (let z = -6; z <= 2; z += 4) {
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6 + (idx % 2) * 1.5, 3.4), wallMat);
        bldg.position.set(wx, 3, z);
        alleyGroup.add(bldg);
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.7, 1.8),
          new THREE.MeshBasicMaterial({ color: (idx + z) % 2 === 0 ? 0xf43f5e : 0x06b6d4 })
        );
        sign.position.set(wx > 0 ? wx - 1.35 : wx + 1.35, 2.8, z);
        alleyGroup.add(sign);
      }
    });
    scene.add(alleyGroup);

    // 4. Lovers Twilight Group (Glowing Rose-Lilac Moon + Cozy Halo)
    const loversGroup = new THREE.Group();
    const loveOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.85 })
    );
    loveOrb.position.set(0, 4.2, -11);
    loversGroup.add(loveOrb);
    const loveHalo = new THREE.Mesh(
      new THREE.TorusGeometry(3.1, 0.08, 16, 64),
      new THREE.MeshBasicMaterial({ color: 0xdcb4e8 })
    );
    loveHalo.position.set(0, 4.2, -10.8);
    loversGroup.add(loveHalo);
    scene.add(loversGroup);

    // Floating Particles (Fireflies / Dust / Petals)
    const particleCount = 180;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 15;
      pPositions[i * 3 + 1] = Math.random() * 6.8;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 13;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xdcb4e8, size: 0.09, transparent: true, opacity: 0.8 });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const avatarMeshes = new Map();
    const makeDancerMesh = (isMusician) => {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: isMusician ? 0xdcb4e8 : 0x38bdf8,
        roughness: 0.35,
        metalness: 0.4,
      });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.85, 16), bodyMat);
      torso.position.y = 0.75;
      g.add(torso);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
      );
      head.position.y = 1.42;
      g.add(head);
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.1, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x090812 })
      );
      visor.position.set(0, 1.44, 0.18);
      g.add(visor);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.45, 24),
        new THREE.MeshBasicMaterial({ color: isMusician ? 0xdcb4e8 : 0x38bdf8, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);
      return g;
    };

    let pointerX = 0;
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2.6;
    };
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    let rafId;
    let clock = 0;

    const animate = () => {
      clock += 0.016;
      const bands = audioBandsRef?.current || { bass: 0, mids: 0, highs: 0 };
      const bass = playingRef.current ? bands.bass || 0.22 : 0.05;
      const mids = playingRef.current ? bands.mids || 0.2 : 0.05;
      const highs = playingRef.current ? bands.highs || 0.15 : 0.04;

      const wKey = worldRef.current;
      const wTheme = WORLD_THEMES[wKey] || WORLD_THEMES.concert;
      const lOverride = LIGHTING_OVERRIDES[lightingRef.current];
      const primary = lOverride ? lOverride.primary : wTheme.primary;
      const secondary = lOverride ? lOverride.secondary : wTheme.secondary;

      concertGroup.visible = wKey === 'concert';
      gardenGroup.visible = wKey === 'garden';
      alleyGroup.visible = wKey === 'alley';
      loversGroup.visible = wKey === 'lovers';

      scene.background.setHex(wTheme.bg);
      scene.fog.color.setHex(wTheme.bg);
      floorMat.color.setHex(wTheme.floor);
      spotLeft.color.setHex(primary);
      spotRight.color.setHex(secondary);
      rimMat.color.setHex(primary);
      pMat.color.setHex(secondary);

      if (wKey === 'concert') {
        eqBars.forEach((bar, idx) => {
          const h = 0.4 + Math.abs(Math.sin(clock * (3 + mids * 5) + idx * 0.6)) * (1.6 + bass * 2.8);
          bar.scale.y = h;
          bar.position.y = h * 0.5;
          bar.material.color.setHex(idx % 2 === 0 ? primary : secondary);
        });
        lasers.forEach((cone, idx) => {
          cone.rotation.z = Math.sin(clock * (0.9 + mids * 1.8) + idx * 1.4) * 0.48;
          cone.rotation.x = Math.cos(clock * 0.7 + idx) * 0.22;
          cone.material.color.setHex(idx % 2 === 0 ? primary : secondary);
          cone.material.opacity = 0.08 + bass * 0.2;
        });
      } else if (wKey === 'lovers') {
        loveHalo.rotation.z = clock * 0.3;
        loveOrb.scale.setScalar(1 + bass * 0.14);
      }

      particles.rotation.y += 0.002 + highs * 0.01;

      const currentMembers = membersRef.current || [];
      const activeIds = new Set(currentMembers.map((m) => m.id));
      for (const [id, mesh] of avatarMeshes.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(mesh);
          avatarMeshes.delete(id);
        }
      }

      currentMembers.forEach((m, idx) => {
        let mesh = avatarMeshes.get(m.id);
        if (!mesh) {
          mesh = makeDancerMesh(m.id === musicianRef.current);
          scene.add(mesh);
          avatarMeshes.set(m.id, mesh);
        }
        const isMus = m.id === musicianRef.current;
        if (isMus && wKey === 'concert') {
          mesh.position.set(0, 0.2, -2.1);
        } else {
          const angle = ((idx + 1) / Math.max(currentMembers.length, 2)) * Math.PI - Math.PI * 0.1;
          const r = wKey === 'lovers' ? 1.4 : 2.6 + (idx % 2) * 1.1;
          mesh.position.x = Math.cos(angle) * r;
          mesh.position.z = Math.sin(angle) * r * 0.7 + 0.5;
        }

        const speed = playingRef.current ? 4.5 + mids * 5 : 1.5;
        if (m.dance === 'jump') {
          mesh.position.y = Math.abs(Math.sin(clock * speed + idx)) * (playingRef.current ? 0.65 + bass * 0.5 : 0.1);
          mesh.rotation.z = 0;
        } else if (m.dance === 'sway') {
          mesh.position.y = 0;
          mesh.rotation.z = Math.sin(clock * speed * 0.7 + idx) * 0.18;
        } else if (m.dance === 'spin') {
          mesh.position.y = 0.08;
          mesh.rotation.y += playingRef.current ? 0.07 : 0.02;
        } else {
          mesh.position.y = Math.sin(clock * 2 + idx) * 0.06;
          mesh.rotation.z = 0;
        }
      });

      const tgt = camTargetRef.current;
      camera.position.x += (tgt.x + pointerX - camera.position.x) * 0.06;
      camera.position.y += (tgt.y - camera.position.y) * 0.06;
      camera.position.z += (tgt.z - camera.position.z) * 0.06;
      camera.lookAt(0, tgt.lookY, -0.5);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(rafId);
      container.removeEventListener('pointermove', onPointerMove);
      resizeObs.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [audioBandsRef]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: fullscreen ? '100%' : 320,
        borderRadius: fullscreen ? 0 : 20,
        overflow: 'hidden',
        border: fullscreen ? 'none' : '1px solid rgba(220,180,232,0.28)',
      }}
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />
      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 6, zIndex: 4 }}>
        {[
          { id: 'front', label: 'Stage Front' },
          { id: 'aerial', label: 'Arena View' },
          { id: 'dj', label: 'Close Up' },
        ].map((cam) => (
          <button
            key={cam.id}
            type="button"
            className={`filter-pill ${cameraView === cam.id ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: 11 }}
            onClick={() => setCameraView(cam.id)}
          >
            {cam.label}
          </button>
        ))}
      </div>
    </div>
  );
}
