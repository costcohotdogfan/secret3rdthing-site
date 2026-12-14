// Zone-driven camera framing, lighting moods, beacons, engine-room steam jets,
// and overhead corridor bulkheads. Render-only: never modifies gameplay or levels.js.
window.PortAtmosphere = (function () {
  'use strict';
  const SETTINGS = {
    enabled: true,
    camera: true,
    vignette: true,
    lighting: true,
    steam: true,
    beams: true,
    alertWiden: .05,
    vigRate: 2.2,
  };

  function create(THREE, scene, opts = {}) {
    const {def, player, cameraRig, visuals, flags} = opts;
    if (!def || def.id !== 'floor1_yacht') {
      return {update() {}, settings: SETTINGS, get zone() { return null; }, get beams() { return null; }, get steamActive() { return 0; }};
    }

    const root = new THREE.Group();
    root.name = 'port-atmosphere';
    scene.add(root);

    // Exact floor1_yacht zone definitions (first match wins).
    const hasDeck2 = !!(def.stairs && def.stairs.some(s => (s.a && s.a[0] < 50) || (s.b && s.b[0] < 50)));
    const ZONES = [
      {id: 'deck2_vault', rect: [24, 7, 32, 10], tight: .16, vig: .64, tint: [22, 14, 6],
        active: () => hasDeck2,
        light: {x: 28, y: 2.0, z: 8.5, color: 0xffcf70, intensity: 14, range: 7.5}},
      {id: 'deck2_lounge', rect: [20, 7, 35, 23], tight: .08, vig: .58, tint: [18, 13, 6],
        active: () => hasDeck2,
        light: {x: 27.5, y: 2.0, z: 15.5, color: 0xffd685, intensity: 15, range: 10}},
      {id: 'deck2_entry', rect: [7, 7, 19, 23], tight: .12, vig: .62, tint: [14, 14, 22],
        active: () => hasDeck2,
        light: {x: 13.5, y: 2.0, z: 15.5, color: 0xf4c87a, intensity: 12, range: 9}},
      {id: 'deck2_landing', rect: [36, 11, 44, 19], tight: .14, vig: .62, tint: [16, 12, 6],
        active: () => hasDeck2,
        light: {x: 40, y: 2.0, z: 15.5, color: 0xffd27a, intensity: 13, range: 8}},
      {id: 'shrine', rect: [66, 4, 76, 8], tight: .24, vig: .78, tint: [42, 6, 10],
        active: () => flags && flags.has('bookcase_open') && !flags.has('shrine_defiled'),
        light: {x: 71.5, y: 1.9, z: 6.5, color: 0xff2c1a, intensity: 14, range: 7.5}},
      {id: 'records_tunnel', rect: [30, 41, 34, 44], tight: .22, vig: .74, tint: [6, 18, 12],
        light: {x: 32.5, y: 1.9, z: 42.5, color: 0x6ec278, intensity: 8, range: 6}},
      {id: 'yacht_corridor', rect: [121, 42, 138, 44], tight: .22, vig: .74, tint: [6, 14, 26], haze: .55,
        light: {x: null, y: 2.2, z: 43.25, color: 0x69bee8, intensity: 13, range: 7.5}},
      {id: 'engine_room', rect: [139, 34, 150, 52], tight: .20, vig: .74, tint: [36, 12, 4],
        light: {x: 145, y: 2.0, z: 43.5, color: 0xff5a22, intensity: 18, range: 11}},
      // The galley is a room of its own (the Galley Overhaul, galleychef.js): warm, and framed as an arena. How tight
      // is the fight's to say: galleyChef.frame() is wide for the knife fight, a push-in for the Chef's entrance and fall.
      {id: 'galley', rect: [130, 45, 137, 52], vig: .52, tint: [22, 12, 4], haze: .58,
        tight: () => { const g = window.Port3D && Port3D.galleyChef; return g && g.frame ? g.frame() : -.08; },
        light: {x: 133.6, y: 2.35, z: 47.4, color: 0xffac61, intensity: 16, range: 8.5}},
      {id: 'crew_galley', rect: [121, 45, 138, 53], tight: .16, vig: .68, tint: [6, 12, 22],
        light: {x: 129, y: 1.9, z: 48.5, color: 0x7ba4d0, intensity: 10, range: 8}},
      {id: 'dock_office', rect: [66, 9, 76, 15], tight: .15, vig: .66, tint: [18, 12, 6], light: null},
      {id: 'records_office', rect: [24, 31, 40, 40], tight: .12, vig: .64, tint: [6, 16, 10],
        light: {x: 32.5, y: 2.0, z: 36, color: 0x76c878, intensity: 11, range: 9}},
      {id: 'fuel_depot', rect: [65, 22, 95, 42], tight: .12, vig: .64, tint: [22, 12, 4],
        light: {x: 78, y: 2.1, z: 32, color: 0xff8c2a, intensity: 14, range: 11}},
      {id: 'yacht_salon', rect: [121, 34, 138, 41], tight: .08, vig: .56, tint: [20, 14, 4], haze: .62,
        light: {x: 129.5, y: 2.35, z: 37.5, color: 0xffbc70, intensity: 21, range: 10}},
      {id: 'customs_exit', rect: [51, 45, 60, 53], tight: .06, vig: .58, tint: [4, 16, 18],
        light: {x: 59.2, y: 1.95, z: 49.5, color: 0x46e0d8, intensity: 11, range: 7.5}},
      {id: 'customs_shed', rect: [0, 44, 50, 54], tight: .06, vig: .58, tint: [0, 0, 0], light: null},
      {id: 'walkway', rect: [77, 12, 81, 22], tight: .06, vig: .60, tint: [0, 6, 14], light: null},
      {id: 'sun_deck', rect: [122, 5, 150, 32], tight: -.12, vig: .46, tint: [3, 13, 29], haze: 1, light: null},
      {id: 'mast_yard', rect: [82, 3, 119, 19], tight: -.08, vig: .50, tint: [0, 0, 0], light: null},
      {id: 'pier', rect: [61, 43, 120, 53], tight: -.10, vig: .48, tint: [0, 0, 0], haze: 1, light: null},
    ];
    const inRect = ([x0, y0, x1, y1], x, z) => x >= x0 && z >= y0 && x < x1 + 1 && z < y1 + 1;

    // 1. Single shared zone PointLight (added once, zero shader recompiles).
    const zoneLight = new THREE.PointLight(0xffffff, 0, 10, 2);
    zoneLight.name = 'zone-mood-light';
    root.add(zoneLight);
    const targetLightColor = new THREE.Color(0xffffff);
    const targetLightPos = new THREE.Vector3();

    // 2. Shared soft radial texture + additive floor pools & wall/ceiling emissive accents.
    const radialTex = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(.5, 'rgba(255,255,255,.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const poolGeo = new THREE.CircleGeometry(1, 20);
    poolGeo.rotateX(-Math.PI / 2);

    const floorPools = [];
    function addPool(x, z, r, color, baseOpacity, opts = {}) {
      const mat = new THREE.MeshBasicMaterial({
        color, map: radialTex, transparent: true, opacity: baseOpacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Mesh(poolGeo, mat);
      mesh.position.set(x, .018, z);
      mesh.scale.set(opts.sx || r, 1, opts.sz || r);
      mesh.renderOrder = 2;
      root.add(mesh);
      const entry = {mesh, mat, baseOpacity, pulse: opts.pulse || 0, phase: opts.phase || 0, visibleFn: opts.visibleFn || null};
      floorPools.push(entry);
      return entry;
    }

    // Engine Room furnace boiler pools
    addPool(143.5, 38.5, 2.3, 0xff4a18, .26, {pulse: .08, phase: 0});
    addPool(147.5, 40.5, 2.3, 0xff4a18, .26, {pulse: .08, phase: 1.5});
    addPool(143.5, 45.5, 2.3, 0xff4a18, .26, {pulse: .08, phase: 3.1});
    addPool(147.5, 48.5, 2.3, 0xff4a18, .26, {pulse: .08, phase: 4.7});
    // Fuel Depot industrial amber pools
    addPool(72.5, 34.5, 2.6, 0xff9030, .20);
    addPool(82.5, 28.5, 2.6, 0xff9030, .20);
    addPool(89.5, 35.5, 2.6, 0xff9030, .20);
    // Yacht Salon champagne-gold pool over compass rug
    addPool(129.5, 37.5, 2.8, 0xffd98a, .24);
    // One depth-tested mesh for light drifting in through the port-side portholes.
    // Sample the bright half of the pool falloff at the glass and feather out towards the boards.
    const shafts = new THREE.BufferGeometry(), vertices = [], uv = [], indices = [];
    for (const z of [35.5, 36.5, 37.5, 39.5, 40.5]) {
      const i = vertices.length / 3;
      vertices.push(122.02, 1.42, z - .21, 122.02, 1.42, z + .21,
                    126.4, .04, z + .21, 126.4, .04, z + 1.55);
      uv.push(0, .5, 1, .5, 0, 0, 1, 0);
      indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
    shafts.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    shafts.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    shafts.setIndex(indices);
    const portLight = new THREE.Mesh(shafts, new THREE.MeshBasicMaterial({
      map: radialTex, color: 0x80dcff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    root.add(portLight);
    // Yacht Corridor cool steel-blue pools + emissive ceiling strip housings
    const stripGeo = new THREE.BoxGeometry(.72, .055, .11);
    const stripMat = new THREE.MeshBasicMaterial({color: 0x7cbfff});
    for (const x of [124.5, 128.5, 132.5, 136.5]) {
      addPool(x, 43.5, 1.35, 0x5e9ee0, .24, {sx: 1.55, sz: .95});
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(x, 2.12, 43.06);
      root.add(strip);
    }
    // Customs Room 6 cold cyan exit spill + header bar
    addPool(59.4, 49.5, 1.9, 0x46e0d8, .25);
    const exitBar = new THREE.Mesh(new THREE.BoxGeometry(.09, .10, .82), new THREE.MeshBasicMaterial({color: 0x46e0d8}));
    exitBar.position.set(59.85, 2.08, 49.5);
    root.add(exitBar);
    // Customs Room 4 Records Door spill
    addPool(32.5, 44.7, 1.5, 0x76c878, .20);
    // Moloch Shrine deep crimson glow (when bookcase open and shrine intact)
    addPool(71.5, 6.2, 2.4, 0xc81c28, .28, {
      pulse: .09,
      visibleFn: () => !!(flags && flags.has('bookcase_open') && !flags.has('shrine_defiled')),
    });
    // Deck 2 VIP Security Wing warm brass / champagne floor light pools
    if (hasDeck2) {
      addPool(11, 15.5, 2.3, 0xffd685, .20);
      addPool(16, 15.5, 2.3, 0xffd685, .20);
      addPool(27.5, 15.5, 3.0, 0xffd98a, .23);
      addPool(28, 8.5, 2.2, 0xffc864, .24, {pulse: .05, phase: .8});
      addPool(40, 15.5, 2.5, 0xffd27a, .22);
    }

    // 3. Animated Beacons (userData.glow = true so they stay visible in darkness).
    const glowMark = m => { m.userData.glow = true; return m; };
    const engineBeaconPivot = new THREE.Group();
    engineBeaconPivot.position.set(144.5, 2.26, 43.5);
    root.add(engineBeaconPivot);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, .12, 8), new THREE.MeshStandardMaterial({color: 0x161a22, roughness: .7}));
    housing.position.y = .06;
    engineBeaconPivot.add(housing);
    const engineBulb = glowMark(new THREE.Mesh(new THREE.SphereGeometry(.085, 8, 6), new THREE.MeshBasicMaterial({color: 0xff3622})));
    engineBeaconPivot.add(engineBulb);
    const coneGeo = new THREE.ConeGeometry(.75, 2.8, 12, 1, true);
    coneGeo.translate(0, -1.4, 0);
    coneGeo.rotateZ(Math.PI / 2);
    const beaconConeMat = new THREE.MeshBasicMaterial({
      color: 0xff2c1a, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    for (const rotY of [0, Math.PI]) {
      const cone = glowMark(new THREE.Mesh(coneGeo, beaconConeMat));
      cone.rotation.y = rotY;
      cone.rotation.z = -.18;
      cone.renderOrder = 3;
      engineBeaconPivot.add(cone);
    }

    const alarmAt = new THREE.Group();
    alarmAt.position.set(73.5, 2.18, 24.12);
    root.add(alarmAt);
    const alarmDome = glowMark(new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({color: 0xff2818})));
    alarmAt.add(alarmDome);
    const alarmHalo = glowMark(new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialTex, color: 0xff3020, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    alarmHalo.scale.setScalar(.85);
    alarmHalo.renderOrder = 3;
    alarmAt.add(alarmHalo);

    // 4. Engine Room Billowing 3D Steam Jets (16 pre-allocated sprites, zero runtime allocs).
    const steamTex = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(32, 32, 4, 32, 32, 30);
      g.addColorStop(0, 'rgba(248,250,255,.95)');
      g.addColorStop(.45, 'rgba(225,235,248,.48)');
      g.addColorStop(1, 'rgba(200,220,240,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const emitters = [
      {x: 143.5, y: 1.15, z: 37.6, dx: 0, dz: 1, next: .12, left: 0, sub: 0},
      {x: 147.5, y: 1.25, z: 39.4, dx: 0, dz: -1, next: .48, left: 0, sub: 0},
      {x: 143.5, y: 1.10, z: 45.6, dx: 1, dz: 0, next: .85, left: 0, sub: 0},
      {x: 147.5, y: 1.20, z: 48.4, dx: -1, dz: 0, next: 1.22, left: 0, sub: 0},
      {x: 148.5, y: 1.15, z: 41.5, dx: 1, dz: 0, next: 1.60, left: 0, sub: 0},
      {x: 144.5, y: 1.20, z: 50.5, dx: 0, dz: 1, next: 2.00, left: 0, sub: 0},
    ];
    const steamPool = Array.from({length: 16}, () => {
      const mat = new THREE.SpriteMaterial({
        map: steamTex, color: 0xeef4ff, transparent: true, opacity: 0, depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.renderOrder = 4;
      root.add(sp);
      return {sp, mat, active: false, age: 0, max: .9, vx: 0, vy: .9, vz: 0};
    });
    let steamCursor = 0;
    function emitSteam(e) {
      let slot = steamPool.find(s => !s.active);
      if (!slot) { slot = steamPool[steamCursor]; steamCursor = (steamCursor + 1) % steamPool.length; }
      const jitter = (Math.random() - .5) * .35;
      slot.active = true;
      slot.age = 0;
      slot.max = .78 + Math.random() * .28;
      slot.vx = e.dx * (1.2 + Math.random() * .4) + jitter;
      slot.vy = .7 + Math.random() * .4;
      slot.vz = e.dz * (1.2 + Math.random() * .4) + jitter;
      slot.sp.position.set(e.x, e.y, e.z);
      slot.sp.scale.setScalar(.22);
      slot.mat.opacity = .42;
      slot.sp.visible = true;
    }

    // 5. High Overhead Bulkheads / Ceiling Beams (single InstancedMesh, 1 draw call).
    const BEAMS = [
      // Records 1-tile tunnel (3 cross-beams)
      [32.5, 2.36, 41.5, 1.25, .16, .20],
      [32.5, 2.36, 42.8, 1.25, .16, .20],
      [32.5, 2.36, 44.0, 1.25, .16, .20],
      // Yacht lower corridor (6 bulkhead cross-ribs + 1 overhead conduit pipe)
      [123.5, 2.36, 43.5, .20, .16, 1.28],
      [126.5, 2.36, 43.5, .20, .16, 1.28],
      [129.5, 2.36, 43.5, .20, .16, 1.28],
      [132.5, 2.36, 43.5, .20, .16, 1.28],
      [135.5, 2.36, 43.5, .20, .16, 1.28],
      [137.8, 2.36, 43.5, .20, .16, 1.28],
      [130.6, 2.27, 43.08, 15.6, .09, .10],
      // Engine room (4 cross-girders + 2 longitudinal overhead steam pipes, seated into outer walls)
      [145.0, 2.37, 36.5, 12.2, .18, .24],
      [145.0, 2.37, 40.5, 12.2, .18, .24],
      [145.0, 2.37, 45.5, 12.2, .18, .24],
      [145.0, 2.37, 49.5, 12.2, .18, .24],
      [143.5, 2.26, 43.5, .14, .14, 19.4],
      [147.5, 2.26, 43.5, .14, .14, 19.4],
      // Fuel depot entry & office thresholds
      [71.5, 2.37, 41.5, 2.2, .16, .20],
      [82.5, 2.37, 27.5, .20, .16, 2.4],
    ];
    const beamGeo = new THREE.BoxGeometry(1, 1, 1);
    const beamMat = new THREE.MeshStandardMaterial({color: 0x101724, roughness: .85, metalness: .25});
    const beamsMesh = new THREE.InstancedMesh(beamGeo, beamMat, BEAMS.length);
    beamsMesh.name = 'atmosphere-beams';
    beamsMesh.castShadow = true;
    beamsMesh.receiveShadow = false;
    beamsMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    BEAMS.forEach(([x, y, z, sx, sy, sz], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      beamsMesh.setMatrixAt(i, dummy.matrix);
    });
    beamsMesh.instanceMatrix.needsUpdate = true;
    root.add(beamsMesh);

    // Runtime state
    let activeZone = null, tClock = 0, vigEl = null, vigKey = '';
    const baseVig = visuals && visuals.settings?.post?.vignette != null ? visuals.settings.post.vignette : .55;
    let curVig = baseVig, curR = 0, curG = 0, curB = 0, haze = 0;

    function resolveZone(x, z) {
      for (const zDef of ZONES) {
        if (zDef.active && !zDef.active()) continue;
        if (inRect(zDef.rect, x, z)) return zDef;
      }
      return null;
    }

    function update(dt, realDt, mode = 'sneak', paused = false) {
      const rdt = Math.min(.05, realDt || 0);
      tClock += rdt;
      const sneak = mode === 'sneak';
      const active = SETTINGS.enabled && sneak;
      activeZone = player ? resolveZone(player.x, player.y) : null;

      // Beams visibility (off in first-person or when toggled off)
      beamsMesh.visible = SETTINGS.enabled && SETTINGS.beams && mode !== 'finale';

      // Zone floor pools & strips
      const showPools = SETTINGS.enabled && SETTINGS.lighting && mode !== 'drop';
      for (const p of floorPools) {
        const allow = showPools && (!p.visibleFn || p.visibleFn());
        p.mesh.visible = allow;
        if (allow && p.pulse) p.mat.opacity = p.baseOpacity + p.pulse * Math.sin(tClock * 2.4 + p.phase);
        else if (allow) p.mat.opacity = p.baseOpacity;
      }

      // Rotating Engine Room beacon & Fuel Depot alarm beacon
      engineBeaconPivot.visible = showPools;
      if (showPools) {
        engineBeaconPivot.rotation.y += rdt * 2.4;
      }
      alarmAt.visible = showPools;
      if (showPools) {
        const alert = window.Stealth && Stealth.phase === 'alert';
        const k = alert ? .5 + .5 * Math.sin(tClock * 16) : .25 + .25 * Math.sin(tClock * 2.4);
        alarmDome.material.color.setRGB(.4 + .6 * k, .05 + .1 * k, .04);
        alarmHalo.material.opacity = alert ? .35 + .55 * k : .12 + .18 * k;
      }

      // Engine Room billowing steam jets (freezes on paused/hitstop when dt <= 0)
      const nearEngine = SETTINGS.enabled && SETTINGS.steam && mode !== 'drop' && player &&
        Math.hypot(player.x - 145, player.y - 43) < 22;
      if (dt > 0 && !paused) {
        if (nearEngine) {
          for (const e of emitters) {
            if (e.left > 0) {
              e.sub -= dt;
              if (e.sub <= 0) {
                emitSteam(e);
                e.left--;
                e.sub = .11;
              }
            } else {
              e.next -= dt;
              if (e.next <= 0) {
                emitSteam(e);
                e.left = 2;
                e.sub = .11;
                e.next = 2.0 + Math.random() * 1.2;
              }
            }
          }
        }
        for (const s of steamPool) {
          if (!s.active) continue;
          s.age += dt;
          if (s.age >= s.max) { s.active = false; s.sp.visible = false; continue; }
          const u = s.age / s.max;
          s.sp.position.x += s.vx * dt * (1 - u * .4);
          s.sp.position.y += s.vy * dt;
          s.sp.position.z += s.vz * dt * (1 - u * .4);
          s.sp.scale.setScalar(.22 + .73 * Math.sqrt(u));
          s.mat.opacity = .42 * (1 - u) * (u < .15 ? u / .15 : 1);
        }
      } else if (!nearEngine && mode === 'drop') {
        for (const s of steamPool) { s.active = false; s.sp.visible = false; }
      }

      // Camera breathing (tight in cramped halls, wide outdoors & during non-hall Alert)
      if (cameraRig && cameraRig.zoneTighten) {
        let wantTight = 0;
        if (active && SETTINGS.camera && activeZone) {
          const alert = window.Stealth && Stealth.phase === 'alert';
          const zoneTight = typeof activeZone.tight === 'function' ? activeZone.tight() : activeZone.tight;   // (the galley's is the fight's to say)
          wantTight = zoneTight - (alert && zoneTight < .21 ? SETTINGS.alertWiden : 0);
        }
        cameraRig.zoneTighten(wantTight);
      }

      // Pooled zone light (off in blackout zone or outside sneak)
      const inBlackout = !!(visuals && visuals.blackout && player && visuals.blackout.inZone && visuals.blackout.inZone(player.x, player.y));
      const wantLight = active && SETTINGS.lighting && !inBlackout && activeZone && activeZone.light ? activeZone.light : null;
      const blend = 1 - Math.exp(-rdt * 4.5);
      // Only the overhead world pass sees the sea mist. Leave RUDOLF and the veil alone.
      const clear = !active || !SETTINGS.lighting || visuals?.blackout;
      haze = clear ? 0 : haze + ((activeZone?.haze || 0) - haze) * blend;
      portLight.visible = haze > .01;
      portLight.material.opacity = .36 * haze;
      if (cameraRig?.overhead) cameraRig.overhead.userData.haze = haze;
      if (wantLight) {
        const lx = wantLight.x == null && player ? Math.max(123, Math.min(137, player.x)) : wantLight.x;
        targetLightPos.set(lx, wantLight.y, wantLight.z);
        if (zoneLight.intensity < .05) zoneLight.position.copy(targetLightPos);
        else zoneLight.position.lerp(targetLightPos, blend);
        targetLightColor.set(wantLight.color);
        zoneLight.color.lerp(targetLightColor, blend);
        zoneLight.distance += (wantLight.range - zoneLight.distance) * blend;
        zoneLight.intensity += (wantLight.intensity - zoneLight.intensity) * blend;
      } else {
        zoneLight.intensity += (0 - zoneLight.intensity) * blend;
        if (zoneLight.intensity < .02) zoneLight.intensity = 0;
      }

      // Dynamic #vignette tint & weight
      if (!vigEl && typeof document !== 'undefined') vigEl = document.getElementById('vignette');
      if (vigEl) {
        let targetV = baseVig, tr = 0, tg = 0, tb = 0;
        if (active && SETTINGS.vignette && activeZone) {
          targetV = activeZone.vig;
          [tr, tg, tb] = activeZone.tint;
        }
        if (sneak && window.Stealth && Stealth.phase === 'alert') {
          const pulse = .5 + .5 * Math.sin(tClock * 5.2);
          tr = Math.min(255, tr + Math.round(28 + 18 * pulse));
          targetV = Math.max(targetV, baseVig + .06);
        }
        const vb = 1 - Math.exp(-rdt * SETTINGS.vigRate);
        curVig += (targetV - curVig) * vb;
        curR += (tr - curR) * vb;
        curG += (tg - curG) * vb;
        curB += (tb - curB) * vb;
        const rr = Math.round(curR), rg = Math.round(curG), rb = Math.round(curB), va = curVig.toFixed(2);
        const key = `${rr},${rg},${rb},${va}`;
        if (key !== vigKey) {
          vigKey = key;
          vigEl.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(${rr},${rg},${rb},${va}) 100%)`;
        }
      }
    }

    return {
      update,
      settings: SETTINGS,
      get zone() { return activeZone ? activeZone.id : null; },
      get beams() { return beamsMesh; },
      get steamActive() { let n = 0; for (const s of steamPool) if (s.active) n++; return n; },
    };
  }

  return {create, SETTINGS};
}());
