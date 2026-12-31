// Renderer, camera, sky, light, water, haze and the frame loop.
import {
  ACESFilmicToneMapping, BackSide, Color, DirectionalLight, FogExp2, HemisphereLight, MathUtils, Mesh, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Water } from 'three/addons/objects/Water.js';
import { rippleNormals } from './textures.js';

const CLEAREST_PM25 = 13.425;
const HAZIEST_PM25 = 17;
const CLEAR = { horizon: new Color(0xc3d6e2), zenith: new Color(0x2a6fb4), fog: 0.0016, sun: 3.9 };
const HAZY = { horizon: new Color(0xc4bbab), zenith: new Color(0x9aa5a8), fog: 0.0058, sun: 2.6 };

// Limits a time step, so nothing jumps after the tab was in the background.
export const clampDelta = (seconds) => Math.min(Math.max(seconds, 0), 0.1);

export function supportsWebGL(makeCanvas) {
  try {
    return Boolean(makeCanvas().getContext('webgl2'));
  } catch {
    return false;
  }
}

const NARROWEST_FOV = 38;
const WIDEST_FOV = 74;
const FULL_VIEW_ASPECT = 1104 / 900; // the free space that shows the whole bay at the narrowest view

// Vertical field of view, in degrees, that keeps the bay's full width in the free space.
export function fieldOfView(freeWidth, height) {
  const halfHeight = Math.tan(MathUtils.degToRad(NARROWEST_FOV / 2));
  const needed = MathUtils.radToDeg(2 * Math.atan((halfHeight * FULL_VIEW_ASPECT * height) / freeWidth));
  if (needed <= NARROWEST_FOV + 1e-6) return NARROWEST_FOV;
  return Math.min(needed, WIDEST_FOV);
}

// Returns true once frames have averaged over the limit for a whole window.
export function createSlowFrameWatcher(limitSeconds = 0.04, windowSeconds = 2) {
  let elapsed = 0;
  let frames = 0;
  return (seconds) => {
    if (seconds > 0.5) return false; // the tab was in the background
    elapsed += seconds;
    frames += 1;
    if (elapsed < windowSeconds) return false;
    const isSlow = elapsed / frames > limitSeconds;
    elapsed = 0;
    frames = 0;
    return isSlow;
  };
}

function createSky(sunDirection) {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new Color() },
      zenith: { value: new Color() },
      sunDirection: { value: sunDirection },
      cloudiness: { value: 1 },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 horizon, zenith, sunDirection;
      uniform float cloudiness;
      varying vec3 vDirection;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float sum = 0.0, scale = 0.5;
        for (int i = 0; i < 5; i++) { sum += noise(p) * scale; p = p * 2.03 + 7.1; scale *= 0.5; }
        return sum;
      }
      void main() {
        vec3 d = normalize(vDirection);
        float up = max(d.y, 0.0);
        vec3 color = mix(horizon, zenith, smoothstep(0.0, 0.42, up));
        float toSun = max(dot(d, sunDirection), 0.0);
        color += vec3(1.0, 0.62, 0.3) * (pow(toSun, 6.0) * 0.22 + pow(toSun, 240.0) * 1.6);
        vec2 p = d.xz / (up + 0.16);
        float cloud = smoothstep(0.46, 0.78, fbm(p * vec2(1.1, 1.7) + 3.0)) * smoothstep(0.02, 0.22, up);
        vec3 lit = mix(vec3(0.93, 0.86, 0.82), vec3(1.25, 0.98, 0.76), pow(toSun, 2.0));
        color = mix(color, lit, cloud * 0.75 * cloudiness);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        // Fog is not tone mapped, so meet it at the horizon.
        gl_FragColor.rgb = mix(horizon, gl_FragColor.rgb, smoothstep(0.0, 0.14, d.y));
        #include <colorspace_fragment>
      }`,
  });
  return new Mesh(new SphereGeometry(900, 48, 24), material);
}

export function createWorld(container) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Shadows are redrawn only when the city changes.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  container.append(renderer.domElement);

  const scene = new Scene();
  scene.fog = new FogExp2(0xffffff, 0);
  const camera = new PerspectiveCamera(38, 1, 1, 1800);
  camera.position.set(-20, 37, -112);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(6, 4, -4);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 45;
  controls.maxDistance = 165;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.46;
  // The towers to the south and west would hide the bay.
  controls.minAzimuthAngle = Math.PI * 0.27;
  controls.maxAzimuthAngle = Math.PI * 1.18;
  controls.update();
  controls.saveState();

  const sunDirection = new Vector3(-0.72, 0.42, -0.5).normalize();
  const sun = new DirectionalLight(0xffe6c4, 3);
  sun.position.copy(sunDirection).multiplyScalar(190);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -115, right: 115, top: 95, bottom: -95, near: 20, far: 380 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.12;
  const skyLight = new HemisphereLight(0xbfd6e6, 0x9a8f78, 0.75);
  scene.add(sun, skyLight);

  const sky = createSky(sunDirection);
  scene.add(sky);

  const water = new Water(new PlaneGeometry(1800, 1800), {
    textureWidth: 768,
    textureHeight: 768,
    waterNormals: rippleNormals(),
    sunDirection,
    sunColor: 0xd8d2c4,
    waterColor: 0x2c7f86,
    distortionScale: 1.1,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.material.uniforms.size.value = 7;
  scene.add(water);

  let haze = 1;
  let targetHaze = 1;
  function applyHaze() {
    const { horizon, zenith, cloudiness } = sky.material.uniforms;
    horizon.value.lerpColors(CLEAR.horizon, HAZY.horizon, haze);
    zenith.value.lerpColors(CLEAR.zenith, HAZY.zenith, haze);
    cloudiness.value = 1 - haze * 0.75;
    scene.fog.color.copy(horizon.value);
    scene.fog.density = MathUtils.lerp(CLEAR.fog, HAZY.fog, haze);
    sun.intensity = MathUtils.lerp(CLEAR.sun, HAZY.sun, haze);
  }

  // Glass reflects a snapshot of a mostly clear sky.
  haze = 0.25;
  applyHaze();
  const reflections = new PMREMGenerator(renderer);
  const skyOnly = new Scene();
  skyOnly.add(sky);
  scene.environment = reflections.fromScene(skyOnly, 0, 1, 1000).texture;
  scene.environmentIntensity = 0.7;
  reflections.dispose();
  scene.add(sky);
  haze = 1;
  applyHaze();

  let inset = { right: 0, bottom: 0 };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.setViewOffset(width, height, inset.right / 2, inset.bottom / 2, width, height);
    camera.fov = fieldOfView(Math.max(width - inset.right, 1), height);
    camera.updateProjectionMatrix();
  };
  // Resizing clears the canvas, so it waits until just before the next drawing.
  let needsResize = true;
  const requestResize = () => { needsResize = true; };
  new ResizeObserver(requestResize).observe(container);

  const frameListeners = [];
  const isSlow = createSlowFrameWatcher();
  let lowDetail = false;
  let last = null;
  function frame(now) {
    const elapsed = last === null ? 0 : (now - last) / 1000;
    const seconds = clampDelta(elapsed);
    last = now;
    if (needsResize) {
      needsResize = false;
      resize();
    }
    if (!lowDetail && isSlow(elapsed)) {
      lowDetail = true;
      renderer.setPixelRatio(1);
      sun.castShadow = false;
    }
    if (Math.abs(targetHaze - haze) > 0.001) {
      haze = MathUtils.damp(haze, targetHaze, 2.5, seconds);
      applyHaze();
    }
    water.material.uniforms.time.value += seconds * 0.35;
    for (const listener of frameListeners) listener(seconds);
    controls.update();
    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    domElement: renderer.domElement,
    onFrame: (listener) => frameListeners.push(listener),
    setHaze(pm25) {
      targetHaze = MathUtils.clamp((pm25 - CLEAREST_PM25) / (HAZIEST_PM25 - CLEAREST_PM25), 0, 1);
    },
    resetView: () => controls.reset(),
    refreshShadows() {
      renderer.shadowMap.needsUpdate = true;
    },
    // Keeps the bay centred in the part of the window the panel leaves free.
    setInset(right, bottom) {
      inset = { right, bottom };
      requestResize();
    },
    start: () => renderer.setAnimationLoop(frame),
  };
}
