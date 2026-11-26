function buildSky(scene) {
  // Dusk dome (gradient shader), warm sun (DirectionalLight + round sprite), HemisphereLight and fog.
  // The sun is static (late afternoon, low in the west). Call follow(camera.position) every frame.
  const sunDirection = new THREE.Vector3(-0.9, 0.22, -0.3).normalize();
  const fogColor = new THREE.Color(0xf0a070);
  const group = new THREE.Group();
  group.name = 'sky';

  const domeMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x2c2260) },
      uMid: { value: new THREE.Color(0x8a4f9a) },
      uHorizon: { value: fogColor.clone() },
      uBelow: { value: fogColor.clone().multiplyScalar(0.95) },
      uSunDir: { value: sunDirection.clone() },
      uSunColor: { value: new THREE.Color(0xffc27a) },
    },
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uZenith;',
      'uniform vec3 uMid;',
      'uniform vec3 uHorizon;',
      'uniform vec3 uBelow;',
      'uniform vec3 uSunDir;',
      'uniform vec3 uSunColor;',
      'varying vec3 vDir;',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  vec3 col;',
      '  if (h >= 0.0) {',
      '    col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));',
      '    col = mix(col, uZenith, smoothstep(0.18, 0.95, h));',
      '  } else {',
      '    col = mix(uHorizon, uBelow, smoothstep(0.0, 0.25, -h));',
      '  }',
      '  float s = max(dot(d, normalize(uSunDir)), 0.0);',
      '  col += uSunColor * (pow(s, 6.0) * 0.38 + pow(s, 48.0) * 0.45);',
      '  col = mix(col, vec3(1.0, 0.93, 0.78), smoothstep(0.9994, 0.99985, s));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 20), domeMaterial);
  dome.frustumCulled = false;
  dome.renderOrder = -1000;
  group.add(dome);

  // round sun sprite with a procedural canvas gradient (no image files)
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(255,248,225,1)');
  grad.addColorStop(0.18, 'rgba(255,226,160,0.95)');
  grad.addColorStop(0.35, 'rgba(255,170,90,0.45)');
  grad.addColorStop(1.0, 'rgba(255,120,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const sunTexture = new THREE.CanvasTexture(c);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  sunSprite.scale.set(1500, 1500, 1);
  sunSprite.position.copy(sunDirection).multiplyScalar(8500);
  sunSprite.renderOrder = -900;
  group.add(sunSprite);

  const sunLight = new THREE.DirectionalLight(0xffb870, 1.15);
  sunLight.position.copy(sunDirection).multiplyScalar(3000);
  sunLight.name = 'sunLight';

  const hemiLight = new THREE.HemisphereLight(0x9a78b8, 0x3e7a78, 0.78);
  hemiLight.name = 'hemiLight';

  if (scene) {
    scene.add(group);
    scene.add(sunLight);
    scene.add(sunLight.target);
    scene.add(hemiLight);
    scene.fog = new THREE.Fog(fogColor.getHex(), 1400, 7600);
    scene.background = fogColor.clone();
  }

  return {
    group,
    sunLight,
    hemiLight,
    sunDirection,
    fogColor,
    update(dt) {
      // static late-afternoon sun: nothing to animate yet
    },
    follow(position) {
      group.position.copy(position);
    },
  };
}

window.TW = window.TW || {};
TW.buildSky = buildSky;
