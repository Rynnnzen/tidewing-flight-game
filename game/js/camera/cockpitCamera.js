class CockpitCamera {
  // First-person pilot seat camera mounted inside the Tidewing T-2 cabin.
  // Matches aircraft heading, pitch, and roll exactly, with a slight downward tilt so both horizon and instrument panel stay framed.
  constructor(camera, localOffset, options) {
    const opt = options || {};
    this.camera = camera;
    this.localOffset = localOffset
      ? localOffset.clone()
      : new THREE.Vector3(0, 0.34, -0.45);
    this.fov = opt.fov !== undefined ? opt.fov : 70;
    this.nearPlane = opt.nearPlane !== undefined ? opt.nearPlane : 0.1;
    this.pitchOffset = opt.pitchOffset !== undefined ? opt.pitchOffset : -0.06;

    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._worldOffset = new THREE.Vector3();
    this._quatAircraft = new THREE.Quaternion();
    this._quatTilt = new THREE.Quaternion();
  }

  update(dt, aircraftPosition, aircraftHeading, aircraftPitch, aircraftRoll) {
    if (!this.camera || !aircraftPosition) return;

    const heading = aircraftHeading || 0;
    const pitch = aircraftPitch || 0;
    const roll = aircraftRoll || 0;

    // Aircraft local frame uses YXZ: (pitch, -heading, -roll)
    this._euler.set(pitch, -heading, -roll, 'YXZ');
    this._quatAircraft.setFromEuler(this._euler);

    this._worldOffset.copy(this.localOffset).applyQuaternion(this._quatAircraft);
    this.camera.position.copy(aircraftPosition).add(this._worldOffset);

    if (this.pitchOffset !== 0) {
      this._quatTilt.setFromAxisAngle(CockpitCamera.AXIS_X, this.pitchOffset);
      this.camera.quaternion.copy(this._quatAircraft).multiply(this._quatTilt);
    } else {
      this.camera.quaternion.copy(this._quatAircraft);
    }

    let projDirty = false;
    if (Math.abs(this.camera.fov - this.fov) > 0.05) {
      this.camera.fov = this.fov;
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

CockpitCamera.AXIS_X = new THREE.Vector3(1, 0, 0);

window.TW = window.TW || {};
TW.CockpitCamera = CockpitCamera;
