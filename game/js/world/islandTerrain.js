function buildIslandTerrain(seed) {
  // Builds the Sela Isles heightfield: 3 islands, 256x256 flat-shaded mesh, bilinear heightAt(x, z).
  // Runway corridors (TW.RUNWAY_SITES, defined at the bottom of this file) are levelled into the terrain.
  const noise = new TW.ValueNoise(seed === undefined ? 1126 : seed);
  const rng = TW.makeRng((seed === undefined ? 1126 : seed) + 77);

  const SEG = 256;
  const bounds = { minX: -2100, maxX: 3300, minZ: -1500, maxZ: 2200 };
  const SEA_FLOOR = -28;
  const cellX = (bounds.maxX - bounds.minX) / SEG;
  const cellZ = (bounds.maxZ - bounds.minZ) / SEG;

  const islands = [
    { name: 'Sela Island', x: 0, z: 0, radius: 900, base: 14,
      bumps: [{ x: -380, z: -420, r: 340, h: 135 }, { x: 430, z: 470, r: 230, h: 58 }, { x: -560, z: 330, r: 200, h: 36 }] },
    { name: 'Hill Island', x: 2500, z: 0, radius: 600, base: 44,
      bumps: [{ x: 2700, z: -330, r: 190, h: 78 }, { x: 2330, z: 220, r: 150, h: 40 }] },
    { name: 'Camar Reef', x: -1273, z: 1273, radius: 300, base: 8,
      bumps: [{ x: -1290, z: 1250, r: 90, h: 16 }] },
  ];

  const sites = [];
  const siteDefs = TW.RUNWAY_SITES || {};
  for (const key in siteDefs) {
    const s = siteDefs[key];
    const hr = (s.heading * Math.PI) / 180;
    sites.push({
      s,
      dirx: Math.sin(hr), dirz: -Math.cos(hr),
      px: Math.cos(hr), pz: Math.sin(hr),
      tanP: Math.tan((s.pitch * Math.PI) / 180),
    });
  }

  function smoothstep(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function islandHeight(isl, x, z) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const warp = (noise.fbm(x * 0.0023 + 11.3, z * 0.0023 - 4.1, 3) - 0.5) * isl.radius * 0.55;
    const s = 1 - (dist + warp) / isl.radius;
    const q = (s - 0.12) / 0.88;
    if (q <= 0) return Math.max(SEA_FLOOR, q * 30);
    let h = isl.base * Math.pow(Math.min(q, 1), 0.7);
    let bump = 0;
    for (let i = 0; i < isl.bumps.length; i++) {
      const b = isl.bumps[i];
      const bx = x - b.x;
      const bz = z - b.z;
      const sig = b.r * 0.55;
      bump += b.h * Math.exp(-(bx * bx + bz * bz) / (2 * sig * sig));
    }
    const mask = smoothstep(0.0, 0.1, q);
    h += bump * mask;
    const detail = noise.fbm(x * 0.006 + 3.7, z * 0.006 + 8.2, 4) - 0.5;
    h += detail * (5 + 0.28 * h) * mask;
    return h;
  }

  function rawHeight(x, z) {
    let h = SEA_FLOOR;
    for (let i = 0; i < islands.length; i++) {
      const v = islandHeight(islands[i], x, z);
      if (v > h) h = v;
    }
    for (let i = 0; i < sites.length; i++) {
      const st = sites[i];
      const s = st.s;
      const dx = x - s.x;
      const dz = z - s.z;
      const along = dx * st.dirx + dz * st.dirz;
      const across = dx * st.px + dz * st.pz;
      const halfL = s.length / 2 + 50;
      const ex = Math.max(Math.abs(along) - halfL, 0);
      const ey = Math.max(Math.abs(across) - s.width / 2 - 40, 0);
      const d = Math.sqrt(ex * ex + ey * ey);
      const w = 1 - smoothstep(0, 160, d);
      if (w > 0) {
        const clamped = Math.max(-halfL, Math.min(halfL, along));
        const target = s.y + clamped * st.tanP;
        h += (target - h) * w;
      }
    }
    return h;
  }

  // sample the heightmap
  const stride = SEG + 1;
  const heightMap = new Float32Array(stride * stride);
  for (let iz = 0; iz <= SEG; iz++) {
    const z = bounds.minZ + iz * cellZ;
    for (let ix = 0; ix <= SEG; ix++) {
      heightMap[iz * stride + ix] = rawHeight(bounds.minX + ix * cellX, z);
    }
  }

  function heightAt(x, z) {
    const fx = (x - bounds.minX) / cellX;
    const fz = (z - bounds.minZ) / cellZ;
    if (fx < 0 || fz < 0 || fx > SEG || fz > SEG) return SEA_FLOOR;
    const ix = Math.min(SEG - 1, Math.floor(fx));
    const iz = Math.min(SEG - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;
    const i = iz * stride + ix;
    const h00 = heightMap[i];
    const h10 = heightMap[i + 1];
    const h01 = heightMap[i + stride];
    const h11 = heightMap[i + stride + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  // geometry: PlaneGeometry grid, rows run along +z, then un-indexed so every triangle gets one flat colour
  const plane = new THREE.PlaneGeometry(1, 1, SEG, SEG);
  const pos = plane.attributes.position;
  for (let iz = 0; iz <= SEG; iz++) {
    for (let ix = 0; ix <= SEG; ix++) {
      const idx = iz * stride + ix;
      pos.setXYZ(idx, bounds.minX + ix * cellX, heightMap[idx], bounds.minZ + iz * cellZ);
    }
  }
  const geo = plane.toNonIndexed();
  plane.dispose();
  geo.computeVertexNormals();

  const P = geo.attributes.position;
  const triCount = P.count / 3;
  const colors = new Float32Array(P.count * 3);
  const palette = {
    sandA: new THREE.Color(0xe9d3a2), sandB: new THREE.Color(0xd8b985),
    grassA: new THREE.Color(0x58a84a), grassB: new THREE.Color(0x3f8c48), grassC: new THREE.Color(0x80b250),
    rockA: new THREE.Color(0x8f7e7a), rockB: new THREE.Color(0x6e6272),
    shallow: new THREE.Color(0x6fc2b0), deep: new THREE.Color(0x1d6577), wet: new THREE.Color(0xb59e74),
  };
  const col = new THREE.Color();
  const tmpA = new THREE.Color();
  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const y0 = P.getY(i0), y1 = P.getY(i0 + 1), y2 = P.getY(i0 + 2);
    const hAvg = (y0 + y1 + y2) / 3;
    const ny = geo.attributes.normal.getY(i0);
    const jitter = (rng() - 0.5);
    if (hAvg < -0.4) {
      const k = smoothstep(0, 22, -hAvg);
      col.copy(palette.shallow).lerp(palette.deep, k);
    } else if (hAvg < 1.2) {
      col.copy(palette.wet).lerp(palette.sandB, smoothstep(-0.4, 1.2, hAvg));
    } else {
      const rockLine = 40 + jitter * 8;
      const sandLine = 4 + jitter * 1.6;
      if (hAvg < sandLine) {
        col.copy(palette.sandA).lerp(palette.sandB, rng());
      } else if (hAvg > rockLine || ny < 0.62) {
        col.copy(palette.rockA).lerp(palette.rockB, Math.min(1, Math.max(0, (hAvg - 30) / 120 + jitter * 0.5)));
      } else {
        const m = rng();
        col.copy(palette.grassA).lerp(m < 0.5 ? palette.grassB : palette.grassC, Math.abs(jitter) * 1.6);
        if (hAvg < sandLine + 6) col.lerp(palette.sandA, 0.35);
      }
    }
    tmpA.copy(col);
    const shade = 0.94 + (rng() - 0.5) * 0.12;
    tmpA.multiplyScalar(shade);
    for (let v = 0; v < 3; v++) {
      colors[(i0 + v) * 3] = tmpA.r;
      colors[(i0 + v) * 3 + 1] = tmpA.g;
      colors[(i0 + v) * 3 + 2] = tmpA.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'islandTerrain';
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  return {
    mesh,
    heightAt,
    islands: islands.map((i) => ({ name: i.name, x: i.x, z: i.z, radius: i.radius })),
    bounds,
    heightMap,
    segments: SEG,
    seaFloor: SEA_FLOOR,
  };
}

// Runway sites: single source of truth for terrain levelling and runway placement.
// heading = compass degrees (0 = north = -z, 90 = east = +x); y = surface height at the runway centre; pitch = degrees,
// positive = surface rises along the heading direction.
window.TW = window.TW || {};
TW.RUNWAY_SITES = {
  home: { id: 'home', name: 'Bay Strip', number: '07', x: 0, z: 0, y: 7, heading: 70, pitch: 0, length: 600, width: 30 },
  hill: { id: 'hill', name: 'Hill Strip', number: '25', x: 2500, z: 0, y: 52, heading: 250, pitch: 3, length: 600, width: 30 },
};
TW.buildIslandTerrain = buildIslandTerrain;
