class PhotoMode {
  // Hash-driven deterministic screenshot presets (#shot=cover|cockpit|drop|debrief).
  // Positions the aircraft, mission props, camera, and HUD, runs a short warmup, then freezes the loop.
  constructor(game) {
    this.game = game;
    this.activePreset = null;
    this.frozen = false;
    this._warmupTime = 0;
    this._warmupFrames = 0;
    this._warmupTargetTime = 1.2;
    this._warmupMinFrames = 10;
    this._cameraOverride = null;
    this._hudLock = null;
  }

  static parseHash(hashStr) {
    const raw = hashStr !== undefined ? hashStr : (window.location ? window.location.hash : '');
    const m = String(raw || '').match(/shot=([a-zA-Z0-9_-]+)/);
    return m ? m[1].toLowerCase() : null;
  }

  applyPreset(name) {
    const preset = String(name || '').toLowerCase();
    if (preset !== 'cover' && preset !== 'cockpit' && preset !== 'drop' && preset !== 'debrief') {
      return false;
    }

    const g = this.game;
    if (!g) return false;

    this.activePreset = preset;
    this.frozen = false;
    this._warmupTime = 0;
    this._warmupFrames = 0;
    this._cameraOverride = null;
    this._hudLock = null;
    window.__TIDEWING_SHOT_READY = false;

    g.loop.paused = false;
    g.engineAudio.stop();
    g.hud.clearMessage();

    if (preset === 'cover') {
      this._setupCover();
    } else if (preset === 'cockpit') {
      this._setupCockpit();
    } else if (preset === 'drop') {
      this._setupDrop();
    } else if (preset === 'debrief') {
      this._setupDebrief();
    }

    this._syncVisuals(0.016);
    return true;
  }

  _setupCover() {
    const g = this.game;
    g.launchMission(1);
    g.engineAudio.stop();
    g.hud.clearMessage();
    g.state.cameraMode = 'chase';
    g.state.mode = 'flying';
    g.state.paused = false;
    g.menuScreens.hideAll();
    g.hud.setVisible(true);

    // Mark rings 0..3 passed and highlight Ring 6 ahead so Sela Island + Bay Strip + Lighthouse frame the background
    const handler = g.missionDirector.activeHandler;
    if (handler && handler.rings && handler.rings.length >= 7) {
      for (let i = 0; i < handler.rings.length; i++) {
        const r = handler.rings[i];
        if (i < 4) {
          r.passed = true;
          r.torus.material = handler._matPassed;
          r.inner.visible = false;
        } else if (i === 6) {
          r.torus.material = handler._matActive;
          r.inner.visible = true;
        }
      }
      handler.currentIndex = 6;
    }

    // Place Tidewing T-2 banked gracefully on approach to Ring 6 (280, 76, 560) looking NW toward Sela Island & Bay Strip
    const dyn = g.dynamics;
    dyn.onGround = false;
    dyn.position.set(362, 83, 632);
    dyn.heading = (312 * Math.PI) / 180;
    dyn.pitch = -0.02;
    dyn.roll = -0.34;
    dyn.gamma = -0.02;
    dyn.speed = 54;
    dyn.throttle = 0.78;
    dyn.propRpm = 1980;
    dyn.verticalSpeed = -1.1;
    dyn.isStalled = false;
    dyn.stallWarning = false;
    g.input.axes.throttle = 0.78;
    g.fuel.reset(76);
    g.damage.reset();

    // Position chase camera slightly high-left behind aircraft so aircraft sits in lower-center third with golden ring & island ahead
    this._cameraOverride = {
      pos: new THREE.Vector3(375.5, 89.2, 643.8),
      lookAt: new THREE.Vector3(280, 76, 560),
      fov: 62,
    };
    this._hudLock = {
      objective: 'RING 4/8, 0:41',
      targetDistance: 112,
    };
  }

  _setupCockpit() {
    const g = this.game;
    g.launchMission(3);
    g.engineAudio.stop();
    g.hud.clearMessage();
    g.state.cameraMode = 'cockpit';
    g.state.mode = 'flying';
    g.state.paused = false;
    g.menuScreens.hideAll();
    g.hud.setVisible(true);

    // Final approach to Hill Strip (Runway 25, heading 250 deg, 3 deg upslope)
    const hill = g.runways.hill;
    const approachPos = hill.pointAt(-560, 0, 56);
    const dyn = g.dynamics;
    dyn.onGround = false;
    dyn.position.copy(approachPos);
    dyn.heading = hill.headingRad;
    dyn.pitch = -0.11;
    dyn.roll = 0.015;
    dyn.gamma = -0.075;
    dyn.speed = 41;
    dyn.throttle = 0.44;
    dyn.flap = 1;
    dyn.flapPos = 1;
    dyn.propRpm = 1480;
    dyn.verticalSpeed = -2.2;
    dyn.isStalled = false;
    dyn.stallWarning = false;
    g.input.axes.throttle = 0.44;
    g.fuel.reset(38);
    g.damage.reset();

    this._hudLock = {
      objective: 'LAND: Hill Strip, 1.2 km',
      targetDistance: null,
    };
  }

  _setupDrop() {
    const g = this.game;
    g.launchMission(2);
    g.engineAudio.stop();
    g.hud.clearMessage();
    g.state.cameraMode = 'chase';
    g.state.mode = 'flying';
    g.state.paused = false;
    g.menuScreens.hideAll();
    g.hud.setVisible(true);

    const handler = g.missionDirector.activeHandler;
    const dz = handler ? handler.dropZone : { x: -1240, y: 8, z: 1290 };

    // Aircraft banking just past Camar Reef drop zone at ~58 m altitude, half fuel
    const dyn = g.dynamics;
    dyn.onGround = false;
    dyn.position.set(dz.x + 26, dz.y + 46, dz.z - 28);
    dyn.heading = (225 * Math.PI) / 180;
    dyn.pitch = 0.03;
    dyn.roll = 0.28;
    dyn.gamma = 0.02;
    dyn.speed = 46;
    dyn.throttle = 0.65;
    dyn.propRpm = 1780;
    dyn.verticalSpeed = 0.9;
    dyn.isStalled = false;
    dyn.stallWarning = false;
    g.input.axes.throttle = 0.65;
    g.fuel.reset(50);
    g.damage.reset();

    // Medicine crate + orange parachute descending toward the red-and-white bullseye target
    if (handler) {
      handler.crateDropped = true;
      handler.crateLanded = false;
      handler.phase = 'falling';
      handler.cratePosition.set(dz.x + 10, dz.y + 24, dz.z - 8);
      handler.crateVelocity.set(-1.2, -6.8, 1.0);
      if (handler._crateGroup) {
        handler._crateGroup.position.copy(handler.cratePosition);
        handler._crateGroup.visible = true;
      }
      if (handler._chuteMesh) {
        handler._chuteMesh.visible = true;
      }
    }

    // Elevated side-top chase camera framing aircraft, falling parachute crate, and red-and-white bullseye
    this._cameraOverride = {
      pos: new THREE.Vector3(dz.x + 48, dz.y + 59, dz.z - 52),
      lookAt: new THREE.Vector3(dz.x + 6, dz.y + 18, dz.z - 4),
      fov: 60,
    };
    this._hudLock = {
      objective: 'DROP: 38 m from target',
      targetDistance: null,
    };
  }

  _setupDebrief() {
    const g = this.game;
    g.launchFreeFlight();
    g.engineAudio.stop();
    g.hud.clearMessage();

    // Parked cleanly on Bay Strip (home runway)
    const home = g.runways.home;
    const gearH = TW.FlightDynamics.CONSTANTS.gearHeight;
    const parkPos = home.pointAt(25, 2, gearH);

    const dyn = g.dynamics;
    dyn.reset(parkPos, home.headingRad);
    dyn.onGround = true;
    dyn.speed = 0;
    dyn.throttle = 0;
    dyn.propRpm = 720;
    g.input.axes.throttle = 0;
    g.fuel.reset(31);
    g.damage.reset();

    g.state.mode = 'debrief';
    g.state.paused = false;
    g.state.cameraMode = 'chase';
    g.hud.setVisible(true);

    // Flattering 3/4 view of parked Tidewing T-2 on Bay Strip with stilt houses & dusk sky behind
    const camPos = home.pointAt(46, 15, 5.2);
    const lookPt = home.pointAt(25, 2, 1.8);
    this._cameraOverride = {
      pos: camPos,
      lookAt: lookPt,
      fov: 58,
    };

    g.menuScreens.showDebrief({
      success: true,
      grade: 'A',
      missionId: 3,
      missionName: 'Mail to Hill Strip',
      summaryLine: 'TOUCHDOWN 1.4 m/s · centerline 2 m · fuel 31% · GRADE A',
      detail: 'TOUCHDOWN 1.4 m/s · centerline 2 m · fuel 31% · GRADE A',
    });
  }

  _syncVisuals(dt) {
    const g = this.game;
    const dyn = g.dynamics;

    g.aircraftModel.group.position.copy(dyn.position);
    g.aircraftModel.group.rotation.set(dyn.pitch, -dyn.heading, -dyn.roll);
    g.aircraftModel.setPropellerSpeed(dyn.propRpm);
    g.aircraftModel.update(dt);

    if (this._cameraOverride) {
      g.camera.position.copy(this._cameraOverride.pos);
      g.camera.up.set(0, 1, 0);
      g.camera.lookAt(this._cameraOverride.lookAt);
      if (this._cameraOverride.fov && g.camera.fov !== this._cameraOverride.fov) {
        g.camera.fov = this._cameraOverride.fov;
        g.camera.updateProjectionMatrix();
      }
    } else if (g.state.cameraMode === 'cockpit') {
      g.cockpitCamera.update(dt, dyn.position, dyn.heading, dyn.pitch, dyn.roll);
    }

    if (this._hudLock) {
      g.state.objective = this._hudLock.objective;
      g.hud.setObjective(this._hudLock.objective, '');
    }
  }

  update(dt) {
    if (!this.activePreset || this.frozen) return;

    const step = dt || 0.016;
    const g = this.game;
    this._warmupTime += step;
    this._warmupFrames += 1;

    // Keep pose, camera, and locked HUD objective steady during warmup animation
    if (this.activePreset === 'drop' && g.missionDirector.activeHandler) {
      const h = g.missionDirector.activeHandler;
      if (h._crateGroup) {
        h._crateGroup.position.copy(h.cratePosition);
        h._crateGroup.rotation.z = Math.sin(this._warmupTime * 2.6) * 0.12;
      }
    }

    this._syncVisuals(step);

    // Freeze simulation loop once warmup has rendered stable frames
    if (this._warmupTime >= this._warmupTargetTime && this._warmupFrames >= this._warmupMinFrames) {
      this.frozen = true;
      g.loop.paused = true;
      // Render one final crisp frame with locked HUD state
      const flightState = g.dynamics.getState();
      const hudState = Object.assign({}, flightState, {
        fuel: g.fuel.fuel,
        damage: g.damage.damage,
        crashed: false,
        cameraMode: g.state.cameraMode,
        objective: this._hudLock ? this._hudLock.objective : g.state.objective,
        targetDistance: this._hudLock ? this._hudLock.targetDistance : null,
      });
      g.instrumentPanel.update(0.016, hudState);
      g.hud.update(hudState, 0.016);
      g.miniMap.update(flightState.position, g.state.targetPosition, flightState.heading);
      g.sky.follow(g.camera.position);
      g.renderer.render(g.scene, g.camera);
      window.__TIDEWING_SHOT_READY = true;
    }
  }
}

window.TW = window.TW || {};
TW.PhotoMode = PhotoMode;
