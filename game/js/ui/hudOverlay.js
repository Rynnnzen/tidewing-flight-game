class HudOverlay {
  // Manages all DOM HUD readouts, scrolling compass tape, fuel/damage/throttle bars,
  // mission objective + target distance, blinking STALL warning, and timed touchdown/crash banners.
  constructor() {
    const el = (id) => document.getElementById(id);
    this.refs = {
      root: el('hud'),
      alt: el('hud-alt'),
      spd: el('hud-spd'),
      vs: el('hud-vs'),
      hdg: el('hud-hdg'),
      strip: el('compass-strip'),
      compass: el('compass'),
      thr: el('bar-thr'),
      fuel: el('bar-fuel'),
      dmg: el('bar-dmg'),
      thrTxt: el('txt-thr'),
      fuelTxt: el('txt-fuel'),
      dmgTxt: el('txt-dmg'),
      objective: el('objective-text'),
      distance: el('hud-distance'),
      stall: el('hud-stall'),
      message: el('hud-message'),
      reticle: el('reticle'),
    };

    this.compassPxPerDeg = 4;
    this._messageTimer = 0;
    this._buildCompassStrip();
  }

  _buildCompassStrip() {
    const strip = this.refs.strip;
    if (!strip) return;
    const px = this.compassPxPerDeg;
    const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    let html = '';
    for (let d = -360; d <= 720; d += 10) {
      const hd = ((d % 360) + 360) % 360;
      const x = (d + 360) * px;
      const major = hd % 30 === 0;
      html += '<i class="tick' + (major ? ' major' : '') + '" style="left:' + x + 'px"></i>';
      if (major) {
        html += '<b class="lbl" style="left:' + x + 'px">' + (names[hd] || String(hd).padStart(3, '0')) + '</b>';
      }
    }
    strip.innerHTML = html;
  }

  setVisible(visible) {
    if (this.refs.root) {
      this.refs.root.classList.toggle('hidden', !visible);
    }
  }

  setObjective(text, distanceText) {
    if (this.refs.objective && text !== undefined) {
      this.refs.objective.textContent = text;
    }
    if (this.refs.distance && distanceText !== undefined) {
      this.refs.distance.textContent = distanceText;
      this.refs.distance.classList.toggle('hidden', !distanceText);
    }
  }

  showMessage(text, duration, isWarning) {
    const el = this.refs.message;
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('warn', !!isWarning);
    el.classList.remove('hidden');
    this._messageTimer = duration > 0 ? duration : 0;
  }

  clearMessage() {
    if (this.refs.message) {
      this.refs.message.classList.add('hidden');
      this.refs.message.classList.remove('warn');
    }
    this._messageTimer = 0;
  }

  update(state, dt) {
    if (!state) return;
    const step = dt !== undefined ? dt : 0.016;
    const r = this.refs;

    if (this._messageTimer > 0) {
      this._messageTimer -= step;
      if (this._messageTimer <= 0) {
        this.clearMessage();
      }
    }

    // Altitude (m)
    const alt = state.altitude !== undefined
      ? state.altitude
      : (state.position ? state.position.y : 0);
    if (r.alt) r.alt.textContent = String(Math.max(0, Math.round(alt)));

    // Airspeed (knots: 1 m/s = 1.94384 kt)
    const knots = (state.speed || 0) * 1.94384;
    if (r.spd) r.spd.textContent = String(Math.max(0, Math.round(knots)));

    // Vertical speed (m/s)
    const vs = state.verticalSpeed || 0;
    if (r.vs) {
      const sign = vs > 0.05 ? '+' : '';
      r.vs.textContent = sign + vs.toFixed(1);
    }

    // Heading (000..359 deg) & scrolling compass strip
    const hdgDeg = ((((state.heading || 0) * 180) / Math.PI) % 360 + 360) % 360;
    if (r.hdg) r.hdg.textContent = String(Math.round(hdgDeg) % 360).padStart(3, '0');
    if (r.strip && r.compass) {
      const width = r.compass.clientWidth || 380;
      const offsetX = width / 2 - (hdgDeg + 360) * this.compassPxPerDeg;
      r.strip.style.transform = 'translateX(' + offsetX.toFixed(1) + 'px)';
    }

    // Throttle bar (0..100%)
    const thrPct = Math.round(Math.max(0, Math.min(1, state.throttle || 0)) * 100);
    if (r.thr) r.thr.style.width = thrPct + '%';
    if (r.thrTxt) r.thrTxt.textContent = thrPct + '%';

    // Fuel bar (0..100%)
    const fuelPct = Math.round(Math.max(0, Math.min(100, state.fuel !== undefined ? state.fuel : 100)));
    if (r.fuel) {
      r.fuel.style.width = fuelPct + '%';
      r.fuel.classList.toggle('low', fuelPct < 20);
    }
    if (r.fuelTxt) r.fuelTxt.textContent = fuelPct + '%';

    // Damage bar (0..100%)
    const dmgPct = Math.round(Math.max(0, Math.min(100, state.damage !== undefined ? state.damage : 0)));
    if (r.dmg) r.dmg.style.width = dmgPct + '%';
    if (r.dmgTxt) r.dmgTxt.textContent = dmgPct + '%';

    // Objective & distance to target
    if (state.objective !== undefined && r.objective) {
      r.objective.textContent = state.objective;
    }
    if (r.distance) {
      if (typeof state.targetDistance === 'number' && isFinite(state.targetDistance)) {
        const d = state.targetDistance;
        r.distance.textContent = d >= 1000 ? (d / 1000).toFixed(2) + ' km' : Math.round(d) + ' m';
        r.distance.classList.remove('hidden');
      } else {
        r.distance.textContent = '';
        r.distance.classList.add('hidden');
      }
    }

    // Blinking STALL warning
    if (r.stall) {
      const showStall = !!(state.isStalled || state.stallWarning) && !state.onGround;
      r.stall.classList.toggle('hidden', !showStall);
      if (showStall) {
        r.stall.textContent = state.isStalled ? 'STALL!' : 'STALL WARNING';
      }
    }

    // Hide center reticle in cockpit view to keep windshield clear
    if (r.reticle && state.cameraMode !== undefined) {
      r.reticle.classList.toggle('hidden', state.cameraMode === 'cockpit');
    }
  }
}

window.TW = window.TW || {};
TW.HudOverlay = HudOverlay;
