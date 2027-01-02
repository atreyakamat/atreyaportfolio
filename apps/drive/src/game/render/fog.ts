import { Pass } from "postprocessing";
import * as THREE from "three";
import { NOISE_GLSL } from "../noise";
import { LIGHT_SLOTS, shared } from "./shaders";
import type { StyleDef, StyleId } from "./styles";

/** What the stage tells the fog each frame. */
export const fogView = {
  cam: null as THREE.PerspectiveCamera | null,
  /** The light whose shadow map cuts shafts into the mist. */
  sun: null as THREE.DirectionalLight | null,
  beamPos: new THREE.Vector3(),
  beamDir: new THREE.Vector3(0, 0, 1),
  /** 1 with both headlights, 0 with neither. */
  beamPower: 1,
  /** Both mouths of the tunnel, where the shafts are strongest. */
  exits: [new THREE.Vector3(0, -999, 0), new THREE.Vector3(0, -999, 0)],
};

interface FogLook {
  mist: number;
  haze: number;
  exit: number;
  ambient: string;
  ambientPower: number;
  sun: number;
  lamps: number;
  beam: number;
}

const LOOKS: Record<StyleId, FogLook> = {
  realistic: { mist: 0.009, haze: 0.0007, exit: 0.016, ambient: "#dcc7ae", ambientPower: 0.55, sun: 1.5, lamps: 0.004, beam: 0.0 },
  neon: { mist: 0.011, haze: 0.0008, exit: 0.008, ambient: "#4b3a6e", ambientPower: 0.42, sun: 1.2, lamps: 0.03, beam: 0.02 },
  retro: { mist: 0, haze: 0, exit: 0, ambient: "#000000", ambientPower: 0, sun: 0, lamps: 0, beam: 0 },
};

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

const DEPTH = /* glsl */ `
  uniform sampler2D uDepth;
  uniform vec2 uRange;
  float kbZ(vec2 uv) {
    float d = textureLod(uDepth, uv, 0.0).r;
    return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
  }`;

const STEPS = 18;

const MARCH = /* glsl */ `
  varying vec2 vUv;
  ${DEPTH}
  uniform mat4 uInvProj, uCamWorld, uSunMat;
  uniform sampler2D uSunMap;
  uniform float uSunOn, uTime, uMist, uHaze, uExitMist, uLamps, uBeam;
  uniform vec3 uCam, uAmbient, uSunCol, uSunDir, uBeamPos, uBeamDir;
  uniform vec3 uExits[2];
  uniform float uSeaZ;
  uniform vec3 uLightPos[${LIGHT_SLOTS}];
  uniform vec3 uLightCol[${LIGHT_SLOTS}];
  uniform float uLightCone[${LIGHT_SLOTS}];
  ${NOISE_GLSL}
  float lit(vec3 p) {
    if (uSunOn < 0.5) return 1.0;
    vec4 c = uSunMat * vec4(p, 1.0);
    if (min(c.x, c.y) < 0.0 || max(c.x, max(c.y, c.z)) > 1.0) return 1.0;
    return step(c.z - 0.0008, textureLod(uSunMap, c.xy, 0.0).r);
  }
  void main() {
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 ray = v.xyz / -v.z;
    float stretch = length(ray);
    vec3 dir = mat3(uCamWorld) * (ray / stretch);
    float far = min(kbZ(vUv) * stretch, 170.0);
    float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float cosSun = dot(dir, uSunDir);
    float phase = 0.08 + 0.64 / pow(1.36 - 1.2 * cosSun, 1.5) * 0.3;
    vec3 sum = vec3(0.0);
    float through = 1.0;
    for (int i = 0; i < ${STEPS}; i++) {
      float u = (float(i) + dither) / ${STEPS.toFixed(1)};
      float t = far * u * u;
      float wide = 2.0 * u * far / ${STEPS.toFixed(1)};
      vec3 p = uCam + dir * t;
      float sea = smoothstep(uSeaZ + 110.0, uSeaZ - 10.0, p.z);
      float drift = kbValue(p.xz * 0.045 + vec2(uTime * 0.25, uTime * 0.1)) * 0.65 + kbValue(p.xz * 0.14 - uTime * 0.2) * 0.35;
      float dens = uMist * sea * exp(-max(p.y + 1.0, 0.0) * 0.17) * smoothstep(0.2, 0.75, drift) * 1.6 + uHaze;
      for (int k = 0; k < 2; k++) {
        vec3 e = p - uExits[k];
        dens += uExitMist * exp(-dot(e, e) / 700.0);
      }
      // Keep the air clear round the car so the next corner stays readable.
      dens *= smoothstep(5.0, 38.0, t);
      vec3 light = uAmbient + uSunCol * phase * lit(p);
      float step1 = dens * wide;
      sum += through * step1 * light;
      through *= exp(-step1);
      if (uBeam > 0.0) {
        vec3 b = p - uBeamPos;
        float d = length(b);
        float cone = smoothstep(0.9, 0.985, dot(b / max(d, 0.01), uBeamDir));
        sum += vec3(1.0, 0.93, 0.8) * uBeam * cone * wide * exp(-d * 0.075);
      }
    }
    // Light in the air round each lamp has an exact answer, so no steps and no noise.
    for (int i = 0; i < ${LIGHT_SLOTS}; i++) {
      vec3 q = uLightPos[i] - uCam;
      float b = dot(q, dir);
      float h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.25);
      float air = (atan((far - b) / h) + atan(b / h)) / h;
      vec3 near = uCam + dir * clamp(b, 0.0, far) - uLightPos[i];
      float below = smoothstep(0.35, 0.92, -near.y / max(length(near), 0.05));
      float shape = mix(0.35, below * 1.6, uLightCone[i]) * exp(-h * 0.24);
      sum += uLightCol[i] * uLamps * max(air, 0.0) * shape;
    }
    gl_FragColor = vec4(min(sum, vec3(3.0)), max(through, 0.62));
  }`;

const BLUR = /* glsl */ `
  varying vec2 vUv;
  ${DEPTH}
  uniform sampler2D uFog;
  uniform vec2 uStep;
  void main() {
    float z = kbZ(vUv);
    vec4 sum = textureLod(uFog, vUv, 0.0) * 0.24;
    float total = 0.24;
    for (int i = 1; i < 5; i++) {
      float w = exp(-float(i * i) * 0.12) * 0.24;
      for (int s = -1; s < 2; s += 2) {
        vec2 uv = vUv + uStep * float(i * s);
        float k = w / (1.0 + abs(kbZ(uv) - z) * 1.5 / (1.0 + z * 0.06));
        sum += textureLod(uFog, uv, 0.0) * k;
        total += k;
      }
    }
    gl_FragColor = sum / total;
  }`;

const COMPOSE = /* glsl */ `
  varying vec2 vUv;
  ${DEPTH}
  uniform sampler2D uFog, uScene;
  uniform vec2 uSize;
  void main() {
    vec4 scene = textureLod(uScene, vUv, 0.0);
    // Blend the four nearest fog texels, favouring those at the same depth.
    float z = kbZ(vUv);
    vec2 g = vUv * uSize - 0.5;
    vec2 f = fract(g);
    vec2 o = (floor(g) + 0.5) / uSize;
    vec4 sum = vec4(0.0);
    float total = 0.0;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      vec2 c = vec2(float(x), float(y));
      vec2 uv = o + c / uSize;
      vec2 b = mix(1.0 - f, f, c);
      float k = (b.x * b.y + 0.001) / (1.0 + abs(kbZ(uv) - z) * 4.0 / (1.0 + z * 0.05));
      sum += textureLod(uFog, uv, 0.0) * k;
      total += k;
    }
    vec4 fog = sum / total;
    gl_FragColor = vec4(scene.rgb * fog.a + fog.rgb, scene.a);
  }`;

/** Mist, lamp cones, headlight beam and sun shafts, drawn small and blurred. */
export class FogPass extends Pass {
  private readonly a = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly b = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly march: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly compose: THREE.ShaderMaterial;
  private readonly beam: number;
  private readonly depth = { value: null as THREE.Texture | null };
  private readonly range = { value: new THREE.Vector2(0.2, 1600) };

  constructor(style: StyleDef) {
    super("FogPass");
    this.needsDepthTexture = true;
    const look = LOOKS[style.id];
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader,
        uniforms: { uDepth: this.depth, uRange: this.range, ...uniforms },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
    this.beam = look.beam;
    this.march = make(MARCH, {
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uSunMat: { value: new THREE.Matrix4() },
      uSunMap: { value: null },
      uSunOn: { value: 0 },
      uTime: shared.uTime,
      uMist: { value: look.mist },
      uHaze: { value: look.haze },
      uExitMist: { value: look.exit },
      uLamps: { value: look.lamps },
      uBeam: { value: look.beam },
      uCam: { value: new THREE.Vector3() },
      uAmbient: { value: new THREE.Color(look.ambient).multiplyScalar(look.ambientPower) },
      uSeaZ: shared.uSeaZ,
      uSunCol: { value: new THREE.Color(style.key).multiplyScalar(style.keyIntensity * look.sun) },
      uSunDir: { value: new THREE.Vector3(...style.sun.dir).normalize() },
      uBeamPos: { value: fogView.beamPos },
      uBeamDir: { value: fogView.beamDir },
      uExits: { value: fogView.exits },
      uLightPos: shared.uLightPos,
      uLightCol: shared.uLightCol,
      uLightCone: shared.uLightCone,
    });
    this.blur = make(BLUR, { uFog: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.compose = make(COMPOSE, { uFog: { value: null }, uScene: { value: null }, uSize: { value: new THREE.Vector2() } });
    this.fullscreenMaterial = this.march;
  }

  override setDepthTexture(t: THREE.Texture) {
    this.depth.value = t;
  }

  override setSize(width: number, height: number) {
    const w = Math.max(8, Math.round(width / 3));
    const h = Math.max(8, Math.round(height / 3));
    this.a.setSize(w, h);
    this.b.setSize(w, h);
    this.compose.uniforms.uSize.value.set(w, h);
  }

  private draw(gl: THREE.WebGLRenderer, m: THREE.Material, to: THREE.WebGLRenderTarget | null) {
    this.fullscreenMaterial = m;
    gl.setRenderTarget(to);
    gl.render(this.scene, this.camera);
  }

  override render(gl: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) {
    const { cam, sun } = fogView;
    const u = this.march.uniforms;
    u.uBeam.value = this.beam * fogView.beamPower;
    if (cam) {
      this.range.value.set(cam.near, cam.far);
      u.uInvProj.value.copy(cam.projectionMatrixInverse);
      u.uCamWorld.value.copy(cam.matrixWorld);
      u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    }
    const map = sun?.castShadow ? sun.shadow.map : null;
    u.uSunOn.value = map ? 1 : 0;
    u.uSunMap.value = map?.depthTexture ?? null;
    if (sun) u.uSunMat.value.copy(sun.shadow.matrix);
    this.draw(gl, this.march, this.a);
    const step = this.blur.uniforms.uStep.value as THREE.Vector2;
    this.blur.uniforms.uFog.value = this.a.texture;
    step.set(1 / this.a.width, 0);
    this.draw(gl, this.blur, this.b);
    this.blur.uniforms.uFog.value = this.b.texture;
    step.set(0, 1 / this.a.height);
    this.draw(gl, this.blur, this.a);
    this.compose.uniforms.uFog.value = this.a.texture;
    this.compose.uniforms.uScene.value = input.texture;
    this.draw(gl, this.compose, this.renderToScreen ? null : output);
  }

  override dispose() {
    this.a.dispose();
    this.b.dispose();
    this.march.dispose();
    this.blur.dispose();
    this.compose.dispose();
  }
}
