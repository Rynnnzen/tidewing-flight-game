function scatterProps(scene, terrain) {
  // Low-poly dusk props for Sela Isles: ~300 instanced palm trees (clear of runways/dropzone),
  // red-and-white rotating-beam lighthouse, wooden bay pier, 5 stilt houses near Bay Strip, and 2 sea boats.
  const rng = TW.makeRng(1126 + 303);
  const group = new THREE.Group();
  group.name = 'worldProps';

  const sites = (window.TW && TW.RUNWAY_SITES) || {};
  const runwayChecks = [];
  for (const key in sites) {
    const s = sites[key];
    const hr = ((s.heading || 0) * Math.PI) / 180;
    runwayChecks.push({
      x: s.x,
      z: s.z,
      dirx: Math.sin(hr),
      dirz: -Math.cos(hr),
      px: Math.cos(hr),
      pz: Math.sin(hr),
      halfL: (s.length || 600) / 2 + 75,
      halfW: (s.width || 30) / 2 + 48,
    });
  }

  function isClearOfRunways(x, z) {
    for (let i = 0; i < runwayChecks.length; i++) {
      const r = runwayChecks[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * r.dirx + dz * r.dirz;
      const across = dx * r.px + dz * r.pz;
      if (Math.abs(along) < r.halfL && Math.abs(across) < r.halfW) {
        return false;
      }
    }
    // Keep Camar Reef supply drop zone clear
    if (Math.hypot(x - (-1240), z - 1290) < 55) {
      return false;
    }
    return true;
  }

  function heightAt(x, z) {
    return terrain && typeof terrain.heightAt === 'function' ? terrain.heightAt(x, z) : 0;
  }

  // ---- 1. Instanced low-poly palm trees (~300 on Sela Island, Hill Island, and edge of Camar Reef) ----
  function buildPalmCrownGeometry() {
    // 6 arching triangular fronds merged into a single non-indexed BufferGeometry
    const positions = [];
    const frondCount = 6;
    for (let i = 0; i < frondCount; i++) {
      const ang = (i / frondCount) * Math.PI * 2 + 0.15;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa;
      const pz = ca;

      const midR = 1.9;
      const tipR = 4.2;
      const midY = 0.65;
      const tipY = -0.85;
      const halfW = 0.68;

      // Base -> Mid-Left -> Mid-Right
      const bx = 0, by = 0.1, bz = 0;
      const mlx = ca * midR + px * halfW, mly = midY, mlz = sa * midR + pz * halfW;
      const mrx = ca * midR - px * halfW, mry = midY, mrz = sa * midR - pz * halfW;
      const tx = ca * tipR, ty = tipY, tz = sa * tipR;

      // Triangle 1 (base to mid)
      positions.push(bx, by, bz, mlx, mly, mlz, mrx, mry, mrz);
      // Triangle 2 (mid to tip)
      positions.push(mlx, mly, mlz, tx, ty, tz, mrx, mry, mrz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  }

  const palmZones = [
    { cx: 0, cz: 0, r: 840, target: 190 },
    { cx: 2500, cz: 0, r: 540, target: 90 },
    { cx: -1273, cz: 1273, r: 260, target: 25 },
  ];

  const palmPlacements = [];
  for (let zIdx = 0; zIdx < palmZones.length; zIdx++) {
    const zone = palmZones[zIdx];
    let placed = 0;
    let attempts = 0;
    while (placed < zone.target && attempts < zone.target * 18) {
      attempts++;
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * zone.r;
      const x = zone.cx + Math.cos(a) * rad;
      const z = zone.cz + Math.sin(a) * rad;
      if (!isClearOfRunways(x, z)) continue;

      const h = heightAt(x, z);
      if (h < 2.2 || h > 56) continue;

      // Avoid overly steep rocky cliffs
      const sx = Math.abs(heightAt(x + 5, z) - heightAt(x - 5, z));
      const sz = Math.abs(heightAt(x, z + 5) - heightAt(x, z - 5));
      if (sx > 4.2 || sz > 4.2) continue;

      palmPlacements.push({
        x: x,
        y: h - 0.35,
        z: z,
        scale: 0.8 + rng() * 0.55,
        yaw: rng() * Math.PI * 2,
        lean: 0.05 + rng() * 0.14,
      });
      placed++;
    }
  }

  const palmCount = palmPlacements.length;
  if (palmCount > 0) {
    const trunkH = 7.4;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, trunkH, 5);
    trunkGeo.translate(0, trunkH * 0.5, 0);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7b563c, flatShading: true });

    const crownGeo = buildPalmCrownGeometry();
    const crownMat = new THREE.MeshLambertMaterial({
      color: 0x438a46,
      flatShading: true,
      side: THREE.DoubleSide,
    });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmCount);
    trunkInst.name = 'palmTrunks';
    crownInst.name = 'palmCrowns';

    const dummy = new THREE.Object3D();
    const tipOffset = new THREE.Vector3();
    for (let i = 0; i < palmCount; i++) {
      const p = palmPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.lean, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      // Crown sits at top of the leaning trunk
      tipOffset.set(0, trunkH * p.scale, 0).applyEuler(dummy.rotation);
      dummy.position.set(p.x + tipOffset.x, p.y + tipOffset.y, p.z + tipOffset.z);
      dummy.rotation.set(p.lean * 0.4, p.yaw + 0.6, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst);
    group.add(crownInst);
  }

  // ---- 2. Red-and-white Lighthouse on the SE headland of Sela Island ----
  const lhX = 435;
  const lhZ = 465;
  const lhY = Math.max(4, heightAt(lhX, lhZ)) - 0.5;
  const lighthouse = new THREE.Group();
  lighthouse.name = 'lighthouse';
  lighthouse.position.set(lhX, lhY, lhZ);

  const matWhite = new THREE.MeshLambertMaterial({ color: 0xf4ebe1, flatShading: true });
  const matRed = new THREE.MeshLambertMaterial({ color: 0xd44b3e, flatShading: true });
  const matDark = new THREE.MeshLambertMaterial({ color: 0x35323c, flatShading: true });
  const matLantern = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });

  // Stone base plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 3.0, 8), matDark);
  plinth.position.y = 1.5;
  lighthouse.add(plinth);

  // 4 alternating white/red tapered tower segments
  const bands = [
    { y: 5.5, rTop: 3.4, rBot: 4.0, h: 5.0, mat: matWhite },
    { y: 10.5, rTop: 2.9, rBot: 3.4, h: 5.0, mat: matRed },
    { y: 15.5, rTop: 2.4, rBot: 2.9, h: 5.0, mat: matWhite },
    { y: 20.0, rTop: 2.1, rBot: 2.4, h: 4.0, mat: matRed },
  ];
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(b.rTop, b.rBot, b.h, 8), b.mat);
    seg.position.y = b.y;
    lighthouse.add(seg);
  }

  // Gallery deck + glowing lantern + red conical roof
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 2.5, 0.9, 8), matDark);
  gallery.position.y = 22.4;
  lighthouse.add(gallery);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 2.6, 8), matLantern);
  lantern.position.y = 24.1;
  lighthouse.add(lantern);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.8, 8), matRed);
  roof.position.y = 26.8;
  lighthouse.add(roof);

  // Rotating dual light beam
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 24.2;
  const beamGeo = new THREE.ConeGeometry(6.5, 52, 8, 1, true);
  beamGeo.translate(0, -26, 0);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe494,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beamA = new THREE.Mesh(beamGeo, beamMat);
  const beamB = new THREE.Mesh(beamGeo, beamMat);
  beamB.rotation.y = Math.PI;
  beamPivot.add(beamA);
  beamPivot.add(beamB);
  lighthouse.add(beamPivot);
  group.add(lighthouse);

  // ---- 3. Wooden Pier in Harbor Bay (eastern bay of Sela Island) ----
  const pierGroup = new THREE.Group();
  pierGroup.name = 'woodenPier';
  // Walk outward from Sela Island along SE-East direction to find the shoreline (h ~ 0.6 m)
  const dirAngle = 0.25; // slightly south of east
  const dxShore = Math.cos(dirAngle);
  const dzShore = Math.sin(dirAngle);
  let shoreR = 460;
  for (let r = 320; r <= 950; r += 8) {
    const h = heightAt(dxShore * r, dzShore * r);
    if (h <= 0.8) {
      shoreR = r - 6;
      break;
    }
  }
  const pierX = dxShore * shoreR;
  const pierZ = dzShore * shoreR;
  pierGroup.position.set(pierX, 0, pierZ);
  pierGroup.rotation.y = -dirAngle;

  const matWood = new THREE.MeshLambertMaterial({ color: 0x8a5e3c, flatShading: true });
  const matWoodDark = new THREE.MeshLambertMaterial({ color: 0x5c3e2a, flatShading: true });

  // Main deck extending 32 m into the bay
  const pierLen = 32;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(pierLen, 0.45, 5.2), matWood);
  deck.position.set(pierLen * 0.5, 1.6, 0);
  pierGroup.add(deck);

  // T-head end platform
  const head = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.45, 12.0), matWood);
  head.position.set(pierLen + 2.5, 1.6, 0);
  pierGroup.add(head);

  // Wooden pilings
  const pilingGeo = new THREE.CylinderGeometry(0.24, 0.28, 5.5, 6);
  for (let px = 2; px <= pierLen + 4; px += 5) {
    const zSpan = px > pierLen - 1 ? 5.2 : 2.2;
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      const pile = new THREE.Mesh(pilingGeo, matWoodDark);
      pile.position.set(px, -0.4, sgn * zSpan);
      pierGroup.add(pile);
    }
  }

  // Small harbor shed at pier head
  const shed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 4.0), new THREE.MeshLambertMaterial({ color: 0xd9c29e, flatShading: true }));
  shed.position.set(pierLen + 2.6, 3.0, -3.2);
  pierGroup.add(shed);
  const shedRoof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.4, 4), matRed);
  shedRoof.rotation.y = Math.PI / 4;
  shedRoof.position.set(pierLen + 2.6, 4.9, -3.2);
  pierGroup.add(shedRoof);
  group.add(pierGroup);

  // ---- 4. Five Stilt Houses near Bay Strip (south side, well clear of runway) ----
  const home = sites.home || { x: 0, z: 0, heading: 70 };
  const homeHr = ((home.heading || 70) * Math.PI) / 180;
  const hDirX = Math.sin(homeHr);
  const hDirZ = -Math.cos(homeHr);
  const hRightX = Math.cos(homeHr);
  const hRightZ = Math.sin(homeHr);

  const houseSpecs = [
    { along: -185, across: 84, rot: 0.08, wall: 0xe9d4b4, roof: 0xb84c38 },
    { along: -135, across: 96, rot: -0.14, wall: 0xdfb88c, roof: 0x9b4336 },
    { along: -78, across: 88, rot: 0.2, wall: 0xeadbc4, roof: 0xc25b3e },
    { along: -20, across: 104, rot: -0.05, wall: 0xd8b992, roof: 0x8f4038 },
    { along: 45, across: 92, rot: 0.12, wall: 0xe5cca8, roof: 0xb34c3a },
  ];

  const matWindow = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  for (let i = 0; i < houseSpecs.length; i++) {
    const hs = houseSpecs[i];
    const hx = home.x + hDirX * hs.along + hRightX * hs.across;
    const hz = home.z + hDirZ * hs.along + hRightZ * hs.across;
    const hy = Math.max(1.5, heightAt(hx, hz));

    const house = new THREE.Group();
    house.position.set(hx, hy, hz);
    house.rotation.y = -homeHr + hs.rot;

    // 4 wooden stilts
    const stiltGeo = new THREE.CylinderGeometry(0.18, 0.22, 3.2, 5);
    const stiltOffsets = [[-2.6, -2.0], [2.6, -2.0], [-2.6, 2.0], [2.6, 2.0]];
    for (let j = 0; j < stiltOffsets.length; j++) {
      const stilt = new THREE.Mesh(stiltGeo, matWoodDark);
      stilt.position.set(stiltOffsets[j][0], 0.8, stiltOffsets[j][1]);
      house.add(stilt);
    }

    // Timber floor deck
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 5.4), matWood);
    floor.position.y = 2.3;
    house.add(floor);

    // Walls
    const wallMat = new THREE.MeshLambertMaterial({ color: hs.wall, flatShading: true });
    const walls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.0, 4.4), wallMat);
    walls.position.y = 3.95;
    house.add(walls);

    // Pitched roof (4-sided pyramid stretched)
    const roofMat = new THREE.MeshLambertMaterial({ color: hs.roof, flatShading: true });
    const hRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.4, 4), roofMat);
    hRoof.rotation.y = Math.PI / 4;
    hRoof.scale.set(1.15, 1, 0.92);
    hRoof.position.y = 6.65;
    house.add(hRoof);

    // Warm lit dusk windows
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), matWindow);
    winFront.position.set(-1.1, 4.1, -2.22);
    house.add(winFront);
    const winSide = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 1.1), matWindow);
    winSide.position.set(2.82, 4.1, 0.2);
    house.add(winSide);

    group.add(house);
  }

  // ---- 5. Two Low-Poly Boats on the Sea ----
  const boats = [];
  function createBoat(x, z, yaw, hullColor, sailColor) {
    const boat = new THREE.Group();
    boat.position.set(x, 0.2, z);
    boat.rotation.y = yaw;

    // Tapered hull
    const hullGeo = new THREE.BoxGeometry(3.2, 1.4, 9.5);
    const hull = new THREE.Mesh(hullGeo, new THREE.MeshLambertMaterial({ color: hullColor, flatShading: true }));
    hull.position.y = 0.55;
    boat.add(hull);

    // Pointed bow
    const bowGeo = new THREE.ConeGeometry(1.8, 3.4, 4);
    bowGeo.rotateX(-Math.PI / 2);
    bowGeo.rotateZ(Math.PI / 4);
    const bow = new THREE.Mesh(bowGeo, new THREE.MeshLambertMaterial({ color: hullColor, flatShading: true }));
    bow.scale.set(0.95, 0.65, 1);
    bow.position.set(0, 0.6, -6.2);
    boat.add(bow);

    // Cabin + mast + triangular sail
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 2.8), matWhite);
    cabin.position.set(0, 1.9, 1.2);
    boat.add(cabin);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 8.2, 5), matWoodDark);
    mast.position.set(0, 5.2, -1.6);
    boat.add(mast);

    const sailPositions = new Float32Array([
      0, 9.0, -1.6,
      0, 2.4, -1.6,
      0, 2.6, 2.6,
    ]);
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute('position', new THREE.BufferAttribute(sailPositions, 3));
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(
      sailGeo,
      new THREE.MeshLambertMaterial({ color: sailColor, flatShading: true, side: THREE.DoubleSide })
    );
    boat.add(sail);

    group.add(boat);
    boats.push({ mesh: boat, baseY: 0.2, phase: rng() * Math.PI * 2 });
  }

  // Boat 1 in Harbor Bay near the pier; Boat 2 in the channel toward Hill Island
  createBoat(pierX + dxShore * 140, pierZ + dzShore * 140 + 45, 1.1, 0xc7523e, 0xfff0d6);
  createBoat(1360, -140, -0.5, 0x3b6e8c, 0xffe4bc);

  if (scene) {
    scene.add(group);
  }

  let animTime = 0;
  function update(dt) {
    const step = dt || 0.016;
    animTime += step;
    // Slowly rotate lighthouse beacon
    beamPivot.rotation.y += step * 0.65;
    // Gentle bobbing for sea boats
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      b.mesh.position.y = b.baseY + Math.sin(animTime * 1.4 + b.phase) * 0.22;
      b.mesh.rotation.z = Math.sin(animTime * 1.1 + b.phase) * 0.04;
    }
  }

  return {
    group,
    update,
    counts: {
      palms: palmCount,
      houses: houseSpecs.length,
      boats: boats.length,
    },
  };
}

window.TW = window.TW || {};
TW.scatterProps = scatterProps;
