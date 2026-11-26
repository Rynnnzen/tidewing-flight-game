class GameLoop {
  // Fixed-timestep simulation (default 120 Hz, accumulator) + render on requestAnimationFrame.
  //   update(dt)               called 0..N times per frame with dt = 1/hz
  //   render(alpha, frameDt)   called once per frame; alpha = leftover accumulator fraction (0..1)
  constructor(update, render, options) {
    const opt = options || {};
    this.update = update;
    this.render = render;
    this.hz = opt.hz || 120;
    this.step = 1 / this.hz;
    this.maxFrame = opt.maxFrame || 0.1;
    this.maxSteps = opt.maxSteps || 24;
    this.accumulator = 0;
    this.lastTime = 0;
    this.running = false;
    this.paused = false; // when true: render only, no simulation steps
    this.timeScale = 1;
    this.simTime = 0;
    this.frameCount = 0;
    this.fps = 60;
    this._raf = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.accumulator = 0;
    this.lastTime = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  _tick(now) {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._tick); // schedule first so an exception cannot kill the loop
    let frame = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!(frame > 0)) frame = this.step;
    if (frame > this.maxFrame) frame = this.maxFrame;
    this.fps += (1 / frame - this.fps) * 0.05;
    this.frameCount++;

    if (!this.paused) {
      this.accumulator += frame * this.timeScale;
      let steps = 0;
      while (this.accumulator >= this.step && steps < this.maxSteps) {
        this.update(this.step);
        this.accumulator -= this.step;
        this.simTime += this.step;
        steps++;
      }
      if (steps === this.maxSteps) this.accumulator = 0; // spiral-of-death guard
    }
    this.render(this.accumulator / this.step, frame);
  }
}

window.TW = window.TW || {};
TW.GameLoop = GameLoop;
