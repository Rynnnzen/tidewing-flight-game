class InstrumentPanel {
  // 3D cockpit instrument panel backed by a live 2D CanvasTexture rendering 6 analog gauges.
  // Layout (3x2): [Airspeed, Artificial Horizon, Altimeter] / [VSI, Compass, Fuel].
  constructor(options) {
    const opt = options || {};
    this.width = opt.width || 0.88;
    this.height = opt.height || 0.25;
    this.canvasWidth = opt.canvasWidth || 840;
    this.canvasHeight = opt.canvasHeight || 260;

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvasWidth;
    this.canvas.height = this.canvasHeight;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.group = new THREE.Group();
    this.group.name = 'instrumentPanel';

    // Dark matte backing plate behind the instrument face
    const backPlate = new THREE.Mesh(
      new THREE.BoxGeometry(this.width + 0.06, this.height + 0.05, 0.04),
      new THREE.MeshLambertMaterial({ color: 0x1d1a26, flatShading: true })
    );
    backPlate.position.z = -0.02;
    this.group.add(backPlate);

    // Self-lit panel face facing +Z (towards the pilot seat)
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.FrontSide,
    });
    this.faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), faceMat);
    this.faceMesh.position.z = 0.002;
    this.group.add(this.faceMesh);

    this._drawFace({
      speed: 0,
      altitude: 0,
      heading: 0,
      pitch: 0,
      roll: 0,
      verticalSpeed: 0,
      fuel: 100,
    });
  }

  attachToAircraft(aircraftGroup, anchor) {
    if (!aircraftGroup) return;
    if (anchor) {
      this.group.position.set(anchor.x, Math.max(anchor.y + 0.08, 0.10), anchor.z + 0.12);
    } else {
      this.group.position.set(0, 0.10, -1.04);
    }
    // Tilt slightly upward so all 6 gauges face the pilot's eye line clearly below the dash hood
    this.group.rotation.set(-0.18, 0, 0);
    aircraftGroup.add(this.group);
  }

  update(dt, state) {
    if (!state) return;
    this._drawFace(state);
    this.texture.needsUpdate = true;
  }

  _drawFace(state) {
    const ctx = this.ctx;
    const W = this.canvasWidth;
    const H = this.canvasHeight;

    // Brushed dark cockpit panel background
    ctx.fillStyle = '#1b1824';
    ctx.fillRect(0, 0, W, H);

    // Subtle border frame and corner rivets
    ctx.strokeStyle = '#3f384d';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    const rivets = [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]];
    ctx.fillStyle = '#5d536e';
    for (let i = 0; i < rivets.length; i++) {
      ctx.beginPath();
      ctx.arc(rivets[i][0], rivets[i][1], 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (typeof TW.drawGauge !== 'function') return;

    const knots = (state.speed || 0) * 1.94384;
    const altitude = state.altitude !== undefined ? state.altitude : (state.position ? state.position.y : 0);
    const headingDeg = ((((state.heading || 0) * 180) / Math.PI) % 360 + 360) % 360;
    const pitch = state.pitch || 0;
    const roll = state.roll || 0;
    const vs = state.verticalSpeed || 0;
    const fuel = state.fuel !== undefined ? state.fuel : 100;

    const colX = [W * 0.19, W * 0.50, W * 0.81];
    const rowY = [H * 0.27, H * 0.74];
    const radius = Math.min(W / 7.2, H / 4.35);

    // Top row: Airspeed, Artificial Horizon, Altimeter
    TW.drawGauge(ctx, 'airspeed', knots, { cx: colX[0], cy: rowY[0], radius });
    TW.drawGauge(ctx, 'horizon', { pitch, roll }, { cx: colX[1], cy: rowY[0], radius });
    TW.drawGauge(ctx, 'altimeter', altitude, { cx: colX[2], cy: rowY[0], radius });

    // Bottom row: VSI, Compass, Fuel
    TW.drawGauge(ctx, 'vsi', vs, { cx: colX[0], cy: rowY[1], radius });
    TW.drawGauge(ctx, 'compass', headingDeg, { cx: colX[1], cy: rowY[1], radius });
    TW.drawGauge(ctx, 'fuel', fuel, { cx: colX[2], cy: rowY[1], radius });
  }
}

window.TW = window.TW || {};
TW.InstrumentPanel = InstrumentPanel;
