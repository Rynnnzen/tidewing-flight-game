function main() {
  // Bootstrap: renderer, scene, camera, world, Tidewing T-2 aircraft + systems,
  // missions, menu screens, crash effects, synthesized audio, HUD, minimap, and 120 Hz loop.
  if (!window.THREE) {
    showFatal('Three.js failed to load (vendor/three.min.js).');
    return;
  }
  const canvas = document.getElementById('game-canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (err) {
    showFatal('WebGL is not available in this browser.');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 14000);

  // ---- world ----
  const sky = TW.buildSky(scene);
  const terrain = TW.buildIslandTerrain(1126);
  scene.add(terrain.mesh);
  const ocean = TW.buildOcean();
  scene.add(ocean.mesh);
  const windField = TW.createWindField ? TW.createWindField() : null;
  const props = TW.scatterProps ? TW.scatterProps(scene, terrain) : null;
  const clouds = TW.buildCloudLayer ? TW.buildCloudLayer(windField) : null;
  if (clouds && clouds.group) {
    scene.add(clouds.group);
  }

  const runways = {};
  const sites = TW.RUNWAY_SITES;
  for (const key in sites) {
    const s = sites[key];
    runways[key] = TW.buildRunway({
      position: { x: s.x, y: s.y, z: s.z },
      heading: s.heading,
      pitch: s.pitch,
      length: s.length,
      width: s.width,
      number: s.number,
    });
    runways[key].site = s;
    scene.add(runways[key].group);
  }

  // ---- aircraft, systems, cockpit instrument panel ----
  const home = runways.home;
  const gearHeight = TW.FlightDynamics.CONSTANTS.gearHeight;
  const startPos = home.pointAt(-home.length / 2 + 60, 0, gearHeight);
  const startHeading = home.headingRad;

  const aircraftModel = TW.buildTidewingModel();
  scene.add(aircraftModel.group);

  const instrumentPanel = new TW.InstrumentPanel();
  instrumentPanel.attachToAircraft(aircraftModel.group, aircraftModel.panelAnchor);

  const dynamics = new TW.FlightDynamics(startPos, startHeading);
  const landingGear = new TW.LandingGear(runways);
  const fuel = new TW.FuelSystem(100);
  const damage = new TW.DamageModel();

  function syncAircraftMesh() {
    aircraftModel.group.position.copy(dynamics.position);
    aircraftModel.group.rotation.set(dynamics.pitch, -dynamics.heading, -dynamics.roll);
    aircraftModel.setPropellerSpeed(dynamics.propRpm);
  }
  syncAircraftMesh();

  // ---- cameras, input, HUD, minimap ----
  const chaseCamera = new TW.ChaseCamera(camera);
  chaseCamera.snap(dynamics.position, dynamics.heading);
  const cockpitCamera = new TW.CockpitCamera(camera, new THREE.Vector3(0, 0.42, -0.44), { pitchOffset: -0.04 });

  const input = new TW.InputController(window);
  input.attachCanvas(canvas);
  const hud = new TW.HudOverlay();
  const miniMap = new TW.MiniMap(document.getElementById('minimap'), terrain);

  // ---- missions, effects, audio, menus ----
  const missionDirector = new TW.MissionDirector(scene, terrain, runways);
  const crashEffects = new TW.CrashEffects(scene);
  const engineAudio = new TW.EngineAudio();

  const FREE_FLIGHT_OBJECTIVE = 'FREE FLIGHT';
  const state = {
    mode: 'menu', // 'menu' | 'briefing' | 'flying' | 'debrief'
    paused: false,
    missionId: 0,
    cameraMode: 'chase',
    orbit: 0,
    objective: FREE_FLIGHT_OBJECTIVE,
    targetPosition: null,
    flapWarnCooldown: 0,
    crashTriggered: false,
    debriefPending: null,
    debriefDelay: 0,
    _prevBDown: false,
  };

  function resetAircraft(fuelAmount) {
    const pos = home.pointAt(-home.length / 2 + 60, 0, gearHeight);
    dynamics.reset(pos, home.headingRad);
    fuel.reset(fuelAmount !== undefined ? fuelAmount : 100);
    damage.reset();
    crashEffects.reset();
    input.axes.throttle = 0;
    state.flapWarnCooldown = 0;
    state.crashTriggered = false;
    state.debriefPending = null;
    state.debriefDelay = 0;
    state._prevBDown = false;
    syncAircraftMesh();
    chaseCamera.snap(dynamics.position, dynamics.heading);
    hud.clearMessage();
  }

  function launchMission(missionId) {
    const m = missionDirector.getMission(missionId);
    if (!m) {
      launchFreeFlight();
      return;
    }
    resetAircraft(m.fuelStart);
    missionDirector.startMission(m.id);
    state.missionId = m.id;
    state.mode = 'flying';
    state.paused = false;
    state.objective = missionDirector.getObjectiveText();
    state.targetPosition = missionDirector.getTargetPosition();
    menuScreens.hideAll();
    hud.setVisible(true);
    hud.setObjective(state.objective, '');
    hud.showMessage('CLEARED FOR TAKEOFF', 2.8, false);
    chaseCamera.snap(dynamics.position, dynamics.heading);
    engineAudio.start();
  }

  function launchFreeFlight() {
    resetAircraft(100);
    missionDirector.startFreeFlight();
    state.missionId = 0;
    state.mode = 'flying';
    state.paused = false;
    state.objective = FREE_FLIGHT_OBJECTIVE;
    state.targetPosition = null;
    menuScreens.hideAll();
    hud.setVisible(true);
    hud.setObjective(state.objective, '');
    hud.showMessage('CLEARED FOR TAKEOFF', 2.8, false);
    chaseCamera.snap(dynamics.position, dynamics.heading);
    engineAudio.start();
  }

  function returnToTitle() {
    missionDirector.startFreeFlight();
    resetAircraft(100);
    state.missionId = 0;
    state.mode = 'menu';
    state.paused = false;
    state.objective = FREE_FLIGHT_OBJECTIVE;
    state.targetPosition = null;
    hud.setVisible(false);
    hud.clearMessage();
    menuScreens.showTitle();
    engineAudio.stop();
  }

  const menuScreens = new TW.MenuScreens({
    onSelectMission: function (id) {
      const m = missionDirector.selectMission(id);
      if (m) {
        state.missionId = m.id;
        state.mode = 'briefing';
        menuScreens.showBriefing(m);
        engineAudio.start();
      }
    },
    onStartFreeFlight: function () {
      launchFreeFlight();
    },
    onLaunchMission: function (mission) {
      if (mission && mission.id) {
        launchMission(mission.id);
      } else {
        launchFreeFlight();
      }
    },
    onResume: function () {
      if (state.mode === 'flying') {
        state.paused = false;
        menuScreens.hideAll();
        hud.clearMessage();
        engineAudio.start();
      }
    },
    onRestart: function () {
      if (state.missionId > 0) {
        launchMission(state.missionId);
      } else {
        launchFreeFlight();
      }
    },
    onReturnTitle: function () {
      returnToTitle();
    },
  }, missionDirector.getCatalog());

  missionDirector.onEvent = function (type, payload) {
    if (type === 'ringPassed') {
      engineAudio.playRingChime();
      hud.showMessage('RING ' + (payload.index + 1) + '/' + payload.total + '!', 1.5, false);
    } else if (type === 'crateLanded') {
      hud.showMessage(payload.message, 4.0, !payload.hit);
    } else if (type === 'missionEnd') {
      state.debriefPending = payload;
      state.debriefDelay = damage.crashed ? 1.4 : 0.0;
    }
  };

  menuScreens.showTitle();
  hud.setVisible(false);

  function triggerCrashNow() {
    if (state.crashTriggered) return;
    state.crashTriggered = true;
    crashEffects.triggerCrash(dynamics.position, damage.crashReason);
    engineAudio.playCrash();
    hud.showMessage(crashEffects.crashMessage + ' (Press R)', 0, true);
  }

  function update(dt) {
    if (photoMode && photoMode.activePreset) {
      return;
    }
    input.update(dt);
    const f = input.flags;
    const bDown = input.isDown('KeyB');
    const bPressed = bDown && !state._prevBDown;
    state._prevBDown = bDown;

    if (f.pauseToggle && state.mode === 'flying') {
      state.paused = !state.paused;
      if (state.paused) {
        menuScreens.showPause();
        engineAudio.stop();
      } else {
        menuScreens.hideAll();
        engineAudio.start();
      }
    }

    if (f.cameraToggle && state.mode === 'flying' && !state.paused) {
      state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
      if (state.cameraMode === 'chase') {
        chaseCamera.snap(dynamics.position, dynamics.heading);
        hud.showMessage('CHASE VIEW', 1.4, false);
      } else {
        hud.showMessage('COCKPIT VIEW', 1.4, false);
      }
    }

    if (f.resetPressed && (state.mode === 'flying' || state.mode === 'debrief') && !state.paused) {
      if (state.missionId > 0) {
        launchMission(state.missionId);
      } else {
        resetAircraft(100);
        hud.showMessage('RESET AT BAY STRIP', 2.5, false);
      }
      return;
    }

    if (state.mode !== 'flying' || state.paused) return;

    if (state.debriefPending) {
      state.debriefDelay -= dt;
      if (state.debriefDelay <= 0) {
        const res = state.debriefPending;
        state.debriefPending = null;
        state.mode = 'debrief';
        engineAudio.stop();
        menuScreens.showDebrief(res);
      }
      return;
    }

    if (state.flapWarnCooldown > 0) state.flapWarnCooldown -= dt;

    // Drive FlightDynamics hooks from fuel & damage systems
    dynamics.controlFactor = damage.getControlFactor();
    dynamics.engineEnabled = !fuel.isEmpty() && !damage.crashed;
    dynamics.flapLocked = damage.flapDamaged;
    dynamics.disabled = damage.crashed;

    dynamics.update(dt, input, terrain);
    const gearInfo = landingGear.update(dt, dynamics, terrain, input);

    if (!damage.crashed) {
      fuel.burnFuel(dt, dynamics.engineEnabled ? dynamics.throttle : 0);
      fuel.refuel(dt, dynamics.onGround, dynamics.speed, gearInfo && gearInfo.onRunway);

      const flapDmg = damage.applyFlapDamage(dynamics.speed, dynamics.flapPos > 0.3, dt);
      if (flapDmg > 0 && state.flapWarnCooldown <= 0 && !damage.crashed) {
        hud.showMessage('FLAP OVERSPEED!', 2.0, true);
        state.flapWarnCooldown = 2.2;
      }
    }

    if (dynamics.events.crash && !damage.crashed) {
      damage.applyCrash(dynamics.events.crash);
    } else if (dynamics.events.touchdown) {
      const td = dynamics.events.touchdown;
      damage.applyImpactDamage(td.verticalSpeed);
      if (!damage.crashed) {
        engineAudio.playTouchdown();
        if (gearInfo && gearInfo.touchdownGrade) {
          hud.showMessage(gearInfo.touchdownGrade.text, 4.0, gearInfo.touchdownGrade.grade === 'C');
        }
      }
    } else if (dynamics.events.liftoff) {
      hud.showMessage('AIRBORNE', 1.8, false);
    }

    if (damage.crashed) {
      triggerCrashNow();
    }

    // Supply drop trigger (Mission 2): B key while airborne, or Space (dropPressed)
    if (
      missionDirector.isActive() &&
      missionDirector.currentMission &&
      missionDirector.currentMission.type === 'supplyDrop' &&
      !damage.crashed &&
      (f.dropPressed || (!dynamics.onGround && bPressed))
    ) {
      const cg = Math.cos(dynamics.gamma);
      const v = dynamics.speed;
      const vel = {
        x: v * cg * Math.sin(dynamics.heading),
        y: v * Math.sin(dynamics.gamma),
        z: -v * cg * Math.cos(dynamics.heading),
      };
      const dropAttempt = missionDirector.triggerDrop(dynamics.position, vel);
      if (dropAttempt) {
        hud.showMessage(dropAttempt.ok ? dropAttempt.message : dropAttempt.reason, 2.6, !dropAttempt.ok);
      }
    }

    // Mission update
    const flightState = dynamics.getState();
    const missionState = Object.assign({}, flightState, {
      fuel: fuel.fuel,
      damage: damage.damage,
      crashed: damage.crashed,
      crashReason: damage.crashReason,
    });
    missionDirector.update(dt, missionState, dynamics.events, gearInfo);

    state.objective = missionDirector.getObjectiveText();
    state.targetPosition = missionDirector.getTargetPosition();

    syncAircraftMesh();
  }

  function render(alpha, frameDt) {
    if (photoMode && photoMode.frozen) {
      return;
    }
    aircraftModel.update(frameDt);
    ocean.update(frameDt, camera.position);
    sky.update(frameDt);
    if (windField) windField.update(frameDt);
    if (props) props.update(frameDt);
    if (clouds) clouds.update(frameDt, windField);
    crashEffects.update(frameDt, terrain);

    if (photoMode && photoMode.activePreset) {
      photoMode.update(frameDt);
      if (photoMode.frozen) {
        return;
      }
    } else if (state.mode === 'menu' || state.mode === 'briefing') {
      state.orbit += frameDt * 0.14;
      const r = 24;
      const p = dynamics.position;
      camera.position.set(p.x + Math.cos(state.orbit) * r, p.y + 6.5, p.z + Math.sin(state.orbit) * r);
      camera.up.set(0, 1, 0);
      camera.lookAt(p.x, p.y + 1.5, p.z);
    } else if (state.cameraMode === 'cockpit') {
      cockpitCamera.update(frameDt, dynamics.position, dynamics.heading, dynamics.pitch, dynamics.roll);
    } else {
      chaseCamera.update(frameDt, dynamics.position, dynamics.heading, dynamics.speed, terrain);
    }

    // Apply transient crash camera shake
    const shake = crashEffects.getCameraShakeOffset();
    if (shake.x !== 0 || shake.y !== 0 || shake.z !== 0) {
      camera.position.x += shake.x;
      camera.position.y += shake.y;
      camera.position.z += shake.z;
    }

    sky.follow(camera.position);

    // Update synthesized engine/wind/stall audio
    if (state.mode === 'flying' && !state.paused && !damage.crashed) {
      engineAudio.update(
        dynamics.engineEnabled ? dynamics.throttle : 0,
        dynamics.speed,
        dynamics.propRpm,
        (dynamics.isStalled || dynamics.stallWarning) && !dynamics.onGround
      );
    } else {
      engineAudio.update(0, 0, 0, false);
    }

    const flightState = dynamics.getState();
    let targetDistance = null;
    if (state.targetPosition) {
      targetDistance = Math.hypot(
        state.targetPosition.x - flightState.position.x,
        state.targetPosition.z - flightState.position.z
      );
    }
    const hudState = Object.assign({}, flightState, {
      fuel: fuel.fuel,
      damage: damage.damage,
      crashed: damage.crashed,
      cameraMode: state.cameraMode,
      objective: state.objective,
      targetDistance: targetDistance,
    });

    instrumentPanel.update(frameDt, hudState);
    hud.update(hudState, frameDt);
    miniMap.update(flightState.position, state.targetPosition, flightState.heading);

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', function () {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  const loop = new TW.GameLoop(update, render);
  let photoMode = null;
  TW.game = {
    renderer,
    scene,
    camera,
    terrain,
    ocean,
    sky,
    windField,
    props,
    clouds,
    runways,
    input,
    loop,
    state,
    aircraftModel,
    dynamics,
    landingGear,
    fuel,
    damage,
    chaseCamera,
    cockpitCamera,
    instrumentPanel,
    hud,
    miniMap,
    missionDirector,
    menuScreens,
    crashEffects,
    engineAudio,
    launchMission,
    launchFreeFlight,
    returnToTitle,
  };
  if (TW.PhotoMode) {
    photoMode = new TW.PhotoMode(TW.game);
    TW.game.photoMode = photoMode;
    const preset = TW.PhotoMode.parseHash(window.location.hash);
    if (preset) {
      photoMode.applyPreset(preset);
    }
  }
  loop.start();
}

function showFatal(message) {
  const el = document.getElementById('fatal');
  if (el) {
    el.textContent = message;
    el.classList.remove('hidden');
  }
}

window.TW = window.TW || {};
TW.main = main;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
