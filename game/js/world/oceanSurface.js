function buildOcean() {
  // Turquoise sea: 8000 x 8000 m plane, vertex waves in the vertex shader (world-space, so the plane may follow the camera).
  const SIZE = 8000;
  const SEG = 200;
  const CELL = SIZE / SEG;

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.9, 0.22, -0.3).normalize() },
      uDeep: { value: new THREE.Color(0x0a6f82) },
      uShallow: { value: new THREE.Color(0x27c0b8) },
      uHorizon: { value: new THREE.Color(0xf2a273) },
      uZenith: { value: new THREE.Color(0x6e5aa0) },
      uSunColor: { value: new THREE.Color(0xffb36b) },
    },
  ]);

  const vertexShader = [
    'uniform float uTime;',
    'varying vec3 vWorld;',
    'varying float vHeight;',
    '#include <fog_pars_vertex>',
    'float waveHeight(vec2 p, float t) {',
    '  return 0.50 * sin(p.x * 0.031 + t * 0.80)',
    '       + 0.35 * sin(p.y * 0.043 - t * 0.65 + 1.3)',
    '       + 0.25 * sin((p.x + p.y) * 0.050 + t * 1.10);',
    '}',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  float h = waveHeight(wp.xz, uTime);',
    '  wp.y += h;',
    '  vWorld = wp.xyz;',
    '  vHeight = h;',
    '  vec4 mvPosition = viewMatrix * wp;',
    '  gl_Position = projectionMatrix * mvPosition;',
    '  #include <fog_vertex>',
    '}',
  ].join('\n');

  const fragmentShader = [
    'uniform float uTime;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uDeep;',
    'uniform vec3 uShallow;',
    'uniform vec3 uHorizon;',
    'uniform vec3 uZenith;',
    'uniform vec3 uSunColor;',
    'varying vec3 vWorld;',
    'varying float vHeight;',
    '#include <fog_pars_fragment>',
    'void main() {',
    '  vec2 p = vWorld.xz;',
    '  float t = uTime;',
    '  // analytic slope of the big swells + small ripples for sun glitter',
    '  float dx = 0.50 * 0.031 * cos(p.x * 0.031 + t * 0.80) + 0.25 * 0.050 * cos((p.x + p.y) * 0.050 + t * 1.10);',
    '  float dz = 0.35 * 0.043 * cos(p.y * 0.043 - t * 0.65 + 1.3) + 0.25 * 0.050 * cos((p.x + p.y) * 0.050 + t * 1.10);',
    '  float camDist = length(cameraPosition - vWorld);',
    '  float rip = 1.0 - smoothstep(150.0, 900.0, camDist);',
    '  dx += rip * (0.030 * cos(p.x * 0.31 + p.y * 0.17 + t * 1.9) + 0.020 * cos(p.y * 0.53 - t * 2.3));',
    '  dz += rip * (0.030 * cos(p.y * 0.27 - p.x * 0.11 - t * 1.7) + 0.020 * cos(p.x * 0.61 + t * 2.1));',
    '  vec3 N = normalize(vec3(-dx * 1.6, 1.0, -dz * 1.6));',
    '  vec3 V = normalize(cameraPosition - vWorld);',
    '  float ndv = max(dot(N, V), 0.0);',
    '  float fres = pow(1.0 - ndv, 3.0);',
    '  vec3 base = mix(uDeep, uShallow, clamp(0.35 + vHeight * 0.35 + ndv * 0.25, 0.0, 1.0));',
    '  vec3 R = reflect(-V, N);',
    '  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.8, 0.0, 1.0));',
    '  vec3 col = mix(base, sky, clamp(fres * 0.85, 0.0, 0.9));',
    '  vec3 H = normalize(uSunDir + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 140.0);',
    '  float glow = pow(max(dot(R, uSunDir), 0.0), 12.0);',
    '  col += uSunColor * (spec * 1.3 + glow * 0.28);',
    '  // soft foam tint on wave crests',
    '  col += vec3(0.10, 0.12, 0.11) * smoothstep(0.75, 1.1, vHeight);',
    '  gl_FragColor = vec4(col, mix(0.84, 1.0, fres));',
    '  #include <fog_fragment>',
    '}',
  ].join('\n');

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    fog: true,
    transparent: true,
  });

  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'ocean';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  const state = { time: 0 };

  // CPU mirror of the shader's swell height (for future splash / water-landing checks)
  function waveHeightAt(x, z) {
    const t = state.time;
    return 0.5 * Math.sin(x * 0.031 + t * 0.8) + 0.35 * Math.sin(z * 0.043 - t * 0.65 + 1.3) + 0.25 * Math.sin((x + z) * 0.05 + t * 1.1);
  }

  function update(dt, cameraPosition) {
    state.time += dt;
    uniforms.uTime.value = state.time;
    if (cameraPosition) {
      // follow the camera on a CELL-sized grid; waves are world-space so nothing visibly swims
      mesh.position.x = Math.round(cameraPosition.x / CELL) * CELL;
      mesh.position.z = Math.round(cameraPosition.z / CELL) * CELL;
    }
  }

  return { mesh, material, uniforms, update, waveHeightAt, level: 0, size: SIZE };
}

window.TW = window.TW || {};
TW.buildOcean = buildOcean;
