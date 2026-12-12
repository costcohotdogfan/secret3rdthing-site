// Yacht companionway staircases, Deck 2 VIP interior dressing, and smooth deck transitions.
// Render + transition controller only: zero collision, zero extra PointLights.
window.PortStairs = (function () {
  'use strict';

  const SETTINGS = {
    fadeOut: 0.22,
    holdDark: 0.04,
    fadeIn: 0.28,
    stampIn: 0.24,
    stampHold: 2.2,
    stampOut: 0.55,
    curtainColor: '#070a12',
    deck2: { x0: 6, y0: 6, x1: 45, y1: 24 },
  };

  function easeInOut(t) {
    const k = t < 0 ? 0 : t > 1 ? 1 : t;
    return k * k * (3 - 2 * k);
  }

  function makeRadialTexture(THREE, inner, mid, outer) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, inner);
    g.addColorStop(0.48, mid);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeRunnerTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const c = cv.getContext('2d');
    // Deep yacht navy base
    c.fillStyle = '#152544';
    c.fillRect(0, 0, 128, 128);
    // Subtle woven texture lines
    c.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < 128; y += 4) c.fillRect(0, y, 128, 1);
    // Outer brushed gold bands
    c.fillStyle = '#d4aa52';
    c.fillRect(6, 0, 5, 128);
    c.fillRect(117, 0, 5, 128);
    c.fillStyle = '#f2d58a';
    c.fillRect(7, 0, 2, 128);
    c.fillRect(119, 0, 2, 128);
    // Inner deep crimson pin-stripes
    c.fillStyle = '#8b1e2d';
    c.fillRect(15, 0, 4, 128);
    c.fillRect(109, 0, 4, 128);
    // Fine gold inner keylines
    c.fillStyle = 'rgba(212,170,82,0.75)';
    c.fillRect(22, 0, 2, 128);
    c.fillRect(104, 0, 2, 128);
    // Center repeating diamond medallion motif
    for (let cy = 32; cy < 128; cy += 64) {
      c.strokeStyle = 'rgba(212,170,82,0.55)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(64, cy - 16);
      c.lineTo(80, cy);
      c.lineTo(64, cy + 16);
      c.lineTo(48, cy);
      c.closePath();
      c.stroke();
      c.fillStyle = 'rgba(242,213,138,0.45)';
      c.beginPath();
      c.moveTo(64, cy - 7);
      c.lineTo(71, cy);
      c.lineTo(64, cy + 7);
      c.lineTo(57, cy);
      c.closePath();
      c.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }

  function makeMedallionRugTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    const r = 128;
    c.translate(r, r);
    // Outer navy disc
    c.fillStyle = '#142442';
    c.beginPath();
    c.arc(0, 0, r - 2, 0, Math.PI * 2);
    c.fill();
    // Gold and crimson concentric borders
    c.strokeStyle = '#d4aa52';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, 0, r - 9, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#8b1e2d';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, r - 18, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(212,170,82,0.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, r - 26, 0, Math.PI * 2);
    c.stroke();
    // 16 compass ticks
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      const len = k % 2 ? 10 : 18;
      c.beginPath();
      c.moveTo(Math.cos(a) * (r - 26), Math.sin(a) * (r - 26));
      c.lineTo(Math.cos(a) * (r - 26 - len), Math.sin(a) * (r - 26 - len));
      c.stroke();
    }
    // 8-point nautical star
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 - Math.PI / 2;
      const L = k % 2 ? r * 0.36 : r * 0.62;
      const s = k % 2 ? 8 : 13;
      for (const side of [-1, 1]) {
        c.fillStyle = side < 0 ? '#f0dfba' : '#c6973f';
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(a) * L, Math.sin(a) * L);
        c.lineTo(Math.cos(a + side * Math.PI / 2) * s, Math.sin(a + side * Math.PI / 2) * s);
        c.closePath();
        c.fill();
      }
    }
    c.fillStyle = '#d4aa52';
    c.beginPath();
    c.arc(0, 0, 10, 0, Math.PI * 2);
    c.fill();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function makeNauticalPlaqueTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#101d34';
    c.fillRect(0, 0, 256, 128);
    c.strokeStyle = '#d4aa52';
    c.lineWidth = 6;
    c.strokeRect(5, 5, 246, 118);
    c.strokeStyle = 'rgba(212,170,82,0.5)';
    c.lineWidth = 2;
    c.strokeRect(13, 13, 230, 102);
    // Decorative compass emblem
    c.strokeStyle = 'rgba(240,223,186,0.35)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(128, 64, 34, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(42, 64);
    c.lineTo(214, 64);
    c.moveTo(128, 22);
    c.lineTo(128, 106);
    c.stroke();
    c.fillStyle = '#e8cb84';
    c.font = 'bold 16px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('DECK II · VIP SALON', 128, 64);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const moduleApi = {
    create,
    SETTINGS,
    current: null,
  };

  function create(THREE, scene, opts = {}) {
    const { def, level, player, cameraRig, flags, sfx, say, onTeleport } = opts;
    void say;
    const stairsList = def && Array.isArray(def.stairs) ? def.stairs : [];
    if (!stairsList.length) {
      const stub = {
        root: null,
        update() {},
        draw() {},
        travel() { return false; },
        reset() {},
        get busy() { return false; },
        settings: SETTINGS,
      };
      moduleApi.current = stub;
      return stub;
    }

    const root = new THREE.Group();
    root.name = 'port-stairs';
    scene.add(root);

    // Flat Lambert palette matching yacht.js (shared shaders, zero hitching)
    const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
    const M = {
      mahogany: lambert(0x6a2c18, { emissive: 0x1c0a04, emissiveIntensity: 0.55 }),
      mahoganyTop: lambert(0x803d22, { emissive: 0x220d05, emissiveIntensity: 0.55 }),
      mahoganyDark: lambert(0x4a1d10, { emissive: 0x120602, emissiveIntensity: 0.45 }),
      walnut: lambert(0x311910, { emissive: 0x0d0603, emissiveIntensity: 0.4 }),
      navySteel: lambert(0x16243a, { emissive: 0x070d18, emissiveIntensity: 0.45 }),
      brass: lambert(0xd6a94e, { emissive: 0x5c3c0e, emissiveIntensity: 0.5 }),
      brassBright: lambert(0xedd080, { emissive: 0x6b4a12, emissiveIntensity: 0.55 }),
      velvet: lambert(0x8a1b2b, { emissive: 0x28060c, emissiveIntensity: 0.45 }),
      marble: lambert(0xe4ded2, { emissive: 0x2a2620, emissiveIntensity: 0.35 }),
      pit: new THREE.MeshBasicMaterial({ color: 0x060a14 }),
      sconceGlass: new THREE.MeshBasicMaterial({ color: 0xffe4a8 }),
    };
    M.sconceGlass.userData.glow = true;

    const radialTex = makeRadialTexture(
      THREE,
      'rgba(255,255,255,1)',
      'rgba(255,255,255,0.42)',
      'rgba(255,255,255,0)'
    );

    const tileAt = (x, y) => (level && typeof level.tileAt === 'function' ? level.tileAt(x, y) : null);
    const isSolidWall = (x, y) => {
      const t = tileAt(x, y);
      return !!(t && t.solid && t.name !== 'water' && !t.door);
    };
    const isStructuralWall = (x, y) => {
      const t = tileAt(x, y);
      return !!(t && (t.name === 'stone' || t.name === 'wood'));
    };
    const isWalkable = (x, y) => {
      const t = tileAt(x, y);
      return !!(t && !t.solid && t.name !== 'water');
    };

    // Determine clean approach facing: prefer authored face, else face away from nearest solid wall.
    function resolveFace(tx, ty, hintedFace) {
      if (Number.isFinite(hintedFace)) return hintedFace;
      const checks = [
        [0, -1, Math.PI / 2],
        [0, 1, -Math.PI / 2],
        [-1, 0, 0],
        [1, 0, Math.PI],
      ];
      for (const [dx, dy, face] of checks) {
        if (isSolidWall(tx + dx, ty + dy) && !isSolidWall(tx - dx, ty - dy)) return face;
      }
      for (const [dx, dy, face] of checks) {
        if (isSolidWall(tx + dx, ty + dy)) return face;
      }
      return Math.PI / 2;
    }

    function addPart(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // Shared geometries for stair beacons & markers
    const glowDiscGeo = new THREE.CircleGeometry(0.86, 22);
    glowDiscGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.31, 0.024, 6, 20);
    ringGeo.rotateX(Math.PI / 2);
    const chevArmGeo = new THREE.BoxGeometry(0.22, 0.042, 0.042);

    const endpoints = [];

    function buildStairEndpoint(stair, endKey) {
      const coords = stair[endKey];
      if (!coords || coords.length < 2) return;
      const tx = coords[0];
      const ty = coords[1];
      const label = endKey === 'a' ? stair.aLabel : stair.bLabel;
      const hintedFace = endKey === 'a' ? stair.aFace : stair.bFace;
      const face = resolveFace(tx, ty, hintedFace);

      // Rising flight for UP endpoints, descending stairwell for DOWN endpoints
      const upMatch = /\bUP\b/i.test(label || '');
      const downMatch = /\bDOWN\b/i.test(label || '');
      const goingUp = upMatch ? true : downMatch ? false : endKey === 'a';

      const group = new THREE.Group();
      group.name = `stair-${stair.id || 'link'}-${endKey}`;
      group.position.set(tx + 0.5, 0, ty + 0.5);
      // Local +Z maps to (cos(face), sin(face)) — the open approach direction
      group.rotation.y = Math.PI / 2 - face;
      root.add(group);

      // Dynamic indicator materials per endpoint (unlocked gold vs locked crimson)
      const glowPadMat = new THREE.MeshBasicMaterial({
        color: 0xffcf6e,
        map: radialTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      glowPadMat.userData.glow = true;

      const stripMat = new THREE.MeshBasicMaterial({ color: 0xffd882 });
      stripMat.userData.glow = true;

      const beaconMat = new THREE.MeshBasicMaterial({
        color: 0xffd678,
        transparent: true,
        opacity: 0.85,
      });
      beaconMat.userData.glow = true;

      // Soft floor glow pad
      const glowPad = new THREE.Mesh(glowDiscGeo, glowPadMat);
      glowPad.position.set(0, 0.022, 0.05);
      glowPad.renderOrder = 2;
      glowPad.userData.glow = true;
      group.add(glowPad);

      if (goingUp) {
        // ---- RISING YACHT COMPANIONWAY (5 mahogany steps + brass nosing + navy stringers + twin brass handrails)
        // Base mahogany landing apron & brass threshold strip
        addPart(group, new THREE.BoxGeometry(0.94, 0.032, 0.96), M.mahoganyDark, 0, 0.016, 0, 0, 0, 0, false);
        addPart(group, new THREE.BoxGeometry(0.86, 0.024, 0.055), M.brass, 0, 0.032, 0.45, 0, 0, 0, false);

        const steps = 5;
        const treadDepth = 0.165;
        const stepRise = 0.21;
        for (let i = 0; i < steps; i++) {
          const topY = 0.03 + (i + 1) * stepRise;
          const cz = 0.34 - i * treadDepth;
          // Solid riser body down to base plate
          const bodyH = topY - 0.02;
          addPart(group, new THREE.BoxGeometry(0.76, bodyH, treadDepth + 0.008), M.mahogany, 0, 0.02 + bodyH / 2, cz);
          // Overhanging varnished mahogany tread cap
          addPart(group, new THREE.BoxGeometry(0.79, 0.044, treadDepth + 0.025), M.mahoganyTop, 0, topY - 0.018, cz + 0.008);
          // Brushed brass stair nosing strip along front lip
          addPart(group, new THREE.BoxGeometry(0.79, 0.022, 0.034), M.brassBright, 0, topY - 0.004, cz + treadDepth / 2 + 0.008, 0, 0, 0, false);
          // Warm recessed step glow under treads 0, 2, 4
          if (i % 2 === 0) {
            const led = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.018, 0.016), stripMat);
            led.position.set(0, topY - 0.048, cz + treadDepth / 2 + 0.006);
            led.userData.glow = true;
            group.add(led);
          }
        }

        // Upper bulkhead trim cap behind top step
        addPart(group, new THREE.BoxGeometry(0.92, 0.06, 0.09), M.mahoganyDark, 0, 1.09, -0.43);
        addPart(group, new THREE.BoxGeometry(0.94, 0.024, 0.03), M.brass, 0, 1.12, -0.39, 0, 0, 0, false);

        // Twin angled dark-navy steel stringers with gold inlay stripes
        const rise = 0.92;
        const run = 0.82;
        const slopeLen = Math.hypot(run, rise);
        const slopeAngle = Math.atan2(rise, run);
        const stringerGeo = new THREE.BoxGeometry(0.065, 0.16, slopeLen);
        const stripeGeo = new THREE.BoxGeometry(0.072, 0.03, slopeLen * 0.96);
        const railBarGeo = new THREE.CylinderGeometry(0.025, 0.025, slopeLen + 0.04, 8);
        const midBarGeo = new THREE.CylinderGeometry(0.015, 0.015, slopeLen, 6);
        const postGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.54, 8);
        const finialGeo = new THREE.SphereGeometry(0.042, 8, 6);

        for (const sx of [-0.415, 0.415]) {
          addPart(group, stringerGeo, M.navySteel, sx, 0.60, 0.0, slopeAngle, 0, 0);
          addPart(group, stripeGeo, M.brass, sx, 0.60, 0.0, slopeAngle, 0, 0, false);

          // 3 vertical brass stanchions per side, rising uniformly 0.54 above the stringer
          const posts = [
            [0.41, 0.14],
            [0.0, 0.60],
            [-0.41, 1.06],
          ];
          for (const [pz, baseY] of posts) {
            addPart(group, postGeo, M.brass, sx, baseY + 0.27, pz);
          }
          // Angled brass top handrail & mid safety bar aligned exactly to post tops
          addPart(group, railBarGeo, M.brassBright, sx, 1.14, 0.0, Math.PI / 2 + slopeAngle, 0, 0);
          addPart(group, midBarGeo, M.brass, sx, 0.88, 0.0, Math.PI / 2 + slopeAngle, 0, 0, false);
          // Front and rear newel finials
          addPart(group, finialGeo, M.brassBright, sx, 0.69, 0.41, 0, 0, 0, false);
          addPart(group, finialGeo, M.brassBright, sx, 1.61, -0.41, 0, 0, 0, false);
        }
      } else {
        // ---- DESCENDING YACHT COMPANIONWAY (mahogany coaming + recessed descending steps + 3-sided brass railing)
        // Dark recessed stairwell well
        const pit = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.02, 0.86), M.pit);
        pit.position.set(0, 0.012, -0.01);
        group.add(pit);

        // Raised mahogany coaming curb on left, right, back + brass entry threshold on front (+Z)
        addPart(group, new THREE.BoxGeometry(0.08, 0.14, 0.94), M.mahoganyDark, -0.44, 0.07, 0);
        addPart(group, new THREE.BoxGeometry(0.08, 0.14, 0.94), M.mahoganyDark, 0.44, 0.07, 0);
        addPart(group, new THREE.BoxGeometry(0.96, 0.14, 0.08), M.mahoganyDark, 0, 0.07, -0.44);
        addPart(group, new THREE.BoxGeometry(0.92, 0.03, 0.07), M.brass, 0, 0.02, 0.44, 0, 0, 0, false);
        // Brass top trim plates on coaming
        addPart(group, new THREE.BoxGeometry(0.09, 0.02, 0.95), M.brass, -0.44, 0.145, 0, 0, 0, 0, false);
        addPart(group, new THREE.BoxGeometry(0.09, 0.02, 0.95), M.brass, 0.44, 0.145, 0, 0, 0, 0, false);
        addPart(group, new THREE.BoxGeometry(0.97, 0.02, 0.09), M.brass, 0, 0.145, -0.44, 0, 0, 0, false);

        // 5 descending depth-shaded mahogany treads stepping visually down into the hatchway
        const stepColors = [0x823e23, 0x6b3019, 0x522312, 0x3a180d, 0x240f08];
        const nosingColors = [0xedd080, 0xd4aa52, 0xb2893b, 0x8a682b, 0x61481e];
        const treadDepth = 0.155;
        for (let i = 0; i < 5; i++) {
          const cz = 0.31 - i * treadDepth;
          const h = 0.105 - i * 0.02;
          const treadMat = lambert(stepColors[i], { emissive: 0x140602, emissiveIntensity: 0.4 });
          const noseMat = lambert(nosingColors[i], { emissive: 0x3b2608, emissiveIntensity: 0.4 });
          addPart(group, new THREE.BoxGeometry(0.78, h, treadDepth - 0.012), treadMat, 0, 0.018 + h / 2, cz, 0, 0, 0, false);
          addPart(group, new THREE.BoxGeometry(0.78, 0.018, 0.028), noseMat, 0, 0.018 + h, cz - treadDepth / 2 + 0.018, 0, 0, 0, false);
        }

        // Warm stairwell up-glow bar along back lip
        const backGlow = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.024, 0.024), stripMat);
        backGlow.position.set(0, 0.055, -0.38);
        backGlow.userData.glow = true;
        group.add(backGlow);

        // 3-sided brass safety guardrail (left, right, back; front +Z completely open)
        const railH = 0.78;
        const postGeo = new THREE.CylinderGeometry(0.022, 0.026, railH - 0.14, 8);
        const finialGeo = new THREE.SphereGeometry(0.04, 8, 6);
        const postCoords = [
          [-0.44, 0.41], [-0.44, 0.0], [-0.44, -0.44],
          [0.44, 0.41], [0.44, 0.0], [0.44, -0.44],
          [0.0, -0.44],
        ];
        for (const [px, pz] of postCoords) {
          addPart(group, postGeo, M.brass, px, 0.14 + (railH - 0.14) / 2, pz);
          if (Math.abs(px) > 0.4 && Math.abs(pz) > 0.35) {
            addPart(group, finialGeo, M.brassBright, px, railH + 0.02, pz, 0, 0, 0, false);
          }
        }
        // Top & mid rails along left, right, and back
        const sideRailGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.86, 8);
        const sideMidGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.86, 6);
        for (const sx of [-0.44, 0.44]) {
          addPart(group, sideRailGeo, M.brassBright, sx, railH, -0.015, Math.PI / 2, 0, 0);
          addPart(group, sideMidGeo, M.brass, sx, 0.48, -0.015, Math.PI / 2, 0, 0, false);
        }
        const backRailGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.88, 8);
        const backMidGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.88, 6);
        addPart(group, backRailGeo, M.brassBright, 0, railH, -0.44, 0, 0, Math.PI / 2);
        addPart(group, backMidGeo, M.brass, 0, 0.48, -0.44, 0, 0, Math.PI / 2, false);
      }

      // ---- Floating animated brass beacon ring + directional chevron
      const beacon = new THREE.Group();
      const beaconBaseY = goingUp ? 1.62 : 1.24;
      beacon.position.set(0, beaconBaseY, 0.04);
      group.add(beacon);

      const ring = new THREE.Mesh(ringGeo, beaconMat);
      ring.userData.glow = true;
      ring.renderOrder = 3;
      beacon.add(ring);

      const chevron = new THREE.Group();
      const sgn = goingUp ? 1 : -1;
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(chevArmGeo, beaconMat);
        arm.position.set(sx * 0.072, sgn * 0.02, 0);
        arm.rotation.z = -sx * sgn * 0.68;
        arm.userData.glow = true;
        arm.renderOrder = 3;
        chevron.add(arm);
      }
      beacon.add(chevron);

      endpoints.push({
        stair,
        endKey,
        goingUp,
        group,
        beacon,
        chevron,
        beaconBaseY,
        glowPadMat,
        stripMat,
        beaconMat,
        phase: (tx * 0.37 + ty * 0.53) % (Math.PI * 2),
      });
    }

    for (const s of stairsList) {
      buildStairEndpoint(s, 'a');
      buildStairEndpoint(s, 'b');
    }

    // ---- Deck 2 Luxury Yacht Interior Dressing (x = 6..45, y = 6..24)
    const hasDeck2 = stairsList.some(
      s => (s.a && s.a[0] < 50) || (s.b && s.b[0] < 50)
    );
    if (hasDeck2) {
      buildDeck2Dressing();
    }

    function buildDeck2Dressing() {
      const { x0, y0, x1, y1 } = SETTINGS.deck2;
      const deckGroup = new THREE.Group();
      deckGroup.name = 'deck2-interior-dressing';
      root.add(deckGroup);

      const runnerTex = makeRunnerTexture(THREE);
      const dummy = new THREE.Object3D();

      function makeInstanced(geo, mat, items, place, castShadow = false, renderOrder = 0) {
        if (!items.length) return null;
        const im = new THREE.InstancedMesh(geo, mat, items.length);
        for (let i = 0; i < items.length; i++) {
          dummy.position.set(0, 0, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          place(dummy, items[i]);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = castShadow;
        im.receiveShadow = !mat.isMeshBasicMaterial;
        if (renderOrder) im.renderOrder = renderOrder;
        if (mat.userData && mat.userData.glow) im.userData.glow = true;
        deckGroup.add(im);
        return im;
      }

      // 1. Main Deck 2 Runner Carpet along y = 14.3..16.7 (adapts width at doorways/partitions)
      // Keep clear of the stair landing tiles themselves (x = 8, x = 43)
      const stairTiles = new Set();
      for (const s of stairsList) {
        if (s.a) stairTiles.add(`${s.a[0]},${s.a[1]}`);
        if (s.b) stairTiles.add(`${s.b[0]},${s.b[1]}`);
      }

      const runnerRuns = [];
      let curRun = null;
      for (let x = x0 + 1; x <= x1 - 1; x++) {
        const tMid = tileAt(x, 15);
        const passable = tMid && (!tMid.solid || tMid.door) && tMid.name !== 'water' && !stairTiles.has(`${x},15`);
        if (!passable) {
          curRun = null;
          continue;
        }
        const wide = isWalkable(x, 14) && isWalkable(x, 16) && !tMid.door;
        const width = wide ? 2.24 : 0.78;
        if (curRun && Math.abs(curRun.width - width) < 0.01 && curRun.xEnd === x - 1) {
          curRun.xEnd = x;
        } else {
          curRun = { xStart: x, xEnd: x, width };
          runnerRuns.push(curRun);
        }
      }

      const brassTrimRuns = [];
      for (const run of runnerRuns) {
        const len = run.xEnd - run.xStart + 1;
        const cx = run.xStart + len / 2;
        const tex = runnerTex.clone();
        tex.needsUpdate = true;
        tex.repeat.set(1, Math.max(0.5, len / 1.4));
        const mat = lambert(0xffffff, { map: tex, emissive: 0x0b1222, emissiveIntensity: 0.45 });
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(run.width, len), mat);
        plane.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
        plane.position.set(cx, 0.012, 15.5);
        plane.receiveShadow = true;
        deckGroup.add(plane);

        // Gleaming brass floor trim strips framing each wide runner run
        if (run.width > 1.5) {
          const halfW = run.width / 2 + 0.05;
          brassTrimRuns.push([cx, 15.5 - halfW, len, 0.055]);
          brassTrimRuns.push([cx, 15.5 + halfW, len, 0.055]);
        }
      }

      // 2. North Vault Runner Spur (from main corridor up to North VIP Safe Alcove, x = 28)
      let spurStart = null;
      let spurEnd = null;
      for (let y = 9; y <= 13; y++) {
        const t = tileAt(28, y);
        const ok = t && (!t.solid || t.door) && t.name !== 'water';
        if (ok) {
          if (spurStart === null) spurStart = y;
          spurEnd = y;
        } else if (spurStart !== null) {
          break;
        }
      }
      if (spurStart !== null && spurEnd >= spurStart) {
        const len = spurEnd - spurStart + 1.3;
        const cz = spurStart + (spurEnd - spurStart + 1) / 2 + 0.15;
        const tex = runnerTex.clone();
        tex.needsUpdate = true;
        tex.repeat.set(1, Math.max(0.5, len / 1.4));
        const spur = new THREE.Mesh(
          new THREE.PlaneGeometry(0.92, len),
          lambert(0xffffff, { map: tex, emissive: 0x0b1222, emissiveIntensity: 0.45 })
        );
        spur.rotation.x = -Math.PI / 2;
        spur.position.set(28.0, 0.011, cz);
        spur.receiveShadow = true;
        deckGroup.add(spur);
      }

      // 3. VIP Security Lounge Compass Medallion Rug (Room 2 center, x=27.5, z=15.5)
      if (isWalkable(27, 15) && isWalkable(28, 15)) {
        const rugTex = makeMedallionRugTexture(THREE);
        const rug = new THREE.Mesh(
          new THREE.CircleGeometry(2.15, 36),
          lambert(0xffffff, { map: rugTex, emissive: 0x101828, emissiveIntensity: 0.45 })
        );
        rug.rotation.x = -Math.PI / 2;
        rug.position.set(27.5, 0.015, 15.5);
        rug.receiveShadow = true;
        deckGroup.add(rug);
      }

      // Brass threshold strips across Deck 2 doors
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const t = tileAt(x, y);
          if (!t || !t.door) continue;
          const horiz = isStructuralWall(x - 1, y) || isStructuralWall(x + 1, y);
          brassTrimRuns.push([x + 0.5, y + 0.5, horiz ? 0.94 : 0.12, horiz ? 0.12 : 0.94]);
        }
      }

      makeInstanced(
        new THREE.BoxGeometry(1, 0.016, 1),
        M.brass,
        brassTrimRuns,
        (d, [x, z, sx, sz]) => {
          d.position.set(x, 0.009, z);
          d.scale.set(sx, 1, sz);
        }
      );

      // 4. Warm Mahogany Wainscot Panels, Brass Chair Rails, Baseboards & Emissive Wall Sconces
      const southWalls = [];
      const eastWalls = [];
      const sconces = [];
      const plaques = [];

      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!isStructuralWall(x, y)) continue;
          // South-facing wall face (facing +Z into open Deck 2 floor)
          if (y + 1 <= y1 && isWalkable(x, y + 1)) {
            southWalls.push([x + 0.5, y + 1.02]);
            // Evenly spaced brass wall sconces on interior wall runs (avoiding corners & doors)
            if (x % 4 === 2 && isStructuralWall(x - 1, y) && isStructuralWall(x + 1, y)) {
              sconces.push([x + 0.5, y + 1.02, 0]);
            }
            // VIP Lounge gold-framed nautical plaque on Room 2 north interior wall
            if (y === y0 && x === 23 && isStructuralWall(x - 1, y) && isStructuralWall(x + 1, y)) {
              plaques.push([x + 0.5, y + 1.03]);
            }
          }
          // East-facing wall face (facing +X into open Deck 2 floor)
          if (x + 1 <= x1 && isWalkable(x + 1, y)) {
            eastWalls.push([x + 1.02, y + 0.5]);
          }
        }
      }

      // Combine south & east wall trims into shared InstancedMeshes (3 draw calls total)
      const allWallFaces = [
        ...southWalls.map(([x, z]) => [x, z, 0]),
        ...eastWalls.map(([x, z]) => [x, z, Math.PI / 2]),
      ];
      makeInstanced(
        new THREE.BoxGeometry(0.96, 0.86, 0.036),
        M.mahogany,
        allWallFaces,
        (d, [x, z, ry]) => { d.position.set(x, 0.45, z); d.rotation.y = ry; }
      );
      makeInstanced(
        new THREE.BoxGeometry(0.98, 0.056, 0.054),
        M.brass,
        allWallFaces,
        (d, [x, z, ry]) => { d.position.set(x, 0.90, z); d.rotation.y = ry; }
      );
      makeInstanced(
        new THREE.BoxGeometry(0.98, 0.095, 0.048),
        M.walnut,
        allWallFaces,
        (d, [x, z, ry]) => { d.position.set(x, 0.048, z); d.rotation.y = ry; }
      );

      // Wall sconces (emissive champagne bulbs + brass brackets + soft floor halo, zero PointLights)
      makeInstanced(
        new THREE.BoxGeometry(0.14, 0.24, 0.05),
        M.brass,
        sconces,
        (d, [x, z]) => { d.position.set(x, 1.42, z + 0.02); }
      );
      makeInstanced(
        new THREE.CylinderGeometry(0.055, 0.075, 0.16, 8),
        M.sconceGlass,
        sconces,
        (d, [x, z]) => { d.position.set(x, 1.50, z + 0.11); }
      );
      const sconceHaloMat = new THREE.MeshBasicMaterial({
        color: 0xffd280,
        map: radialTex,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      sconceHaloMat.userData.glow = true;
      makeInstanced(
        glowDiscGeo,
        sconceHaloMat,
        sconces,
        (d, [x, z]) => { d.position.set(x, 0.017, z + 0.55); d.scale.set(0.95, 1, 0.95); },
        false,
        2
      );

      // Gold-framed nautical VIP crest plaque on Room 2 wall
      if (plaques.length) {
        const plaqueTex = makeNauticalPlaqueTexture(THREE);
        const plaqueMat = lambert(0xffffff, { map: plaqueTex, emissive: 0x3b2c12, emissiveIntensity: 0.5 });
        for (const [px, pz] of plaques) {
          addPart(deckGroup, new THREE.BoxGeometry(1.42, 0.72, 0.04), M.brass, px, 1.52, pz + 0.01, 0, 0, 0, false);
          const face = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.62), plaqueMat);
          face.position.set(px, 1.52, pz + 0.035);
          deckGroup.add(face);
        }
      }

      // 5. Room 2 VIP Lounge Perimeter Accents (flush against y=6 / y=24 walls, zero collision)
      const stanchionPosts = [];
      const velvetRopes = [];

      // Velvet-rope brass stanchions tucked flush along Room 2 north wall (y = 7.22) and south wall (y = 23.78)
      const northWallZ = y0 + 1.20; // 7.20
      const southWallZ = y1 - 0.20; // 23.80
      for (const [wallY, floorY, zPos] of [[y0, y0 + 1, northWallZ], [y1, y1 - 1, southWallZ]]) {
        let segStart = null;
        for (let x = 21; x <= 34; x++) {
          const ok = isStructuralWall(x, wallY) && isWalkable(x, floorY) && !(wallY === y0 && x >= 25 && x <= 31);
          if (ok && segStart === null) segStart = x;
          if ((!ok || x === 34) && segStart !== null) {
            const endX = ok ? x : x - 1;
            if (endX - segStart >= 1) {
              const step = 1.6;
              let prevX = null;
              for (let px = segStart + 0.35; px <= endX + 0.65; px += step) {
                stanchionPosts.push([px, zPos]);
                if (prevX !== null) velvetRopes.push([(prevX + px) / 2, zPos, px - prevX - 0.06]);
                prevX = px;
              }
            }
            segStart = null;
          }
        }
      }

      makeInstanced(
        new THREE.CylinderGeometry(0.025, 0.032, 0.68, 8),
        M.brass,
        stanchionPosts,
        (d, [x, z]) => { d.position.set(x, 0.36, z); }
      );
      makeInstanced(
        new THREE.CylinderGeometry(0.09, 0.11, 0.04, 10),
        M.brass,
        stanchionPosts,
        (d, [x, z]) => { d.position.set(x, 0.02, z); }
      );
      makeInstanced(
        new THREE.SphereGeometry(0.042, 8, 6),
        M.brassBright,
        stanchionPosts,
        (d, [x, z]) => { d.position.set(x, 0.72, z); }
      );
      makeInstanced(
        new THREE.CylinderGeometry(0.024, 0.024, 1, 6),
        M.velvet,
        velvetRopes,
        (d, [x, z, len]) => {
          d.position.set(x, 0.58, z);
          d.rotation.z = Math.PI / 2;
          d.scale.set(1, len, 1);
        }
      );

      // Low mahogany & marble VIP cocktail console flush against Room 2 south perimeter wall (if open)
      if (isStructuralWall(27, y1) && isStructuralWall(28, y1) && isWalkable(27, y1 - 1) && isWalkable(28, y1 - 1)) {
        const barZ = y1 - 0.22; // 23.78, protruding < 0.38 tiles from south wall
        addPart(deckGroup, new THREE.BoxGeometry(2.2, 0.72, 0.32), M.mahogany, 28.0, 0.36, barZ);
        addPart(deckGroup, new THREE.BoxGeometry(2.28, 0.05, 0.36), M.marble, 28.0, 0.745, barZ, 0, 0, 0, false);
        addPart(deckGroup, new THREE.BoxGeometry(2.24, 0.04, 0.34), M.brass, 28.0, 0.06, barZ, 0, 0, 0, false);
        // Brass serving tray & champagne decanter accent
        addPart(deckGroup, new THREE.CylinderGeometry(0.18, 0.16, 0.02, 12), M.brassBright, 27.6, 0.78, barZ, 0, 0, 0, false);
        addPart(deckGroup, new THREE.CylinderGeometry(0.032, 0.052, 0.22, 8), M.sconceGlass, 27.55, 0.89, barZ, 0, 0, 0, false);
        addPart(deckGroup, new THREE.CylinderGeometry(0.022, 0.016, 0.11, 6), M.brassBright, 27.72, 0.84, barZ, 0, 0, 0, false);
      }
    }

    // ---- Transition & Floor Stamp Banner State
    let clockT = 0;
    let trans = null;      // { info, t, teleported }
    let curtainAlpha = 0;
    let stamp = null;      // { text, goingUp, t }

    const colGold = new THREE.Color(0xffd678);
    const colGoldPad = new THREE.Color(0xffcf6e);
    const colLocked = new THREE.Color(0xc92c34);
    const colLockedPad = new THREE.Color(0xa61d24);

    function playStairStart(goingUp) {
      if (!sfx) return;
      if (typeof sfx.stairs === 'function') sfx.stairs(!!goingUp);
      else if (typeof sfx.step === 'function') sfx.step(false, false);
    }

    function playStairArrive() {
      if (!sfx) return;
      if (typeof sfx.step === 'function') sfx.step(false, false);
      else if (typeof sfx.thunk === 'function') sfx.thunk();
    }

    function snapOverheadCamera(p) {
      if (!cameraRig || typeof cameraRig.update !== 'function' || !p) return;
      // PortCamera snaps focus & resets peek/look offsets when transitioning from 'finale' -> 'sneak'
      if (!cameraRig.active || cameraRig.active === cameraRig.overhead) {
        cameraRig.update(0, p, 'finale');
        cameraRig.update(0, p, 'sneak');
      } else {
        cameraRig.update(0, p, 'sneak');
      }
    }

    function travel(info) {
      if (trans || postLockT > 0 || !info || !info.to || info.to.length < 2) return false;
      postLockT = 0.85;
      for (const e of easyEnds) e.armed = false;   // playtest 5: no walking straight back up (or down) on arrival
      const goingUp = info.goingUp != null
        ? !!info.goingUp
        : !!(info.stair && info.from && info.stair.a && info.from[0] === info.stair.a[0] && info.from[1] === info.stair.a[1]);
      const resolvedStamp = info.stamp != null
        ? info.stamp
        : (info.stair ? (goingUp ? info.stair.aStamp : info.stair.bStamp) : '');
      trans = {
        info: { ...info, goingUp, stamp: resolvedStamp },
        t: 0,
        teleported: false,
      };
      curtainAlpha = 0;
      playStairStart(goingUp);
      return true;
    }

    function reset() {
      trans = null;
      curtainAlpha = 0;
      stamp = null;
      pushT = 0;
      postLockT = 0;
      for (const e of easyEnds) e.armed = Math.hypot(player.x - e.x, player.y - e.y) > EASY.rearm;   // back at a checkpoint on a stair end: not until he means it
    }

    // ---- Playtest 5 (Jamie struggled to get up the Deck 2 companionway to the Sun Deck): the stairs are easy to take.
    // level.js still owns the rule (its 1.25-tile reach, the locks, the trip); this only makes reaching it forgiving:
    //   * Space / A anywhere within EASY.range tiles of a stair end takes it (level.js's own reach is 1.25);
    //   * walking firmly into the stairs (the stick or the arrows held toward the stairwell, EASY.walkArc either side,
    //     for EASY.walkHold s within EASY.walk tiles of the end) climbs them, no button at all. An end is armed again
    //     once he has been EASY.rearm tiles from it, so he never walks straight back the way he came on arrival;
    //   * a bold prompt over the deck while he is in reach: PRESS SPACE - UP TO SUN DECK (A on the pad), or the lock's
    //     own words in amber while it is shut.
    // Never in first person, inside the box, mid-roll, leap, stab or bagging, with his hands full, on a card, a call,
    // the save chimney's screen or his death, nor while a save chimney is in reach (its Space is the save).
    const EASY = { range: 2.0, walk: 1.15, walkArc: 55 * Math.PI / 180, walkHold: 0.2, rearm: 1.9 };
    const easyEnds = [];
    for (const stair of stairsList) for (const at of [0, 1]) {
      const end = at ? stair.b : stair.a, face = at ? stair.bFace : stair.aFace;
      if (!Array.isArray(end) || end.length < 2) continue;
      easyEnds.push({ stair, at, x: end[0] + 0.5, y: end[1] + 0.5, into: Number.isFinite(face) ? face + Math.PI : null, armed: true,
        label: (at ? stair.bLabel : stair.aLabel) || 'STAIRS', goingUp: at === 0 });
    }
    let pushT = 0, promptShown = '', postLockT = 0;
    const angleOff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    function easyGame() {
      const P = window.Port3D, lc = P && P.levelController;
      if (!P || !lc || typeof lc.takeStairs !== 'function' || P.mode !== 'sneak' || trans || postLockT > 0 || lc.stairBusy || lc.holding) return null;
      const finale = def && def.finale, trig = P.triggered;
      if (finale && trig && trig.has && trig.has(finale.trigger) && !(flags && flags.has(finale.until))) return null;
      if ((P.death && P.death.active) || (P.sack && (P.sack.active || P.sack.dead || P.sack.rebirth > 0)) || (P.play && P.play.reading) ||
          (P.pause && P.pause.active) || (P.drop && P.drop.active) || (P.ending && P.ending.showing) || P.beat || (P.doom && P.doom.card) ||
          (window.Elfcom && Elfcom.active) || (flags && flags.has('floor_clear'))) return null;
      if (player.inBox || player.bagging || player.dead || player.roll || player.stomp || player.shiv || player.choking) return null;
      if (P.sack && P.sack.nearby && P.sack.nearby()) return null;
      return P;
    }
    function easyNearest(range) {
      let best = null, bd = range;
      for (const e of easyEnds) { const d = Math.hypot(player.x - e.x, player.y - e.y); if (d < bd) { bd = d; best = e; } }
      return best;
    }
    const easyLocked = e => !!(e.stair.needs && !(flags && flags.has(e.stair.needs)));
    const handsFull = () => player.slow != null && player.slow < 1;
    function easyTake(P, e) {
      if (easyLocked(e) || handsFull()) return false;
      let ok = false;
      try { ok = !!P.levelController.takeStairs(e.stair, e.at); } catch (err) { console.error('stairs:', err); }
      pushT = 0;
      return ok;
    }
    // Where the arrows / stick are pushing him on the deck (radians), or null: player.js's own sum, off the overhead camera.
    const easyRight = new THREE.Vector3(), easyFwd = new THREE.Vector3();
    function pushDir(P) {
      const keys = P.controller && P.controller.keys, cam = cameraRig && cameraRig.overhead;
      if (!keys || !cam) return null;
      const up = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0), side = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
      if (!up && !side) return null;
      cam.updateMatrixWorld();
      easyRight.setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize();
      cam.getWorldDirection(easyFwd).setY(0).normalize();
      const dx = easyRight.x * side + easyFwd.x * up, dy = easyRight.z * side + easyFwd.z * up;
      return Math.hypot(dx, dy) > 1e-3 ? Math.atan2(dy, dx) : null;
    }
    function easyUpdate(dt) {
      for (const e of easyEnds) if (!e.armed && Math.hypot(player.x - e.x, player.y - e.y) > EASY.rearm) e.armed = true;
      const P = easyGame();
      const e = P && easyNearest(EASY.walk);
      const dir = e && e.armed && !easyLocked(e) && !handsFull() ? pushDir(P) : null;
      const into = !!e && dir != null && (e.into != null ? angleOff(dir, e.into) <= EASY.walkArc
        : angleOff(dir, Math.atan2(e.y - player.y, e.x - player.x)) <= EASY.walkArc);
      pushT = into ? pushT + dt : 0;
      if (into && pushT >= EASY.walkHold) easyTake(P, e);
    }
    window.addEventListener('keydown', ev => {
      if (ev.repeat || ev.code !== 'Space') return;
      const P = easyGame(), e = P && easyNearest(EASY.range);
      if (e) easyTake(P, e);
    });
    function drawPrompt(ctx, w, h) {
      promptShown = '';
      const P = easyGame(), e = P && easyNearest(EASY.range);
      if (!e) return;
      const pad = !!(window.PortGamepad && PortGamepad.enabled);
      const locked = easyLocked(e), full = !locked && handsFull();
      const text = locked ? (e.stair.lockedText || 'LOCKED') : full ? 'HANDS FULL \u00b7 PUT HIM DOWN FIRST'
        : (pad ? 'PRESS A' : 'PRESS SPACE') + ' \u2014 ' + e.label + (e.goingUp ? '  \u25b2' : '  \u25bc');
      promptShown = text;
      const fs = Math.max(14, Math.floor(h / 24)), k = 0.82 + 0.18 * Math.sin(clockT * 6);
      ctx.save();
      ctx.font = `bold ${fs}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = Math.min(w - 24, ctx.measureText(text).width + fs * 1.6), cx = w / 2, cy = Math.round(h * 0.6);
      ctx.globalAlpha = locked || full ? 0.92 : k;
      ctx.fillStyle = 'rgba(8, 13, 24, 0.82)'; ctx.fillRect(cx - tw / 2, cy - fs * 0.95, tw, fs * 1.9);
      ctx.fillStyle = locked || full ? '#ff9a52' : '#d8ad62'; ctx.fillRect(cx - tw / 2, cy - fs * 0.95, tw, 3); ctx.fillRect(cx - tw / 2, cy + fs * 0.95 - 3, tw, 3);
      ctx.fillStyle = '#000'; ctx.fillText(text, cx + 2, cy + 2, tw - fs);
      ctx.fillStyle = locked || full ? '#ffb070' : '#f3e1b6'; ctx.fillText(text, cx, cy, tw - fs);
      ctx.restore();
    }

    function update(dt) {
      const d = Math.min(0.05, Math.max(0, dt || 0));
      clockT += d;

      // Animate staircase beacons & locked/unlocked glow states
      for (const ep of endpoints) {
        const unlocked = !ep.stair.needs || !flags || flags.has(ep.stair.needs);
        const bob = Math.sin(clockT * (unlocked ? 2.6 : 1.5) + ep.phase);
        const pulse = 0.5 + 0.5 * Math.sin(clockT * (unlocked ? 3.2 : 2.0) + ep.phase);

        ep.beacon.position.y = ep.beaconBaseY + bob * (unlocked ? 0.08 : 0.035);
        ep.beacon.rotation.y += d * (unlocked ? 1.15 : 0.35);

        if (unlocked) {
          ep.beaconMat.color.copy(colGold);
          ep.beaconMat.opacity = 0.62 + 0.30 * pulse;
          ep.stripMat.color.copy(colGold);
          ep.glowPadMat.color.copy(colGoldPad);
          ep.glowPadMat.opacity = 0.28 + 0.16 * pulse;
        } else {
          ep.beaconMat.color.copy(colLocked);
          ep.beaconMat.opacity = 0.32 + 0.18 * pulse;
          ep.stripMat.color.copy(colLocked);
          ep.glowPadMat.color.copy(colLockedPad);
          ep.glowPadMat.opacity = 0.14 + 0.08 * pulse;
        }
      }

      // Advance staircase transition curtain + midpoint teleport
      if (postLockT > 0 && !trans) postLockT = Math.max(0, postLockT - d);
      if (trans) {
        trans.t += d;
        const { fadeOut, holdDark, fadeIn } = SETTINGS;
        const total = fadeOut + holdDark + fadeIn;

        if (trans.t < fadeOut) {
          curtainAlpha = easeInOut(trans.t / fadeOut);
        } else {
          if (!trans.teleported) {
            trans.teleported = true;
            postLockT = 0.85;
            const info = trans.info;
            const p = info.player || player;
            if (p && info.to) {
              p.x = info.to[0] + 0.5;
              p.y = info.to[1] + 0.5;
              if (Number.isFinite(info.face)) p.angle = info.face;
              p.wall = null;
              p.doorPeek = null;
              if (p.lookAhead) {
                p.lookAhead.x = 0;
                p.lookAhead.z = 0;
              }
            }
            if (typeof info.arrive === 'function') info.arrive();
            snapOverheadCamera(p);
            if (typeof onTeleport === 'function') onTeleport(info);
            playStairArrive();
            if (info.stamp) {
              stamp = { text: String(info.stamp), goingUp: !!info.goingUp, t: 0 };
            }
          }

          if (trans.t < fadeOut + holdDark) {
            curtainAlpha = 1;
          } else if (trans.t < total) {
            curtainAlpha = 1 - easeInOut((trans.t - fadeOut - holdDark) / fadeIn);
          } else {
            trans = null;
            curtainAlpha = 0;
          }
        }
      }

      // Advance Floor Stamp Banner clock
      if (stamp) {
        stamp.t += d;
        const stampTotal = SETTINGS.stampIn + SETTINGS.stampHold + SETTINGS.stampOut;
        if (stamp.t >= stampTotal) stamp = null;
      }
      easyUpdate(d);
    }

    function draw(ctx, w, h) {
      if (!ctx || !w || !h) return;
      if (curtainAlpha <= 0.002) drawPrompt(ctx, w, h); else promptShown = '';

      // 1. Transition fade curtain
      if (curtainAlpha > 0.002) {
        ctx.save();
        ctx.globalAlpha = curtainAlpha;
        ctx.fillStyle = SETTINGS.curtainColor;
        ctx.fillRect(0, 0, w, h);

        // Subtle nautical gold hairline during peak dark beat
        if (curtainAlpha > 0.45) {
          const lineK = Math.min(1, (curtainAlpha - 0.45) / 0.55);
          const lineW = Math.round(w * 0.24 * lineK);
          ctx.globalAlpha = curtainAlpha * 0.42;
          ctx.fillStyle = '#d8ad62';
          ctx.fillRect(Math.round(w / 2 - lineW / 2), Math.round(h / 2), lineW, 2);
        }
        ctx.restore();
      }

      // 2. Cinematic Floor Stamp Banner (top-center, clear below #hp bar)
      if (stamp && stamp.text) {
        const { stampIn, stampHold, stampOut } = SETTINGS;
        let alpha = 1;
        let yShift = 0;
        if (stamp.t < stampIn) {
          const k = easeInOut(stamp.t / stampIn);
          alpha = k;
          yShift = (1 - k) * -10;
        } else if (stamp.t > stampIn + stampHold) {
          const k = easeInOut((stamp.t - stampIn - stampHold) / stampOut);
          alpha = 1 - k;
          yShift = k * -5;
        }
        if (alpha <= 0.005) return;

        const fs = Math.max(13, Math.floor(h / 42));
        const subFs = Math.max(10, Math.floor(fs * 0.62));
        const text = stamp.text.toUpperCase();
        const eyebrow = stamp.goingUp ? '▲  COMPANIONWAY  ▲' : '▼  COMPANIONWAY  ▼';

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.font = `bold ${fs}px monospace`;
        const textW = ctx.measureText(text).width;
        const plateW = Math.min(w - 36, Math.max(textW + fs * 3.8, fs * 16));
        const plateH = Math.round(fs * 2.85);
        const cx = Math.round(w / 2);
        const cy = Math.round(h * 0.135 + yShift);
        const left = Math.round(cx - plateW / 2);
        const top = Math.round(cy - plateH / 2);

        // Translucent navy plate with softly feathered horizontal edges
        const grad = ctx.createLinearGradient(left, top, left + plateW, top);
        grad.addColorStop(0, 'rgba(8, 13, 24, 0)');
        grad.addColorStop(0.10, 'rgba(8, 13, 24, 0.86)');
        grad.addColorStop(0.90, 'rgba(8, 13, 24, 0.86)');
        grad.addColorStop(1, 'rgba(8, 13, 24, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(left, top, plateW, plateH);

        // Top & bottom gold hairline rules
        const ruleGrad = ctx.createLinearGradient(left, top, left + plateW, top);
        ruleGrad.addColorStop(0, 'rgba(216, 173, 98, 0)');
        ruleGrad.addColorStop(0.14, 'rgba(216, 173, 98, 0.92)');
        ruleGrad.addColorStop(0.86, 'rgba(216, 173, 98, 0.92)');
        ruleGrad.addColorStop(1, 'rgba(216, 173, 98, 0)');
        ctx.fillStyle = ruleGrad;
        ctx.fillRect(left, top, plateW, 2);
        ctx.fillRect(left, top + plateH - 2, plateW, 2);

        // Directional eyebrow
        ctx.font = `bold ${subFs}px monospace`;
        ctx.fillStyle = 'rgba(216, 173, 98, 0.85)';
        ctx.fillText(eyebrow, cx, cy - fs * 0.62, plateW - 24);

        // Main floor stamp title with subtle shadow
        ctx.font = `bold ${fs}px monospace`;
        ctx.fillStyle = 'rgba(5, 8, 15, 0.9)';
        ctx.fillText(text, cx + 2, cy + fs * 0.38 + 2, plateW - 28);
        ctx.fillStyle = '#f3e1b6';
        ctx.fillText(text, cx, cy + fs * 0.38, plateW - 28);

        // Small brass diamond pips flanking title
        const pipOff = Math.min(plateW / 2 - 18, textW / 2 + fs * 0.95);
        const pipY = cy + fs * 0.38;
        ctx.fillStyle = '#d8ad62';
        for (const sx of [-1, 1]) {
          const px = cx + sx * pipOff;
          ctx.beginPath();
          ctx.moveTo(px, pipY - 4);
          ctx.lineTo(px + 4, pipY);
          ctx.lineTo(px, pipY + 4);
          ctx.lineTo(px - 4, pipY);
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();
      }
    }

    const instance = {
      root,
      update,
      draw,
      travel,
      reset,
      get busy() { return !!trans; },
      settings: SETTINGS,
      EASY, get prompt() { return promptShown; },   // playtest 5: the forgiving reach, and the bold prompt's words this frame
    };
    moduleApi.current = instance;
    return instance;
  }

  return moduleApi;
}());
