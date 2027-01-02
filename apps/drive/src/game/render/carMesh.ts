import * as THREE from "three";
import type { CarBuild } from "../content/cars";
import { box, merge, paintGeometry, type V3 } from "./geo";
import { axles, buildCarParts, buildWheel, shapeOf, track, type CarParts, type ShapeId } from "./carShape";
import type { Details } from "./bake";
import { carSurface, lens, paint, surface, wobble, type Rim } from "./shaders";
import type { StyleDef } from "./styles";
import { blobTexture, underShadowTexture } from "./textures";

export interface CarView {
  root: THREE.Group;
  /** Leans and dives. Everything but the wheels hangs off this. */
  body: THREE.Group;
  wheels: { spin: THREE.Object3D; hub: THREE.Object3D; front: boolean }[];
  wheelR: number;
  tail: THREE.MeshBasicMaterial | null;
  exhausts: V3[];
  /** Colour of the light catching the car's edges. */
  rim: Rim;
  /** Red and blue lamps on police cars. */
  /** Moving pieces, for the cars that have them. */
  wing: THREE.Object3D | null;
  popup: { at: THREE.Object3D; drop: number; lit: boolean } | null;
  doors: THREE.Object3D | null;
  /** Half length and half width, metres. */
  half: [number, number];
  beacons: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial] | null;
  dispose: () => void;
}

const smallCache = new Map<string, THREE.BufferGeometry>();
/** Small shapes that repeat on every car of a kind. */
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = smallCache.get(key);
  if (!g) {
    g = make();
    smallCache.set(key, g);
  }
  return g;
}
const flatPlane = (w: number, l: number) =>
  cached(`plane/${w.toFixed(2)}/${l.toFixed(2)}`, () => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2));

const partCache = new Map<string, CarParts>();
function partsFor(id: ShapeId, spoiler: CarBuild["spoiler"], stripe: CarBuild["stripe"]) {
  const key = `${id}/${spoiler}/${stripe}`;
  let p = partCache.get(key);
  if (!p) {
    p = buildCarParts(id, spoiler, stripe);
    // Damage darkens these. White until then, so nothing recompiles on a crash.
    for (const g of [p.paint, p.head, p.tail, p.stripe, p.stripeB, p.wing?.paint, p.popup?.paint, p.popup?.head, p.doors?.paint]) if (g) paintGeometry(g, "#ffffff");
    partCache.set(key, p);
  }
  return p;
}
const wheelCache = new Map<string, ReturnType<typeof buildWheel>>();
function wheelFor(id: CarBuild["wheels"], r: number, w: number) {
  const key = `${id}/${r}/${w}`;
  let g = wheelCache.get(key);
  if (!g) {
    g = buildWheel(id, r, w);
    wheelCache.set(key, g);
  }
  return g;
}

function paintMaterial(build: Pick<CarBuild, "paint" | "finish">, style: StyleDef, rim: Rim) {
  if (style.flat) return wobble(new THREE.MeshLambertMaterial({ color: build.paint, flatShading: true, vertexColors: true }));
  const look = {
    gloss: { metalness: 0.0, roughness: 0.32, clearcoat: 1 },
    metallic: { metalness: 0.55, roughness: 0.36, clearcoat: 1 },
    pearl: { metalness: 0.35, roughness: 0.3, clearcoat: 1 },
    matte: { metalness: 0.1, roughness: 0.72, clearcoat: 0 },
  }[build.finish];
  const m = paint(
    style,
    { color: build.paint, vertexColors: true, ...look, clearcoatRoughness: 0.04, envMapIntensity: style.env * (style.id === "neon" ? 2.1 : 1.25) },
    { gloss: 0, metallic: 1, pearl: 0.55, matte: 0 }[build.finish],
    rim,
  );
  if (build.finish === "pearl") {
    m.iridescence = 0.75;
    m.iridescenceIOR = 1.7;
  }
  return m;
}

const basic = (color: THREE.ColorRepresentation, k = 1) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
const lampGlass = (color: THREE.ColorRepresentation, k: number) => {
  const m = basic(color, k);
  m.vertexColors = true;
  return m;
};

function solid(style: StyleDef, color: string, roughness: number, metalness = 0, rim?: Rim) {
  if (style.flat) return wobble(new THREE.MeshLambertMaterial({ color, flatShading: true }));
  if (rim) return carSurface(style, { color, roughness, metalness }, rim);
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: style.env });
}

/** Full-detail car used for the player, rivals and the garage. */
export const shapeIdOf = (build: Pick<CarBuild, "body" | "six">): ShapeId => (build.body === "walrus" && build.six ? "walrus6" : build.body);

export function buildCarView(build: CarBuild, style: StyleDef, details: Details, opts: { headlights?: boolean } = {}): CarView {
  const id = shapeIdOf(build);
  const shape = shapeOf(id);
  const parts = partsFor(id, build.spoiler, build.stripe);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mats: THREE.Material[] = [];
  const rim: Rim = { value: new THREE.Color(0, 0, 0) };
  const keep = <T extends THREE.Material>(m: T) => {
    // Bodies are open underneath, so both sides have to block the sun.
    m.shadowSide = THREE.DoubleSide;
    mats.push(m);
    return m;
  };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = body, cast = false) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = false;
    to.add(mesh);
    return mesh;
  };

  const coat = keep(paintMaterial(build, style, rim));
  add(parts.paint, coat, body, true).userData.part = "paint";
  const hinge = (at: V3) => {
    const g = new THREE.Group();
    g.position.set(...at);
    body.add(g);
    return g;
  };
  let wing: CarView["wing"] = null;
  if (parts.wing) add(parts.wing.paint, coat, (wing = hinge(parts.wing.at)), true);
  const glass = keep(solid(style, "#0b0f13", 0.05, 0.2, rim));
  if (glass instanceof THREE.MeshStandardMaterial) {
    glass.color.set("#41505a").multiplyScalar(1 - build.tint * 0.88);
    glass.envMapIntensity = style.env * 1.5;
  } else if (glass instanceof THREE.MeshLambertMaterial) {
    glass.color.set("#24384a");
  }
  add(parts.glass, glass, body, true);
  add(parts.trim, keep(solid(style, "#111214", 0.62, 0.1, rim))).userData.part = "trim";
  add(parts.metal, keep(solid(style, "#a9aeb3", 0.25, 0.9)));
  const lit = opts.headlights ?? style.headlights > 0;
  const lamp = keep(lampGlass("#fff4dc", style.flat ? 1 : lit ? 1.2 + style.headlights * 2.2 : 0.8));
  if (parts.head.attributes.position.count) add(parts.head, lamp).userData.part = "head";
  let popup: CarView["popup"] = null;
  if (parts.popup) {
    const at = hinge([0, lit ? 0 : -parts.popup.drop, 0]);
    add(parts.popup.paint, coat, at, true);
    add(parts.popup.head, lamp, at).userData.part = "head";
    popup = { at, drop: parts.popup.drop, lit };
  }
  let doors: CarView["doors"] = null;
  if (parts.doors) {
    doors = hinge(parts.doors.at);
    add(parts.doors.paint, coat, doors, true);
    add(parts.doors.glass, glass, doors, true);
  }
  const tail = keep(lens(style, new THREE.Color("#ff1a12").multiplyScalar(0.6)));
  add(parts.tail, tail).userData.part = "tail";
  if (parts.stripe) {
    const c = build.stripe === "kerb" ? "#f3f1ea" : build.stripeColor;
    add(parts.stripe, keep(paintMaterial({ paint: c, finish: "gloss" }, style, rim))).userData.part = "stripe";
  }
  if (parts.stripeB) add(parts.stripeB, keep(paintMaterial({ paint: "#d8302a", finish: "gloss" }, style, rim))).userData.part = "stripe";

  // Blob under the car stands in for contact shadow in every style.
  const shadow = keep(
    new THREE.MeshBasicMaterial({ map: underShadowTexture(), color: "#000000", transparent: true, opacity: 0.82, depthWrite: false }),
  );
  const sh = add(flatPlane(shape.W * 2.7, shape.L * 1.22), shadow, root);
  sh.position.y = 0.05;
  sh.renderOrder = 2;

  if (build.underglow !== "off") {
    const glow = keep(
      new THREE.MeshBasicMaterial({
        map: blobTexture(),
        color: new THREE.Color(build.underglow).multiplyScalar(style.id === "neon" ? 1.5 : 0.7),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const g = add(flatPlane(shape.W * 4.2, shape.L * 1.7), glow, root);
    g.position.y = 0.07;
    g.renderOrder = 3;
    const tube = keep(basic(build.underglow, 1.6));
    add(
      cached(`tube/${id}`, () =>
        merge([
          box(0.03, 0.03, shape.L * 0.42, shape.W * 0.86, shape.sill - 0.02, 0),
          box(0.03, 0.03, shape.L * 0.42, -shape.W * 0.86, shape.sill - 0.02, 0),
        ]),
      ),
      tube,
    );
  }

  // Wheels.
  const w = wheelFor(build.wheels, shape.wheelR, shape.tyreW);
  const rubber = keep(surface(style, { color: "#141416", roughness: 0.92, relief: { id: "tyre", details, reach: 26, strength: 1.4 } }));
  const alloy = keep(solid(style, build.rimColor, 0.28, 0.75));
  const dark = keep(solid(style, "#17181b", 0.6, 0.4));
  const caliper = keep(solid(style, build.parts.brakes > 1 ? "#d8302a" : "#6d7278", 0.5, 0.2));
  const wheels: CarView["wheels"] = [];
  for (const [n, z] of axles(shape).entries()) {
    const front = n === 0;
    for (const side of [1, -1]) {
      const hub = new THREE.Group();
      hub.position.set(side * track(shape), shape.wheelR, z);
      const flip = new THREE.Group();
      if (side < 0) flip.rotation.y = Math.PI;
      const spin = new THREE.Group();
      add(w.tyre, rubber, spin, true);
      add(w.rim, alloy, spin);
      add(w.dark, dark, spin);
      flip.add(spin);
      add(
        cached(`caliper/${id}`, () => box(0.05, 0.13, 0.09, shape.tyreW * 0.1, 0.06, -shape.wheelR * 0.46)),
        caliper,
        flip,
      );
      hub.add(flip);
      root.add(hub);
      // Flipped wheels turn the other way.
      spin.userData.dir = side;
      wheels.push({ spin, hub, front });
    }
  }
  return {
    root,
    body,
    wheels,
    wheelR: shape.wheelR,
    tail,
    exhausts: parts.exhausts,
    rim,
    wing,
    popup,
    doors,
    half: [shape.L / 2, shape.W],
    beacons: null,
    dispose: () => mats.forEach((m) => m.dispose()),
  };
}

export type NpcKind = "saloon" | "van" | "cop" | "interceptor";
export const NPC_PAINTS = ["#8d9298", "#d9d5ca", "#2f3a45", "#5b2f2a", "#3f5d52", "#b98d2f", "#39496b"];

/** A plain vehicle from ready-made geometry: one body, two sets of lamps, a shadow. */
export function simpleView(shell: THREE.BufferGeometry, head: THREE.BufferGeometry, tail: THREE.BufferGeometry, half: [number, number], style: StyleDef): CarView {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rim: Rim = { value: new THREE.Color(0, 0, 0) };
  const mat = style.flat ? wobble(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })) : carSurface(style, { vertexColors: true, roughness: 0.42, metalness: 0.2 }, rim);
  mat.shadowSide = THREE.DoubleSide;
  const main = new THREE.Mesh(shell, mat);
  main.castShadow = true;
  main.userData.part = "paint";
  const front = lampGlass("#fff4dc", 1 + style.headlights * 2);
  const back = lens(style, new THREE.Color("#ff1a12").multiplyScalar(0.7));
  const lamps = [new THREE.Mesh(head, front), new THREE.Mesh(tail, back)];
  lamps[0].userData.part = "head";
  lamps[1].userData.part = "tail";
  body.add(main, ...lamps);
  const blob = new THREE.MeshBasicMaterial({ map: underShadowTexture(), color: "#000000", transparent: true, opacity: 0.8, depthWrite: false });
  const sh = new THREE.Mesh(flatPlane(half[1] * 2.7, half[0] * 2.44), blob);
  sh.position.y = 0.05;
  sh.renderOrder = 2;
  root.add(sh);
  const mats = [mat, front, back, blob];
  return { root, body, wheels: [], wheelR: 0.3, tail: back, exhausts: [], rim, wing: null, popup: null, doors: null, half, beacons: null, dispose: () => mats.forEach((m) => m.dispose()) };
}

const npcCache = new Map<string, THREE.BufferGeometry>();

/** Everything in one vertex-coloured mesh, so a street of cars stays cheap. */
function npcGeometry(kind: NpcKind, paint: string) {
  const key = `${kind}/${paint}`;
  const hit = npcCache.get(key);
  if (hit) return hit;
  const police = kind === "cop" || kind === "interceptor";
  const id: ShapeId = kind === "cop" ? "thresher" : kind === "interceptor" ? "needle" : kind;
  const shape = shapeOf(id);
  const p = partsFor(id, police ? "lip" : "none", "none");
  const parts = [
    paintGeometry(p.paint.clone(), police ? "#15181c" : paint),
    paintGeometry(p.glass.clone(), "#0d1216"),
    paintGeometry(p.trim.clone(), "#0d0e10"),
    paintGeometry(p.metal.clone(), "#8b9095"),
  ];
  if (police) {
    // White doors and roof on a dark body.
    const g = parts[0];
    const pos = g.attributes.position;
    const col = g.attributes.color;
    const white = new THREE.Color("#e9e7e0");
    for (let i = 0; i < pos.count; i += 3) {
      const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const x = Math.abs(pos.getX(i));
      const door = z < 0.62 && z > -0.86 && (x > shape.W * 0.86 || y > shape.roof - 0.12);
      if (door) for (let k = 0; k < 3; k++) white.toArray(col.array, (i + k) * 3);
    }
    const y = shape.roof + 0.05;
    parts.push(paintGeometry(box(shape.roofW * 1.5, 0.05, 0.2, 0, y - 0.02, shape.cabin[1] - 0.25), "#0b0c0e"));
    parts.push(paintGeometry(box(1.1, 0.16, 0.06, 0, 0.5, shape.L / 2 + 0.06), "#1b1d20"));
  }
  const w = wheelFor("steel", shape.wheelR, shape.tyreW);
  for (const z of [shape.front, shape.rear]) {
    for (const side of [1, -1]) {
      for (const [g, c] of [[w.tyre, "#121214"], [w.rim, "#7d8287"], [w.dark, "#17181b"]] as const) {
        const q = g.clone();
        if (side < 0) q.rotateY(Math.PI);
        q.translate(side * (shape.W - shape.tyreW * 0.42), shape.wheelR, z);
        parts.push(paintGeometry(q, c));
      }
    }
  }
  const out = merge(parts);
  npcCache.set(key, out);
  return out;
}

export function buildNpcView(kind: NpcKind, paint: string, style: StyleDef): CarView {
  const police = kind === "cop" || kind === "interceptor";
  const id: ShapeId = kind === "cop" ? "thresher" : kind === "interceptor" ? "needle" : kind;
  const shape = shapeOf(id);
  const p = partsFor(id, police ? "lip" : "none", "none");
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mats: THREE.Material[] = [];
  const rim: Rim = { value: new THREE.Color(0, 0, 0) };
  const mat = style.flat
    ? wobble(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    : carSurface(style, { vertexColors: true, roughness: 0.38, metalness: 0.25 }, rim);
  mat.shadowSide = THREE.DoubleSide;
  const main = new THREE.Mesh(npcGeometry(kind, paint), mat);
  main.castShadow = true;
  main.userData.part = "paint";
  body.add(main);
  const head = lampGlass("#fff4dc", 1 + style.headlights * 2);
  const tail = lens(style, new THREE.Color("#ff1a12").multiplyScalar(0.7));
  const lamps = [new THREE.Mesh(p.head, head), new THREE.Mesh(p.tail, tail)];
  lamps[0].userData.part = "head";
  lamps[1].userData.part = "tail";
  body.add(...lamps);
  const blob = new THREE.MeshBasicMaterial({ map: underShadowTexture(), color: "#000000", transparent: true, opacity: 0.8, depthWrite: false });
  const sh = new THREE.Mesh(flatPlane(shape.W * 2.7, shape.L * 1.22), blob);
  sh.position.y = 0.05;
  sh.renderOrder = 2;
  root.add(sh);
  mats.push(mat, head, tail, blob);
  let beacons: CarView["beacons"] = null;
  if (police) {
    const red = basic("#ff2418");
    const blue = basic("#2a6bff");
    const y = shape.roof + 0.09;
    const z = shape.cabin[1] - 0.25;
    body.add(
      new THREE.Mesh(cached(`red/${kind}`, () => box(shape.roofW * 0.68, 0.1, 0.18, shape.roofW * 0.38, y, z, { topD: 0.7 })), red),
      new THREE.Mesh(cached(`blue/${kind}`, () => box(shape.roofW * 0.68, 0.1, 0.18, -shape.roofW * 0.38, y, z, { topD: 0.7 })), blue),
    );
    beacons = [red, blue];
    mats.push(red, blue);
  }
  return {
    root,
    body,
    wheels: [],
    wheelR: shape.wheelR,
    tail,
    exhausts: p.exhausts,
    rim,
    wing: null,
    popup: null,
    doors: null,
    half: [shape.L / 2, shape.W],
    beacons,
    dispose: () => mats.forEach((m) => m.dispose()),
  };
}
