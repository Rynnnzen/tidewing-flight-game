class RingCourseMission {
  // Mission 1: 8 sequential glowing golden rings over Harbor Bay with marker pylons.
  // Detects aircraft passing through each ring in strict order; next ring pulses, passed rings turn green.
  constructor(missionOrCatalog, scene) {
    let mission = missionOrCatalog;
    if (Array.isArray(missionOrCatalog)) {
      mission = missionOrCatalog.find(function (m) { return m.type === 'ringCourse' || m.id === 1; }) || missionOrCatalog[0];
    }
    this.mission = mission || { rings: [], timeLimit: 150 };
    this.scene = scene || null;
    this.rings = [];
    this.currentIndex = 0;
    this.completed = false;
    this.lastPassedIndex = -1;
    this._pulseTime = 0;
    this._prevPos = null;
    this._group = new THREE.Group();
    this._group.name = 'ringCourseMission';

    this._matActive = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this._matUpcoming = new THREE.MeshLambertMaterial({ color: 0xd99b38, emissive: 0x4a2a00 });
    this._matPassed = new THREE.MeshLambertMaterial({ color: 0x4cd964, emissive: 0x10441a });
    this._matPylon = new THREE.MeshLambertMaterial({ color: 0xfff1d8 });
    this._matPylonStripe = new THREE.MeshLambertMaterial({ color: 0xd95b43 });

    this._buildRings();
    if (this.scene) {
      this.scene.add(this._group);
    }
  }

  _buildRings() {
    const defs = this.mission.rings || [];
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      const radius = d.radius || 18;
      const headingRad = ((d.heading || 0) * Math.PI) / 180;

      const holder = new THREE.Group();
      holder.position.set(d.x, d.y, d.z);
      holder.rotation.y = -headingRad;

      const torusGeo = new THREE.TorusGeometry(radius, 1.15, 8, 28);
      const torus = new THREE.Mesh(torusGeo, i === 0 ? this._matActive : this._matUpcoming);
      holder.add(torus);

      // Inner halo ring for crisp visibility against dusk sky
      const innerGeo = new THREE.TorusGeometry(radius - 1.5, 0.35, 6, 24);
      const inner = new THREE.Mesh(innerGeo, this._matActive);
      inner.visible = i === 0;
      holder.add(inner);

      // Marker pylon extending down from the bottom of the ring toward sea level
      const pylonHeight = Math.max(8, d.y - radius + 2);
      const pylonGeo = new THREE.CylinderGeometry(0.6, 1.1, pylonHeight, 6);
      const pylon = new THREE.Mesh(pylonGeo, this._matPylon);
      pylon.position.set(0, -radius - pylonHeight / 2, 0);
      holder.add(pylon);

      const bandGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.2, 6);
      const band = new THREE.Mesh(bandGeo, this._matPylonStripe);
      band.position.set(0, -radius - 2.2, 0);
      holder.add(band);

      this._group.add(holder);

      this.rings.push({
        index: i,
        position: new THREE.Vector3(d.x, d.y, d.z),
        normal: new THREE.Vector3(Math.sin(headingRad), 0, -Math.cos(headingRad)),
        radius: radius,
        passed: false,
        holder: holder,
        torus: torus,
        inner: inner,
      });
    }
  }

  update(dt, aircraftPosition) {
    this._pulseTime += dt || 0.016;
    this.lastPassedIndex = -1;

    // Animate active ring pulse
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (i === this.currentIndex && !this.completed) {
        const s = 1 + 0.045 * Math.sin(this._pulseTime * 5.2);
        r.torus.scale.set(s, s, 1);
        r.inner.scale.set(s, s, 1);
        r.inner.visible = true;
      } else {
        r.torus.scale.set(1, 1, 1);
        r.inner.visible = false;
      }
    }

    if (this.completed || !aircraftPosition || this.currentIndex >= this.rings.length) {
      return { ringPassed: false, passedIndex: -1, completed: this.completed };
    }

    const active = this.rings[this.currentIndex];
    let passed = false;

    if (this._prevPos) {
      const dxPrev = this._prevPos.x - active.position.x;
      const dyPrev = this._prevPos.y - active.position.y;
      const dzPrev = this._prevPos.z - active.position.z;
      const dPrev = dxPrev * active.normal.x + dyPrev * active.normal.y + dzPrev * active.normal.z;

      const dxCurr = aircraftPosition.x - active.position.x;
      const dyCurr = aircraftPosition.y - active.position.y;
      const dzCurr = aircraftPosition.z - active.position.z;
      const dCurr = dxCurr * active.normal.x + dyCurr * active.normal.y + dzCurr * active.normal.z;

      // Plane crossing check
      if ((dPrev <= 0 && dCurr >= 0) || (dPrev >= 0 && dCurr <= 0)) {
        const denom = Math.abs(dPrev) + Math.abs(dCurr);
        const t = denom > 1e-5 ? Math.abs(dPrev) / denom : 0.5;
        const cx = this._prevPos.x + (aircraftPosition.x - this._prevPos.x) * t;
        const cy = this._prevPos.y + (aircraftPosition.y - this._prevPos.y) * t;
        const cz = this._prevPos.z + (aircraftPosition.z - this._prevPos.z) * t;
        const distSq =
          (cx - active.position.x) * (cx - active.position.x) +
          (cy - active.position.y) * (cy - active.position.y) +
          (cz - active.position.z) * (cz - active.position.z);
        const hitRadius = active.radius + 2.5;
        if (distSq <= hitRadius * hitRadius) {
          passed = true;
        }
      }
    }

    // Proximity fallback (handles starting/flying right through the ring center)
    if (!passed) {
      const dist = aircraftPosition.distanceTo(active.position);
      if (dist <= active.radius * 0.92) {
        passed = true;
      }
    }

    if (!this._prevPos) {
      this._prevPos = new THREE.Vector3();
    }
    this._prevPos.copy(aircraftPosition);

    if (passed) {
      active.passed = true;
      active.torus.material = this._matPassed;
      active.inner.visible = false;
      this.lastPassedIndex = this.currentIndex;
      this.currentIndex += 1;

      if (this.currentIndex >= this.rings.length) {
        this.completed = true;
      } else {
        this.rings[this.currentIndex].torus.material = this._matActive;
      }
      return { ringPassed: true, passedIndex: this.lastPassedIndex, completed: this.completed };
    }

    return { ringPassed: false, passedIndex: -1, completed: false };
  }

  getNextRing() {
    if (this.completed || this.currentIndex >= this.rings.length) return null;
    return this.rings[this.currentIndex];
  }

  getTargetPosition() {
    const next = this.getNextRing();
    return next ? next.position : null;
  }

  isComplete() {
    return this.completed;
  }

  getProgressText(timeRemaining) {
    const total = this.rings.length;
    const shown = Math.min(this.currentIndex, total);
    if (timeRemaining !== undefined && timeRemaining !== null) {
      const sec = Math.max(0, Math.ceil(timeRemaining));
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, '0');
      return 'RING ' + shown + '/' + total + ', ' + m + ':' + s;
    }
    return 'RING ' + shown + '/' + total;
  }

  reset() {
    this.currentIndex = 0;
    this.completed = false;
    this.lastPassedIndex = -1;
    this._prevPos = null;
    this._pulseTime = 0;
    for (let i = 0; i < this.rings.length; i++) {
      this.rings[i].passed = false;
      this.rings[i].torus.material = i === 0 ? this._matActive : this._matUpcoming;
      this.rings[i].torus.scale.set(1, 1, 1);
      this.rings[i].inner.visible = i === 0;
    }
  }

  dispose() {
    if (this.scene && this._group.parent === this.scene) {
      this.scene.remove(this._group);
    }
    this._group.traverse(function (obj) {
      if (obj.geometry) obj.geometry.dispose();
    });
    this._matActive.dispose();
    this._matUpcoming.dispose();
    this._matPassed.dispose();
    this._matPylon.dispose();
    this._matPylonStripe.dispose();
  }
}

window.TW = window.TW || {};
TW.RingCourseMission = RingCourseMission;
