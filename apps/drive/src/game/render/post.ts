import { BlendFunction, Effect } from "postprocessing";
import * as THREE from "three";
import { shared } from "./shaders";
import type { StyleDef } from "./styles";

/** Speed blur from the screen edges inward. Strength is set every frame. */
export const rush = { value: 0 };

export class RushEffect extends Effect {
  constructor() {
    super(
      "RushEffect",
      /* glsl */ `
      uniform float uRush;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (uRush < 0.01) { outputColor = inputColor; return; }
        vec2 d = uv - vec2(0.5, 0.46);
        float edge = smoothstep(0.16, 0.75, length(d));
        vec3 sum = inputColor.rgb;
        for (int i = 1; i < 7; i++) {
          float k = float(i) / 6.0 * 0.075 * uRush * edge;
          vec2 p = uv - d * k;
          sum += vec3(
            texture2D(inputBuffer, p - d * 0.012 * uRush * edge).r,
            texture2D(inputBuffer, p).g,
            texture2D(inputBuffer, p + d * 0.012 * uRush * edge).b
          );
        }
        outputColor = vec4(sum / 7.0, inputColor.a);
      }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map([["uRush", new THREE.Uniform(0)]]) },
    );
  }
  override update() {
    this.uniforms.get("uRush")!.value = rush.value;
  }
}

/** Fifteen-bit colour with ordered dithering. */
export class RetroEffect extends Effect {
  constructor() {
    super(
      "RetroEffect",
      /* glsl */ `
      float kbBayer(vec2 p) {
        p = mod(p, 4.0);
        float a = mod(p.x, 2.0) * 2.0 + mod(p.x + p.y, 2.0) * 1.0;
        float b = mod(floor(p.x / 2.0), 2.0) * 2.0 + mod(floor(p.x / 2.0) + floor(p.y / 2.0), 2.0);
        return (a * 4.0 + b) / 16.0;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = pow(clamp(inputColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
        c = floor(c * 23.0 + kbBayer(gl_FragCoord.xy)) / 23.0;
        outputColor = vec4(pow(c, vec3(2.2)), inputColor.a);
      }`,
      { blendFunction: BlendFunction.NORMAL },
    );
  }
}

/** Settings that live on the renderer rather than in the scene. */
export function tuneRenderer(gl: THREE.WebGLRenderer, style: StyleDef, width: number, height: number, scale: number, maxDpr: number) {
  gl.toneMappingExposure = style.exposure;
  gl.domElement.style.imageRendering = style.pixelHeight ? "pixelated" : "auto";
  const native = Math.min(window.devicePixelRatio || 1, maxDpr);
  const dpr = style.pixelHeight ? style.pixelHeight / Math.max(1, height) : Math.max(0.4, native * scale);
  shared.uSnap.value.set(width * dpr * 0.3, height * dpr * 0.3);
  return dpr;
}
