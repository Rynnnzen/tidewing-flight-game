class MiniMap {
  // Corner circular north-up radar minimap showing Sela Isles islands, runways, target ring, and aircraft triangle.
  constructor(canvas, terrain, options) {
    const opt = options || {};
    this.canvas = canvas || document.getElementById('minimap');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.terrain = terrain || null;
    this.range = opt.range || 1800; // metres from center to rim

    this._baseCanvas = null;
    this._bounds = null;
    this._baseWidthWorld = 0;
    this._baseHeightWorld = 0;

    if (this.terrain && typeof this.terrain.heightAt === 'function' && this.terrain.bounds) {
      this._buildTerrainCache(this.terrain);
    }
  }

  _buildTerrainCache(terrain) {
    const b = terrain.bounds;
    const step = 30;
    const mw = Math.ceil((b.maxX - b.minX) / step);
    const mh = Math.ceil((b.maxZ - b.minZ) / step);
    const base = document.createElement('canvas');
    base.width = mw;
    base.height = mh;
    const bg = base.getContext('2d');
    const img = bg.createImageData(mw, mh);

    for (let j = 0; j < mh; j++) {
      for (let i = 0; i < mw; i++) {
        const h = terrain.heightAt(b.minX + i * step, b.minZ + j * step);
        let r, g, bl;
        if (h < -8) { r = 20; g = 90; bl = 110; }
        else if (h < 0) { r = 56; g = 148; bl = 148; }
        else if (h < 4) { r = 225; g = 205; bl = 150; }
        else if (h < 40) { r = 98; g = 148; bl = 78; }
        else { r = 148; g = 128; bl = 122; }
        const k = (j * mw + i) * 4;
        img.data[k] = r;
        img.data[k + 1] = g;
        img.data[k + 2] = bl;
        img.data[k + 3] = 255;
      }
    }
    bg.putImageData(img, 0, 0);

    this._baseCanvas = base;
    this._bounds = b;
    this._baseWidthWorld = mw * step;
    this._baseHeightWorld = mh * step;
  }

  update(aircraftPosition, targetPosition, heading) {
    const ctx = this.ctx;
    if (!ctx || !aircraftPosition) return;

    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const rad = Math.min(cx, cy) - 2;
    const scale = rad / this.range;

    const px = aircraftPosition.x || 0;
    const pz = aircraftPosition.z || 0;
    const hdg = heading !== undefined ? heading : (aircraftPosition.heading || 0);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Clip to circular minimap frame
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.clip();

    // Deep ocean backdrop
    ctx.fillStyle = '#145a6e';
    ctx.fillRect(0, 0, W, H);

    // World-space transform (north-up, centered on aircraft)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-px, -pz);

    if (this._baseCanvas && this._bounds) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        this._baseCanvas,
        this._bounds.minX,
        this._bounds.minZ,
        this._baseWidthWorld,
        this._baseHeightWorld
      );
    } else {
      // Fallback simple island circles if no terrain heightmap is attached
      const islands = (this.terrain && this.terrain.islands) || [
        { x: 0, z: 0, radius: 900 },
        { x: 2500, z: 0, radius: 600 },
        { x: -1273, z: 1273, radius: 300 },
      ];
      ctx.fillStyle = '#649650';
      for (let i = 0; i < islands.length; i++) {
        const isl = islands[i];
        ctx.beginPath();
        ctx.arc(isl.x, isl.z, isl.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw runways from TW.RUNWAY_SITES as crisp amber strips
    const sites = TW.RUNWAY_SITES || {};
    ctx.fillStyle = '#ffb766';
    for (const key in sites) {
      const s = sites[key];
      const hr = ((s.heading || 0) * Math.PI) / 180;
      ctx.save();
      ctx.translate(s.x, s.z);
      ctx.rotate(hr);
      ctx.fillRect(-26, -(s.length || 600) / 2, 52, s.length || 600);
      ctx.restore();
    }

    // Draw target marker if in range
    if (targetPosition) {
      const tx = targetPosition.x || 0;
      const tz = targetPosition.z || 0;
      ctx.strokeStyle = '#5ee6d4';
      ctx.lineWidth = 32;
      ctx.beginPath();
      ctx.arc(tx, tz, 95, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffe17a';
      ctx.beginPath();
      ctx.arc(tx, tz, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // If target is outside the radar rim, draw an edge indicator circle along its bearing
    if (targetPosition) {
      const dx = (targetPosition.x || 0) - px;
      const dz = (targetPosition.z || 0) - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > this.range * 0.92) {
        const ux = dx / dist;
        const uz = dz / dist;
        const ex = cx + ux * (rad - 9);
        const ey = cy + uz * (rad - 9);
        ctx.beginPath();
        ctx.arc(ex, ey, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#5ee6d4';
        ctx.fill();
        ctx.strokeStyle = '#170f2e';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Subtle range ring
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 241, 216, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();

    // Aircraft triangle at center, rotated by heading
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(hdg);
    ctx.fillStyle = '#ff4d4d';
    ctx.strokeStyle = '#fff1d8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // North indicator
    ctx.fillStyle = '#fff1d8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 15);
  }
}

window.TW = window.TW || {};
TW.MiniMap = MiniMap;
