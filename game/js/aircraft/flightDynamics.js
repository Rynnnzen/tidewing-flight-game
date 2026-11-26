class FlightDynamics {
  // Point-mass flight model for the Tidewing T-2 with Euler attitude (heading / pitch / roll, no quaternions).
  //   * speed is airspeed along the flight path, gamma is the flight-path angle, alpha = pitch - gamma is the angle of attack.
  //   * lift  = kL * V^2 * CL(alpha, flap)   (kL is derived so that stallSpeed gives exactly 1 g at CLmax)
  //   * drag  = V^2 * (dragK + inducedK * CL^2 + flap drag) + overspeed drag; thrust fades with speed (propeller)
  //   * turns come from banked lift: heading rate = L * sin(roll) / (V * cos(gamma)), plus a little rudder
  //   * pitch: the elevator commands a pitch rate, and a trim/stability term pulls alpha towards the value that holds the
  //     current flight path, so releasing the stick holds your climb angle instead of tumbling.
  //   * on the ground: rolling friction, nosewheel/rudder steering, rotation above rotationSpeed, lift-off when lift > weight.
  // Public hooks driven by main.js each tick: controlFactor (damage), engineEnabled (fuel), disabled (crashed).
  // update() fills this.events { touchdown, crash, liftoff } for exactly one tick.
  constructor(startPosition, startHeading) {
    const C = FlightDynamics.CONSTANTS;
    this.position = new THREE.Vector3();
    this.heading = 0;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.flap = 0;
    this.flapPos = 0;
    this.onGround = true;
    this.gamma = 0;
    this.alpha = 0;
    this.verticalSpeed = 0;
    this.isStalled = false;
    this.stallWarning = false;
    this.controlFactor = 1;
    this.engineEnabled = true;
    this.flapLocked = false;
    this.disabled = false;
    this.propRpm = C.idleRpm;
    this.groundTime = 0;
    this.airTime = 0;
    this.groundSlope = 0;
    this.gForce = 1;
    this.events = { touchdown: null, crash: null, liftoff: false };
    this._time = 0;
    this.reset(startPosition || new THREE.Vector3(), startHeading || 0);
  }

  reset(position, heading) {
    this.position.copy(position);
    this.heading = heading || 0;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.flap = 0;
    this.flapPos = 0;
    this.onGround = true;
    this.gamma = 0;
    this.alpha = 0;
    this.verticalSpeed = 0;
    this.isStalled = false;
    this.stallWarning = false;
    this.controlFactor = 1;
    this.engineEnabled = true;
    this.flapLocked = false;
    this.disabled = false;
    this.groundTime = 1;
    this.airTime = 0;
    this.gForce = 1;
    this.events.touchdown = null;
    this.events.crash = null;
    this.events.liftoff = false;
  }

  get stallSpeedNow() {
    const C = FlightDynamics.CONSTANTS;
    return C.stallSpeed - C.flapStallReduction * this.flapPos;
  }

  liftCoefficient(alpha, flapPos) {
    // linear lift curve with a soft stall break above the critical angle of attack
    const C = FlightDynamics.CONSTANTS;
    const cl0 = C.cl0 + C.flapCl * flapPos;
    const lin = cl0 + C.clSlope * alpha;
    if (alpha > C.alphaCrit) {
      const peak = cl0 + C.clSlope * C.alphaCrit;
      const drop = Math.min(1, (alpha - C.alphaCrit) / 0.12);
      return peak * (1 - 0.55 * drop);
    }
    return Math.max(lin, cl0 - C.clSlope * 0.25);
  }

  update(dt, input, terrain) {
    const C = FlightDynamics.CONSTANTS;
    this.events.touchdown = null;
    this.events.crash = null;
    this.events.liftoff = false;
    if (this.disabled) {
      this.speed = 0;
      return;
    }
    this._time += dt;
    const ax = (input && input.axes) || { pitch: 0, roll: 0, yaw: 0, throttle: this.throttle };
    if (input && input.flags && input.flags.flapToggle && !this.flapLocked) this.flap = this.flap ? 0 : 1;
    if (this.flapLocked) this.flap = 0;
    const flapStep = dt / C.flapTravelTime;
    this.flapPos += Math.max(-flapStep, Math.min(flapStep, this.flap - this.flapPos));
    this.throttle = Math.min(1, Math.max(0, ax.throttle));
    const cf = Math.max(0.2, this.controlFactor);

    if (this.onGround) this._stepGround(dt, ax, cf, terrain);
    else this._stepAir(dt, ax, cf, terrain);

    // propeller rpm follows throttle (windmilling when the engine is dead)
    const targetRpm = this.engineEnabled ? C.idleRpm + (C.maxRpm - C.idleRpm) * this.throttle : 180 + this.speed * 6;
    this.propRpm += (targetRpm - this.propRpm) * (1 - Math.exp(-3 * dt));
    this.heading = ((this.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  }

  _thrust() {
    const C = FlightDynamics.CONSTANTS;
    if (!this.engineEnabled) return 0;
    return this.throttle * C.maxThrust * Math.max(0, 1 - this.speed / C.thrustFadeSpeed);
  }

  _dragForce(cl) {
    const C = FlightDynamics.CONSTANTS;
    const V = this.speed;
    let k = C.dragK + C.inducedK * cl * cl + C.flapDragK * this.flapPos;
    if (!this.engineEnabled) k += C.windmillDragK;
    let d = V * V * k;
    if (V > C.maxSpeed) d += C.overspeedDrag * (V - C.maxSpeed) * (V - C.maxSpeed);
    return d;
  }

  _stepAir(dt, ax, cf, terrain) {
    const C = FlightDynamics.CONSTANTS;
    const g = C.gravity;
    const V = Math.max(this.speed, 0);
    const cosR = Math.cos(this.roll);
    const alpha = this.pitch - this.gamma;
    this.alpha = alpha;
    const cl = this.liftCoefficient(alpha, this.flapPos);
    const lift = C.liftK * V * V * cl;
    const vd = Math.max(V, 14);

    // stall state
    const vs = this.stallSpeedNow;
    const aStall = alpha > C.alphaCrit || this.pitch > C.stallPitch;
    this.isStalled = aStall || V < vs * 0.98;
    this.stallWarning = this.isStalled || V < vs * 1.1 || alpha > C.alphaCrit * 0.92;
    this.airTime += dt;

    // speed and flight path
    const thrust = this._thrust();
    const drag = this._dragForce(cl);
    this.speed = Math.max(0, V + ((thrust - drag) / C.mass - g * Math.sin(this.gamma)) * dt);
    const gammaRate = (lift * cosR - g * Math.cos(this.gamma)) / vd;
    this.gamma = Math.max(-1.35, Math.min(1.35, this.gamma + gammaRate * dt));
    const headingRate = (lift * Math.sin(this.roll)) / (vd * Math.max(Math.cos(this.gamma), 0.3)) + ax.yaw * C.rudderTurnRate * cf * Math.min(1, V / 30);
    this.heading += headingRate * dt;
    this.gForce = Math.max(-3, Math.min(6, lift / g));

    // attitude: elevator + trim/stability + stall nose drop
    const authE = Math.min(1, Math.max(0.35, V / 30)) * Math.min(1, Math.max(0.45, 50 / Math.max(V, 1)));
    const elev = ax.pitch * C.maxPitchRate * authE * cf;
    const clReq = g / (C.liftK * Math.max(V * V, 150) * Math.max(cosR, 0.5));
    const cl0 = C.cl0 + C.flapCl * this.flapPos;
    const alphaReq = Math.max(-0.06, Math.min(C.alphaCrit * 0.85, (clReq - cl0) / C.clSlope));
    const stab = C.pitchStability * (alphaReq - alpha);
    const drop = aStall ? C.stallNoseDrop : 0;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + (elev + stab - drop) * dt));

    // roll: bank angle follows the stick, wing drop in a stall
    const authR = Math.min(1, Math.max(0.3, V / 28));
    let target = ax.roll * C.maxBank * cf;
    if (this.isStalled) target *= 0.5;
    this.roll += (target - this.roll) * (1 - Math.exp(-C.rollResponse * authR * dt));
    if (aStall) {
      const side = this.roll >= 0 ? 1 : -1;
      this.roll += side * 0.25 * dt + Math.sin(this._time * 19) * 0.004;
    }
    this.roll = Math.max(-1.5, Math.min(1.5, this.roll));

    // move
    const cg = Math.cos(this.gamma);
    const v = this.speed;
    this.position.x += v * cg * Math.sin(this.heading) * dt;
    this.position.y += v * Math.sin(this.gamma) * dt;
    this.position.z -= v * cg * Math.cos(this.heading) * dt;
    this.verticalSpeed = v * Math.sin(this.gamma);

    this._checkContact(terrain, true);
  }

  _slopeAt(terrain, x, z) {
    const sx = Math.sin(this.heading) * 5;
    const sz = -Math.cos(this.heading) * 5;
    return Math.atan2(terrain.heightAt(x + sx, z + sz) - terrain.heightAt(x - sx, z - sz), 10);
  }

  _checkContact(terrain, airborne) {
    const C = FlightDynamics.CONSTANTS;
    const p = this.position;
    const h = terrain.heightAt(p.x, p.z);
    const fx = Math.sin(this.heading);
    const fz = -Math.cos(this.heading);

    // sea contact: anything touching the water is a crash
    if (h < C.landLevel) {
      if (p.y - C.gearHeight <= Math.max(h, 0) + 0.3) {
        this.events.crash = airborne ? 'Ditched in the sea' : 'Rolled off the island into the sea';
        this.position.y = Math.max(h, 0) + C.gearHeight;
      }
      return;
    }

    const surface = h + C.surfaceOffset;
    const slope = this._slopeAt(terrain, p.x, p.z);

    // hillside ahead: the nose probe hits terrain above the fuselage
    const noseH = terrain.heightAt(p.x + fx * 4.2, p.z + fz * 4.2) + C.surfaceOffset;
    const noseY = p.y + Math.sin(this.pitch) * 4.2 - 0.2;
    if (noseH > noseY && noseH > 0.6 && (airborne || this.speed > 12)) {
      this.events.crash = 'Flew into terrain';
      return;
    }

    if (airborne) {
      if (p.y - C.gearHeight > surface) return;
      const closing = this.speed * Math.sin(Math.max(0, slope - this.gamma));
      const vsDown = Math.max(0, -this.verticalSpeed, closing);
      const relPitch = this.pitch - slope;
      let reason = null;
      if (vsDown > C.crashVerticalSpeed) reason = 'Crashed into the ground (' + vsDown.toFixed(1) + ' m/s)';
      else if (Math.abs(this.roll) > C.crashRoll) reason = 'Wing struck the ground';
      else if (relPitch < C.crashNoseDown) reason = 'Nose-first impact';
      if (reason) {
        this.events.crash = reason;
        return;
      }
      this.onGround = true;
      this.groundTime = 0;
      this.airTime = 0;
      this.gamma = slope;
      this.verticalSpeed = 0;
      this.position.y = surface + C.gearHeight;
      this.events.touchdown = { verticalSpeed: vsDown, speed: this.speed, roll: this.roll, pitch: this.pitch };
    }
  }

  _stepGround(dt, ax, cf, terrain) {
    const C = FlightDynamics.CONSTANTS;
    const g = C.gravity;
    const p = this.position;
    this.isStalled = false;
    this.stallWarning = false;
    this.groundTime += dt;
    const slope = this._slopeAt(terrain, p.x, p.z);
    this.groundSlope = slope;

    // forward speed: thrust - aero drag - rolling friction - slope
    const thrust = this._thrust();
    const alphaG = this.pitch - slope;
    const cl = this.liftCoefficient(alphaG, this.flapPos);
    const drag = this._dragForce(0);
    let acc = (thrust - drag) / C.mass - g * Math.sin(slope);
    if (this.speed > 0.02) acc -= C.rollingFriction * g;
    else if (acc < C.rollingFriction * g && acc > -C.rollingFriction * g) acc = 0;
    this.speed = Math.max(0, this.speed + acc * dt);
    if (this.speed < 0.04 && thrust < 150) this.speed = 0;

    // steering (rudder + nosewheel) fades with speed
    const steer = ax.yaw * C.groundSteerRate * cf * Math.min(1, this.speed / 5) * (1 - 0.55 * Math.min(1, this.speed / 45));
    this.heading += steer * dt;

    // attitude on the ground: sits level (follows the slope); pulling back above ~rotation speed raises the nose
    const rotAuth = Math.min(1, Math.max(0, (this.speed - C.rotationSpeed * 0.75) / (C.rotationSpeed * 0.3)));
    const pullUp = Math.max(0, ax.pitch) * cf * C.groundMaxPitch * rotAuth;
    const targetPitch = slope + pullUp + (this.speed > C.rotationSpeed ? 0.03 : 0);
    this.pitch += (targetPitch - this.pitch) * (1 - Math.exp(-4 * dt));
    this.roll += (0 - this.roll) * (1 - Math.exp(-6 * dt));
    this.alpha = this.pitch - slope;
    this.gamma = slope;

    // move along the ground, glued to the surface
    p.x += this.speed * Math.sin(this.heading) * dt;
    p.z -= this.speed * Math.cos(this.heading) * dt;
    const h = terrain.heightAt(p.x, p.z);
    p.y = Math.max(h, 0) + C.surfaceOffset + C.gearHeight;
    this.verticalSpeed = 0;
    this.gForce = 1;

    this._checkContact(terrain, false);
    if (this.events.crash) return;

    // lift-off when lift beats weight (needs a short settle time so a bounce does not instantly re-launch)
    const lift = C.liftK * this.speed * this.speed * cl;
    if (this.groundTime > 0.5 && lift > g * 1.04 && this.pitch - slope > 0.04) {
      this.onGround = false;
      this.airTime = 0;
      this.gamma = slope;
      this.events.liftoff = true;
    }
  }

  getState() {
    const C = FlightDynamics.CONSTANTS;
    return {
      position: this.position,
      heading: this.heading,
      pitch: this.pitch,
      roll: this.roll,
      speed: this.speed,
      verticalSpeed: this.verticalSpeed,
      altitude: Math.max(0, this.position.y - C.gearHeight),
      throttle: this.throttle,
      flap: this.flap,
      flapPosition: this.flapPos,
      onGround: this.onGround,
      isStalled: this.isStalled,
      stallWarning: this.stallWarning,
      alpha: this.alpha,
      gForce: this.gForce,
      propRpm: this.propRpm,
    };
  }
}

FlightDynamics.CONSTANTS = (function buildFlightConstants() {
  // every tunable number of the flight model lives here
  const C = {
    mass: 1100,            // kg
    gravity: 9.81,
    maxThrust: 4200,       // N static thrust at full throttle (fades linearly to 0 at thrustFadeSpeed)
    thrustFadeSpeed: 120,  // m/s
    dragK: 0.28,           // parasite drag: D = dragK * V^2 (N)
    inducedK: 0.03,
    flapDragK: 0.16,       // extra drag coefficient at full flap (caps top speed with flaps down)
    windmillDragK: 0.05,
    overspeedDrag: 60,
    stallSpeed: 28,        // m/s clean, 1 g at CLmax
    rotationSpeed: 30,     // m/s
    maxSpeed: 75,          // m/s, drag wall above this
    flapStallReduction: 4, // m/s lower stall speed with flaps down
    flapMaxSpeed: 48,      // m/s, flaps overspeed limit (damage model reads this)
    flapTravelTime: 1.6,   // s
    cl0: 0.25,
    clSlope: 4.6,          // per radian
    clMax: 1.5,
    stallPitch: 1.0,       // rad: nose this high is a stall regardless of speed
    maxPitchRate: 0.6,     // rad/s at full elevator
    pitchStability: 2.0,   // 1/s
    stallNoseDrop: 0.7,    // rad/s
    maxBank: 1.0,          // rad (about 57 deg)
    rollResponse: 2.2,     // 1/s
    rudderTurnRate: 0.14,  // rad/s
    groundSteerRate: 0.5,  // rad/s
    groundMaxPitch: 0.3,   // rad
    rollingFriction: 0.03,
    gearHeight: 1.5,       // m from fuselage centre to wheel bottoms
    surfaceOffset: 0.2,    // runway slab sits this far above the terrain height
    landLevel: 0.3,        // terrain lower than this counts as water
    crashVerticalSpeed: 9.5,
    crashRoll: 0.6,
    crashNoseDown: -0.3,
    idleRpm: 700,
    maxRpm: 2300,
  };
  C.liftK = C.gravity / (C.stallSpeed * C.stallSpeed * C.clMax);
  C.alphaCrit = (C.clMax - C.cl0) / C.clSlope;
  const ratio = C.stallSpeed / (C.stallSpeed - C.flapStallReduction);
  C.flapCl = C.clMax * (ratio * ratio - 1);
  return C;
})();

window.TW = window.TW || {};
TW.FlightDynamics = FlightDynamics;
