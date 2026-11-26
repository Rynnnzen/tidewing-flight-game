class CrashEffects {
  // Visual crash feedback: transient camera shake, rising low-poly smoke puffs, and tumbling debris boxes.
  constructor(scene) {
    this.scene = scene || null;
    this.active = false;
    this.crashReason = '';
    this.crashMessage = '';
    this.origin = new THREE.Vector3();

    this.shakeTimer = 0;
    this.shakeDuration = 1.1;
    this.shakeIntensity = 1.6;
    this.smolderTimer = 0;
    this._emitAccum = 0;

    this._group = new THREE.Group();
    this._group.name = 'crashEffects';
    this._debris = [];
    this._smoke = [];

    this._debrisGeo = new THREE.BoxGeometry(0.65, 0.35, 0.9);
    this._smokeGeo = new THREE.DodecahedronGeometry(1.1, 0);

    this._debrisMats = [
      new THREE.MeshLambertMaterial({ color: 0xf4e4c1 }),
      new THREE.MeshLambertMaterial({ color: 0xd95b43 }),
      new THREE.MeshLambertMaterial({ color: 0x3b3545 }),
    ];

    if (this.scene) {
      this.scene.add(this._group);
    }
  }

  triggerCrash(position, reason) {
    this.reset();
    this.active = true;
    this.crashReason = reason || 'Impact';
    this.crashMessage = 'CRASHED: ' + this.crashReason;
    if (position) {
      this.origin.copy(position);
    }

    this.shakeTimer = this.shakeDuration;
    this.smolderTimer = 8.0;
    this._emitAccum = 0;

    // Spawn burst of tumbling low-poly debris boxes
    const debrisCount = 18;
    for (let i = 0; i < debrisCount; i++) {
      const mat = this._debrisMats[i % this._debrisMats.length];
      const mesh = new THREE.Mesh(this._debrisGeo, mat);
      mesh.position.copy(this.origin);
      mesh.scale.set(0.6 + Math.random() * 1.1, 0.5 + Math.random() * 0.9, 0.6 + Math.random() * 1.2);
      this._group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const horiz = 5 + Math.random() * 16;
      this._debris.push({
        mesh: mesh,
        vx: Math.cos(angle) * horiz,
        vy: 5 + Math.random() * 13,
        vz: Math.sin(angle) * horiz,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9,
        rz: (Math.random() - 0.5) * 9,
        grounded: false,
      });
    }

    // Initial fireball/smoke burst
    for (let i = 0; i < 10; i++) {
      this._spawnSmokePuff(i < 4);
    }
  }

  _spawnSmokePuff(isEmber) {
    const color = isEmber ? 0xff7b3a : (Math.random() < 0.5 ? 0x3a3340 : 0x564c5c);
    const mat = new THREE.MeshLambertMaterial({
      color: color,
      transparent: true,
      opacity: isEmber ? 0.92 : 0.78,
    });
    const mesh = new THREE.Mesh(this._smokeGeo, mat);
    mesh.position.set(
      this.origin.x + (Math.random() - 0.5) * 3.5,
      this.origin.y + Math.random() * 1.6,
      this.origin.z + (Math.random() - 0.5) * 3.5
    );
    const baseScale = isEmber ? (0.9 + Math.random() * 0.7) : (0.7 + Math.random() * 0.8);
    mesh.scale.setScalar(baseScale);
    this._group.add(mesh);

    this._smoke.push({
      mesh: mesh,
      mat: mat,
      age: 0,
      maxAge: isEmber ? 1.4 : (3.2 + Math.random() * 1.8),
      vx: (Math.random() - 0.5) * 2.2 + 1.0,
      vy: isEmber ? (6.0 + Math.random() * 3.0) : (3.8 + Math.random() * 2.4),
      vz: (Math.random() - 0.5) * 2.2 + 0.5,
      baseScale: baseScale,
      growRate: isEmber ? 1.8 : 1.15,
    });
  }

  update(dt, terrain) {
    if (!this.active) return;
    const step = Math.min(dt || 0.016, 0.1);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - step);
    }

    // Continue emitting rising smoke while crash site smolders
    if (this.smolderTimer > 0) {
      this.smolderTimer -= step;
      this._emitAccum += step;
      while (this._emitAccum >= 0.22) {
        this._emitAccum -= 0.22;
        this._spawnSmokePuff(false);
      }
    }

    // Update debris
    const gravity = 14.0;
    for (let i = 0; i < this._debris.length; i++) {
      const d = this._debris[i];
      if (d.grounded) continue;
      d.vy -= gravity * step;
      d.mesh.position.x += d.vx * step;
      d.mesh.position.y += d.vy * step;
      d.mesh.position.z += d.vz * step;
      d.mesh.rotation.x += d.rx * step;
      d.mesh.rotation.y += d.ry * step;
      d.mesh.rotation.z += d.rz * step;

      const groundY = terrain && typeof terrain.heightAt === 'function'
        ? Math.max(0, terrain.heightAt(d.mesh.position.x, d.mesh.position.z))
        : 0;
      if (d.mesh.position.y <= groundY + 0.25) {
        d.mesh.position.y = groundY + 0.25;
        d.vx *= 0.35;
        d.vz *= 0.35;
        d.vy = -d.vy * 0.22;
        if (Math.abs(d.vy) < 0.8) {
          d.grounded = true;
        }
      }
    }

    // Update smoke puffs
    for (let i = this._smoke.length - 1; i >= 0; i--) {
      const s = this._smoke[i];
      s.age += step;
      if (s.age >= s.maxAge) {
        this._group.remove(s.mesh);
        s.mat.dispose();
        this._smoke.splice(i, 1);
        continue;
      }
      const t = s.age / s.maxAge;
      s.mesh.position.x += s.vx * step;
      s.mesh.position.y += s.vy * step;
      s.mesh.position.z += s.vz * step;
      const scale = s.baseScale * (1 + t * s.growRate * 2.2);
      s.mesh.scale.setScalar(scale);
      s.mat.opacity = Math.max(0, (1 - t) * 0.78);
    }
  }

  getCameraShakeOffset() {
    if (!this.active || this.shakeTimer <= 0) {
      return { x: 0, y: 0, z: 0 };
    }
    const norm = this.shakeTimer / this.shakeDuration;
    const amp = this.shakeIntensity * norm * norm;
    return {
      x: (Math.random() - 0.5) * 2 * amp,
      y: (Math.random() - 0.5) * 2 * amp,
      z: (Math.random() - 0.5) * 2 * amp,
    };
  }

  reset() {
    this.active = false;
    this.shakeTimer = 0;
    this.smolderTimer = 0;
    this.crashReason = '';
    this.crashMessage = '';
    for (let i = 0; i < this._debris.length; i++) {
      this._group.remove(this._debris[i].mesh);
    }
    this._debris = [];
    for (let i = 0; i < this._smoke.length; i++) {
      this._group.remove(this._smoke[i].mesh);
      this._smoke[i].mat.dispose();
    }
    this._smoke = [];
  }

  dispose() {
    this.reset();
    if (this.scene && this._group.parent === this.scene) {
      this.scene.remove(this._group);
    }
    this._debrisGeo.dispose();
    this._smokeGeo.dispose();
    for (let i = 0; i < this._debrisMats.length; i++) {
      this._debrisMats[i].dispose();
    }
  }
}

window.TW = window.TW || {};
TW.CrashEffects = CrashEffects;
