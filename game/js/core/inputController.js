class InputController {
  // Conventions of the smoothed axes:
  //   pitch    +1 = nose up (pull back). W/ArrowUp push the nose down, S/ArrowDown pull up (flight-stick style).
  //            Set invertPitch = true (or press KeyI) to swap.
  //   roll     +1 = bank right (ArrowRight), -1 = bank left (ArrowLeft)
  //   yaw      +1 = rudder right (KeyD), -1 = rudder left (KeyA)
  //   throttle  0..1 (Shift/E up, Ctrl/Q down, mouse wheel)
  // flags are true for exactly one update(dt) call after the key press (edge triggered):
  //   flapToggle (F), dropPressed (Space / left click in mouse mode), cameraToggle (C),
  //   pauseToggle (P / Escape), resetPressed (R), mouseModeToggle (M)
  // held state: brake (B).
  constructor(target) {
    this.target = target || window;
    this.canvas = null;
    this.keys = Object.create(null);
    this.axes = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
    this.raw = { pitch: 0, roll: 0, yaw: 0 };
    this.flags = {
      flapToggle: false,
      dropPressed: false,
      cameraToggle: false,
      pauseToggle: false,
      resetPressed: false,
      mouseModeToggle: false,
    };
    this.pending = Object.assign({}, this.flags);
    this.brake = false;
    this.invertPitch = false;
    this.throttleRate = 0.55;
    this.attackRate = 6;
    this.returnRate = 9;
    this.mouse = { mode: false, locked: false, stickX: 0, stickY: 0, dx: 0, dy: 0, clicked: false, sensitivity: 0.0022 };
    this.anyKeyCount = 0;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onLockChange = this._onLockChange.bind(this);

    this.target.addEventListener('keydown', this._onKeyDown);
    this.target.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('mousedown', this._onMouseDown);
    document.addEventListener('wheel', this._onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this._onLockChange);
  }

  attachCanvas(canvas) {
    this.canvas = canvas;
  }

  dispose() {
    this.target.removeEventListener('keydown', this._onKeyDown);
    this.target.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('mousedown', this._onMouseDown);
    document.removeEventListener('wheel', this._onWheel);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }

  isDown(code) {
    return !!this.keys[code];
  }

  setMouseMode(on) {
    this.mouse.mode = !!on;
    this.mouse.stickX = 0;
    this.mouse.stickY = 0;
    if (on) {
      this._requestLock();
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  _requestLock() {
    if (this.canvas && this.canvas.requestPointerLock && !document.pointerLockElement) {
      try {
        this.canvas.requestPointerLock();
      } catch (err) {
        /* pointer lock may be refused outside a user gesture; mouse mode still works unlocked */
      }
    }
  }

  _onLockChange() {
    this.mouse.locked = document.pointerLockElement === this.canvas && !!this.canvas;
    if (!this.mouse.locked && this.mouse.mode) {
      // player pressed Esc to release the pointer: leave mouse mode, keyboard takes over again
      this.mouse.mode = false;
      this.mouse.stickX = 0;
      this.mouse.stickY = 0;
    }
  }

  _onKeyDown(e) {
    const code = e.code;
    const handled = InputController.GAME_KEYS.indexOf(code) !== -1;
    if (handled) e.preventDefault();
    if (e.repeat) return;
    this.keys[code] = true;
    switch (code) {
      case 'KeyF': this.pending.flapToggle = true; break;
      case 'Space': this.pending.dropPressed = true; break;
      case 'KeyC': this.pending.cameraToggle = true; break;
      case 'KeyP':
      case 'Escape': this.pending.pauseToggle = true; break;
      case 'KeyR': this.pending.resetPressed = true; break;
      case 'KeyM':
        this.pending.mouseModeToggle = true;
        this.setMouseMode(!this.mouse.mode);
        break;
      case 'KeyI': this.invertPitch = !this.invertPitch; break;
      default: break;
    }
  }

  _onKeyUp(e) {
    this.keys[e.code] = false;
  }

  _onBlur() {
    for (const k in this.keys) this.keys[k] = false;
  }

  _onMouseMove(e) {
    if (!this.mouse.mode) return;
    const mx = typeof e.movementX === 'number' ? e.movementX : 0;
    const my = typeof e.movementY === 'number' ? e.movementY : 0;
    this.mouse.dx += mx;
    this.mouse.dy += my;
  }

  _onMouseDown(e) {
    if (e.button !== 0) return;
    const t = e.target;
    if (t && t.tagName === 'BUTTON') return; // menu buttons are not drop commands
    if (this.mouse.mode) {
      this.mouse.clicked = true;
      this.pending.dropPressed = true;
      if (!document.pointerLockElement) this._requestLock();
    }
  }

  _onWheel(e) {
    if (!e.deltaY) return;
    this.axes.throttle = Math.min(1, Math.max(0, this.axes.throttle - Math.sign(e.deltaY) * 0.05));
  }

  update(dt) {
    const k = this.keys;
    const m = this.mouse;

    // edge-triggered flags: valid for this tick only
    for (const name in this.flags) {
      this.flags[name] = this.pending[name];
      this.pending[name] = false;
    }
    this.brake = !!k.KeyB;

    // raw keyboard targets
    const up = (k.KeyW || k.ArrowUp) ? 1 : 0;
    const down = (k.KeyS || k.ArrowDown) ? 1 : 0;
    let pitchRaw = down - up; // nose up positive
    if (this.invertPitch) pitchRaw = -pitchRaw;
    let rollRaw = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0);
    let yawRaw = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);

    // mouse yoke: movement deflects a virtual stick that slowly recentres
    if (m.mode) {
      m.stickX = Math.max(-1, Math.min(1, m.stickX + m.dx * m.sensitivity));
      m.stickY = Math.max(-1, Math.min(1, m.stickY + m.dy * m.sensitivity));
      const decay = Math.exp(-0.9 * dt);
      m.stickX *= decay;
      m.stickY *= decay;
      rollRaw = Math.max(-1, Math.min(1, rollRaw + m.stickX * 1.6));
      const mp = this.invertPitch ? -m.stickY : m.stickY; // mouse back (down) = nose up
      pitchRaw = Math.max(-1, Math.min(1, pitchRaw + mp * 1.6));
    }
    m.dx = 0;
    m.dy = 0;

    this.raw.pitch = pitchRaw;
    this.raw.roll = rollRaw;
    this.raw.yaw = yawRaw;

    // smoothing (exponential approach, faster when returning to centre)
    const a = this.axes;
    const names = ['pitch', 'roll', 'yaw'];
    for (let i = 0; i < names.length; i++) {
      const n = names[i];
      const target = this.raw[n];
      const rate = target === 0 || Math.sign(target) !== Math.sign(a[n]) ? this.returnRate : this.attackRate;
      a[n] += (target - a[n]) * (1 - Math.exp(-rate * dt));
      if (Math.abs(a[n]) < 0.0005) a[n] = 0;
    }

    // throttle ramps while the key is held
    let thr = 0;
    if (k.ShiftLeft || k.ShiftRight || k.KeyE) thr += 1;
    if (k.ControlLeft || k.ControlRight || k.KeyQ) thr -= 1;
    a.throttle = Math.min(1, Math.max(0, a.throttle + thr * this.throttleRate * dt));
  }
}

InputController.GAME_KEYS = [
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyF', 'KeyB', 'KeyC', 'KeyM', 'KeyP', 'KeyR', 'KeyI', 'KeyE', 'KeyQ',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
];

window.TW = window.TW || {};
TW.InputController = InputController;
