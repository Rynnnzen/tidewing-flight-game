function buildTidewingModel() {
  // Low-poly flat-shaded Tidewing T-2 single-engine high-wing island mail plane.
  // Local axes: nose = -Z, right = +X, up = +Y. Wheel bottoms sit at y = -1.50 (matches FlightDynamics.CONSTANTS.gearHeight).
  const group = new THREE.Group();
  group.name = 'tidewing_T2';
  group.rotation.order = 'YXZ';

  const matOrange = new THREE.MeshLambertMaterial({ color: 0xe86c2c, flatShading: true });
  const matCream = new THREE.MeshLambertMaterial({ color: 0xf7ebd2, flatShading: true });
  const matPlum = new THREE.MeshLambertMaterial({ color: 0x3b223d, flatShading: true });
  const matDark = new THREE.MeshLambertMaterial({ color: 0x26232e, flatShading: true });
  const matSteel = new THREE.MeshLambertMaterial({ color: 0x6f7482, flatShading: true });
  const matTip = new THREE.MeshLambertMaterial({ color: 0xffd15c, flatShading: true });
  const matGlass = new THREE.MeshLambertMaterial({
    color: 0x1b263b,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    flatShading: true,
  });

  // ---- Fuselage (cabin + tapered nose cowling + tapered tailboom) ----
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 2.3), matOrange);
  cabinFloor.position.set(0, -0.30, -0.45);
  group.add(cabinFloor);

  // Lower side walls of the cockpit (leave upper front open for cockpit visibility)
  const sideGeo = new THREE.BoxGeometry(0.10, 0.52, 2.15);
  const leftWall = new THREE.Mesh(sideGeo, matCream);
  leftWall.position.set(-0.63, 0.14, -0.45);
  const rightWall = new THREE.Mesh(sideGeo, matCream);
  rightWall.position.set(0.63, 0.14, -0.45);
  group.add(leftWall, rightWall);

  // Cabin roof & rear bulkhead
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 2.1), matCream);
  cabinRoof.position.set(0, 0.78, -0.40);
  group.add(cabinRoof);

  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.15, 0.25), matOrange);
  rearBulkhead.position.set(0, 0.14, 0.62);
  group.add(rearBulkhead);

  // Windshield corner pillars (thin so cockpit camera has an unobstructed forward view)
  const pillarGeo = new THREE.BoxGeometry(0.06, 0.78, 0.06);
  const leftPillar = new THREE.Mesh(pillarGeo, matPlum);
  leftPillar.position.set(-0.62, 0.45, -1.44);
  leftPillar.rotation.x = -0.34;
  const rightPillar = new THREE.Mesh(pillarGeo, matPlum);
  rightPillar.position.set(0.62, 0.45, -1.44);
  rightPillar.rotation.x = -0.34;
  group.add(leftPillar, rightPillar);

  // Slanted windshield glass (front-side only so inside view stays crisp)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.76), matGlass);
  windshield.position.set(0, 0.46, -1.46);
  windshield.rotation.x = -0.34;
  windshield.rotation.y = Math.PI;
  group.add(windshield);

  // Side cockpit windows
  const sideWinGeo = new THREE.PlaneGeometry(1.75, 0.42);
  const leftWin = new THREE.Mesh(sideWinGeo, matGlass);
  leftWin.position.set(-0.69, 0.52, -0.45);
  leftWin.rotation.y = -Math.PI / 2;
  const rightWin = new THREE.Mesh(sideWinGeo, matGlass);
  rightWin.position.set(0.69, 0.52, -0.45);
  rightWin.rotation.y = Math.PI / 2;
  group.add(leftWin, rightWin);

  // Nose engine cowling (tapered cylinder along Z)
  const cowlingGeo = new THREE.CylinderGeometry(0.46, 0.72, 1.85, 8);
  cowlingGeo.rotateX(Math.PI / 2);
  const cowling = new THREE.Mesh(cowlingGeo, matOrange);
  cowling.position.set(0, -0.10, -2.42);
  cowling.scale.set(1.02, 0.92, 1.0);
  group.add(cowling);

  // Cowling top stripe & air intake
  const cowlStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.55), matPlum);
  cowlStripe.position.set(0, 0.36, -2.35);
  cowlStripe.rotation.x = 0.14;
  group.add(cowlStripe);

  const intake = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.25), matDark);
  intake.position.set(0, -0.34, -3.28);
  group.add(intake);

  // Rear tapered tailboom
  const tailGeo = new THREE.CylinderGeometry(0.24, 0.70, 3.25, 8);
  tailGeo.rotateX(Math.PI / 2);
  const tailBoom = new THREE.Mesh(tailGeo, matCream);
  tailBoom.position.set(0, 0.02, 2.24);
  tailBoom.scale.set(0.95, 1.05, 1.0);
  group.add(tailBoom);

  // Orange mail-post stripe along the tailboom
  const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 2.85), matOrange);
  tailStripe.position.set(0, 0.02, 2.08);
  tailStripe.scale.set(0.9, 1, 1);
  group.add(tailStripe);

  // ---- High Wing + Wingtips + Struts ----
  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.18, 1.62), matCream);
  mainWing.position.set(0, 0.92, -0.45);
  group.add(mainWing);

  // Wing accent stripe and orange wingtips
  const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.20, 0.32), matOrange);
  wingStripe.position.set(0, 0.925, -0.92);
  group.add(wingStripe);

  const tipGeo = new THREE.BoxGeometry(0.55, 0.17, 1.56);
  const leftTip = new THREE.Mesh(tipGeo, matOrange);
  leftTip.position.set(-5.55, 0.94, -0.45);
  leftTip.rotation.z = -0.06;
  const rightTip = new THREE.Mesh(tipGeo, matOrange);
  rightTip.position.set(5.55, 0.94, -0.45);
  rightTip.rotation.z = 0.06;
  group.add(leftTip, rightTip);

  // Wing struts (from lower fuselage to mid-wing)
  const strutGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.65, 6);
  const leftStrut = new THREE.Mesh(strutGeo, matPlum);
  leftStrut.position.set(-1.62, 0.22, -0.55);
  leftStrut.rotation.z = -0.94;
  const rightStrut = new THREE.Mesh(strutGeo, matPlum);
  rightStrut.position.set(1.62, 0.22, -0.55);
  rightStrut.rotation.z = 0.94;
  group.add(leftStrut, rightStrut);

  // ---- Empennage (Horizontal + Vertical Stabilizer) ----
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.12, 1.05), matCream);
  hStab.position.set(0, 0.26, 3.55);
  group.add(hStab);

  const elevator = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.10, 0.34), matOrange);
  elevator.position.set(0, 0.26, 4.12);
  group.add(elevator);

  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.58, 1.15), matOrange);
  vFin.position.set(0, 0.98, 3.55);
  group.add(vFin);

  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.50, 0.38), matCream);
  rudder.position.set(0, 0.96, 4.18);
  group.add(rudder);

  // ---- Landing Gear (2 main wheels + 1 tail wheel, bottoms at y = -1.50) ----
  const gearGroup = new THREE.Group();
  const mainWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  mainWheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const legGeo = new THREE.BoxGeometry(0.10, 1.05, 0.14);

  for (let i = -1; i <= 1; i += 2) {
    const leg = new THREE.Mesh(legGeo, matSteel);
    leg.position.set(i * 0.86, -0.82, -0.88);
    leg.rotation.z = i * 0.42;
    gearGroup.add(leg);

    const wheel = new THREE.Mesh(mainWheelGeo, matDark);
    wheel.position.set(i * 1.12, -1.18, -0.88);
    gearGroup.add(wheel);

    const hub = new THREE.Mesh(hubGeo, matCream);
    hub.position.set(i * 1.12, -1.18, -0.88);
    gearGroup.add(hub);
  }

  // Tailwheel
  const tailLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.22, 6), matSteel);
  tailLeg.position.set(0, -0.72, 3.45);
  tailLeg.rotation.x = 0.25;
  gearGroup.add(tailLeg);

  const tailWheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10);
  tailWheelGeo.rotateZ(Math.PI / 2);
  const tailWheel = new THREE.Mesh(tailWheelGeo, matDark);
  tailWheel.position.set(0, -1.32, 3.60);
  gearGroup.add(tailWheel);
  group.add(gearGroup);

  // ---- Propeller (2 blades + spinner + spin blur disc) ----
  const propeller = new THREE.Group();
  propeller.name = 'propeller';
  propeller.position.set(0, -0.08, -3.42);

  const spinnerGeo = new THREE.ConeGeometry(0.24, 0.48, 10);
  spinnerGeo.rotateX(-Math.PI / 2);
  const spinner = new THREE.Mesh(spinnerGeo, matCream);
  spinner.position.z = -0.20;
  propeller.add(spinner);

  const bladeGeo = new THREE.BoxGeometry(0.16, 1.05, 0.04);
  const tipBladeGeo = new THREE.BoxGeometry(0.16, 0.16, 0.045);
  for (let s = -1; s <= 1; s += 2) {
    const blade = new THREE.Mesh(bladeGeo, matDark);
    blade.position.set(0, s * 0.56, -0.04);
    blade.rotation.y = s * 0.22;
    propeller.add(blade);

    const bTip = new THREE.Mesh(tipBladeGeo, matTip);
    bTip.position.set(0, s * 1.04, -0.04);
    bTip.rotation.y = s * 0.22;
    propeller.add(bTip);
  }

  const blurDiscMat = new THREE.MeshBasicMaterial({
    color: 0xffe4c4,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(1.12, 20), blurDiscMat);
  blurDisc.position.z = -0.04;
  propeller.add(blurDisc);

  group.add(propeller);

  // Cockpit interior backrest & dashboard frame
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.14), matPlum);
  seatBack.position.set(0, 0.08, 0.12);
  group.add(seatBack);

  const dashHood = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.34), matDark);
  dashHood.position.set(0, 0.26, -1.24);
  group.add(dashHood);

  let currentRpm = 700;

  function setPropellerSpeed(rpm) {
    currentRpm = Math.max(0, Number(rpm) || 0);
    const norm = Math.min(1, Math.max(0, (currentRpm - 900) / 1400));
    blurDiscMat.opacity = norm * 0.22;
  }

  function update(dt) {
    // Convert RPM to rad/s (visual cap avoids aliasing strobe while still feeling fast)
    const visualRpm = Math.min(currentRpm, 900) + Math.max(0, currentRpm - 900) * 0.25;
    propeller.rotation.z += (visualRpm / 60) * Math.PI * 2 * dt;
  }

  return {
    group,
    propeller,
    setPropellerSpeed,
    update,
    cockpitAnchor: new THREE.Vector3(0, 0.38, -0.42),
    panelAnchor: new THREE.Vector3(0, 0.02, -1.16),
  };
}

window.TW = window.TW || {};
TW.buildTidewingModel = buildTidewingModel;
