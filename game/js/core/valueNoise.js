class ValueNoise {
  // Seeded 2D value noise (smooth, lattice based). noise2 and fbm both return 0..1.
  constructor(seed) {
    const rng = TW.makeRng(seed === undefined ? 1 : seed);
    this.seed = seed;
    this.perm = new Uint16Array(512);
    this.values = new Float32Array(256);
    const base = new Uint16Array(256);
    for (let i = 0; i < 256; i++) {
      base[i] = i;
      this.values[i] = rng();
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = base[i];
      base[i] = base[j];
      base[j] = tmp;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = base[i & 255];
  }

  _lattice(ix, iy) {
    return this.values[this.perm[this.perm[ix & 255] + (iy & 255)]];
  }

  noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = this._lattice(ix, iy);
    const b = this._lattice(ix + 1, iy);
    const c = this._lattice(ix, iy + 1);
    const d = this._lattice(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  fbm(x, y, octaves) {
    const n = octaves === undefined ? 4 : octaves;
    let amp = 0.5;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < n; i++) {
      // offset each octave so lattice artefacts do not align
      sum += amp * this.noise2(x * freq + i * 17.31, y * freq - i * 9.77);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  }
}

window.TW = window.TW || {};
TW.ValueNoise = ValueNoise;
