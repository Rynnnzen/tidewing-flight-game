function drawGauge(ctx, type, value, options) {
  // Procedural 2D canvas analog flight instrument renderer.
  // Supported types: 'airspeed', 'altimeter', 'compass', 'horizon', 'fuel', 'vsi'.
  const opt = options || {};
  const cx = opt.cx !== undefined ? opt.cx : 64;
  const cy = opt.cy !== undefined ? opt.cy : 64;
  const r = opt.radius !== undefined ? opt.radius : 56;

  ctx.save();
  ctx.translate(cx, cy);

  // Outer metallic bezel & dial face
  drawBezel(ctx, r);

  switch (type) {
    case 'airspeed':
      drawAirspeedDial(ctx, r, Number(value) || 0);
      break;
    case 'altimeter':
      drawAltimeterDial(ctx, r, Number(value) || 0);
      break;
    case 'compass':
      drawCompassDial(ctx, r, Number(value) || 0);
      break;
    case 'horizon':
      drawHorizonDial(ctx, r, value || { pitch: 0, roll: 0 });
      break;
    case 'fuel':
      drawFuelDial(ctx, r, Number(value) || 0);
      break;
    case 'vsi':
      drawVsiDial(ctx, r, Number(value) || 0);
      break;
    default:
      break;
  }

  // Subtle glass rim reflection
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, -Math.PI * 0.85, -Math.PI * 0.25);
  ctx.strokeStyle = 'rgba(255, 241, 216, 0.16)';
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.stroke();

  ctx.restore();
}

function drawBezel(ctx, r) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#2d2936';
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.strokeStyle = '#53495c';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.91, 0, Math.PI * 2);
  ctx.fillStyle = '#15121d';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ffb766';
  ctx.stroke();
}

function drawNeedle(ctx, angle, length, tail, color, width) {
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-tail, -width * 0.6);
  ctx.lineTo(length, 0);
  ctx.lineTo(-tail, width * 0.6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, width * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = '#474252';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, width * 0.65, 0, Math.PI * 2);
  ctx.fillStyle = '#ffb766';
  ctx.fill();
}

function drawArcBand(ctx, r, startAngle, endAngle, color, width) {
  ctx.beginPath();
  ctx.arc(0, 0, r, startAngle, endAngle);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawAirspeedDial(ctx, r, knots) {
  // 0..160 knots mapped from -135 deg to +135 deg (top = 80 kt)
  const minVal = 0;
  const maxVal = 160;
  const startA = (-225 * Math.PI) / 180;
  const sweep = (270 * Math.PI) / 180;
  const valToAngle = (v) => startA + (Math.max(minVal, Math.min(maxVal, v)) / maxVal) * sweep;

  // Color arcs: white flap range, green normal, yellow caution, red never-exceed
  const arcR = r * 0.80;
  const arcW = r * 0.08;
  drawArcBand(ctx, arcR, valToAngle(45), valToAngle(93), '#e8e4dc', arcW * 0.65);
  drawArcBand(ctx, arcR, valToAngle(52), valToAngle(120), '#55d66b', arcW);
  drawArcBand(ctx, arcR, valToAngle(120), valToAngle(144), '#ffb766', arcW);
  drawArcBand(ctx, arcR, valToAngle(144), valToAngle(160), '#ff4d4d', arcW);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + Math.round(r * 0.19) + 'px monospace';

  for (let v = 0; v <= 160; v += 10) {
    const a = valToAngle(v);
    const major = v % 20 === 0;
    const inner = r * (major ? 0.68 : 0.75);
    const outer = r * 0.87;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.strokeStyle = '#fff1d8';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();

    if (major) {
      const tx = Math.cos(a) * r * 0.52;
      const ty = Math.sin(a) * r * 0.52;
      ctx.fillStyle = '#fff1d8';
      ctx.fillText(String(v), tx, ty);
    }
  }

  ctx.fillStyle = '#ffb766';
  ctx.font = 'bold ' + Math.round(r * 0.16) + 'px monospace';
  ctx.fillText('IAS', 0, -r * 0.22);
  ctx.fillStyle = '#fff1d8';
  ctx.font = 'bold ' + Math.round(r * 0.15) + 'px monospace';
  ctx.fillText('KT', 0, r * 0.44);

  drawNeedle(ctx, valToAngle(knots), r * 0.74, r * 0.18, '#fff1d8', Math.max(2, r * 0.05));
}

function drawAltimeterDial(ctx, r, meters) {
  // 100 m per major mark (0..9 -> 0..1000 m per revolution for long hand, 10000 m for short hand)
  const alt = Math.max(0, meters);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + Math.round(r * 0.21) + 'px monospace';

  for (let i = 0; i < 50; i++) {
    const a = -Math.PI / 2 + (i / 50) * Math.PI * 2;
    const major = i % 5 === 0;
    const inner = r * (major ? 0.68 : 0.77);
    const outer = r * 0.87;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.strokeStyle = '#fff1d8';
    ctx.lineWidth = major ? 2.2 : 1;
    ctx.stroke();

    if (major) {
      const digit = i / 5;
      ctx.fillStyle = '#fff1d8';
      ctx.fillText(String(digit), Math.cos(a) * r * 0.53, Math.sin(a) * r * 0.53);
    }
  }

  // Digital altitude readout box
  const boxW = r * 0.74;
  const boxH = r * 0.26;
  ctx.fillStyle = '#0c0a12';
  ctx.fillRect(-boxW / 2, r * 0.20, boxW, boxH);
  ctx.strokeStyle = '#ffb766';
  ctx.lineWidth = 1;
  ctx.strokeRect(-boxW / 2, r * 0.20, boxW, boxH);
  ctx.fillStyle = '#5ee6d4';
  ctx.font = 'bold ' + Math.round(r * 0.19) + 'px monospace';
  ctx.fillText(String(Math.round(alt)) + 'm', 0, r * 0.34);

  ctx.fillStyle = '#ffb766';
  ctx.font = 'bold ' + Math.round(r * 0.16) + 'px monospace';
  ctx.fillText('ALT', 0, -r * 0.22);

  // Short hand (thousands of metres) and long hand (hundreds of metres)
  const shortAngle = -Math.PI / 2 + ((alt % 10000) / 10000) * Math.PI * 2;
  const longAngle = -Math.PI / 2 + ((alt % 1000) / 1000) * Math.PI * 2;
  drawNeedle(ctx, shortAngle, r * 0.46, r * 0.12, '#ffb766', Math.max(2.5, r * 0.065));
  drawNeedle(ctx, longAngle, r * 0.76, r * 0.18, '#fff1d8', Math.max(2, r * 0.045));
}

function drawCompassDial(ctx, r, headingDeg) {
  const hdg = ((headingDeg % 360) + 360) % 360;
  const hdgRad = (hdg * Math.PI) / 180;

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.87, 0, Math.PI * 2);
  ctx.clip();

  // Rotate compass rose opposite to heading so current heading sits at the top
  ctx.rotate(-hdgRad);

  const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let d = 0; d < 360; d += 10) {
    const a = -Math.PI / 2 + (d * Math.PI) / 180;
    const major = d % 30 === 0;
    const inner = r * (major ? 0.68 : 0.77);
    const outer = r * 0.86;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.strokeStyle = d === 0 ? '#ff6b52' : '#fff1d8';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();

    if (major) {
      ctx.save();
      ctx.rotate((d * Math.PI) / 180);
      const label = cardinals[d] || String(d / 10);
      ctx.fillStyle = cardinals[d] ? (d === 0 ? '#ff6b52' : '#ffb766') : '#fff1d8';
      ctx.font = 'bold ' + Math.round(r * (cardinals[d] ? 0.22 : 0.17)) + 'px monospace';
      ctx.fillText(label, 0, -r * 0.50);
      ctx.restore();
    }
  }
  ctx.restore();

  // Fixed miniature aircraft silhouette in the center
  ctx.strokeStyle = '#ffb766';
  ctx.lineWidth = Math.max(2, r * 0.05);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.24);
  ctx.lineTo(0, r * 0.24);
  ctx.moveTo(-r * 0.26, 0);
  ctx.lineTo(r * 0.26, 0);
  ctx.moveTo(-r * 0.11, r * 0.18);
  ctx.lineTo(r * 0.11, r * 0.18);
  ctx.stroke();

  // Top lubber triangle
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.87);
  ctx.lineTo(-r * 0.10, -r * 0.70);
  ctx.lineTo(r * 0.10, -r * 0.70);
  ctx.closePath();
  ctx.fillStyle = '#ff6b52';
  ctx.fill();
}

function drawHorizonDial(ctx, r, attitude) {
  const pitch = Number(attitude.pitch) || 0;
  const roll = Number(attitude.roll) || 0;
  const innerR = r * 0.87;
  // Pixels per radian of pitch
  const pitchOffset = Math.max(-innerR * 0.85, Math.min(innerR * 0.85, pitch * innerR * 1.15));

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.clip();

  // Rotate world opposite to aircraft bank angle
  ctx.rotate(-roll);
  ctx.translate(0, pitchOffset);

  // Dusk sky (top) and warm earth (bottom)
  const span = innerR * 3;
  ctx.fillStyle = '#3b6ea5';
  ctx.fillRect(-span, -span, span * 2, span);
  ctx.fillStyle = '#7c4c2e';
  ctx.fillRect(-span, 0, span * 2, span);

  // Horizon line
  ctx.beginPath();
  ctx.moveTo(-span, 0);
  ctx.lineTo(span, 0);
  ctx.strokeStyle = '#fff1d8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Pitch ladder ticks (+/-10 deg, +/-20 deg)
  ctx.strokeStyle = 'rgba(255, 241, 216, 0.85)';
  ctx.lineWidth = 1.5;
  const steps = [-20, -10, 10, 20];
  for (let i = 0; i < steps.length; i++) {
    const deg = steps[i];
    const y = -((deg * Math.PI) / 180) * innerR * 1.15;
    const halfW = Math.abs(deg) === 20 ? innerR * 0.34 : innerR * 0.22;
    ctx.beginPath();
    ctx.moveTo(-halfW, y);
    ctx.lineTo(halfW, y);
    ctx.stroke();
  }
  ctx.restore();

  // Bank index ticks along top arc
  const bankAngles = [-60, -45, -30, -15, 0, 15, 30, 45, 60];
  for (let i = 0; i < bankAngles.length; i++) {
    const a = -Math.PI / 2 + (bankAngles[i] * Math.PI) / 180;
    const major = bankAngles[i] % 30 === 0;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * (major ? 0.72 : 0.78), Math.sin(a) * r * (major ? 0.72 : 0.78));
    ctx.lineTo(Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87);
    ctx.strokeStyle = bankAngles[i] === 0 ? '#ffb766' : '#fff1d8';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();
  }

  // Fixed aircraft wing reference bars
  ctx.strokeStyle = '#ff8a2a';
  ctx.lineWidth = Math.max(2.5, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(-r * 0.44, 0);
  ctx.lineTo(-r * 0.14, 0);
  ctx.lineTo(-r * 0.14, r * 0.10);
  ctx.moveTo(r * 0.44, 0);
  ctx.lineTo(r * 0.14, 0);
  ctx.lineTo(r * 0.14, r * 0.10);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.5, r * 0.055), 0, Math.PI * 2);
  ctx.fillStyle = '#ff8a2a';
  ctx.fill();
}

function drawVsiDial(ctx, r, verticalSpeed) {
  // -15..+15 m/s with 0 at 9 o'clock (Math.PI), climb clockwise (top), descent counter-clockwise (bottom)
  const maxVs = 15;
  const clamped = Math.max(-maxVs, Math.min(maxVs, verticalSpeed));
  const maxSweep = (150 * Math.PI) / 180;
  const valToAngle = (v) => Math.PI + (v / maxVs) * maxSweep;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + Math.round(r * 0.19) + 'px monospace';

  for (let v = -15; v <= 15; v += 2.5) {
    const a = valToAngle(v);
    const major = v % 5 === 0;
    const inner = r * (major ? 0.67 : 0.76);
    const outer = r * 0.87;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.strokeStyle = v < 0 ? '#ffb766' : '#fff1d8';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();

    if (major) {
      ctx.fillStyle = '#fff1d8';
      ctx.fillText(String(Math.abs(v)), Math.cos(a) * r * 0.51, Math.sin(a) * r * 0.51);
    }
  }

  ctx.fillStyle = '#ffb766';
  ctx.font = 'bold ' + Math.round(r * 0.16) + 'px monospace';
  ctx.fillText('VSI', r * 0.16, -r * 0.14);
  ctx.fillStyle = '#fff1d8';
  ctx.font = 'bold ' + Math.round(r * 0.14) + 'px monospace';
  ctx.fillText('M/S', r * 0.16, r * 0.14);

  drawNeedle(ctx, valToAngle(clamped), r * 0.74, r * 0.16, '#fff1d8', Math.max(2, r * 0.05));
}

function drawFuelDial(ctx, r, fuelPct) {
  // 0..100% mapped from -210 deg (E, left-bottom) to +30 deg (F, right-bottom)
  const pct = Math.max(0, Math.min(100, fuelPct));
  const startA = (-210 * Math.PI) / 180;
  const sweep = (240 * Math.PI) / 180;
  const valToAngle = (v) => startA + (v / 100) * sweep;

  drawArcBand(ctx, r * 0.78, valToAngle(0), valToAngle(20), '#ff4d4d', r * 0.10);
  drawArcBand(ctx, r * 0.78, valToAngle(20), valToAngle(100), '#55d66b', r * 0.08);

  const marks = [
    { v: 0, lbl: 'E' },
    { v: 25, lbl: '' },
    { v: 50, lbl: '1/2' },
    { v: 75, lbl: '' },
    { v: 100, lbl: 'F' },
  ];

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + Math.round(r * 0.19) + 'px monospace';

  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const a = valToAngle(m.v);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
    ctx.lineTo(Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87);
    ctx.strokeStyle = '#fff1d8';
    ctx.lineWidth = m.lbl ? 2.2 : 1.2;
    ctx.stroke();

    if (m.lbl) {
      ctx.fillStyle = m.v === 0 ? '#ff6b52' : '#fff1d8';
      ctx.fillText(m.lbl, Math.cos(a) * r * 0.50, Math.sin(a) * r * 0.50);
    }
  }

  ctx.fillStyle = '#ffb766';
  ctx.font = 'bold ' + Math.round(r * 0.16) + 'px monospace';
  ctx.fillText('FUEL', 0, r * 0.36);

  // Low fuel warning lamp
  const lowFuel = pct < 20;
  ctx.beginPath();
  ctx.arc(0, r * 0.62, r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = lowFuel ? '#ff3b3b' : '#3a2428';
  ctx.fill();
  ctx.strokeStyle = '#ffb766';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawNeedle(ctx, valToAngle(pct), r * 0.72, r * 0.16, '#ffb766', Math.max(2, r * 0.05));
}

window.TW = window.TW || {};
TW.drawGauge = drawGauge;
