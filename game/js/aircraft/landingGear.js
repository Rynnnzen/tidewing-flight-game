class LandingGear {
  // Ground-contact controller: keeps wheels glued to runway/terrain at low speed, applies wheel brakes,
  // tracks runway alignment, and grades touchdowns when FlightDynamics emits a touchdown event.
  constructor(runways) {
    this.runways = runways || null;
    this.gearHeight = (TW.FlightDynamics && TW.FlightDynamics.CONSTANTS.gearHeight) || 1.5;
    this.surfaceOffset = (TW.FlightDynamics && TW.FlightDynamics.CONSTANTS.surfaceOffset) || 0.2;
    this.brakeDecel = 14.0; // m/s^2 max wheel braking deceleration
    this.braking = false;
    this.onRunway = false;
    this.nearestRunway = null;
    this.centerlineOffset = 999;
    this.lastGrade = null;
  }

  setRunways(runways) {
    this.runways = runways;
  }

  _evaluateRunway(pos) {
    const sites = TW.RUNWAY_SITES || {};
    let best = null;
    let bestDist = Infinity;
    let onStrip = false;
    let bestOffset = 999;

    for (const key in sites) {
      const s = sites[key];
      const hr = (s.heading * Math.PI) / 180;
      const dx = pos.x - s.x;
      const dz = pos.z - s.z;
      const along = dx * Math.sin(hr) - dz * Math.cos(hr);
      const across = dx * Math.cos(hr) + dz * Math.sin(hr);
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist) {
        bestDist = dist;
        best = s;
        bestOffset = Math.abs(across);
        onStrip = Math.abs(along) <= s.length / 2 + 12 && Math.abs(across) <= s.width / 2 + 6;
      }
    }

    this.nearestRunway = best;
    this.centerlineOffset = bestOffset;
    this.onRunway = onStrip;
  }

  update(dt, dynamics, terrain, input) {
    this.lastGrade = null;
    if (!dynamics || !terrain) return null;

    this._evaluateRunway(dynamics.position);

    const brakeKey = !!(input && (input.brake || (input.isDown && (input.isDown('KeyB') || input.isDown('Space')))));
    this.braking = dynamics.onGround && brakeKey;

    if (dynamics.onGround) {
      // Wheel brakes decelerate smoothly on the ground
      if (this.braking && dynamics.speed > 0) {
        const decel = this.onRunway ? this.brakeDecel : this.brakeDecel * 0.75;
        dynamics.speed = Math.max(0, dynamics.speed - decel * dt);
      }

      // Glue aircraft wheels to terrain/runway height at low speed
      const h = terrain.heightAt(dynamics.position.x, dynamics.position.z);
      const targetY = Math.max(h, 0) + this.surfaceOffset + this.gearHeight;
      if (dynamics.speed < 25 || dynamics.position.y < targetY) {
        dynamics.position.y = targetY;
      }
    }

    if (dynamics.events && dynamics.events.touchdown) {
      const td = dynamics.events.touchdown;
      const offset = this.onRunway ? this.centerlineOffset : this.centerlineOffset + 20;
      this.lastGrade = gradeTouchdown(td.verticalSpeed, offset);
      this.lastGrade.verticalSpeed = td.verticalSpeed;
      this.lastGrade.centerlineOffset = this.centerlineOffset;
      this.lastGrade.onRunway = this.onRunway;
    }

    return {
      braking: this.braking,
      onRunway: this.onRunway,
      nearestRunway: this.nearestRunway,
      centerlineOffset: this.centerlineOffset,
      touchdownGrade: this.lastGrade,
    };
  }
}

function gradeTouchdown(verticalSpeed, centerlineOffset) {
  const vs = Math.abs(verticalSpeed || 0);
  const off = Math.abs(centerlineOffset === undefined ? 0 : centerlineOffset);
  if (vs < 1.5 && off < 5) {
    return { grade: 'S', text: 'S-RANK TOUCHDOWN! Butter smooth on centerline' };
  }
  if (vs < 2.8 && off < 10) {
    return { grade: 'A', text: 'A-RANK TOUCHDOWN! Clean landing' };
  }
  if (vs < 4.5 && off < 18) {
    return { grade: 'B', text: 'B-RANK TOUCHDOWN — Firm arrival' };
  }
  return { grade: 'C', text: 'C-RANK TOUCHDOWN — Rough landing' };
}

window.TW = window.TW || {};
TW.LandingGear = LandingGear;
TW.gradeTouchdown = gradeTouchdown;
