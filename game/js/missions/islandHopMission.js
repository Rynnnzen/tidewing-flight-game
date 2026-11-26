class IslandHopMission {
  // Mission 3: Inter-island mail flight to Hill Strip (2500 m east, 3 deg upslope) with limited fuel.
  // Displays a 3D floating waypoint arrow above the runway and grades touchdown via TW.gradeTouchdown.
  constructor(mission, scene) {
    this.mission = mission || {};
    this.scene = scene || null;
    this.site = this.mission.landingSite || (window.TW && TW.RUNWAY_SITES && TW.RUNWAY_SITES.hill) || {
      id: 'hill', name: 'Hill Strip', x: 2500, y: 52, z: 0, heading: 250, pitch: 3, length: 600, width: 30,
    };

    this.completed = false;
    this.hasLiftedOff = false;
    this.touchdownGrade = null;
    this._settleTimer = 0;
    this._animTime = 0;

    this._group = new THREE.Group();
    this._group.name = 'islandHopMission';
    this._arrow = null;
    this._buildBeacon();

    if (this.scene) {
      this.scene.add(this._group);
    }
  }

  _buildBeacon() {
    const arrowGroup = new THREE.Group();
    arrowGroup.position.set(this.site.x, this.site.y + 34, this.site.z);

    // Downward-pointing golden arrow (cone + shaft) above Hill Strip
    const coneGeo = new THREE.ConeGeometry(6.5, 14, 6);
    coneGeo.rotateX(Math.PI);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffd24d });
    const cone = new THREE.Mesh(coneGeo, arrowMat);
    arrowGroup.add(cone);

    const shaftGeo = new THREE.BoxGeometry(3.4, 12, 3.4);
    const shaft = new THREE.Mesh(shaftGeo, arrowMat);
    shaft.position.y = 11;
    arrowGroup.add(shaft);

    const ringGeo = new THREE.TorusGeometry(12, 0.8, 6, 20);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x5ee6d4 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -8;
    arrowGroup.add(ring);

    this._arrow = arrowGroup;
    this._group.add(arrowGroup);
  }

  _isOnTargetRunway(pos) {
    if (!pos) return { onRunway: false, offset: 999 };
    const s = this.site;
    const hr = ((s.heading || 0) * Math.PI) / 180;
    const dx = pos.x - s.x;
    const dz = pos.z - s.z;
    const along = dx * Math.sin(hr) - dz * Math.cos(hr);
    const across = dx * Math.cos(hr) + dz * Math.sin(hr);
    const onRunway = Math.abs(along) <= (s.length || 600) / 2 + 16 && Math.abs(across) <= (s.width || 30) / 2 + 8;
    return { onRunway: onRunway, offset: Math.abs(across) };
  }

  update(dt, state, events, gearInfo) {
    const step = dt || 0.016;
    this._animTime += step;

    if (this._arrow) {
      this._arrow.position.y = this.site.y + 34 + Math.sin(this._animTime * 2.6) * 4.0;
      this._arrow.rotation.y += step * 1.1;
      this._arrow.visible = !this.completed;
    }

    if (this.completed || !state || !state.position) {
      return { completed: this.completed, touchdownGrade: this.touchdownGrade };
    }

    if (!state.onGround) {
      this.hasLiftedOff = true;
    }

    const check = this._isOnTargetRunway(state.position);

    if (events && events.touchdown && check.onRunway) {
      const td = events.touchdown;
      const gradeObj = (window.TW && TW.gradeTouchdown)
        ? TW.gradeTouchdown(td.verticalSpeed, check.offset)
        : { grade: 'B', text: 'Touchdown' };
      this.touchdownGrade = {
        grade: gradeObj.grade,
        text: gradeObj.text,
        verticalSpeed: td.verticalSpeed,
        centerlineOffset: check.offset,
      };
    }

    if (state.onGround && check.onRunway && (this.touchdownGrade || this.hasLiftedOff)) {
      if (state.speed < 12) {
        this._settleTimer += step;
      }
      if (state.speed < 5 || this._settleTimer >= 1.2) {
        if (!this.touchdownGrade) {
          const fallback = (window.TW && TW.gradeTouchdown)
            ? TW.gradeTouchdown(Math.abs(state.verticalSpeed || 1.2), check.offset)
            : { grade: 'A', text: 'Clean landing' };
          this.touchdownGrade = {
            grade: fallback.grade,
            text: fallback.text,
            verticalSpeed: Math.abs(state.verticalSpeed || 1.2),
            centerlineOffset: check.offset,
          };
        }
        this.completed = true;
      }
    } else {
      this._settleTimer = 0;
    }

    return { completed: this.completed, touchdownGrade: this.touchdownGrade };
  }

  isComplete() {
    return this.completed;
  }

  getTouchdownGrade() {
    return this.touchdownGrade;
  }

  getTargetPosition() {
    return { x: this.site.x, y: this.site.y, z: this.site.z };
  }

  getObjectiveText(aircraftPosition) {
    let distStr = '';
    if (aircraftPosition) {
      const d = Math.hypot(this.site.x - aircraftPosition.x, this.site.z - aircraftPosition.z);
      distStr = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m';
      return 'LAND: ' + this.site.name + ', ' + distStr;
    }
    return 'LAND: ' + this.site.name;
  }

  reset() {
    this.completed = false;
    this.hasLiftedOff = false;
    this.touchdownGrade = null;
    this._settleTimer = 0;
    this._animTime = 0;
    if (this._arrow) this._arrow.visible = true;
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
TW.IslandHopMission = IslandHopMission;
