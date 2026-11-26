class MissionDirector {
  // Mission state machine: idle/title -> briefing -> flying -> success/failed -> debrief.
  // Coordinates RingCourseMission, SupplyDropMission, and IslandHopMission with FlightDynamics events.
  constructor(scene, terrain, runways) {
    this.scene = scene || null;
    this.terrain = terrain || null;
    this.runways = runways || null;
    this.catalog = (window.TW && TW.getMissionCatalog) ? TW.getMissionCatalog(terrain) : [];

    this.phase = 'idle'; // 'idle' | 'briefing' | 'flying' | 'success' | 'failed' | 'debrief'
    this.currentMission = null;
    this.activeHandler = null;
    this.elapsedTime = 0;
    this.timeRemaining = 0;
    this.result = null;
    this._returnTouchdown = null;
    this._returnSettleTimer = 0;
    this._fuelOutTimer = 0;
    this._lastState = null;

    // Optional hooks set by main.js
    this.onEvent = null; // function(type, payload)
  }

  getCatalog() {
    return this.catalog;
  }

  getMission(missionId) {
    const id = parseInt(missionId, 10);
    for (let i = 0; i < this.catalog.length; i++) {
      if (this.catalog[i].id === id) return this.catalog[i];
    }
    return null;
  }

  selectMission(missionId) {
    const m = this.getMission(missionId);
    if (!m) return null;
    this._disposeActive();
    this.currentMission = m;
    this.phase = 'briefing';
    this.result = null;
    return m;
  }

  startFreeFlight() {
    this._disposeActive();
    this.currentMission = null;
    this.phase = 'idle';
    this.elapsedTime = 0;
    this.timeRemaining = 0;
    this.result = null;
  }

  startMission(missionId) {
    const m = missionId !== undefined ? this.getMission(missionId) : this.currentMission;
    if (!m) {
      this.startFreeFlight();
      return null;
    }

    this._disposeActive();
    this.currentMission = m;
    this.phase = 'flying';
    this.elapsedTime = 0;
    this.timeRemaining = m.timeLimit || 180;
    this.result = null;
    this._returnTouchdown = null;
    this._returnSettleTimer = 0;
    this._fuelOutTimer = 0;

    if (m.type === 'ringCourse' && TW.RingCourseMission) {
      this.activeHandler = new TW.RingCourseMission(m, this.scene);
    } else if (m.type === 'supplyDrop' && TW.SupplyDropMission) {
      this.activeHandler = new TW.SupplyDropMission(m, this.scene, this.terrain);
    } else if (m.type === 'islandHop' && TW.IslandHopMission) {
      this.activeHandler = new TW.IslandHopMission(m, this.scene);
    }

    return m;
  }

  triggerDrop(aircraftPosition, aircraftVelocity) {
    if (this.phase !== 'flying' || !this.currentMission || this.currentMission.type !== 'supplyDrop') {
      return { ok: false, reason: 'No crate on this mission' };
    }
    if (!this.activeHandler || typeof this.activeHandler.dropCrate !== 'function') {
      return { ok: false, reason: 'Drop system unavailable' };
    }
    return this.activeHandler.dropCrate(aircraftPosition, aircraftVelocity);
  }

  _emit(type, payload) {
    if (typeof this.onEvent === 'function') {
      this.onEvent(type, payload);
    }
  }

  _finish(success, grade, fuelLeft, detail, summaryLine) {
    this.phase = success ? 'success' : 'failed';
    this.result = {
      success: !!success,
      grade: grade || (success ? 'B' : 'F'),
      time: this.elapsedTime,
      fuelLeft: Math.round(fuelLeft !== undefined ? fuelLeft : 0),
      detail: detail || '',
      summaryLine: summaryLine || detail || '',
      missionId: this.currentMission ? this.currentMission.id : 0,
      missionName: this.currentMission ? this.currentMission.name : 'Free Flight',
    };
    this.phase = 'debrief';
    this._emit('missionEnd', this.result);
  }

  _isOnHomeRunway(pos) {
    const home = (window.TW && TW.RUNWAY_SITES && TW.RUNWAY_SITES.home) || { x: 0, z: 0, heading: 70, length: 600, width: 30 };
    const hr = ((home.heading || 0) * Math.PI) / 180;
    const dx = pos.x - home.x;
    const dz = pos.z - home.z;
    const along = dx * Math.sin(hr) - dz * Math.cos(hr);
    const across = dx * Math.cos(hr) + dz * Math.sin(hr);
    return {
      onRunway: Math.abs(along) <= home.length / 2 + 16 && Math.abs(across) <= home.width / 2 + 8,
      offset: Math.abs(across),
    };
  }

  update(dt, state, events, gearInfo) {
    if (this.phase !== 'flying' || !this.currentMission) return;
    this._lastState = state;

    const step = dt || 0.016;
    this.elapsedTime += step;
    if (this.currentMission.timeLimit > 0) {
      this.timeRemaining = Math.max(0, this.currentMission.timeLimit - this.elapsedTime);
    }

    const fuelLeft = state && state.fuel !== undefined ? state.fuel : 100;
    const ev = events || {};

    // Check crash failure
    if ((state && state.crashed) || ev.crash) {
      const reason = ev.crash || (state && state.crashReason) || 'Aircraft crashed';
      this._finish(false, 'F', fuelLeft, 'FAILED: crash (' + reason + ')', 'FAILED: ' + reason);
      return;
    }

    // Check time limit failure
    if (this.currentMission.timeLimit > 0 && this.timeRemaining <= 0) {
      this._finish(false, 'F', fuelLeft, 'FAILED: time expired', 'FAILED: time expired');
      return;
    }

    // Check fuel exhaustion failure (stopped off-target with 0 fuel)
    if (fuelLeft <= 0.01 && state && state.onGround && state.speed < 2) {
      this._fuelOutTimer += step;
      if (this._fuelOutTimer > 1.5) {
        // Only fail if not currently completing a landing
        const mType = this.currentMission.type;
        const onValidReturn = mType === 'supplyDrop' && this.activeHandler && this.activeHandler.phase === 'return' && this._isOnHomeRunway(state.position).onRunway;
        const onValidHill = mType === 'islandHop' && this.activeHandler && this.activeHandler.isComplete();
        if (!onValidReturn && !onValidHill) {
          this._finish(false, 'F', 0, 'FAILED: fuel exhausted', 'FAILED: fuel exhausted');
          return;
        }
      }
    } else {
      this._fuelOutTimer = 0;
    }

    // Mission-specific update
    if (this.currentMission.type === 'ringCourse' && this.activeHandler) {
      const info = this.activeHandler.update(step, state.position);
      if (info.ringPassed) {
        this._emit('ringPassed', { index: info.passedIndex, total: this.activeHandler.rings.length });
      }
      if (this.activeHandler.isComplete()) {
        const grade = this.elapsedTime <= 75 ? 'S' : (this.elapsedTime <= 100 ? 'A' : (this.elapsedTime <= 130 ? 'B' : 'C'));
        const summary = '8/8 RINGS · time ' + this.elapsedTime.toFixed(1) + ' s · fuel ' + Math.round(fuelLeft) + '% · GRADE ' + grade;
        this._finish(true, grade, fuelLeft, summary, summary);
      }
    } else if (this.currentMission.type === 'supplyDrop' && this.activeHandler) {
      const prevLanded = this.activeHandler.crateLanded;
      const dropRes = this.activeHandler.update(step, this.terrain);
      if (!prevLanded && dropRes && dropRes.landed) {
        this._emit('crateLanded', dropRes);
        if (!dropRes.hit) {
          const reason = dropRes.inWater
            ? 'FAILED: crate fell into the sea (' + Math.round(dropRes.distance) + ' m)'
            : 'FAILED: ' + dropRes.message + ' (max ' + this.activeHandler.dropZone.radius + ' m)';
          this._finish(false, 'F', fuelLeft, reason, reason);
          return;
        }
      }

      // Phase 'return': check landing back at Bay Strip
      if (this.activeHandler.phase === 'return' && state && state.position) {
        const homeCheck = this._isOnHomeRunway(state.position);
        if (ev.touchdown && homeCheck.onRunway) {
          this._returnTouchdown = {
            verticalSpeed: ev.touchdown.verticalSpeed,
            offset: homeCheck.offset,
          };
        }
        if (state.onGround && homeCheck.onRunway) {
          if (state.speed < 12) this._returnSettleTimer += step;
          if (state.speed < 5 || this._returnSettleTimer >= 1.2) {
            const dist = this.activeHandler.dropResult ? this.activeHandler.dropResult.distance : 0;
            let grade = 'C';
            if (dist <= 8 && fuelLeft >= 40) grade = 'S';
            else if (dist <= 15 && fuelLeft >= 25) grade = 'A';
            else if (dist <= 25) grade = 'B';
            const summary = 'DROP ' + Math.round(dist) + ' m from target · fuel ' + Math.round(fuelLeft) + '% · time ' + this.elapsedTime.toFixed(0) + ' s · GRADE ' + grade;
            this._finish(true, grade, fuelLeft, summary, summary);
          }
        } else {
          this._returnSettleTimer = 0;
        }
      }
    } else if (this.currentMission.type === 'islandHop' && this.activeHandler) {
      this.activeHandler.update(step, state, ev, gearInfo);
      if (this.activeHandler.isComplete()) {
        const td = this.activeHandler.getTouchdownGrade() || { grade: 'B', verticalSpeed: 2.0, centerlineOffset: 5 };
        // Combine touchdown grade with fuel economy
        let grade = td.grade;
        if (grade === 'S' && fuelLeft < 15) grade = 'A';
        if (grade === 'A' && fuelLeft < 8) grade = 'B';
        const vsStr = (td.verticalSpeed || 0).toFixed(1);
        const offStr = Math.round(td.centerlineOffset || 0);
        const summary = 'TOUCHDOWN ' + vsStr + ' m/s · centerline ' + offStr + ' m · fuel ' + Math.round(fuelLeft) + '% · GRADE ' + grade;
        this._finish(true, grade, fuelLeft, summary, summary);
      }
    }
  }

  getObjectiveText() {
    if (!this.currentMission || this.phase === 'idle') {
      return 'FREE FLIGHT';
    }
    if (!this.activeHandler) {
      return this.currentMission.name;
    }
    if (this.currentMission.type === 'ringCourse') {
      return this.activeHandler.getProgressText(this.timeRemaining);
    }
    if (this.currentMission.type === 'supplyDrop') {
      return this.activeHandler.getObjectiveText(this._lastState && this._lastState.position);
    }
    if (this.currentMission.type === 'islandHop') {
      return this.activeHandler.getObjectiveText(this._lastState && this._lastState.position);
    }
    return this.currentMission.name;
  }

  getTargetPosition() {
    if (!this.isActive() || !this.activeHandler || typeof this.activeHandler.getTargetPosition !== 'function') {
      return null;
    }
    return this.activeHandler.getTargetPosition();
  }

  isActive() {
    return this.phase === 'flying' && !!this.currentMission;
  }

  getResult() {
    return this.result;
  }

  _disposeActive() {
    if (this.activeHandler && typeof this.activeHandler.dispose === 'function') {
      this.activeHandler.dispose();
    }
    this.activeHandler = null;
  }

  reset() {
    if (this.currentMission) {
      this.startMission(this.currentMission.id);
    } else {
      this.startFreeFlight();
    }
  }
}

window.TW = window.TW || {};
TW.MissionDirector = MissionDirector;
