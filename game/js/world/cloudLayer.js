function buildCloudLayer(windField) {
  // ~14 low-poly dusk cloud clusters (3-5 flattened puffs each) drifting gently at 250-400 m altitude.
  const rng = TW.makeRng(1126 + 509);
  const group = new THREE.Group();
  group.name = 'cloudLayer';

  const bounds = { minX: -2400, maxX: 3800, minZ: -1900, maxZ: 2400 };
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;

  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const palettes = [
    new THREE.MeshLambertMaterial({ color: 0xffe4d0, emissive: 0x3b1f29, flatShading: true }),
    new THREE.MeshLambertMaterial({ color: 0xf7cbbd, emissive: 0x351a28, flatShading: true }),
    new THREE.MeshLambertMaterial({ color: 0xecd4df, emissive: 0x2c1b30, flatShading: true }),
  ];

  const clouds = [];
  const cloudCount = 14;
  for (let i = 0; i < cloudCount; i++) {
    const cluster = new THREE.Group();
    const cx = bounds.minX + rng() * spanX;
    const cy = 250 + rng() * 150; // 250 - 400 m
    const cz = bounds.minZ + rng() * spanZ;
    cluster.position.set(cx, cy, cz);

    const mat = palettes[i % palettes.length];
    const puffs = 3 + Math.floor(rng() * 3); // 3-5 puffs per cluster
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(puffGeo, mat);
      const sx = 36 + rng() * 44;
      const sy = 10 + rng() * 10;
      const sz = 28 + rng() * 34;
      puff.scale.set(sx, sy, sz);
      if (p > 0) {
        const ang = (p / (puffs - 1)) * Math.PI * 2 + rng() * 0.7;
        const dist = 24 + rng() * 32;
        puff.position.set(Math.cos(ang) * dist, (rng() - 0.5) * 9, Math.sin(ang) * dist);
      }
      cluster.add(puff);
    }

    cluster.rotation.y = rng() * Math.PI * 2;
    group.add(cluster);
    clouds.push({
      group: cluster,
      speedFactor: 0.75 + rng() * 0.5,
    });
  }

  function update(dt, activeWindField) {
    const step = dt || 0.016;
    const wf = activeWindField || windField;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      let wx = 4.2;
      let wz = 1.4;
      if (wf && typeof wf.getWindAt === 'function') {
        const w = wf.getWindAt(c.group.position);
        wx = w.x * 1.4;
        wz = w.z * 1.4;
      }
      c.group.position.x += wx * c.speedFactor * step;
      c.group.position.z += wz * c.speedFactor * step;

      if (c.group.position.x > bounds.maxX) c.group.position.x -= spanX;
      else if (c.group.position.x < bounds.minX) c.group.position.x += spanX;
      if (c.group.position.z > bounds.maxZ) c.group.position.z -= spanZ;
      else if (c.group.position.z < bounds.minZ) c.group.position.z += spanZ;
    }
  }

  return {
    group,
    clouds,
    update,
  };
}

window.TW = window.TW || {};
TW.buildCloudLayer = buildCloudLayer;
