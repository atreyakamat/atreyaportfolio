import * as THREE from "three";
import type { Track } from "../sim/track";
import type { GameEvent, World } from "../sim/world";
import { CameraRig } from "./camera";
import { box, merge, type V3 } from "./geo";
import { Details } from "./bake";
import { CarLayer } from "./cars";
import { buildCity } from "./city";
import { fogView } from "./fog";
import { Effects } from "./fx";
import { QUAY_Z, WATER_Y } from "./layout";
import { Mirror } from "./mirror";
import type { Tier } from "./quality";
import { buildRoad, type GlowLight } from "./road";
import { RoamView } from "./roamView";
import type { RoamWorld } from "../sim/roam";
import { Town } from "./town";
import { LIGHT_SLOTS, applyTier, shared, skyMaterial, surface } from "./shaders";
import type { StyleDef } from "./styles";

/** Everything drawn in the city: sky, light, road, buildings, cars. */
export class Stage {
  readonly root = new THREE.Group();
  readonly cars: CarLayer;
  readonly rig = new CameraRig();
  /** Set in the open cities. */
  readonly town: Town | null = null;
  private readonly roam: RoamView | null = null;
  /** Barriers, kerbs and the start gantry, only out for races. */
  private readonly kit: THREE.Group;
  readonly fx: Effects;
  private readonly details = new Details();
  private readonly camWas = new THREE.Vector3();
  private readonly camVel = new THREE.Vector3();
  readonly env: THREE.Texture | null;
  private readonly envTarget: THREE.WebGLRenderTarget | null = null;
  private readonly sky: THREE.Mesh;
  private readonly key: THREE.DirectionalLight;
  private readonly far: THREE.DirectionalLight | null = null;
  private cascades = 0;
  private readonly mirror: Mirror;
  private mirrors = false;
  private readonly lamps: THREE.PointLight[] = [];
  private readonly beam: THREE.SpotLight | null = null;
  private readonly lights: GlowLight[];
  private readonly strips: THREE.Mesh[] = [];
  private world: World | null = null;
  private readonly nearest: { d: number; l: GlowLight }[] = [];

  constructor(
    readonly gl: THREE.WebGLRenderer,
    readonly style: StyleDef,
    readonly track: Track,
  ) {
    this.mirror = new Mirror(gl);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), skyMaterial(style));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.root.add(this.sky);

    if (style.env > 0) {
      const target = makeEnvironment(gl, style);
      this.envTarget = target;
      this.env = target.texture;
    } else this.env = null;

    this.root.add(new THREE.HemisphereLight(style.hemiSky, style.hemiGround, style.hemi));
    this.key = new THREE.DirectionalLight(style.key, style.keyIntensity);
    this.root.add(this.key, this.key.target);
    if (style.shadows) {
      // Casts the wide shadow on High. The shader never adds its light twice.
      this.far = new THREE.DirectionalLight(style.key, style.keyIntensity);
      this.root.add(this.far, this.far.target);
    }

    const land = track.land;
    shared.uSeaZ.value = land ? -1e6 : QUAY_Z;
    for (const [i, at] of [track.tunnel.from - 6, track.tunnel.to + 6].entries()) {
      const p = track.pointAt(at);
      fogView.exits[i].set(p.x, land ? -1e5 : p.y + 2, p.z);
    }
    const road = buildRoad(track, style, this.details);
    this.kit = road.group;
    this.root.add(road.group);
    if (land) {
      this.town = new Town(land, style, this.details);
      this.roam = new RoamView(style);
      this.root.add(this.town.group, this.roam.root);
      this.lights = this.town.lights;
    } else {
      const city = buildCity(track, style, this.details);
      this.root.add(city.group);
      this.lights = [...road.lights, ...city.lights];
    }

    if (!land) this.plainGround(style);
    // Full-strength shade on a wet street in low sun reads as a black box behind the car.
    else this.key.shadow.intensity = 0.8;
    if (land && this.far) this.far.shadow.intensity = 0.8;

    if (style.id === "neon") {
      for (let i = 0; i < 2; i++) {
        const p = new THREE.PointLight(style.lampColor, 0, 34, 1.6);
        this.lamps.push(p);
        this.root.add(p);
      }
    }
    if (style.headlights >= 1) {
      this.beam = new THREE.SpotLight("#fff1d6", 420, 85, 0.5, 0.75, 1.45);
      this.root.add(this.beam, this.beam.target);
    }

    const spikes = merge([
      box(7, 0.03, 0.5, 0, 0.07, 0),
      ...Array.from({ length: 26 }, (_, i) => new THREE.ConeGeometry(0.05, 0.2, 4).translate(-3.3 + i * 0.264, 0.17, i % 2 ? 0.1 : -0.1)),
    ]);
    const steel = surface(style, { color: "#c8ccd0", roughness: 0.3, metalness: 0.6 });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(spikes, steel);
      m.visible = false;
      this.strips.push(m);
      this.root.add(m);
    }

    this.cars = new CarLayer(style, this.details, this.lights);
    this.fx = new Effects(style);
    this.root.add(this.cars.root, this.fx.root);
  }

  private plainGround(style: StyleDef) {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 1500).rotateX(-Math.PI / 2).translate(0, -0.3, QUAY_Z + 750),
      // One huge face: snapping its corners would tilt it through the road.
      style.flat ? new THREE.MeshLambertMaterial({ color: style.ground }) : surface(style, { color: style.ground, roughness: 0.95 }),
    );
    ground.receiveShadow = true;
    this.root.add(ground);
  }

  setTier(tier: Tier) {
    this.cascades = this.style.shadows ? tier.shadows : 0;
    this.key.castShadow = this.cascades > 0;
    shadowBox(this.key, this.cascades > 1 ? 24 : 58);
    if (this.far) {
      this.far.visible = this.far.castShadow = this.cascades > 1;
      if (this.far.visible) shadowBox(this.far, 95);
      else dropMap(this.far);
    }
    if (!this.cascades) dropMap(this.key);
    this.fx.setRain(tier.rain);
    this.mirrors = tier.mirror && !this.style.flat;
    if (!this.mirrors) this.mirror.off();
    this.cars.tier = tier;
    if (this.town) this.town.tier = tier;
    applyTier(this.root, tier);
  }

  setWorld(world: World | null) {
    this.world = world;
    this.cars.setWorld(world);
    this.fx.clear();
    this.town?.reset();
    if (this.town) this.kit.visible = !world?.roam;
    if (this.roam) this.roam.root.visible = !!world?.roam;
    this.rig.snap();
  }

  /** Sparks and camera shake for things that happen in the race. */
  onEvent(e: GameEvent, cam: THREE.Camera) {
    const w = this.world;
    if (!w || (e.type !== "wall" && e.type !== "crash")) return;
    const id = e.type === "wall" ? e.id : e.a;
    const { x, y, z, force } = e.hit;
    if (force > 2) this.fx.hit(x, y, z, force, w.entities[id].vehicle, cam);
    const me = w.player?.id;
    if (id === me || (e.type === "crash" && e.b === me)) this.rig.shake = Math.min(1, Math.max(this.rig.shake, force / 16));
  }

  update(cam: THREE.PerspectiveCamera, dt: number, alpha: number, time: number, lookBack: boolean, shake: number) {
    const w = this.world;
    if (!w) return;
    shared.uTime.value = time;
    const player = w.player;
    this.cars.eye.copy(cam.position);
    this.cars.update(dt, alpha, time, this.rig.mode === "bonnet" && !lookBack && w.mode !== "attract");
    const focus = this.cars.find(player ?? w.entities[0]);
    if (!focus) return;
    const car = focus.entity.vehicle;
    if (w.mode === "attract") {
      this.rig.attract(cam, car, focus.pose, time);
      // Leave room for the menu on the left.
      cam.setViewOffset(1, 1, -0.17, 0, 1, 1);
    } else if (cam.view?.enabled) cam.clearViewOffset();
    if (w.mode !== "attract") this.rig.follow(cam, car, focus.pose, dt, lookBack, shake);

    this.rig.override?.(cam, focus.pose);

    const { x, y, z, heading } = focus.pose;
    aimShadow(this.key, this.style.sun.dir, x, y, z, heading);
    if (this.far?.visible) aimShadow(this.far, this.style.sun.dir, x, y, z, heading);

    fogView.cam = cam;
    fogView.sun = this.far?.visible ? this.far : this.key;
    // Broken headlights: half the light, from the side that still works.
    const out = focus.entity.damage?.broken;
    const lit = out ? (out.frontLeft ? 0 : 0.5) + (out.frontRight ? 0 : 0.5) : 1;
    const shift = lit === 0.5 ? (out!.frontLeft ? -0.6 : 0.6) : 0;
    const [sx, sz] = [Math.cos(heading) * shift, -Math.sin(heading) * shift];
    fogView.beamPower = lit;
    fogView.beamPos.set(x + sx + Math.sin(heading) * 2, y + 0.7, z + sz + Math.cos(heading) * 2);
    fogView.beamDir.set(Math.sin(heading), -0.03, Math.cos(heading)).normalize();
    if (this.beam) {
      this.beam.intensity = 420 * lit;
      this.beam.position.set(x + sx + Math.sin(heading) * 1.9, y + 0.75, z + sz + Math.cos(heading) * 1.9);
      this.beam.target.position.set(x + Math.sin(heading) * 24, y + 0.1, z + Math.cos(heading) * 24);
    }
    this.strips.forEach((m, i) => {
      const st = w.pursuit?.strips[i];
      m.visible = !!st;
      if (!st) return;
      const p = car.track.pointAt(st.s, st.lateral);
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = p.heading;
    });
    if (this.town) {
      this.town.update(cam, time, dt);
      if (car.speed > 4 && w.mode !== "attract") {
        const nose = (car.spec.length / 2) * (car.forward < 0 ? -1 : 1);
        const hit = this.town.knock(x + Math.sin(heading) * nose, z + Math.cos(heading) * nose, car.vx, car.vz);
        if (hit) {
          this.fx.hit(hit.x, hit.y + 0.8, hit.z, Math.min(14, 4 + car.speed * 0.3), car, cam);
          this.rig.shake = Math.max(this.rig.shake, 0.35);
        }
      }
    }
    if (w.roam) this.roam?.update(w as RoamWorld, time);
    this.pickLights(cam, x, y, z);

    if (dt > 0) this.camVel.copy(cam.position).sub(this.camWas).divideScalar(dt).clampLength(0, 90);
    this.camWas.copy(cam.position);
    this.fx.update(w, this.cars.actors, cam, this.camVel, dt, time, this.gl.domElement.height);
    // The street mirrors at road level. Up on the causeway the harbour does.
    const scene = this.root.parent;
    if (!this.mirrors || !scene) return;
    const land = this.town?.city;
    const hide = this.roam ? [this.fx.root, this.roam.root] : [this.fx.root];
    if (!land) this.mirror.render(scene, cam, y > 2 ? WATER_Y : 0.03, hide, 2);
    // Wet streets mirror in flat cities. Hilly ones have no one level, so there it is the water, when close.
    else if (land.flat) this.mirror.render(scene, cam, land.def.water(x, z) > 2 ? WATER_Y : 0.03, hide, 2);
    else if (land.def.water(x, z) > -90) this.mirror.render(scene, cam, WATER_Y, hide, 2);
    else this.mirror.idle();
  }

  /** Hand the closest lamps to the road shader and to two real lights. */
  private pickLights(cam: THREE.PerspectiveCamera, x: number, y: number, z: number) {
    if (this.style.wet <= 0) return;
    const fwd = cam.getWorldDirection(tmp);
    const near = this.nearest;
    near.length = 0;
    for (const l of this.lights) {
      const dx = l.x - cam.position.x;
      const dz = l.z - cam.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 165 || (d > 8 && dx * fwd.x + dz * fwd.z < 0)) continue;
      if (Math.abs(l.y - y) > 14) continue;
      near.push({ d, l });
    }
    near.sort((a, b) => a.d - b.d);
    const power = this.style.lamps * 0.5;
    for (let i = 0; i < LIGHT_SLOTS; i++) {
      const n = near[i];
      if (n) {
        shared.uLightPos.value[i].set(n.l.x, n.l.y, n.l.z);
        // Fade the furthest ones so lamps never pop in.
        const fade = Math.min(1, (165 - n.d) / 50) * (i > LIGHT_SLOTS - 4 ? (LIGHT_SLOTS - i) / 4 : 1);
        shared.uLightCol.value[i].copy(n.l.color).multiplyScalar(power * fade);
        shared.uLightCone.value[i] = n.l.lamp ? 1 : 0;
      } else shared.uLightCol.value[i].setRGB(0, 0, 0);
    }
    if (this.lamps.length) {
      // Two closest to the car, found without allocating.
      let a = -1;
      let b = -1;
      let da = Infinity;
      let db = Infinity;
      for (let i = 0; i < this.lights.length; i++) {
        const l = this.lights[i];
        const d = Math.hypot(l.x - x, l.z - z) + Math.abs(l.y - y - 7) * 2;
        if (d < da) {
          b = a;
          db = da;
          a = i;
          da = d;
        } else if (d < db) {
          b = i;
          db = d;
        }
      }
      this.placeLamp(this.lamps[0], a, da);
      this.placeLamp(this.lamps[1], b, db);
    }
  }

  private placeLamp(p: THREE.PointLight, i: number, d: number) {
    const l = this.lights[i];
    if (!l) return;
    p.position.set(l.x, l.y - 0.6, l.z);
    p.color.copy(l.color);
    p.intensity = 260 * Math.max(0, 1 - d / 32);
  }

  dispose() {
    this.cars.dispose();
    this.mirror.off();
    this.details.dispose();
    this.envTarget?.dispose();
    this.key.dispose();
    this.far?.dispose();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments) {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          const mat = m as THREE.MeshStandardMaterial;
          mat.map?.dispose();
          (mat.userData.textures as THREE.Texture[] | undefined)?.forEach((t) => t.dispose());
          mat.emissiveMap?.dispose();
          mat.dispose();
        }
      }
    });
  }
}

const tmp = new THREE.Vector3();
const toSun = new THREE.Vector3();
const across = new THREE.Vector3();
const above = new THREE.Vector3();
const REACH = 210;
const DEPTH = 410;
const MAP = 2048;
/** How wide the light looks, in radians. Wider than the real sun, so softness shows. */
const SOFT = 0.034;

/** Cover a square of ground `half` metres each way. */
function shadowBox(l: THREE.DirectionalLight, half: number) {
  const cam = l.shadow.camera;
  cam.left = cam.bottom = -half;
  cam.right = cam.top = half;
  cam.near = 10;
  cam.far = 10 + DEPTH;
  cam.updateProjectionMatrix();
  l.shadow.mapSize.set(MAP, MAP);
  l.shadow.radius = (DEPTH * SOFT) / (half * 2);
  l.shadow.bias = -(0.012 + half * 0.0005) / DEPTH;
  l.shadow.normalBias = 0.008 + half * 0.0004;
}

function dropMap(l: THREE.DirectionalLight) {
  l.shadow.map?.dispose();
  l.shadow.map = null;
}

/**
 * Centre the map ahead of the car, moving only in whole texels along the
 * map's own axes. Edges then stay put on the ground while driving.
 */
function aimShadow(l: THREE.DirectionalLight, sun: V3, x: number, y: number, z: number, heading: number) {
  const half = l.shadow.camera.right;
  toSun.set(...sun).normalize();
  across.set(0, 1, 0).cross(toSun).normalize();
  above.copy(toSun).cross(across);
  const ahead = half * 0.5;
  tmp.set(x + Math.sin(heading) * ahead, y, z + Math.cos(heading) * ahead);
  const texel = (half * 2) / MAP;
  const a = tmp.dot(across);
  const b = tmp.dot(above);
  tmp.addScaledVector(across, Math.round(a / texel) * texel - a);
  tmp.addScaledVector(above, Math.round(b / texel) * texel - b);
  l.target.position.copy(tmp);
  l.position.copy(tmp).addScaledVector(toSun, REACH);
}

/** Small scene baked into a reflection map: the sky plus blocks of light. */
export function makeEnvironment(gl: THREE.WebGLRenderer, style: StyleDef, studio = false) {
  const scene = new THREE.Scene();
  const mats: THREE.Material[] = [];
  const sky = skyMaterial(style);
  mats.push(sky);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), sky));
  const glow = (color: string, k: number, w: number, h: number, pos: [number, number, number]) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide });
    mats.push(m);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(...pos);
    p.lookAt(0, 0, 0);
    scene.add(p);
  };
  if (studio) {
    glow("#ffffff", 5, 9, 1.4, [0, 6.5, 0]);
    glow("#fff0dc", 3, 1.2, 5, [7, 2.5, 2]);
    glow("#dfeaff", 2.4, 1.2, 5, [-7, 2.5, -2]);
    glow("#ffffff", 1.6, 6, 1.2, [0, 2.4, 7.5]);
  } else if (style.id === "neon") {
    glow("#ffae5c", 9, 0.6, 0.6, [3.4, 5, 3]);
    glow("#ffae5c", 9, 0.6, 0.6, [-3.4, 5, -3]);
    glow("#ffae5c", 7, 0.6, 0.6, [-3.4, 4.6, 5]);
    glow("#ff4f8f", 3, 1.6, 1.6, [7, 2, -2]);
    glow("#35c8ff", 3, 1.4, 2.4, [-7, 1.8, 1]);
    glow("#ffcf7a", 1.4, 5, 1, [6, 0.9, 4]);
    glow("#7dffb0", 1.6, 1.4, 1, [-6, 1.4, -5]);
  } else {
    // Dark street walls keep paint from reflecting only sky.
    glow("#6b625a", 0.8, 9, 3, [8, 1, 0]);
    glow("#5f5a55", 0.8, 9, 3, [-8, 1, 0]);
  }
  const pmrem = new THREE.PMREMGenerator(gl);
  const old = gl.toneMapping;
  gl.toneMapping = THREE.NoToneMapping;
  const target = pmrem.fromScene(scene, 0.038);
  gl.toneMapping = old;
  pmrem.dispose();
  mats.forEach((m) => m.dispose());
  scene.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  return target;
}
