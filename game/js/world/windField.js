function createWindField(options) {
  // Gentle dusk sea breeze with smooth sinusoidal gusts for cloud drift and ambient atmosphere.
  const opt = options || {};
  const baseSpeed = opt.baseSpeed !== undefined ? opt.baseSpeed : 3.2; // m/s
  const headingDeg = opt.headingDeg !== undefined ? opt.headingDeg : 112; // blowing toward ESE
  const gustAmp = opt.gustAmp !== undefined ? opt.gustAmp : 1.1;

  const hr = (headingDeg * Math.PI) / 180;
  const dirX = Math.sin(hr);
  const dirZ = -Math.cos(hr);
  let elapsed = 0;

  function update(dt) {
    elapsed += dt || 0.016;
  }

  function getWindAt(position) {
    const px = position ? position.x || 0 : 0;
    const py = position ? position.y || 0 : 0;
    const pz = position ? position.z || 0 : 0;
    const altBoost = 1 + Math.min(0.6, Math.max(0, py / 450));
    const gust = Math.sin(elapsed * 0.45 + px * 0.0012 + pz * 0.0009) * gustAmp;
    const speed = Math.max(0.5, (baseSpeed + gust) * altBoost);
    return {
      x: dirX * speed,
      y: 0,
      z: dirZ * speed,
      speed: speed,
      heading: headingDeg,
    };
  }

  return {
    update,
    getWindAt,
    baseSpeed,
    headingDeg,
  };
}

window.TW = window.TW || {};
TW.createWindField = createWindField;
