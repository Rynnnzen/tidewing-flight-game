class DamageModel {
  // Structural damage tracker (0..100). Hard landings damage landing gear, flap overspeed damages flaps,
  // terrain/water impact causes a crash (damage = 100). Damage degrades control authority (1 - damage / 150).
  constructor() {
    this.damage = 0;
    this.crashed = false;
    this.crashReason = '';
    this.flapDamaged = false;
    this.lastEvent = '';
    this.flapOverspeedLimit = (TW.FlightDynamics && TW.FlightDynamics.CONSTANTS.flapMaxSpeed) || 48;
  }

  applyImpactDamage(verticalSpeed) {
    const vs = Math.abs(verticalSpeed || 0);
    if (vs <= 4.0) return 0;
    // 4..9.5 m/s maps to +15..+30 landing gear damage
    const t = Math.min(1, (vs - 4.0) / 5.5);
    const delta = Math.round(15 + t * 15);
    this.damage = Math.min(100, this.damage + delta);
    this.lastEvent = 'Hard landing! Gear damaged (+' + delta + '% DMG)';
    if (this.damage >= 100) {
      this.applyCrash('Landing gear collapsed on impact');
    }
    return delta;
  }

  applyFlapDamage(speed, flapDown, dt) {
    if (!flapDown || speed <= this.flapOverspeedLimit) return 0;
    const step = dt === undefined ? 0.016 : dt;
    const excess = speed - this.flapOverspeedLimit;
    const delta = (4.0 + excess * 0.9) * step;
    this.damage = Math.min(100, this.damage + delta);
    this.flapDamaged = true;
    this.lastEvent = 'FLAP OVERSPEED!';
    if (this.damage >= 100) {
      this.applyCrash('Structural failure from flap overspeed');
    }
    return delta;
  }

  applyCrash(reason) {
    this.damage = 100;
    this.crashed = true;
    this.crashReason = reason || 'Aircraft crashed';
    this.lastEvent = this.crashReason;
  }

  getControlFactor() {
    return Math.max(0.2, 1 - this.damage / 150);
  }

  reset() {
    this.damage = 0;
    this.crashed = false;
    this.crashReason = '';
    this.flapDamaged = false;
    this.lastEvent = '';
  }
}

window.TW = window.TW || {};
TW.DamageModel = DamageModel;
