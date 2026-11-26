class FuelSystem {
  // Fuel tank (0..100%) with non-linear throttle burn: 60-70% cruise is far more economical than 100% full power.
  constructor(initialFuel) {
    this.maxFuel = 100;
    this.fuel = initialFuel === undefined ? 100 : Math.max(0, Math.min(100, initialFuel));
    this.idleBurn = 0.05;     // %/s at idle
    this.cruiseBurn = 0.16;   // %/s linear component
    this.powerBurn = 0.58;    // %/s cubic high-throttle penalty
    this.refuelRate = 18.0;   // %/s when stopped on a runway
    this.refueling = false;
    this.lastBurnRate = 0;
  }

  burnFuel(dt, throttle) {
    if (this.fuel <= 0) {
      this.fuel = 0;
      this.lastBurnRate = 0;
      return 0;
    }
    const t = Math.max(0, Math.min(1, throttle || 0));
    // Non-linear curve: at t=0.65 -> ~0.31%/s; at t=1.0 -> ~0.79%/s (>2.5x burn for full throttle)
    const rate = this.idleBurn + this.cruiseBurn * t + this.powerBurn * t * t * t;
    this.lastBurnRate = rate;
    this.fuel = Math.max(0, this.fuel - rate * dt);
    return this.fuel;
  }

  refuel(dt, onGround, speed, onRunway) {
    const canRefuel = !!onGround && (speed || 0) < 2.0 && (onRunway === undefined ? true : !!onRunway);
    if (!canRefuel || this.fuel >= this.maxFuel) {
      this.refueling = false;
      return false;
    }
    this.refueling = true;
    this.fuel = Math.min(this.maxFuel, this.fuel + this.refuelRate * dt);
    return true;
  }

  isEmpty() {
    return this.fuel <= 0.001;
  }

  reset(amount) {
    this.fuel = amount === undefined ? this.maxFuel : Math.max(0, Math.min(this.maxFuel, amount));
    this.refueling = false;
    this.lastBurnRate = 0;
  }
}

window.TW = window.TW || {};
TW.FuelSystem = FuelSystem;
