import * as THREE from "three";
import type { CarBuild } from "../content/cars";
import { clamp, damp, lerp, wrapAngle } from "../sim/math";
import { buildCarView, type CarView } from "./carMesh";
import { Tris, box, merge } from "./geo";
import { Details } from "./bake";
import { Mirror } from "./mirror";
import type { Tier } from "./quality";
import { applyTier, surface } from "./shaders";
import { makeEnvironment } from "./stage";
import type { StyleDef } from "./styles";
import { concreteTexture, kerbTexture } from "./textures";

export type GarageFocus = "car" | "wheels" | "rear" | "side" | "front";

const VIEWS: Record<GarageFocus, { yaw: number; dist: number; height: number; look: number; along: number }> = {
  car: { yaw: 0.72, dist: 9.2, height: 2, look: 0.45, along: 0 },
  front: { yaw: 0.5, dist: 8.4, height: 1.6, look: 0.45, along: 0 },
  wheels: { yaw: 1.32, dist: 4.9, height: 0.8, look: 0.45, along: 1.1 },
  rear: { yaw: 2.5, dist: 8.4, height: 2.2, look: 0.55, along: 0 },
  side: { yaw: 1.57, dist: 9.6, height: 1.2, look: 0.5, along: 0 },
};

/** The lock-up under the flyover where cars are changed. */
export class GarageStage {
  readonly root = new THREE.Group();
  readonly env: THREE.Texture | null;
  private readonly envTarget: THREE.WebGLRenderTarget | null;
  private readonly details = new Details();
  private readonly mirror: Mirror;
  private tier: Tier | null = null;
  private readonly table = new THREE.Group();
  private readonly key: THREE.SpotLight;
  private view: CarView | null = null;
  private yaw = VIEWS.car.yaw;
  private spin = 0;
  private dist = 8;
  private height = 2.4;
  private look = 0.6;
  private along = 0;
  private zoom = 1;
  private idle = 0;
  private focus: GarageFocus = "car";
  private pop = 1;
  /** Seconds since this car rolled in, for doors, lamps and wings. */
  private shown = 0;
  private body = "";

  constructor(
    gl: THREE.WebGLRenderer,
    readonly style: StyleDef,
  ) {
    this.mirror = new Mirror(gl);
    this.envTarget = style.env > 0 ? makeEnvironment(gl, style, true) : null;
    this.env = this.envTarget?.texture ?? null;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = true) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      this.root.add(mesh);
      return mesh;
    };
    const floorTex = concreteTexture(style, style.flat ? "#8b8f98" : "#4b4d50", 61);
    floorTex.repeat.set(7, 7);
    add(
      new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2),
      surface(style, { map: floorTex, roughness: 0.52, metalness: 0.05, polish: 0.75, relief: { id: "concrete", details: this.details, repeat: [7, 7], strength: 0.25, rough: 0.6 } }),
    );
    const wallTex = concreteTexture(style, style.flat ? "#c0b79f" : "#6d6a65", 62);
    wallTex.repeat.set(8, 3);
    const wall = surface(style, { map: wallTex, roughness: 0.9, relief: { id: "concrete", details: this.details, repeat: [8, 3] } });
    const walls = new Tris();
    const [s, h] = [12, 5.4];
    const c: [number, number][] = [[-s, -s], [s, -s], [s, s], [-s, s]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i];
      const [bx, bz] = c[(i + 1) % 4];
      walls.quad([bx, 0, bz], [ax, 0, az], [ax, h, az], [bx, h, bz]);
    }
    walls.quad([-s, h, s], [-s, h, -s], [s, h, -s], [s, h, s]);
    add(walls.build(0.1), wall).material = wallMaterial(wall);

    // Kerb band round the room and a painted ring round the car.
    const band = kerbTexture(style);
    band.repeat.set(1, 32);
    const stripes = new Tris();
    for (let i = 0; i < 4; i++) {
      const k = 0.985;
      const [ax, az] = c[i];
      const [bx, bz] = c[(i + 1) % 4];
      stripes.quad([bx * k, 0.35, bz * k], [ax * k, 0.35, az * k], [ax * k, 0.75, az * k], [bx * k, 0.75, bz * k], [[0, 0], [0, 1], [1, 1], [1, 0]]);
    }
    add(stripes.build(0.1), surface(style, { map: band, roughness: 0.6, side: THREE.DoubleSide }));
    const ring = new THREE.RingGeometry(3.25, 3.4, 72).rotateX(-Math.PI / 2).translate(0, 0.006, 0);
    add(ring, surface(style, { color: "#ffc21a", roughness: 0.6 }));

    // Tubes, shelves, tyre stacks, drums.
    const tube = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff4e2").multiplyScalar(style.flat ? 1 : 2.6) });
    const tubes: THREE.BufferGeometry[] = [];
    for (const x of [-3.2, 0, 3.2]) tubes.push(box(0.14, 0.07, 7, x, 4.72, 0));
    add(merge(tubes), tube, false, false);
    const dark: THREE.BufferGeometry[] = [];
    for (const x of [-3.2, 0, 3.2]) dark.push(box(0.4, 0.1, 7.2, x, 4.82, 0));
    for (let y = 0.5; y < 3; y += 0.8) dark.push(box(5, 0.06, 0.6, -5.4, y, -11.4));
    for (const x of [-7.9, -5.4, -2.9]) dark.push(box(0.07, 2.9, 0.6, x, 1.45, -11.4));
    const torus = new THREE.TorusGeometry(0.29, 0.13, 8, 20).rotateX(Math.PI / 2);
    for (const [x, z, n] of [[8.8, -10.4, 5], [9.7, -9.8, 3], [-10.6, 6.5, 4]]) {
      for (let i = 0; i < n; i++) dark.push(torus.clone().translate(x + (i % 2) * 0.04, 0.13 + i * 0.25, z));
    }
    add(merge(dark), surface(style, { color: "#1d1f22", roughness: 0.75 }), true);
    const tint = ["#a83a2c", "#c8902a", "#2f6d86", "#8d9298"];
    tint.forEach((color, i) => {
      const items: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 4; k++) items.push(box(0.34 + (k % 2) * 0.2, 0.3 + (k % 3) * 0.12, 0.35, -7.4 + i * 0.5 + k * 1.05, 0.72 + ((i + k) % 3) * 0.8, -11.4));
      if (i < 2) items.push(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 16).translate(5.2 + i * 0.75, 0.48, -11));
      add(merge(items), surface(style, { color, roughness: 0.6 }), true);
    });

    this.root.add(new THREE.HemisphereLight("#dfe8f0", "#4a4238", style.flat ? 1.7 : 0.75));
    const key = (this.key = new THREE.SpotLight("#fff1dc", style.flat ? 130 : 95, 20, 0.85, 0.7, 1.7));
    key.position.set(3.2, 4.7, 3.4);
    key.castShadow = !style.flat;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.radius = 0.2;
    const rim = new THREE.SpotLight("#cfe2ff", style.flat ? 60 : 130, 20, 0.9, 0.8, 1.7);
    rim.position.set(-4, 4.4, -3.6);
    this.root.add(key, key.target, rim, rim.target, this.table);
  }

  setBuild(build: CarBuild) {
    if (this.view) {
      this.table.remove(this.view.root);
      this.view.dispose();
    }
    this.view = buildCarView(build, this.style, this.details, { headlights: true });
    this.view.rim.value.set("#cfe2ff").multiplyScalar(0.35);
    this.view.wheels.forEach((w) => w.front && (w.hub.rotation.y = 0.32));
    if (this.tier) applyTier(this.view.root, this.tier);
    this.table.add(this.view.root);
    this.pop = 0;
    if (this.body !== build.body) this.shown = 0;
    this.body = build.body;
  }

  setTier(tier: Tier) {
    this.tier = tier;
    this.key.castShadow = !this.style.flat && tier.shadows > 0;
    applyTier(this.root, tier);
    if (!tier.mirror) this.mirror.off();
  }

  setFocus(f: GarageFocus) {
    this.focus = f;
    this.spin = 0;
    this.idle = 0;
    this.zoom = 1;
  }

  drag(dx: number) {
    this.spin -= dx * 0.008;
    this.idle = 0;
  }
  wheel(d: number) {
    this.zoom = clamp(this.zoom * (1 + d * 0.001), 0.72, 1.3);
  }

  update(cam: THREE.PerspectiveCamera, dt: number, shiftX: number, shiftY = 0) {
    const v = VIEWS[this.focus];
    this.idle += dt;
    if (this.focus === "car" && this.idle > 4) this.spin += dt * 0.16;
    const want = v.yaw + this.spin;
    this.yaw += wrapAngle(want - this.yaw) * damp(5, dt);
    this.dist = lerp(this.dist, v.dist * this.zoom, damp(4, dt));
    this.height = lerp(this.height, v.height, damp(4, dt));
    this.look = lerp(this.look, v.look, damp(4, dt));
    this.along = lerp(this.along, v.along, damp(4, dt));
    // A changed part settles on its springs.
    this.pop = Math.min(1, this.pop + dt * 2.2);
    if (this.view) this.view.body.position.y = Math.sin(this.pop * Math.PI * 3) * (1 - this.pop) * 0.035;
    this.shown += dt;
    const ease = (from: number, len: number) => {
      const t = clamp((this.shown - from) / len, 0, 1);
      return t * t * (3 - 2 * t);
    };
    if (this.view?.doors) this.view.doors.rotation.x = 1.05 * ease(0.5, 1.2);
    if (this.view?.popup) this.view.popup.at.position.y = -this.view.popup.drop * (1 - ease(0.4, 0.5));
    if (this.view?.wing) this.view.wing.rotation.x = 0.55 * ease(0.4, 0.8);
    cam.fov = 45;
    // A narrow upright screen sees less to the sides, so stand further back.
    const far = shiftY ? clamp(0.95 / cam.aspect, 1, 2.1) : 1;
    const back = this.dist * far;
    cam.position.set(Math.sin(this.yaw) * back, this.look + (this.height - this.look) * far, Math.cos(this.yaw) * back + this.along);
    cam.lookAt(0, this.look, this.along);
    // Slide the picture so the car clears the menu: to the right of it, or above it.
    cam.setViewOffset(1, 1, -shiftX, shiftY, 1, 1);
    cam.updateProjectionMatrix();
    const scene = this.root.parent;
    if (this.tier?.mirror && !this.style.flat && scene) this.mirror.render(scene, cam, 0, []);
  }

  dispose() {
    if (this.view) this.table.remove(this.view.root);
    this.view?.dispose();
    this.envTarget?.dispose();
    this.mirror.off();
    this.details.dispose();
    this.root.traverse((o) => {
      if (o instanceof THREE.SpotLight) o.dispose();
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const m = o.material as THREE.MeshStandardMaterial;
      m.map?.dispose();
      m.dispose();
    });
  }
}

function wallMaterial(m: THREE.Material) {
  m.side = THREE.DoubleSide;
  return m;
}
