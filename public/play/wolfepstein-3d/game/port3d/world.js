// Geometry and collision adapter for the unchanged levels.js and stealth.js.
window.PortWorld = (function () {
  'use strict';

  function create(THREE, scene, level, def = {}) {
    const root = new THREE.Group();
    scene.add(root);
    const tileSize = 1;
    const solids = [];
    const renderBlocks = []; // presentation only; never used by collision or guard sight
    const cellSolids = new Map();
    const doors = new Map();
    const key = (x, y) => y * level.width + x;
    function indexSolid(solid) {
      const b = solid.box;
      for (let y = Math.floor(b.min.z); y <= Math.floor(b.max.z - 1e-6); y++)
        for (let x = Math.floor(b.min.x); x <= Math.floor(b.max.x - 1e-6); x++) {
          const id = key(x, y);
          if (!cellSolids.has(id)) cellSolids.set(id, []);
          cellSolids.get(id).push(solid);
        }
    }
    const mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
    const materials = {
      stone: mat(0x565267), wood: mat(0x684942), crate: mat(0x9a7048),
      barrel: mat(0x8a4338), door: mat(0x997b52), dock: mat(0x725a43),
      concrete: mat(0x515261), water: mat(0x193345), puddle: mat(0x3b5864),
      yachtDeck: mat(0x85705f),
    };
    // The yacht begins at its mast-locked entrance. The former x=40 cutoff
    // belonged to the retired small yacht test map and painted the shed/depot.
    materials.door.userData.solid = true;
    const doorTrim = new THREE.MeshLambertMaterial({color: 0xe0b45c, emissive: 0x6a4612, flatShading: true});
    doorTrim.userData.solid = true;
    const frameMat = mat(0x1b212e); frameMat.userData.solid = true;
    const handleMat = new THREE.MeshLambertMaterial({color: 0xe0b45c, emissive: 0x52340a, flatShading: true}); handleMat.userData.solid = true;
    const spillGeo = new THREE.PlaneGeometry(.86, 1.5); spillGeo.rotateX(-Math.PI / 2);
    const secretSeam = mat(0x272b2b), secretHardware = mat(0x4b514e), secretCap = mat(0x82958f);
    secretCap.userData.wallCap = secretSeam.userData.wallCap = true;
    const secretDoors = def.id === 'floor1_yacht' ? [[32, 44], ...(def.secretDoors || [])] : (def.secretDoors || []);
    const yachtDoorX = (def.locks || []).find(lock => lock.needs === 'gangplank_out' || lock.needs === 'mast_cut')?.x ?? Infinity;   // task 165: the gangplank opens it now
    const base = new THREE.Mesh(new THREE.PlaneGeometry(level.width, level.height), materials.water);
    base.rotation.x = -Math.PI / 2;
    base.position.set(level.width / 2, -0.08, level.height / 2);
    root.add(base);

    function instanced(cells, sx, sy, sz, material, height = 0, occluder = false) {
      if (!cells.length) return;
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(sx, sy, sz), material, cells.length);
      const dummy = new THREE.Object3D();
      cells.forEach(([x, y], i) => {
        dummy.position.set(x + 0.5, height, y + 0.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (occluder) renderBlocks.push({mesh, index: i, x: x + .5, z: y + .5, height: sy});
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    const tiles = {stone: [], wood: [], crate: [], barrel: [], dock: [], concrete: [], puddle: [], yachtDeck: []};
    // Task 235, skins: levels.js `skins` gives an area of the floor its own wall and floor tiles (Luke's sheets,
    // assets/tiles). A skinned tile goes in its own batch, `<kind>@<tile>`, with a copy of the kind's material that
    // visuals.js gives the tile's picture (userData.tile). First area that holds the tile wins.
    const skinAt = (x, y) => (def.skins || []).find(s => x >= s.zone[0] && y >= s.zone[1] && x <= s.zone[2] && y <= s.zone[3]);
    function skinned(kind, tile, wall) {
      if (!tile) return kind;
      const k = kind + '@' + tile;
      if (!materials[k]) { materials[k] = materials[kind].clone(); materials[k].userData = {tile, base: kind, wall: !!wall}; tiles[k] = []; }
      return k;
    }
    function secretDoor(x, y, skin) {
      const alongX = [-1, 1].some(dx => ['stone', 'wood'].includes(level.tileAt(x + dx, y).name));
      const sides = alongX ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]];
      const neighbor = sides.map(([tx, ty]) => level.tileAt(tx, ty).name).find(kind => kind === 'stone' || kind === 'wood');
      // Share both the wall skin and its cutaway treatment so the panel blends in when Santa approaches.
      const panel = materials[skinned(neighbor || 'stone', skin?.wall, true)];
      const core = new THREE.BoxGeometry(.98, 2.32, .93);
      core.translate(0, -.04, 0);
      const door = new THREE.Mesh(core, secretSeam);
      door.receiveShadow = true;
      if (!alongX) door.rotation.y = Math.PI / 2;
      const part = (w, h, d, px, py, pz, material = panel) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(px, py, pz); mesh.receiveShadow = true; door.add(mesh);
      };
      part(.91, 2.235, .96, 0, -.0825, 0);
      for (const side of [-1, 1]) {
        part(.025, 2.32, .98, side * .4775, -.04, 0);
        for (const py of [-.69, .64]) part(.06, .105, .015, -.421, py, side * .482);
        part(.075, .032, .025, .334, -.40, side * .491);
      }
      part(.98, .08, .98, 0, 1.16, 0, [panel, panel, secretCap, secretCap, panel, panel]);
      return door;
    }
    for (let y = 0; y < level.height; y++) for (let x = 0; x < level.width; x++) {
      const t = level.tileAt(x, y);
      if (t.name === 'water') continue;
      const ground = t.name === 'dock' || t.name === 'start' ? 'dock' : t.name === 'puddle' ? 'puddle'
        : x >= yachtDoorX ? 'yachtDeck' : 'concrete';
      const skin = skinAt(x, y);
      tiles[ground === 'concrete' || ground === 'dock' ? skinned(ground, skin && skin.floor) : ground].push([x, y]);
      if (!t.solid) continue;
      const h = t.door ? 2.25 : t.name === 'crate' ? 1.55 : t.name === 'barrel' ? 1.35 : t.height ? 2.4 : 0;
      if (!h) continue;
      const collider = {x, y, h, open: false, door: !!t.door,
        box: new THREE.Box3(new THREE.Vector3(x, 0, y), new THREE.Vector3(x + 1, h, y + 1))};
      solids.push(collider);
      indexSolid(collider);
      if (t.door) {
        const secret = secretDoors.some(([tx, ty]) => tx === x && ty === y);
        const bookcase = def.id === 'floor1_yacht' && x === 71 && y === 8;
        const alongX = [-1, 1].some(dx => ['stone', 'wood'].includes(level.tileAt(x + dx, y).name));
        const slide = !secret && !bookcase && ((def.locks || []).some(l => l.x === x && l.y === y) ||
          (def.id === 'floor1_yacht' && ((x === 71 && y === 42) || (x === 79 && y === 22) || (x === 82 && y === 14) || (x === 138 && y === 43))));
        const kind = bookcase ? 'bookcase' : secret ? 'secret' : slide ? 'slide' : 'hinge';
        let mesh, pivot, reader = null, spill = null;
        if (secret || bookcase) {
          pivot = new THREE.Group();
          pivot.position.set(x + .5, secret ? 1.2 : h / 2, y + .5);
          root.add(pivot);
          mesh = secret ? secretDoor(x, y, skin) : new THREE.Mesh(new THREE.BoxGeometry(.9, h, .9), materials.door);
          mesh.castShadow = true; pivot.add(mesh);
        } else {
          const frame = new THREE.Group();
          frame.position.set(x + .5, 0, y + .5);
          if (!alongX) frame.rotation.y = Math.PI / 2;
          root.add(frame);
          const fpart = (w, tall, d, px, py, pz, m = frameMat) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, tall, d), m); p.position.set(px, py, pz); p.castShadow = true; frame.add(p); return p; };
          fpart(.11, 2.34, .24, -.45, 1.17, 0); fpart(.11, 2.34, .24, .45, 1.17, 0);
          fpart(1.0, .14, .24, 0, 2.32, 0);
          const rMat = new THREE.MeshBasicMaterial({color: 0xff2a2a}); rMat.userData.solid = true;
          reader = new THREE.Mesh(new THREE.BoxGeometry(.05, .34, .26), rMat);
          reader.position.set(.45, 1.38, 0); reader.userData.glow = true; reader.visible = false; frame.add(reader);
          spill = new THREE.Mesh(spillGeo, new THREE.MeshBasicMaterial({color: 0xffd28a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false}));
          spill.position.set(0, .016, 0); spill.renderOrder = 2; frame.add(spill);
          pivot = new THREE.Group(); frame.add(pivot);
          const addPart = (w, tall, d, m, px, py, pz) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, tall, d), m); p.position.set(px, py, pz); p.castShadow = true; mesh.add(p); };
          if (kind === 'slide') {
            mesh = new THREE.Mesh(new THREE.BoxGeometry(.88, h, .18), materials.door);
            mesh.position.set(0, h / 2, 0); mesh.castShadow = true; pivot.add(mesh);
            addPart(.90, .05, .20, doorTrim, 0, h / 2 + .025, 0);
            addPart(.46, .06, .23, handleMat, 0, -.05, 0);
          } else {
            pivot.position.set(-.44, 0, 0);
            mesh = new THREE.Mesh(new THREE.BoxGeometry(.86, h, .14), materials.door);
            mesh.position.set(.43, h / 2, 0); mesh.castShadow = true; pivot.add(mesh);
            addPart(.86, .05, .16, doorTrim, 0, h / 2 + .025, 0);
            addPart(.18, .05, .21, handleMat, .30, 0, 0);
          }
          collider.frame = frame;
        }
        renderBlocks.push({mesh, x: x + .5, z: y + .5, height: h});
        Object.assign(collider, {mesh, pivot, reader, spill, kind, alongX, anim: 0, peek: 0, swingDir: 1, breach: 0, idleOpen: 0});
        doors.set(key(x, y), collider);
      } else {
        const kind = t.name === 'crate' ? 'crate' : t.name === 'barrel' ? 'barrel' : t.name === 'wood' ? 'wood' : 'stone';
        tiles[kind === 'stone' || kind === 'wood' ? skinned(kind, skin && skin.wall, true) : kind].push([x, y]);
      }
    }
    for (const key of Object.keys(tiles)) {
      const kind = key.split('@')[0];
      if (['concrete', 'dock', 'puddle', 'yachtDeck'].includes(kind)) instanced(tiles[key], 1, .08, 1, materials[key], -.04);
    }
    for (const key of Object.keys(tiles)) {
      const kind = key.split('@')[0];
      if (!['stone', 'wood', 'crate', 'barrel'].includes(kind)) continue;
      const h = kind === 'crate' ? 1.55 : kind === 'barrel' ? 1.35 : 2.4;
      instanced(tiles[key], .98, h, .98, materials[key], h / 2, true);
    }

    if (def.id === 'floor1_yacht') {
      // Paint the seams, beams and light housings onto the underside. Each
      // footprint costs one draw and all detail disappears with the back face.
      function roofFinish(yacht) {
        const size = 128;
        const surface = document.createElement('canvas'), lights = document.createElement('canvas');
        surface.width = surface.height = lights.width = lights.height = size;
        const c = surface.getContext('2d'), e = lights.getContext('2d');
        const gradient = c.createLinearGradient(0, 0, size, 0);
        gradient.addColorStop(0, yacht ? '#737784' : '#41464d');
        gradient.addColorStop(1, yacht ? '#555760' : '#545a60');
        c.fillStyle = gradient; c.fillRect(0, 0, size, size);
        c.strokeStyle = yacht ? '#343b46' : '#30353a';
        c.lineWidth = yacht ? 2 : 3;
        for (const y of [0, 64, 128]) {
          c.beginPath(); c.moveTo(0, y); c.lineTo(size, y); c.stroke();
        }
        c.fillStyle = yacht ? '#29313b' : '#24282d';
        c.fillRect(0, 0, yacht ? 5 : 9, size);
        c.fillRect(yacht ? 50 : 42, yacht ? 12 : 19, yacht ? 28 : 44, yacht ? 104 : 26);
        c.fillStyle = yacht ? '#7a9eac' : '#8f9da4';
        c.fillRect(yacht ? 55 : 47, yacht ? 17 : 24, yacht ? 18 : 34, yacht ? 94 : 16);
        e.fillStyle = '#000'; e.fillRect(0, 0, size, size);
        const tubes = yacht ? [[56, 17, 2, 94], [70, 17, 2, 94]] : [[47, 26, 34, 3], [47, 34, 34, 3]];
        for (const rect of tubes) {
          c.fillStyle = yacht ? '#f2d9aa' : '#d8edee'; c.fillRect(...rect);
          e.fillStyle = yacht ? '#f0c389' : '#c1e9ed'; e.fillRect(...rect);
        }
        const tiled = canvas => {
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
          return texture;
        };
        return new THREE.MeshLambertMaterial({
          map: tiled(surface), emissiveMap: tiled(lights), emissive: 0xffffff,
          emissiveIntensity: .55, side: THREE.FrontSide,
        });
      }
      const industrial = roofFinish(false), marine = roofFinish(true), soffit = mat(0x4b4c52);
      // Tile coordinates, inclusive. Extend just into the adjacent walls to
      // meet their inset geometry. The Dock Manager's main rooms are in shrine.js.
      function ceiling(name, [x0, z0, x1, z1], material, panelsX = 1, panelsZ = 1) {
        const width = x1 - x0 + 1, depth = z1 - z0 + 1;
        const geo = new THREE.PlaneGeometry(width + .04, depth + .04);
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * panelsX, uv.getY(i) * panelsZ);
        const underside = new THREE.Mesh(geo, material);
        underside.name = name;
        underside.rotation.x = Math.PI / 2;
        underside.position.set(x0 + width / 2, 2.39, z0 + depth / 2);
        root.add(underside);
      }

      ceiling('Records Office ceiling', [25, 32, 39, 40], industrial, 5, 3);
      ceiling('Records passage ceiling', [32, 41, 32, 44], industrial, 1, 2);
      ceiling('Depot Office ceiling', [86, 24, 93, 29], industrial, 3, 2);
      ceiling('Depot Office door soffit', [85, 27, 85, 27], soffit);
      ceiling('Dock Manager door soffit', [76, 13, 76, 13], soffit);
      ceiling('Customs Shed ceiling', [1, 45, 59, 53], industrial, 20, 3);
      ceiling('Yacht Salon ceiling', [122, 34, 137, 41], marine, 5, 2);
      ceiling('Yacht companionway ceiling', [122, 42, 137, 44], marine, 5, 1);
      ceiling('Yacht Galley ceiling', [130, 45, 137, 52], marine, 3, 2);
    }

    const ray = new THREE.Ray();
    const hit = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3();
    function sightDistance(x, y, angle, range, eyeHeight = 1.4) {
      origin.set(x, eyeHeight, y);
      const dx = Math.cos(angle), dy = Math.sin(angle);
      direction.set(dx, 0, dy);
      ray.set(origin, direction);
      let nearest = range;
      let cx = Math.floor(x), cy = Math.floor(y);
      const sx = Math.sign(dx), sy = Math.sign(dy);
      const tx = sx ? ((sx > 0 ? cx + 1 - x : x - cx) / Math.abs(dx)) : Infinity;
      const ty = sy ? ((sy > 0 ? cy + 1 - y : y - cy) / Math.abs(dy)) : Infinity;
      const ix = sx ? 1 / Math.abs(dx) : Infinity, iy = sy ? 1 / Math.abs(dy) : Infinity;
      let nextX = tx, nextY = ty, travelled = 0;
      while (travelled <= nearest && cx >= 0 && cy >= 0 && cx < level.width && cy < level.height) {
        for (const solid of cellSolids.get(key(cx, cy)) || []) {
          if (solid.open || solid.h < eyeHeight) continue;
          if (ray.intersectBox(solid.box, hit)) nearest = Math.min(nearest, origin.distanceTo(hit));
        }
        if (nextX < nextY) { cx += sx; travelled = nextX; nextX += ix; }
        else { cy += sy; travelled = nextY; nextY += iy; }
      }
      return Math.max(0, nearest - .015);
    }
    function lineOfSight(x0, y0, x1, y1) {
      const distance = Math.hypot(x1 - x0, y1 - y0);
      if (distance < .02) return true;
      return sightDistance(x0, y0, Math.atan2(y1 - y0, x1 - x0), distance, 1.4) >= distance - .04;
    }
    // atHeight: how high off the deck the thing asking is (tiles). 0, the default, is feet: every walk-blocking prop
    // stops it. A prop no taller than atHeight is flown over: galleychef.js's stove island (.95 tall) stops Santa and
    // the Chef, and a cleaver thrown at 1.05 crosses it. Walls, doors, crates and barrels stop everything at any height.
    function canOccupy(x, y, radius = .28, atHeight = 0) {
      if (x < radius || y < radius || x > level.width - radius || y > level.height - radius) return false;
      for (let ty = Math.floor(y - radius); ty <= Math.floor(y + radius); ty++) {
        for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx++) {
          const tile = level.tileAt(tx, ty);
          if (!tile.solid || (tile.door && doors.get(key(tx, ty))?.open)) continue;
          const cx = Math.max(tx, Math.min(x, tx + tileSize));
          const cy = Math.max(ty, Math.min(y, ty + tileSize));
          if (Math.hypot(x - cx, y - cy) < radius) return false;
        }
      }
      for (const solid of solids) {
        if (!solid.prop || !solid.blockWalk || solid.h <= atHeight) continue;
        const cx = Math.max(solid.box.min.x, Math.min(x, solid.box.max.x));
        const cy = Math.max(solid.box.min.z, Math.min(y, solid.box.max.z));
        if (Math.hypot(x - cx, y - cy) < radius) return false;
      }
      return true;
    }
    // A box-shaped prop standing on the deck, centred on (x, y), `height` tall. It stops walking (canOccupy) while
    // blockWalk is true, and a guard's sight only if it is taller than his eyes (sightDistance: 1.4). Returns the solid.
    function addPropCollider(x, y, width, depth, height, blockWalk = true) {
      const solid = {prop: true, blockWalk, h: height, open: false,
        box: new THREE.Box3(new THREE.Vector3(x - width / 2, 0, y - depth / 2),
          new THREE.Vector3(x + width / 2, height, y + depth / 2))};
      solids.push(solid);
      indexSolid(solid);
      return solid;   // waves.js opens its walls of presents by setting open / blockWalk
    }
    let locks = [];
    let codes = [];
    const openedCodes = new Set();
    let flags = new Set();
    // Task 156: a red lamp on top of each locked door, blinking until its flag is set
    // (marked solid, so it stays in Santa's see-through window like the door itself).
    const lampMat = new THREE.MeshBasicMaterial({color: 0xff2a2a});
    lampMat.userData.solid = true;
    let lamps = [], lampTime = 0;
    function setLocks(list, activeFlags) {
      locks = list || []; flags = activeFlags;
      for (const l of lamps) if (!l.reader) l.mesh.removeFromParent();
      lamps = [];
      for (const lock of locks) {
        const door = doors.get(key(lock.x, lock.y));
        if (!door) continue;
        if (door.reader) {
          door.reader.visible = true;
          lamps.push({mesh: door.reader, lock, reader: true});
        } else {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(.24, .14, .24), lampMat);
          mesh.position.y = door.h / 2 + .13; door.mesh.add(mesh);
          lamps.push({mesh, lock, reader: false});
        }
      }
    }
    function blinkLocks(dt) {
      lampTime += dt;
      const blink = lampTime % 1 < .6;
      for (const l of lamps) {
        if (l.reader) {
          const unlocked = flags.has(l.lock.needs);
          l.mesh.material.color.setHex(unlocked ? 0x38e880 : (blink ? 0xff2a2a : 0x3d0909));
        } else l.mesh.visible = !flags.has(l.lock.needs) && blink;
      }
      for (const code of codes) {
        const d = doors.get(key(code.x, code.y));
        if (!d || !d.reader) continue;
        d.reader.visible = true;
        const unlocked = openedCodes.has(code.id);
        d.reader.material.color.setHex(unlocked ? 0x38e880 : (blink ? 0xffa82a : 0x3d2206));
      }
    }
    function setCodes(list) { codes = list || []; }
    function codeAt(x, y) { return codes.find(c => c.x === x && c.y === y); }
    function unlockCode(id) { openedCodes.add(id); }
    function snapshotCodes() { return [...openedCodes]; }
    function restoreCodes(ids) { openedCodes.clear(); for (const id of ids || []) openedCodes.add(id); }
    function isLocked(door) {
      if (!door) return false;
      const code = codeAt(door.x, door.y);
      if (code && !openedCodes.has(code.id)) return true;
      const lock = locks.find(l => l.x === door.x && l.y === door.y);
      return !!(lock && !flags.has(lock.needs));
    }
    function applyDoorPose(d) {
      const k = d.anim || 0;
      const spring = d.breach > 0 ? Math.sin(d.breach * Math.PI) * .16 : 0;
      if (d.kind === 'hinge' && d.pivot) {
        d.pivot.rotation.y = d.swingDir * Math.min(1.92, k * 1.72 + spring);
        d.mesh.visible = true;
      } else if (d.kind === 'slide' && d.pivot) {
        const t = Math.min(1, k + spring * .4);
        d.pivot.position.x = t * .88;
        d.pivot.scale.x = t > .82 ? Math.max(.06, 1 - (t - .82) / .18 * .94) : 1;
        d.mesh.visible = true;
      } else if (d.kind === 'secret' && d.pivot) {
        d.pivot.position.x = d.x + .5 + (d.alongX ? 1 : 0) * k * .94;
        d.pivot.position.z = d.y + .5 + (d.alongX ? 0 : 1) * k * .94;
        d.mesh.visible = k < .98;
      } else if (d.mesh) {
        d.mesh.visible = !d.open;
      }
      if (d.spill) d.spill.material.opacity = Math.min(1, k * 1.4) * .18;
    }
    let lastPlayer = null;
    function passDoor(x, y, opts = {}) {
      const door = doors.get(key(x, y));
      if (!door) return true;
      if (isLocked(door)) return false;
      const from = opts.from || lastPlayer;
      if (!door.open && from) {
        door.swingDir = door.alongX ? (from.y >= door.y + .5 ? 1 : -1) : (from.x >= door.x + .5 ? 1 : -1);
      }
      door.open = true;
      door.peek = 0;
      door.idleOpen = 0;
      if (opts.breach) door.breach = 1;
      if (door.kind === 'bookcase' && door.mesh) door.mesh.visible = false;
      return true;
    }
    function closeDoor(x, y) {
      const door = doors.get(key(x, y));
      if (!door || !door.open || door.kind === 'bookcase') return false;
      door.open = false;
      door.breach = 0;
      door.peek = 0;
      door.idleOpen = 0;
      if (door.mesh) door.mesh.visible = true;
      return true;
    }
    function snapshotDoors() { return [...doors.values()].filter(d => d.open).map(d => [d.x, d.y]); }
    function restoreDoors(saved) {
      const opened = new Set((saved || []).map(([x, y]) => key(x, y)));
      for (const [id, door] of doors) {
        door.open = opened.has(id);
        door.anim = door.open ? 1 : 0;
        door.breach = 0;
        door.peek = 0;
        door.idleOpen = 0;
        applyDoorPose(door);
      }
    }
    function nearestDoor(x, y, range = 1.4, includeOpen = false) {
      let best = null, distance = range;
      for (const door of doors.values()) {
        const d = Math.hypot(door.x + .5 - x, door.y + .5 - y);
        if ((includeOpen || !door.open) && d < distance) { best = door; distance = d; }
      }
      return best;
    }
    function nearestOpenDoor(x, y, range = 1.35) {
      let best = null, distance = range;
      for (const door of doors.values()) {
        if (!door.open || door.kind === 'bookcase') continue;
        const d = Math.hypot(door.x + .5 - x, door.y + .5 - y);
        if (d > .58 && d < distance) { best = door; distance = d; }
      }
      return best;
    }
    function updateDoors(dt, player, guards = []) {
      const step = Math.max(0, dt || 0);
      if (player) lastPlayer = player;
      for (const d of doors.values()) {
        if (!d.open && d.peek > 0 && d.anim < .02 && player) {
          d.swingDir = d.alongX ? (player.y >= d.y + .5 ? 1 : -1) : (player.x >= d.x + .5 ? 1 : -1);
        }
        const target = d.open ? 1 : d.peek > 0 ? .26 : 0;
        const speed = d.breach > 0 ? 11 : 4.8;
        if (d.breach > 0) d.breach = Math.max(0, d.breach - step / .28);
        if (d.anim < target) d.anim = Math.min(target, d.anim + step * speed);
        else if (d.anim > target) d.anim = Math.max(target, d.anim - step * speed);
        applyDoorPose(d);

        // Gentle auto-close on standard interior doors left behind
        const keepOpen = d.kind === 'secret' || d.kind === 'bookcase' || (def.id === 'floor1_yacht' && d.x === 60 && d.y === 49);
        if (d.open && !keepOpen && !isLocked(d) && !codeAt(d.x, d.y) && step > 0 && player) {
          const pd = Math.hypot(player.x - (d.x + .5), player.y - (d.y + .5));
          let busy = pd <= 4.5;
          if (!busy) {
            for (const g of guards) {
              if (!g.dormant && !g.offstage && Math.hypot(g.x - (d.x + .5), g.y - (d.y + .5)) <= 1.8) { busy = true; break; }
            }
          }
          if (busy) d.idleOpen = 0;
          else if ((d.idleOpen += step) >= 8.5) { d.open = false; d.idleOpen = 0; }
        } else d.idleOpen = 0;
      }
    }
    // A solid tile is gone (a fuel barrel went up, task 124): walkable floor in the
    // level grid, out of the sight index, and its instance hidden.
    const gone = new THREE.Object3D(); gone.scale.setScalar(0); gone.updateMatrix();
    function clearTile(tx, ty) {
      const t = level.tileAt(tx, ty);
      if (!t.solid || t.door) return false;
      level.tiles[ty][tx] = Levels.TILES['.'];
      const id = key(tx, ty);
      const list = cellSolids.get(id) || [];
      for (const s of list) if (!s.prop && s.x === tx && s.y === ty) { s.removed = true; s.h = 0; s.box.makeEmpty(); }
      cellSolids.set(id, list.filter(s => !s.removed));
      for (const b of renderBlocks) if (b.index != null && !b.removed && Math.floor(b.x) === tx && Math.floor(b.z) === ty) {
        b.removed = true; b.mesh.setMatrixAt(b.index, gone.matrix); b.mesh.instanceMatrix.needsUpdate = true;
      }
      if (t.barrel && window.FX) FX.spawn('fire', {x: tx + .5, y: 0, z: ty + .5});   // task 148: the barrel burns where it stood (fx/fire.js)
      return true;
    }
    return {root, level, solids, doors, materials, renderBlocks, sightDistance, lineOfSight, canOccupy, passDoor, closeDoor, nearestDoor, nearestOpenDoor, isLocked, updateDoors, clearTile,
      setLocks, blinkLocks, setCodes, codeAt, unlockCode, snapshotCodes, restoreCodes,
      snapshotDoors, restoreDoors, addPropCollider};
  }
  return {create};
}());
