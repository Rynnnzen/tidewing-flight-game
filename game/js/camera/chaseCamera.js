class ChaseCamera {
  // Smooth third-person chase camera trailing 14 m behind and 5 m above the aircraft.
  // Lerps at 4% per 60 Hz frame, looks slightly ahead of the nose, and widens FOV by +6 deg above 60 m/s.
  constructor(camera, options) {
    const opt = options || {};
    this.camera = camera;
    this.distanceBack = opt.distanceBack !== undefined ? opt.distanceBack : 14;
    this.heightUp = opt.heightUp !== undefined ? opt.heightUp : 5;
    this.lookAhead = opt.lookAhead !== undefined ? opt.lookAhead : 16;
    this.lookUp = opt.lookUp !== undefined ? opt.lookUp : 1.4;
    this.lerpPerFrame = opt.lerpPerFrame !== undefined ? opt.lerpPerFrame : 0.04;
    this.baseFov = opt.baseFov !== undefined ? opt.baseFov : (camera ? camera.fov : 62);
    this.fovKickSpeed = opt.fovKickSpeed !== undefined ? opt.fovKickSpeed : 60;
    this.fovKickAmount = opt.fovKickAmount !== undefined ? opt.fovKickAmount : 6;
    this.nearPlane = opt.nearPlane !== undefined ? opt.nearPlane : 0.5;

    this._currentPos = new THREE.Vector3();
    this._targetPos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._initialized = false;
  }

  snap(aircraftPosition, aircraftHeading) {
    const h = aircraftHeading || 0;
    const fwdX = Math.sin(h);
    const fwdZ = -Math.cos(h);
    this._currentPos.set(
      aircraftPosition.x - fwdX * this.distanceBack,
      aircraftPosition.y + this.heightUp,
      aircraftPosition.z - fwdZ * this.distanceBack
    );
    this._initialized = true;
  }

  update(dt, aircraftPosition, aircraftHeading, speed, terrain) {
    if (!this.camera || !aircraftPosition) return;

    const safeDt = Math.max(0.0001, Math.min(dt || 0.016, 0.1));
    const h = aircraftHeading || 0;
    const fwdX = Math.sin(h);
    const fwdZ = -Math.cos(h);

    this._targetPos.set(
      aircraftPosition.x - fwdX * this.distanceBack,
      aircraftPosition.y + this.heightUp,
      aircraftPosition.z - fwdZ * this.distanceBack
    );

    if (terrain && typeof terrain.heightAt === 'function') {
      const groundY = Math.max(0, terrain.heightAt(this._targetPos.x, this._targetPos.z)) + 2.2;
      if (this._targetPos.y < groundY) {
        this._targetPos.y = groundY;
      }
    }

    if (!this._initialized) {
      this._currentPos.copy(this._targetPos);
      this._initialized = true;
    } else {
      // 4% per 60 fps frame, scaled cleanly for variable refresh rates
      const alpha = 1 - Math.pow(1 - this.lerpPerFrame, safeDt * 60);
      this._currentPos.lerp(this._targetPos, alpha);
    }

    this._lookTarget.set(
      aircraftPosition.x + fwdX * this.lookAhead,
      aircraftPosition.y + this.lookUp,
      aircraftPosition.z + fwdZ * this.lookAhead
    );

    this.camera.position.copy(this._currentPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this._lookTarget);

    // Dynamic FOV kick above 60 m/s
    const spd = speed || 0;
    const targetFov = spd > this.fovKickSpeed ? this.baseFov + this.fovKickAmount : this.baseFov;
    const fovAlpha = 1 - Math.exp(-5 * safeDt);
    const nextFov = this.camera.fov + (targetFov - this.camera.fov) * fovAlpha;
    let projDirty = false;
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      projDirty = true;
    }
    if (Math.abs(this.camera.near - this.nearPlane) > 0.001) {
      this.camera.near = this.nearPlane;
      projDirty = true;
    }
    if (projDirty) {
      this.camera.updateProjectionMatrix();
    }
  }
}

window.TW = window.TW || {};
TW.ChaseCamera = ChaseCamera;
