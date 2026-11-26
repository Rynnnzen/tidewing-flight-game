function buildRunway(options) {
  // Runway mesh with a procedural canvas marking texture. Local axes: forward = -Z, right = +X, up = +Y.
  // options: { position:{x,y,z}, heading (compass degrees), length, width, number ("07"), pitch (degrees, default 0) }
  const opt = options || {};
  const length = opt.length || 600;
  const width = opt.width || 30;
  const heading = opt.heading === undefined ? 0 : opt.heading;
  const pitchDeg = opt.pitch || 0;
  const number = opt.number || '07';
  const p = opt.position || { x: 0, y: 0, z: 0 };
  const position = new THREE.Vector3(p.x, p.y, p.z);
  const headingRad = (heading * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;

  // reciprocal number for the far end, e.g. 07 <-> 25
  const n = parseInt(number, 10);
  const recip = String(((n + 18 - 1) % 36) + 1).padStart(2, '0');

  // ---- procedural marking texture (canvas top = far end, canvas bottom = start threshold) ----
  const ppm = 6.4;
  const cw = Math.round(width * ppm);
  const ch = Math.round(length * ppm);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const g = canvas.getContext('2d');
  const rng = TW.makeRng(n * 131 + 7);
  const X = (xm) => (xm + width / 2) * ppm;      // across (m, right positive) -> px
  const Y = (sm) => ch - sm * ppm;               // along (m from start threshold) -> px

  g.fillStyle = '#2d2c33';
  g.fillRect(0, 0, cw, ch);
  // asphalt speckle and patches
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.10)';
    g.fillRect(rng() * cw, rng() * ch, 1 + rng() * 2, 1 + rng() * 2);
  }
  for (let i = 0; i < 28; i++) {
    g.fillStyle = 'rgba(20,20,26,' + (0.08 + rng() * 0.1) + ')';
    g.fillRect(rng() * cw, rng() * ch, 20 + rng() * 80, 30 + rng() * 140);
  }
  // rubber marks in both touchdown zones
  g.fillStyle = 'rgba(8,8,12,0.22)';
  for (const s0 of [70, length - 190]) {
    g.fillRect(X(-5.5), Y(s0 + 120), 0.9 * ppm, 120 * ppm);
    g.fillRect(X(4.6), Y(s0 + 120), 0.9 * ppm, 120 * ppm);
  }

  const white = '#ecebe0';
  g.fillStyle = white;
  // edge lines
  g.fillRect(X(-width / 2 + 0.7), Y(length - 2), 0.35 * ppm, (length - 4) * ppm);
  g.fillRect(X(width / 2 - 1.05), Y(length - 2), 0.35 * ppm, (length - 4) * ppm);
  // centre line dashes
  for (let s = 75; s < length - 75 - 15; s += 25) {
    g.fillRect(X(-0.25), Y(s + 15), 0.5 * ppm, 15 * ppm);
  }
  // threshold stripes (both ends)
  for (let i = 0; i < 6; i++) {
    const off = 2.2 + i * 2.0;
    for (const sgn of [-1, 1]) {
      const x0 = sgn * off - 0.6;
      g.fillRect(X(x0), Y(21), 1.2 * ppm, 18 * ppm);              // start end
      g.fillRect(X(x0), Y(length - 3), 1.2 * ppm, 18 * ppm);      // far end
    }
  }
  // aiming-point and touchdown-zone bars
  const bars = [[ 130, 3.0, 22, 6.5 ], [ 175, 1.6, 14, 8.0 ], [ 205, 1.6, 14, 8.0 ]];
  for (const b of bars) {
    for (const sgn of [-1, 1]) {
      g.fillRect(X(sgn * b[3] - b[1] / 2), Y(b[0] + b[2]), b[1] * ppm, b[2] * ppm);
      g.fillRect(X(sgn * b[3] - b[1] / 2), Y(length - b[0]), b[1] * ppm, b[2] * ppm);
    }
  }
  // runway numbers: near end upright for the pilot at the start, far end rotated 180 degrees
  const fontPx = Math.round(13 * ppm);
  g.font = 'bold ' + fontPx + 'px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = white;
  g.fillText(number, X(0), Y(40), width * ppm * 0.9);
  g.save();
  g.translate(X(0), Y(length - 40));
  g.rotate(Math.PI);
  g.fillText(recip, 0, 0, width * ppm * 0.9);
  g.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;

  const group = new THREE.Group();
  group.name = 'runway_' + number;

  // gravel / concrete shoulder under the asphalt
  const shoulderGeo = new THREE.PlaneGeometry(width + 14, length + 36);
  shoulderGeo.rotateX(-Math.PI / 2);
  const shoulder = new THREE.Mesh(shoulderGeo, new THREE.MeshLambertMaterial({
    color: 0x8d8272, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  shoulder.position.y = 0.1;
  group.add(shoulder);

  const surfGeo = new THREE.PlaneGeometry(width, length);
  surfGeo.rotateX(-Math.PI / 2);
  const surface = new THREE.Mesh(surfGeo, new THREE.MeshLambertMaterial({
    map: texture, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }));
  surface.position.y = 0.2;
  group.add(surface);

  // threshold lights (orange) across both ends + edge lights every 30 m
  const lightPositions = [];
  for (let i = -6; i <= 6; i++) {
    lightPositions.push([i * (width / 12), length / 2 + 1.2]);
    lightPositions.push([i * (width / 12), -length / 2 - 1.2]);
  }
  for (let s = -length / 2; s <= length / 2 + 0.1; s += 30) {
    lightPositions.push([-width / 2 - 1.4, s]);
    lightPositions.push([width / 2 + 1.4, s]);
  }
  const lights = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.9, 0.9, 0.9),
    new THREE.MeshBasicMaterial({ color: 0xff8a1c }),
    lightPositions.length,
  );
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < lightPositions.length; i++) {
    m4.makeTranslation(lightPositions[i][0], 0.65, -lightPositions[i][1]); // z = -along (forward is -Z)
    lights.setMatrixAt(i, m4);
  }
  lights.instanceMatrix.needsUpdate = true;
  group.add(lights);

  group.position.copy(position);
  group.rotation.order = 'YXZ';
  group.rotation.set(pitchRad, -headingRad, 0);
  group.updateMatrixWorld(true);

  const direction = new THREE.Vector3(0, 0, -1).applyEuler(group.rotation);
  const right = new THREE.Vector3(1, 0, 0).applyEuler(group.rotation);

  // world point at 'along' metres from the runway centre (forward positive), 'across' to the right, 'lift' above surface
  function pointAt(along, across, lift) {
    return new THREE.Vector3(across || 0, 0.2 + (lift || 0), -(along || 0)).applyMatrix4(group.matrixWorld);
  }

  return {
    group,
    position,
    heading,
    length,
    width,
    number,
    reciprocalNumber: recip,
    pitch: pitchDeg,
    headingRad,
    direction,
    right,
    pointAt,
    startPoint: pointAt(-length / 2 + 40, 0, 0),
    endPoint: pointAt(length / 2, 0, 0),
  };
}

window.TW = window.TW || {};
TW.buildRunway = buildRunway;
