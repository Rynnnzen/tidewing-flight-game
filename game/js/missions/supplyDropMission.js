class SupplyDropMission {
  // Mission 2: Medicine crate drop with parachute onto red-and-white target on Camar Reef,
  // then return home to Bay Strip.
  constructor(mission, scene, terrain) {
    this.mission = mission || {};
    this.scene = scene || null;
    this.terrain = terrain || null;

    const dz = this.mission.dropZone || { x: -1240, y: 8, z: 1290, radius: 25, minDropAltitude: 40 };
    const groundY = terrain && typeof terrain.heightAt === 'function'
      ? Math.max(0.5, terrain.heightAt(dz.x, dz.z))
      : (dz.y || 8);

    this.dropZone = {
      name: dz.name || 'Camar Reef Drop Zone',
      x: dz.x,
      y: groundY,
      z: dz.z,
      radius: dz.radius || 25,
      minDropAltitude: dz.minDropAltitude || 40,
    };

    this.landingSite = this.mission.landingSite || (window.TW && TW.RUNWAY_SITES && TW.RUNWAY_SITES.home) || {
      id: 'home', name: 'Bay Strip', x: 0, y: 7, z: 0, heading: 70, length: 600, width: 30,
    };

    this.phase = 'approach'; // 'approach' -> 'falling' -> 'return' (if hit) or 'missed'
    this.crateDropped = false;
    this.crateLanded = false;
    this.cratePosition = new THREE.Vector3();
    this.crateVelocity = new THREE.Vector3();
    this.dropResult = null;
    this.wind = new THREE.Vector3(1.1, 0, 0.55); // gentle dusk sea breeze (m/s)
    this._pulseTime = 0;

    this._group = new THREE.Group();
    this._group.name = 'supplyDropMission';
    this._crateGroup = null;
    this._chuteMesh = null;
    this._beaconRing = null;

    this._buildTargetZone();
    this._buildCrate();

    if (this.scene) {
      this.scene.add(this._group);
    }
  }

  _buildTargetZone() {
    const dz = this.dropZone;
    let ringY = dz.y;
    if (this.terrain && typeof this.terrain.heightAt === 'function') {
      const r = dz.radius;
      const samples = [
        [r, 0], [-r, 0], [0, r], [0, -r],
        [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7],
      ];
      for (let i = 0; i < samples.length; i++) {
        const h = this.terrain.heightAt(dz.x + samples[i][0], dz.z + samples[i][1]);
        if (h > ringY) ringY = h;
      }
    }
    const targetGroup = new THREE.Group();
    targetGroup.position.set(dz.x, ringY + 0.45, dz.z);

    // Outer red ring (radius = dropZone.radius = 25 m)
    const outerGeo = new THREE.RingGeometry(dz.radius * 0.72, dz.radius, 32);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
    targetGroup.add(new THREE.Mesh(outerGeo, outerMat));

    // Middle white ring
    const midGeo = new THREE.RingGeometry(dz.radius * 0.36, dz.radius * 0.72, 32);
    midGeo.rotateX(-Math.PI / 2);
    const midMat = new THREE.MeshBasicMaterial({ color: 0xfff8ec, side: THREE.DoubleSide });
    targetGroup.add(new THREE.Mesh(midGeo, midMat));

    // Inner red bullseye circle
    const centerGeo = new THREE.CircleGeometry(dz.radius * 0.36, 24);
    centerGeo.rotateX(-Math.PI / 2);
    const centerMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
    targetGroup.add(new THREE.Mesh(centerGeo, centerMat));

    // Vertical marker pole + pulsing floating ring so target is visible from 1 km away
    const poleGeo = new THREE.CylinderGeometry(0.35, 0.5, 16, 6);
    const poleMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 8;
    targetGroup.add(pole);

    const beaconGeo = new THREE.TorusGeometry(dz.radius * 0.55, 0.7, 6, 24);
    beaconGeo.rotateX(Math.PI / 2);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff6b57 });
    this._beaconRing = new THREE.Mesh(beaconGeo, beaconMat);
    this._beaconRing.position.y = 18;
    targetGroup.add(this._beaconRing);

    this._group.add(targetGroup);
  }

  _buildCrate() {
    const crateGroup = new THREE.Group();
    crateGroup.visible = false;

    // Medicine box (white with red cross stripe)
    const boxGeo = new THREE.BoxGeometry(1.4, 1.0, 1.4);
    const boxMat = new THREE.MeshLambertMaterial({ color: 0xfff5e4 });
    const box = new THREE.Mesh(boxGeo, boxMat);
    crateGroup.add(box);

    const crossA = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 0.28, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xe63946 })
    );
    crateGroup.add(crossA);

    const crossB = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 1.46),
      new THREE.MeshBasicMaterial({ color: 0xe63946 })
    );
    crateGroup.add(crossB);

    // Low-poly parachute canopy + shroud lines
    const chuteGroup = new THREE.Group();
    const canopyGeo = new THREE.SphereGeometry(2.6, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xff9f43, side: THREE.DoubleSide });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.y = 3.4;
    chuteGroup.add(canopy);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfff1d8 });
    const offsets = [
      [1.4, 1.4], [-1.4, 1.4], [1.4, -1.4], [-1.4, -1.4],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const lineGeo = new THREE.CylinderGeometry(0.04, 0.04, 3.6, 4);
      const line = new THREE.Mesh(lineGeo, lineMat);
      line.position.set(offsets[i][0] * 0.45, 2.0, offsets[i][1] * 0.45);
      line.rotation.z = -offsets[i][0] * 0.26;
      line.rotation.x = offsets[i][1] * 0.26;
      chuteGroup.add(line);
    }

    crateGroup.add(chuteGroup);
    this._crateGroup = crateGroup;
    this._chuteMesh = chuteGroup;
    this._group.add(crateGroup);
  }

  dropCrate(aircraftPosition, aircraftVelocity) {
    if (this.crateDropped) {
      return { ok: false, reason: 'Medicine crate already dropped' };
    }
    if (!aircraftPosition) {
      return { ok: false, reason: 'Invalid aircraft position' };
    }

    const terrainH = this.terrain && typeof this.terrain.heightAt === 'function'
      ? Math.max(0, this.terrain.heightAt(aircraftPosition.x, aircraftPosition.z))
      : 0;
    const agl = aircraftPosition.y - terrainH;

    if (agl < this.dropZone.minDropAltitude) {
      return {
        ok: false,
        reason: 'Too low! Climb above ' + this.dropZone.minDropAltitude + ' m AGL',
      };
    }

    this.crateDropped = true;
    this.crateLanded = false;
    this.phase = 'falling';
    this.cratePosition.set(aircraftPosition.x, aircraftPosition.y - 1.5, aircraftPosition.z);

    // Inherit a damped fraction of aircraft horizontal velocity so player can aim ahead cleanly
    if (aircraftVelocity) {
      this.crateVelocity.set(
        (aircraftVelocity.x || 0) * 0.35,
        Math.min(0, (aircraftVelocity.y || 0) * 0.5) - 2.0,
        (aircraftVelocity.z || 0) * 0.35
      );
    } else {
      this.crateVelocity.set(0, -2.0, 0);
    }

    this._crateGroup.position.copy(this.cratePosition);
    this._crateGroup.visible = true;
    this._chuteMesh.visible = true;

    return { ok: true, message: 'MEDICINE CRATE DROPPED!' };
  }

  update(dt, terrain) {
    const step = dt || 0.016;
    const activeTerrain = terrain || this.terrain;
    this._pulseTime += step;

    if (this._beaconRing) {
      this._beaconRing.position.y = 18 + Math.sin(this._pulseTime * 2.8) * 3.0;
      const s = 1 + 0.08 * Math.sin(this._pulseTime * 3.5);
      this._beaconRing.scale.set(s, s, 1);
      this._beaconRing.visible = this.phase === 'approach' || this.phase === 'falling';
    }

    if (!this.crateDropped || this.crateLanded) {
      return this.dropResult;
    }

    // Simple crate + parachute physics: gravity + strong vertical drag + gentle wind drift
    const gravity = 9.81;
    const terminalVy = -7.5;
    const vDrag = 2.4;
    const hDrag = 1.5;

    // Horizontal velocity decays toward wind
    this.crateVelocity.x += (this.wind.x - this.crateVelocity.x) * (1 - Math.exp(-hDrag * step));
    this.crateVelocity.z += (this.wind.z - this.crateVelocity.z) * (1 - Math.exp(-hDrag * step));

    // Vertical acceleration with parachute drag toward terminal descent speed
    this.crateVelocity.y += (-gravity - (this.crateVelocity.y - terminalVy) * vDrag) * step;
    if (this.crateVelocity.y < terminalVy) {
      this.crateVelocity.y += (terminalVy - this.crateVelocity.y) * Math.min(1, step * 5);
    }

    this.cratePosition.x += this.crateVelocity.x * step;
    this.cratePosition.y += this.crateVelocity.y * step;
    this.cratePosition.z += this.crateVelocity.z * step;

    // Subtle parachute sway
    this._crateGroup.position.copy(this.cratePosition);
    this._crateGroup.rotation.z = Math.sin(this._pulseTime * 2.6) * 0.14;
    this._crateGroup.rotation.x = Math.cos(this._pulseTime * 2.1) * 0.1;

    const rawGround = activeTerrain && typeof activeTerrain.heightAt === 'function'
      ? activeTerrain.heightAt(this.cratePosition.x, this.cratePosition.z)
      : 0;
    const surfaceY = Math.max(0, rawGround) + 0.5;

    if (this.cratePosition.y <= surfaceY) {
      this.cratePosition.y = surfaceY;
      this.crateVelocity.set(0, 0, 0);
      this.crateLanded = true;
      this._crateGroup.position.copy(this.cratePosition);
      this._crateGroup.rotation.set(0, 0, 0);
      this._chuteMesh.visible = false;

      const distance = Math.hypot(
        this.cratePosition.x - this.dropZone.x,
        this.cratePosition.z - this.dropZone.z
      );
      const hit = distance <= this.dropZone.radius && rawGround >= 0.2;
      this.phase = hit ? 'return' : 'missed';

      this.dropResult = {
        landed: true,
        distance: distance,
        hit: hit,
        inWater: rawGround < 0.2,
        message: 'DROP: ' + Math.round(distance) + ' m from target',
      };
      return this.dropResult;
    }

    return null;
  }

  getDropResult() {
    return this.dropResult;
  }

  getTargetPosition() {
    if (this.phase === 'return') {
      return { x: this.landingSite.x, y: this.landingSite.y, z: this.landingSite.z };
    }
    return { x: this.dropZone.x, y: this.dropZone.y, z: this.dropZone.z };
  }

  getObjectiveText(aircraftPosition) {
    if (this.phase === 'approach') {
      return 'DROP MEDICINE: Camar Reef (Press B / Space, >40 m)';
    }
    if (this.phase === 'falling') {
      return 'CRATE FALLING: watching parachute...';
    }
    if (this.phase === 'return') {
      const distText = this.dropResult ? ('DROP ' + Math.round(this.dropResult.distance) + ' m · ') : '';
      return distText + 'RETURN: land at Bay Strip';
    }
    return this.dropResult ? this.dropResult.message : 'DROP FAILED';
  }

  reset() {
    this.phase = 'approach';
    this.crateDropped = false;
    this.crateLanded = false;
    this.dropResult = null;
    this.cratePosition.set(0, 0, 0);
    this.crateVelocity.set(0, 0, 0);
    this._crateGroup.visible = false;
    this._chuteMesh.visible = true;
    this._pulseTime = 0;
  }

  dispose() {
    if (this.scene && this._group.parent === this.scene) {
      this.scene.remove(this._group);
    }
    this._group.traverse(function (obj) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
  }
}

window.TW = window.TW || {};
TW.SupplyDropMission = SupplyDropMission;
