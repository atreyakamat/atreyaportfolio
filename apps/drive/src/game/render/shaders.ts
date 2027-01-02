import * as THREE from "three";
import "./chunks";
import { NOISE_GLSL } from "../noise";
import { WATER_Y } from "./layout";
import type { DetailId, Details } from "./bake";
import type { Tier } from "./quality";
import type { StyleDef } from "./styles";

export const LIGHT_SLOTS = 10;

/** Uniforms shared by every world material, updated once a frame. */
export const shared = {
  uTime: { value: 0 },
  uLightPos: { value: Array.from({ length: LIGHT_SLOTS }, () => new THREE.Vector3(0, -99, 0)) },
  uLightCol: { value: Array.from({ length: LIGHT_SLOTS }, () => new THREE.Color(0, 0, 0)) },
  /** 1 for lamps that shine down, 0 for signs. */
  uLightCone: { value: Array.from({ length: LIGHT_SLOTS }, () => 0) },
  /** Pixel grid for the retro vertex wobble. */
  uSnap: { value: new THREE.Vector2(240, 135) },
  /** Mirror picture, the matrix it was drawn with, and the height of its surface. */
  uMirror: { value: null as THREE.Texture | null },
  uMirrorMat: { value: new THREE.Matrix4() },
  uMirrorY: { value: -1000 },
  /** Sea mist and light off the water start north of this. Far away in the open cities. */
  uSeaZ: { value: 0 },
};

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

function addWorldPos(s: Shader) {
  s.vertexShader = s.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vKbPos;")
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vec4 kbW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        kbW = instanceMatrix * kbW;
      #endif
      vKbPos = (modelMatrix * kbW).xyz;`,
    );
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vKbPos;");
}

/** Snap vertices to a coarse grid, the way old consoles did. */
export function wobble<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uSnap = shared.uSnap;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec2 uSnap;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        if (gl_Position.w > 0.0) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;`,
      );
  };
  m.customProgramCacheKey = () => "kb-wobble";
  return m;
}

const mirrorUniforms = () => ({ uMirror: shared.uMirror, uMirrorMat: shared.uMirrorMat, uMirrorY: shared.uMirrorY });

/** Looks up the mirror picture at a spot on its surface, blurrier for higher `lod`. */
const MIRROR_GLSL = /* glsl */ `
  uniform sampler2D uMirror;
  uniform mat4 uMirrorMat;
  uniform float uMirrorY;
  /** 1 on the mirrored surface, fading out as the ground rises off it. */
  float kbOnMirror(float y) { return 1.0 - smoothstep(0.12, 0.7, abs(y - uMirrorY)); }
  vec3 kbMirror(vec3 p, vec2 shift, float lod) {
    vec4 c = uMirrorMat * vec4(p.x, uMirrorY, p.z, 1.0);
    vec2 uv = c.xy / c.w + shift;
    return min(textureLod(uMirror, clamp(uv, 0.002, 0.998), lod).rgb, vec3(12.0));
  }`;

/** Which extra effects a material can have. Each compiles out on lower tiers. */
interface Looks {
  road?: boolean;
  /** Metres at which relief has faded out, so it never shimmers. */
  reach?: number;
  /** Metal flake in car paint, 0 to 1. */
  flake?: number;
  /** Scratches down to the metal, where vertex colour is dark. */
  scratch?: boolean;
  /** Baked darkening: at the foot of walls, or along the edges of the pavement. */
  grime?: "foot" | "pavement";
  /** Edge light, coloured by whatever is near the car. */
  rim?: Rim;
  /** Thin material that lets light through. */
  scatter?: "leaf" | "cloth";
  /** Polished floor that mirrors, 0 to 1. The road does so by itself. */
  polish?: number;
  /** Stands in or over the harbour, whose surface throws light on it. */
  caustics?: boolean;
  /** Paints streets, pavements, grass and sand from a map of distances. */
  land?: Land;
}

/** One per car, shared by its materials and set every frame. */
export interface Rim {
  value: THREE.Color;
}

/** What the ground shader needs to know about a city. */
export interface Land {
  /** Metres outside the kerb, metres into water, main road or not, grass. */
  field: THREE.Texture;
  pave: THREE.Texture;
  /** Half the width the field covers, and its cells per side. */
  reach: number;
  cells: number;
  /** Ends at a wall over the water. */
  quay: boolean;
  grass: string;
  dry: string;
  yard: string;
  walk: string;
  sand: string;
  /** "wave" is black and white mosaic, "verge" is bare earth, "slab" is stone. */
  paving: "slab" | "wave" | "verge";
  terraces: boolean;
}

const rgb = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

const landUniforms = (l: Land) => ({ uLand: { value: l.field }, uPave: { value: l.pave } });
const LAND_PARS = "uniform sampler2D uLand;\nuniform sampler2D uPave;\nfloat kbStreet;";

/** Colour of the ground, over the tarmac already in diffuseColor. */
const landPaint = (l: Land, flat: boolean) => /* glsl */ `
  {
    vec4 land = texture2D(uLand, ((vKbPos.xz + ${l.reach.toFixed(1)}) / 2.0 + 0.5) / ${l.cells.toFixed(1)});
    ${l.quay ? "if (land.g > 0.0) discard;" : ""}
    float k = land.r;
    float w = clamp(fwidth(k), 0.01, 0.6);
    kbStreet = 1.0 - smoothstep(-w, w, k);
    float n = kbValue(vKbPos.xz * 0.09) * 0.6 + kbValue(vKbPos.xz * 0.7 + 5.0) * 0.4;
    vec3 slab = texture2D(uPave, vKbPos.xz / 5.0).rgb;
    vec3 walk = slab * ${rgb(l.walk)};
    ${l.paving === "wave" ? "walk *= mix(1.0, 0.34, smoothstep(0.06, -0.06, sin(vKbPos.x * 1.9 + sin(vKbPos.z * 1.3) * 1.5) + 0.5) * smoothstep(60.0, 20.0, length(cameraPosition - vKbPos)));" : ""}
    vec3 green = mix(${rgb(l.grass)}, ${rgb(l.dry)}, smoothstep(0.35, 0.75, n)) * ${flat ? "1.0" : "(0.82 + 0.36 * kbValue(vKbPos.xz * 3.1))"};
    ${
      l.terraces
        ? `{
      // Flooded paddies in steps up the hill.
      float high = smoothstep(7.0, 12.0, vKbPos.y) * smoothstep(5.0, 9.0, k);
      float level = (vKbPos.y + kbValue(vKbPos.xz * 0.02) * 2.5) / 2.1;
      float s = fract(level);
      vec3 crop = mix(vec3(0.16, 0.34, 0.07), vec3(0.34, 0.46, 0.1), kbHash(vec2(floor(level), 3.0)));
      crop = mix(crop, vec3(0.3, 0.4, 0.38), step(0.72, kbHash(vec2(floor(level), 9.0))) * 0.7);
      green = mix(green, mix(crop, vec3(0.13, 0.17, 0.06), smoothstep(0.86, 0.92, s)), high);
    }`
        : ""
    }
    vec3 yard = mix(slab * ${rgb(l.yard)}, green, clamp(land.a, 0.0, 1.0));
    float side = 1.0 - smoothstep(3.1 - w, 3.1 + w, k ${l.paving === "verge" ? "+ (n - 0.5) * 2.4" : ""});
    vec3 ground = mix(yard, walk, side);
    // Shade gathers where the pavement meets the walls.
    ground *= 1.0 - 0.22 * smoothstep(1.4, 3.1, k) * side;
    ${l.paving === "verge" ? "" : "ground = mix(ground, slab * 1.25 * vec3(0.72, 0.71, 0.68), (1.0 - smoothstep(0.26 - w, 0.26 + w, k)) * 0.8);"}
    ${l.quay ? "" : `ground = mix(ground, ${rgb(l.sand)} * (0.86 + 0.24 * n), smoothstep(1.3, 0.3, vKbPos.y + (n - 0.5) * 0.9));
    ground *= mix(0.62, 1.0, smoothstep(-4.0, -2.9, vKbPos.y));`}
    // A painted line along the edge of main roads.
    float line = (1.0 - smoothstep(0.07, 0.07 + w, abs(k + 0.62))) * land.b * (1.0 - smoothstep(0.2, 0.55, w));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.57), line * 0.8);
    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(-0.7, 0.0, k);
    diffuseColor.rgb = mix(ground, diffuseColor.rgb, kbStreet);
  }`;

export interface Relief {
  id: DetailId;
  details: Details;
  repeat?: [number, number];
  strength?: number;
  reach?: number;
  /** Multiplies the roughness map. */
  rough?: number;
}

/** Gives a material its tier switch. Called again whenever quality changes. */
export function applyTier(root: THREE.Object3D, tier: Tier) {
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      if (seen.has(x)) continue;
      seen.add(x);
      (x.userData.tier as ((t: Tier) => void) | undefined)?.(tier);
    }
  });
}

/** Set or clear defines, and rebuild the shader only if something changed. */
function define(m: THREE.Material, want: Record<string, boolean>) {
  const d = (m.defines ??= {});
  for (const [k, on] of Object.entries(want)) {
    if (on === k in d) continue;
    if (on) d[k] = "";
    else delete d[k];
    m.needsUpdate = true;
  }
}

/**
 * The one place where extra surface effects are added to three.js's standard
 * material. `looks` decides which code goes in, defines decide what runs.
 */
function enhance(m: THREE.MeshStandardMaterial, style: StyleDef, looks: Looks) {
  const glow = style.streetGlowPower > 0 && !looks.road ? new THREE.Color(style.streetGlow).multiplyScalar(style.streetGlowPower) : null;
  const wet = style.wet.toFixed(2);
  const reach = (looks.reach ?? 60).toFixed(1);
  m.onBeforeCompile = (s) => {
    addWorldPos(s);
    Object.assign(s.uniforms, { uTime: shared.uTime });
    if (glow) s.uniforms.uGlow = { value: glow };
    if (looks.road) Object.assign(s.uniforms, { uLightPos: shared.uLightPos, uLightCol: shared.uLightCol });
    if (looks.rim) s.uniforms.uRim = looks.rim;
    if (looks.road || looks.polish) Object.assign(s.uniforms, mirrorUniforms());
    if (looks.land) Object.assign(s.uniforms, landUniforms(looks.land));
    if (looks.caustics) s.uniforms.uSeaZ = shared.uSeaZ;
    const local = looks.flake || looks.scratch;
    if (local) {
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vKbObj;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKbObj = position;");
    }
    const put = (at: string, code: string, before = false) => {
      const tag = `#include <${at}>`;
      s.fragmentShader = s.fragmentShader.replace(tag, before ? `${code}\n${tag}` : `${tag}\n${code}`);
    };
    put(
      "common",
      /* glsl */ `
      uniform float uTime;
      ${glow ? "uniform vec3 uGlow;" : ""}
      ${looks.rim ? "uniform vec3 uRim;" : ""}
      ${local ? "varying vec3 vKbObj;" : ""}
      ${looks.road ? `uniform vec3 uLightPos[${LIGHT_SLOTS}];\nuniform vec3 uLightCol[${LIGHT_SLOTS}];\nfloat kbPuddle;` : ""}
      ${looks.road || looks.polish ? MIRROR_GLSL : ""}
      ${looks.land ? LAND_PARS : ""}
      ${looks.caustics ? "uniform float uSeaZ;" : ""}
      ${NOISE_GLSL}`,
    );
    if (looks.scratch) {
      put(
        "color_fragment",
        /* glsl */ `
        {
          float scar = 1.0 - vColor.r;
          if (scar > 0.01) {
            vec3 whole = diffuseColor.rgb / max(vColor.rgb, vec3(0.05));
            // Long along the car, thin across it.
            vec2 q = vec2(vKbObj.z * 2.2 + vKbObj.x * 1.4, vKbObj.y * 34.0 + vKbObj.x * 9.0);
            float n = kbValue(q) * 0.55 + kbValue(q * vec2(2.3, 3.1) + 9.0) * 0.45;
            float cut = smoothstep(0.86 - scar * 0.5, 0.92 - scar * 0.42, n);
            float bare = smoothstep(0.98 - scar * 0.5, 1.02 - scar * 0.42, n);
            diffuseColor.rgb = mix(whole * (1.0 - 0.22 * scar), vec3(0.035), cut * 0.75);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.4), bare);
          }
        }`,
      );
    }
    if (looks.grime === "foot") put("color_fragment", "diffuseColor.rgb *= 1.0 - 0.42 * exp(-max(vKbPos.y + 0.1, 0.0) * 1.5);");
    if (looks.grime === "pavement") {
      // The strip is folded at its outer edge, so 0 and 1 are the ends and 0.5 the buildings.
      put("map_fragment", "diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.13, 0.0, min(abs(vMapUv.x - 0.5), min(vMapUv.x, 1.0 - vMapUv.x)));");
    }
    if (looks.road) {
      put(
        "map_fragment",
        /* glsl */ `
        float kbN = kbValue(vKbPos.xz * 0.11) * 0.62 + kbValue(vKbPos.xz * 0.47 + 7.0) * 0.38;
        kbPuddle = smoothstep(0.46, 0.66, kbN) * ${wet};
        ${looks.land ? `${landPaint(looks.land, false)}
        kbPuddle *= kbStreet;` : ""}
        diffuseColor.rgb *= mix(1.0, 0.62, kbPuddle) * (1.0 - 0.14 * ${wet});
        ${looks.land ? "" : "// Dirt and shade gather against the kerb and barrier.\n        diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.045, 0.0, min(vMapUv.x, 1.0 - vMapUv.x));"}`,
      );
      // Tyres polish two tracks in every lane and engines drip between them.
      put(
        "roughnessmap_fragment",
        /* glsl */ `
        ${looks.land ? "roughnessFactor = mix(0.95, roughnessFactor, kbStreet);" : ""}
        #ifdef KB_WEAR
        {
          float x = vMapUv.x * 20.0;
          float lane = min(min(abs(x - 2.9), abs(x - 7.6)), min(abs(x - 12.4), abs(x - 17.1)));
          float track = 1.0 - smoothstep(0.12, 0.5, abs(lane - 0.85));
          roughnessFactor *= 1.0 - 0.3 * track * (0.6 + 0.4 * kbN);
          vec2 g = vKbPos.xz * 0.36;
          vec2 at = 0.5 + (kbHash2(floor(g)) - 0.5) * 0.4;
          float drip = step(0.66, kbHash(floor(g) + 3.0));
          drip *= 1.0 - smoothstep(0.1, 0.3, length(fract(g) - at) + (kbValue(vKbPos.xz * 4.0) - 0.5) * 0.18);
          float oil = drip * (1.0 - smoothstep(0.2, 0.75, lane));
          roughnessFactor = mix(roughnessFactor, 0.24, oil * 0.85);
          diffuseColor.rgb *= 1.0 - 0.55 * oil;
        }
        #endif
        roughnessFactor = mix(roughnessFactor - 0.28 * ${wet}${looks.land ? " * kbStreet" : ""}, 0.17, kbPuddle);`,
      );
    }
    // One texture carries occlusion, roughness and metalness.
    put(
      "metalnessmap_fragment",
      /* glsl */ `
      #ifdef USE_ROUGHNESSMAP
        metalnessFactor = max(metalnessFactor, texelRoughness.b);
      #endif`,
    );
    put(
      "aomap_fragment",
      /* glsl */ `
      #ifdef USE_ROUGHNESSMAP
        reflectedLight.indirectDiffuse *= texelRoughness.r;
        reflectedLight.indirectSpecular *= 0.35 + 0.65 * texelRoughness.r;
        reflectedLight.directDiffuse *= 0.6 + 0.4 * texelRoughness.r;
      #endif`,
    );
    // Relief fades with distance. Standing water is flat.
    s.fragmentShader = s.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      THREE.ShaderChunk.normal_fragment_maps.replace(
        "mapN.xy *= normalScale;",
        `mapN.xy *= normalScale * (1.0 - smoothstep(${reach} * 0.3, ${reach}, length(vViewPosition)))${looks.road ? " * (1.0 - kbPuddle * 0.9)" : ""};`,
      ),
    );
    if (looks.flake) {
      put(
        "normal_fragment_maps",
        /* glsl */ `
        #ifdef KB_FLAKE
        {
          // Each speck of metal leans its own way. Gone before specks shrink below a pixel.
          vec3 q = vKbObj * 420.0;
          float size = length(fwidth(q));
          float near = 1.0 - smoothstep(0.5, 2.2, size);
          if (near > 0.0) {
            vec3 c = floor(q);
            float a = kbHash(c.xy + c.z * 7.3);
            float b = kbHash(c.yz + c.x * 3.1);
            vec3 lean = vec3(a, b, kbHash(vec2(a, b) * 91.7)) - 0.5;
            normal = normalize(normal + lean * ${(looks.flake * 0.42).toFixed(3)} * near);
          }
        }
        #endif`,
      );
    }
    if (glow) put("emissivemap_fragment", "totalEmissiveRadiance += diffuseColor.rgb * uGlow * exp(-max(vKbPos.y, 0.0) * 0.16);");
    if (looks.road) put("emissivemap_fragment", lampStreaks(style, wet));
    if (looks.road || looks.polish) {
      // Swap the baked reflection for the real one where the ground is level.
      put(
        "aomap_fragment",
        /* glsl */ `
        #ifdef KB_MIRROR
        {
          float on = kbOnMirror(vKbPos.y);
          if (on > 0.0) {
            float dist = length(vViewPosition);
            vec3 flatN = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            float nv = saturate(dot(flatN, normalize(vViewPosition)));
            ${
              looks.road
                ? `float amount = mix(0.3 * ${wet}, 1.0, kbPuddle) * ${looks.land ? "kbStreet *" : ""} ${wet === "1.00" ? "1.0" : "0.8"};
            float blur = mix(3.6, 0.6, kbPuddle);
            vec2 wave = (vec2(kbValue(vKbPos.xz * 2.1 + uTime * ${style.rain ? "2.3" : "0.0"}), kbValue(vKbPos.zx * 2.3 - uTime * ${style.rain ? "2.1" : "0.0"})) - 0.5) * 0.022 / (1.0 + dist * 0.08);`
                : `float amount = ${(looks.polish ?? 0).toFixed(2)};
            float blur = 1.0 + 3.0 * roughnessFactor;
            vec2 wave = (normal.xy - flatN.xy) * 0.02;`
            }
            float f = (${looks.road ? "0.05" : "0.14"} + 0.86 * pow(1.0 - nv, 4.0)) * amount * on;
            vec3 seen = kbMirror(vKbPos, wave, blur);
            reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1.0 - 0.85 * amount * on) + seen * f;
          }
        }
        #endif`,
      );
    }
    if (looks.caustics) {
      const night = style.id === "neon";
      const light = new THREE.Color(night ? "#ffffff" : style.sun.color).multiplyScalar(night ? 0.55 : 2.6);
      put(
        "emissivemap_fragment",
        /* glsl */ `
        #ifdef KB_CAUSTICS
        {
          float over = vKbPos.y - ${WATER_Y.toFixed(1)};
          float sea = smoothstep(uSeaZ + 3.0, uSeaZ - 1.0, vKbPos.z);
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          // Undersides catch it from straight below. Walls lose it with height.
          float down = saturate(-wn.y);
          float side = (1.0 - abs(wn.y)) * exp(-max(over, 0.0) * 0.28);
          float k = sea * max(down * 0.8, side) * smoothstep(170.0, 90.0, length(vViewPosition));
          if (k > 0.01) {
            vec2 p = (vKbPos.xz + vKbPos.y * vec2(0.55, 0.85)) * 0.55;
            p += (vec2(kbValue(p * 0.7 + uTime * 0.21), kbValue(p.yx * 0.7 - uTime * 0.17)) - 0.5) * 1.1;
            vec2 a = kbCell(p, uTime * 0.9);
            vec2 b = kbCell(p * 1.63 + 4.7, uTime * 1.13);
            float web = pow(1.0 - saturate((a.y - a.x) * 1.7), 5.0) + 0.6 * pow(1.0 - saturate((b.y - b.x) * 1.7), 5.0);
            vec3 c = vec3(${light.r.toFixed(3)}, ${light.g.toFixed(3)}, ${light.b.toFixed(3)});
            ${night ? "c *= mix(vec3(0.1, 0.75, 1.0), vec3(1.0, 0.25, 0.6), smoothstep(0.35, 0.65, kbValue(vKbPos.xz * 0.03)));" : ""}
            totalEmissiveRadiance += diffuseColor.rgb * c * web * k;
          }
        }
        #endif`,
      );
    }
    if (looks.scatter) {
      const [through, wrap] = looks.scatter === "leaf" ? [0.75, 0.4] : [0.55, 0.3];
      // Shop light from below shines through the cloth at any hour.
      const shop = new THREE.Color("#ffd49a").multiplyScalar(looks.scatter === "cloth" ? style.windows * 0.3 : 0);
      put(
        "lights_fragment_end",
        /* glsl */ `
        #if defined(KB_SCATTER) && NUM_DIR_LIGHTS > 0
        {
          vec3 L = directionalLights[0].direction;
          float sun = 1.0;
          #ifdef USE_SHADOWMAP
            #if NUM_DIR_LIGHT_SHADOWS > 0
              sun = kbSun;
            #endif
          #endif
          float behind = saturate(dot(-normal, L) * 0.6 + 0.4);
          float toward = pow(saturate(dot(-geometryViewDir, L)), 5.0);
          vec3 tint = diffuseColor.rgb * (0.45 + 1.4 * diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.02));
          reflectedLight.directDiffuse += directionalLights[0].color * sun * tint * (behind * ${wrap.toFixed(2)} + toward * ${through.toFixed(2)});
          reflectedLight.directDiffuse += tint * vec3(${shop.r.toFixed(3)}, ${shop.g.toFixed(3)}, ${shop.b.toFixed(3)});
        }
        #endif`,
      );
    }
    if (looks.rim) {
      put(
        "emissivemap_fragment",
        /* glsl */ `
        #ifdef KB_RIM
        {
          // Strongest along the top edges, where light spills over from behind.
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0);
          float up = 0.35 + 0.65 * saturate(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) + 0.35);
          totalEmissiveRadiance += uRim * edge * up;
        }
        #endif`,
      );
    }
  };
  const key = `kb/${style.id}/${style.place}/${JSON.stringify({ ...looks, rim: !!looks.rim, land: !!looks.land })}`;
  m.customProgramCacheKey = () => key;
}

/** Each lamp has a mirror image under the road. A wet surface smears it toward the viewer. */
const lampStreaks = (style: StyleDef, wet: string) => /* glsl */ `
  {
    vec3 cam = cameraPosition;
    vec2 toFrag = vKbPos.xz - cam.xz;
    float dist = length(toFrag);
    vec2 dir = toFrag / max(dist, 0.01);
    float ripple = (kbValue(vKbPos.xz * 1.7 + uTime * ${style.rain ? "1.6" : "0.0"}) - 0.5);
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${LIGHT_SLOTS}; i++) {
      vec2 toLight = uLightPos[i].xz - cam.xz;
      float D = length(toLight);
      vec2 ld = toLight / max(D, 0.01);
      if (dot(dir, ld) < 0.0) continue;
      float hc = max(cam.y - vKbPos.y, 0.3);
      float hl = max(uLightPos[i].y - vKbPos.y, 0.3);
      float mirror = D * hc / (hc + hl);
      float off = (dir.x * ld.y - dir.y * ld.x) * dist + ripple * 0.5;
      float wide = 0.35 + dist * 0.012;
      float lat = exp(-(off * off) / (wide * wide));
      float lon = exp(-abs(log(max(dist, 0.01) / max(mirror, 0.5))) * 2.3);
      sum += uLightCol[i] * lat * lon * smoothstep(170.0, 60.0, D);
    }
    float keep = 1.0;
    #ifdef KB_MIRROR
      keep -= 0.45 * kbOnMirror(vKbPos.y);
    #endif
    totalEmissiveRadiance += sum * (0.12 + 0.88 * kbPuddle) * ${wet} * keep;
  }`;

export interface SurfaceOpts {
  map?: THREE.Texture;
  color?: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveMap?: THREE.Texture;
  emissiveIntensity?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
  relief?: Relief;
  grime?: Looks["grime"];
  scatter?: Looks["scatter"];
  polish?: number;
  caustics?: boolean;
}

/** Hang relief textures on a material on Medium and up, take them off on Low. */
function withRelief(m: THREE.MeshStandardMaterial, r: Relief | undefined) {
  const plain = m.roughness;
  return (t: Tier) => {
    if (!r) return;
    const maps = t.relief ? r.details.get(r.id, r.repeat) : null;
    const normal = maps?.normal ?? null;
    if (m.normalMap === normal) return;
    m.normalMap = normal;
    m.normalScale.setScalar(r.strength ?? 1);
    m.roughnessMap = maps?.orm ?? null;
    m.roughness = maps ? (r.rough ?? 1) : plain;
    m.needsUpdate = true;
  };
}

/** Standard surface for the current style. Night styles add street glow. */
export function surface(style: StyleDef, o: SurfaceOpts): THREE.Material {
  const base = {
    map: o.map ?? null,
    color: o.color ?? "#ffffff",
    vertexColors: o.vertexColors ?? false,
    side: o.side ?? THREE.FrontSide,
    emissive: new THREE.Color(o.emissive ?? "#000000"),
    emissiveMap: o.emissiveMap ?? null,
    emissiveIntensity: o.emissiveIntensity ?? 1,
  };
  if (style.flat) return wobble(new THREE.MeshLambertMaterial({ ...base, flatShading: true }));
  const m = new THREE.MeshStandardMaterial({
    ...base,
    roughness: o.roughness ?? 0.85,
    metalness: o.metalness ?? 0,
    envMapIntensity: style.env,
  });
  enhance(m, style, { reach: o.relief?.reach, grime: o.grime, scatter: o.scatter, polish: o.polish, caustics: o.caustics });
  const relief = withRelief(m, o.relief);
  m.userData.tier = (t: Tier) => {
    relief(t);
    if (o.scatter) define(m, { KB_SCATTER: t.scatter });
    if (o.caustics) define(m, { KB_CAUSTICS: t.caustics });
    if (o.polish) define(m, { KB_MIRROR: t.mirror });
  };
  return m;
}

/** Car body paint. Metallic and pearl carry flake. */
export function paint(style: StyleDef, o: THREE.MeshPhysicalMaterialParameters, flake: number, rim: Rim) {
  const m = new THREE.MeshPhysicalMaterial(o);
  enhance(m, style, { flake, rim, scratch: true });
  m.userData.tier = (t: Tier) => define(m, { KB_FLAKE: t.relief && flake > 0, KB_RIM: t.rim });
  return m;
}

/** Tail-light lens: ribbed plastic, brightest face on, deeper red toward the edges. */
export function lens(style: StyleDef, color: THREE.Color) {
  const m = new THREE.MeshBasicMaterial({ color, vertexColors: true });
  if (style.flat) return m;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vKbView;\nvarying vec3 vKbObj;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvKbView = -mvPosition.xyz;\nvKbObj = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vKbView;\nvarying vec3 vKbObj;").replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      #ifdef KB_SCATTER
      {
        vec3 n = normalize(cross(dFdx(vKbView), dFdy(vKbView)));
        float face = abs(dot(n, normalize(vKbView)));
        float x = vKbObj.x * 26.0;
        float rib = mix(0.72 + 0.5 * pow(abs(sin(x * 3.14159)), 0.7), 1.0, smoothstep(0.2, 0.9, fwidth(x)));
        diffuseColor.rgb *= rib * mix(vec3(0.5, 0.2, 0.16), vec3(1.15, 1.5, 1.5), pow(face, 1.6));
      }
      #endif`,
    );
  };
  m.customProgramCacheKey = () => "kb-lens";
  m.userData.tier = (t: Tier) => define(m, { KB_SCATTER: t.scatter });
  return m;
}

/** Glass, trim and plain bodies: no flake, same edge light. */
export function carSurface(style: StyleDef, o: THREE.MeshStandardMaterialParameters, rim: Rim) {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: style.env, ...o });
  enhance(m, style, { rim });
  m.userData.tier = (t: Tier) => define(m, { KB_RIM: t.rim });
  return m;
}

/** Wet asphalt. Puddles come from noise, lamp reflections are computed. */
export function roadMaterial(style: StyleDef, map: THREE.Texture, details: Details): THREE.Material {
  if (style.flat) return wobble(new THREE.MeshLambertMaterial({ map, flatShading: true }));
  const m = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.88 - style.wet * 0.2,
    // Lamp reflections are computed, so the baked ones stay faint.
    envMapIntensity: style.env * (style.id === "neon" ? 0.4 : 1),
  });
  enhance(m, style, { road: true, reach: 38 });
  const relief = withRelief(m, { id: "asphalt", details, repeat: [8, 10], strength: 0.9 });
  m.userData.tier = (t: Tier) => {
    relief(t);
    define(m, { KB_WEAR: t.relief, KB_MIRROR: t.mirror });
  };
  return m;
}

/** The ground of an open city: every street, pavement, park and beach in one surface. */
export function landMaterial(style: StyleDef, map: THREE.Texture, land: Land, details: Details): THREE.Material {
  if (style.flat) {
    const m = new THREE.MeshLambertMaterial({ map, flatShading: true });
    m.onBeforeCompile = (s) => {
      addWorldPos(s);
      Object.assign(s.uniforms, landUniforms(land));
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${LAND_PARS}\n${NOISE_GLSL}`)
        .replace("#include <map_fragment>", `#include <map_fragment>\n${landPaint(land, true)}`);
    };
    m.customProgramCacheKey = () => `kb-land/${style.place}`;
    m.userData.textures = [land.field, land.pave];
    return m;
  }
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.88 - style.wet * 0.2, envMapIntensity: style.env * (style.id === "neon" ? 0.4 : 1) });
  enhance(m, style, { road: true, reach: 34, land });
  const relief = withRelief(m, { id: "asphalt", details, repeat: [5, 5], strength: 0.9 });
  m.userData.textures = [land.field, land.pave];
  m.userData.tier = (t: Tier) => {
    relief(t);
    define(m, { KB_MIRROR: t.mirror });
  };
  return m;
}

export function waterMaterial(style: StyleDef): THREE.Material {
  if (style.flat) return new THREE.MeshLambertMaterial({ color: style.water, flatShading: true });
  const m = new THREE.MeshStandardMaterial({
    color: style.water,
    roughness: 0.16,
    metalness: 0.1,
    envMapIntensity: style.env * 1.3,
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirrorUniforms(), { uTime: shared.uTime });
    addWorldPos(s);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nvec3 kbWave;\n${MIRROR_GLSL}\n${NOISE_GLSL}`)
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          vec2 p = vKbPos.xz * 0.22;
          float t = uTime * 0.5;
          float a = kbValue(p + vec2(t, 0.0)) + 0.5 * kbValue(p * 2.7 - vec2(0.0, t));
          float bx = kbValue(p + vec2(t + 0.3, 0.0)) + 0.5 * kbValue((p + vec2(0.3, 0.0)) * 2.7 - vec2(0.0, t));
          float bz = kbValue(p + vec2(t, 0.3)) + 0.5 * kbValue((p + vec2(0.0, 0.3)) * 2.7 - vec2(0.0, t));
          vec3 wn = normalize(vec3((a - bx) * 0.5, 1.0, (a - bz) * 0.5));
          kbWave = wn;
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      )
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `#include <aomap_fragment>
        #ifdef KB_MIRROR
        {
          float on = kbOnMirror(vKbPos.y);
          if (on > 0.0) {
            float dist = length(vViewPosition);
            vec2 shift = kbWave.xz * vec2(0.09, 0.16) / (1.0 + dist * 0.012);
            float nv = saturate(dot(normal, normalize(vViewPosition)));
            float f = 0.03 + 0.97 * pow(1.0 - nv, 4.0);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, kbMirror(vKbPos, shift, 0.8 + min(dist * 0.01, 1.6)) * f, on * 0.85);
          }
        }
        #endif`,
      );
  };
  m.customProgramCacheKey = () => "kb-water";
  m.userData.tier = (t: Tier) => define(m, { KB_MIRROR: t.mirror });
  return m;
}

export function skyMaterial(style: StyleDef) {
  const c = (hex: string) => new THREE.Color(hex);
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: c(style.zenith) },
      uMid: { value: c(style.mid) },
      uHorizon: { value: c(style.horizon) },
      uBelow: { value: c(style.below) },
      uSun: { value: c(style.sun.color) },
      uSunDir: { value: new THREE.Vector3(...style.sun.dir).normalize() },
      uSize: { value: style.sun.size },
      uGlow: { value: style.sun.glow },
      uStars: { value: style.stars },
      uBands: { value: style.bands },
      uClouds: { value: style.flat ? 0 : style.id === "neon" ? 0.35 : 0.75 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uZenith, uMid, uHorizon, uBelow, uSun, uSunDir;
      uniform float uSize, uGlow, uStars, uBands, uClouds;
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        if (uBands > 0.5) h = floor(h * uBands * 2.0) / (uBands * 2.0) + 0.02;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.2, h));
        col = mix(col, uZenith, smoothstep(0.16, 0.72, h));
        col = mix(col, uBelow, smoothstep(0.0, -0.08, h));
        float s = dot(d, uSunDir);
        if (uClouds > 0.0 && d.y > 0.01) {
          vec2 p = d.xz / (d.y + 0.16) * 1.1;
          float n = kbValue(p) * 0.5 + kbValue(p * 2.1 + 3.0) * 0.3 + kbValue(p * 4.7) * 0.2;
          float m = smoothstep(0.5, 0.8, n) * smoothstep(0.02, 0.22, d.y) * uClouds;
          vec3 lit = mix(uMid * 1.15, uSun, 0.35 + 0.5 * max(s, 0.0));
          col = mix(col, lit, m * 0.7);
        }
        col += uSun * uGlow * (pow(max(s, 0.0), 6.0) * 0.32 + pow(max(s, 0.0), 90.0) * 0.8);
        col = mix(col, uSun * (uBands > 0.5 ? 1.0 : 2.4), smoothstep(uSize, uSize + (1.0 - uSize) * 0.35, s));
        if (uStars > 0.0 && d.y > 0.04) {
          vec2 g = d.xz / (d.y + 0.3) * 90.0;
          float k = kbHash(floor(g));
          float star = step(0.985, k) * smoothstep(0.35, 0.0, length(fract(g) - 0.5));
          col += vec3(star) * uStars * smoothstep(0.05, 0.4, d.y);
        }
        gl_FragColor = vec4(min(col, vec3(1.9)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
