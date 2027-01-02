import * as THREE from "three";
import { clamp } from "../sim/math";
import type { Vehicle } from "../sim/vehicle";
import type { World } from "../sim/world";
import type { CarActor } from "./cars";
import type { StyleDef } from "./styles";
import { puffTexture } from "./textures";

const SMOKE = 280;
const SPARKS = 140;
const SKIDS = 900;
const FLAMES = 14;

/** Smoke, spray, sparks, tyre marks, nitro flames and rain. All pooled. */
export class Effects {
  readonly root = new THREE.Group();
  private readonly smokePos = new Float32Array(SMOKE * 3);
  private readonly smokeLook = new Float32Array(SMOKE * 4); // size, alpha, shade, turn
  private readonly smokeFloor = new Float32Array(SMOKE);
  private readonly smokeVel = new Float32Array(SMOKE * 3);
  private readonly smokeAge = new Float32Array(SMOKE).fill(9);
  private readonly smokeLife = new Float32Array(SMOKE).fill(1);
  private readonly smokeSize = new Float32Array(SMOKE * 2);
  private readonly smokeAlpha = new Float32Array(SMOKE);
  private smokeNext = 0;
  private readonly smoke: THREE.Points;

  private readonly sparkPos = new Float32Array(SPARKS * 6);
  private readonly sparkCol = new Float32Array(SPARKS * 6);
  private readonly sparkState = new Float32Array(SPARKS * 7); // xyz, vel xyz, life
  private sparkNext = 0;
  private readonly sparks: THREE.LineSegments;

  private readonly skidPos = new Float32Array(SKIDS * 12);
  private readonly skidAlpha = new Float32Array(SKIDS * 4);
  private skidNext = 0;
  private readonly skids: THREE.Mesh;
  private readonly lastMark = new Map<string, { at: [number, number, number, number, number, number]; alpha: number }>();

  private readonly flames: THREE.InstancedMesh;
  private readonly rain: THREE.LineSegments | null = null;
  private readonly rainMat: THREE.ShaderMaterial | null = null;
  private emit = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly style: StyleDef) {
    // --- Smoke ---
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(this.smokePos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute("look", new THREE.BufferAttribute(this.smokeLook, 4).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute("ground", new THREE.BufferAttribute(this.smokeFloor, 1).setUsage(THREE.DynamicDrawUsage));
    const tone = new THREE.Color(style.id === "neon" ? "#8f86a8" : style.flat ? "#ffffff" : "#d8d2ca");
    this.smoke = new THREE.Points(
      sg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uMap: { value: puffTexture() }, uTone: { value: tone }, uScale: { value: 600 }, uFlat: { value: style.flat ? 1 : 0 } },
        vertexShader: /* glsl */ `
          attribute vec4 look; attribute float ground; varying vec4 vLook; varying vec3 vRise; uniform float uScale;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = min(look.x * uScale / max(-mv.z, 0.6), uScale * 0.7);
            // Thin out puffs that would fill the lens.
            vLook = vec4(look.y * smoothstep(0.8, 4.0, -mv.z), look.z, cos(look.w), sin(look.w));
            // Height above the road, and how it changes down the sprite, so puffs melt into the ground instead of being sliced by it.
            float wide = gl_PointSize * max(-mv.z, 0.6) / uScale;
            vRise = vec3((modelMatrix * vec4(position, 1.0)).y - ground, wide * viewMatrix[1][1], 0.12 + wide * 0.22);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform vec3 uTone; uniform float uFlat; varying vec4 vLook; varying vec3 vRise;
          void main() {
            vec2 q = gl_PointCoord - 0.5;
            // Each puff is turned its own way, so a cloud of them has no straight sides.
            vec4 puff = texture2D(uMap, mat2(vLook.z, vLook.w, -vLook.w, vLook.z) * q + 0.5);
            float a = puff.a * smoothstep(0.5, 0.42, length(q));
            a *= smoothstep(0.0, vRise.z, vRise.x - q.y * vRise.y);
            if (uFlat > 0.5) a = step(0.3, a) * 0.8;
            a *= vLook.x;
            if (a < 0.004) discard;
            gl_FragColor = vec4(uTone * vLook.y * mix(0.78 + 0.3 * puff.r, 1.0, uFlat), a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 6;

    // --- Sparks ---
    const kg = new THREE.BufferGeometry();
    kg.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    kg.setAttribute("color", new THREE.BufferAttribute(this.sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.LineSegments(
      kg,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 7;

    // --- Tyre marks ---
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.BufferAttribute(this.skidPos, 3).setUsage(THREE.DynamicDrawUsage));
    const edge = new Float32Array(SKIDS * 4);
    for (let i = 0; i < edge.length; i++) edge[i] = i % 2 ? 1 : -1;
    mg.setAttribute("edge", new THREE.BufferAttribute(edge, 1));
    mg.setAttribute("alpha", new THREE.BufferAttribute(this.skidAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint16Array(SKIDS * 6);
    for (let i = 0; i < SKIDS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    mg.setIndex(new THREE.BufferAttribute(idx, 1));
    this.skids = new THREE.Mesh(
      mg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        vertexShader: `attribute float alpha, edge; varying float vA, vE; void main() { vA = alpha; vE = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying float vA, vE; void main() { float a = vA * smoothstep(1.0, 0.45, abs(vE)); if (a < 0.01) discard; gl_FragColor = vec4(0.012, 0.012, 0.014, a); }`,
      }),
    );
    this.skids.frustumCulled = false;
    this.skids.renderOrder = 1;

    // --- Nitro flames ---
    const cone = new THREE.ConeGeometry(0.085, 1, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.flames = new THREE.InstancedMesh(
      cone,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#5fb6ff").multiplyScalar(style.flat ? 1 : 3.2),
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      FLAMES,
    );
    this.flames.frustumCulled = false;
    this.flames.renderOrder = 7;
    this.root.add(this.skids, this.smoke, this.sparks, this.flames);

    if (style.rain) {
      const n = 1400;
      const seed = new Float32Array(n * 6);
      const end = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const p = [Math.random(), Math.random(), Math.random()];
        seed.set([...p, ...p], i * 6);
        end[i * 2 + 1] = 1;
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute("position", new THREE.BufferAttribute(seed, 3));
      rg.setAttribute("end", new THREE.BufferAttribute(end, 1));
      this.rainMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uVel: { value: new THREE.Vector3() }, uDry: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float end; uniform vec3 uCam, uVel; uniform float uTime; varying float vA;
          void main() {
            vec3 size = vec3(34.0, 15.0, 34.0);
            vec3 fall = vec3(1.2, -21.0, 0.6);
            vec3 p = position * size + fall * uTime * (0.85 + position.x * 0.3);
            p = mod(p - uCam, size) - size * vec3(0.5, 0.4, 0.5) + uCam;
            // Streaks lean with how fast the camera moves through the rain.
            p += (fall - uVel) * end * 0.021;
            vA = (1.0 - end) * 0.34 + 0.05;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `varying float vA; uniform float uDry; void main() { gl_FragColor = vec4(vec3(0.55, 0.62, 0.8) * vA * (1.0 - uDry), 1.0); }`,
      });
      this.rain = new THREE.LineSegments(rg, this.rainMat);
      this.rain.frustumCulled = false;
      this.rain.renderOrder = 8;
      this.root.add(this.rain);
    }
  }

  setRain(n: number) {
    this.rain?.geometry.setDrawRange(0, n * 2);
  }

  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size0: number, size1: number, life: number, alpha: number, shade: number, ground: number) {
    const i = this.smokeNext;
    this.smokeNext = (i + 1) % SMOKE;
    this.smokePos.set([x, y, z], i * 3);
    this.smokeVel.set([vx, vy, vz], i * 3);
    this.smokeAge[i] = 0;
    this.smokeLife[i] = life;
    this.smokeSize.set([size0, size1], i * 2);
    this.smokeAlpha[i] = alpha;
    this.smokeLook[i * 4 + 2] = shade;
    this.smokeLook[i * 4 + 3] = Math.random() * 6.283;
    this.smokeFloor[i] = ground;
  }

  burst(x: number, y: number, z: number, force: number, vx: number, vz: number) {
    const n = Math.min(34, Math.round(4 + force * 1.8));
    for (let k = 0; k < n; k++) {
      const i = this.sparkNext;
      this.sparkNext = (i + 1) % SPARKS;
      const up = 1.5 + Math.random() * 4;
      this.sparkState.set(
        [x, y, z, vx * 0.55 + (Math.random() - 0.5) * 9, up, vz * 0.55 + (Math.random() - 0.5) * 9, 0.3 + Math.random() * 0.45],
        i * 7,
      );
    }
  }

  private mark(key: string, x: number, y: number, z: number, heading: number, wide: number, alpha: number) {
    const rx = -Math.cos(heading) * wide;
    const rz = Math.sin(heading) * wide;
    const now: [number, number, number, number, number, number] = [x - rx, y, z - rz, x + rx, y, z + rz];
    const old = this.lastMark.get(key);
    if (old) {
      const step = Math.hypot(x - (old.at[0] + old.at[3]) / 2, z - (old.at[2] + old.at[5]) / 2);
      if (step < 0.45) return;
      if (step < 6) {
        const i = this.skidNext;
        this.skidNext = (i + 1) % SKIDS;
        this.skidPos.set([...old.at, ...now], i * 12);
        this.skidAlpha.set([old.alpha, old.alpha, alpha, alpha], i * 4);
        this.skids.geometry.attributes.position.needsUpdate = true;
        this.skids.geometry.attributes.alpha.needsUpdate = true;
      }
    }
    // A mark starts at nothing and darkens, so it has no square end.
    this.lastMark.set(key, { at: now, alpha: old ? alpha : 0 });
  }

  private wheelWork(a: CarActor, tick: boolean) {
    const car: Vehicle = a.entity.vehicle;
    const p = a.pose;
    const sin = Math.sin(p.heading);
    const cos = Math.cos(p.heading);
    const slide = clamp((Math.abs(car.slip) - 0.12) * 2.6, 0, 1) * clamp(car.speed / 14, 0, 1);
    const lock = car.braking && car.speed > 16 ? 0.35 : 0;
    const launch = car.forward > 0.5 && car.speed < 11 && car.accelG > 7 ? 0.7 : 0;
    const wreck = a.entity.kind === "cop" && car.gripScale < 0.5;
    const heavy = Math.max(slide, lock, launch);
    const back = -car.spec.length * 0.3;
    for (const side of [1, -1]) {
      const wx = p.x + sin * back + cos * side * 0.75;
      const wz = p.z + cos * back - sin * side * 0.75;
      const key = `${a.entity.id}/${side}`;
      if (heavy > 0.12) {
        this.mark(key, wx, p.y + 0.055, wz, car.speed > 2 ? Math.atan2(car.vx, car.vz) : p.heading, 0.13, 0.12 + heavy * 0.42);
        if (tick && heavy > 0.3) {
          this.puff(wx, p.y + 0.2, wz, car.vx * 0.28 + (Math.random() - 0.5) * 1.6, 0.7 + Math.random(), car.vz * 0.28 + (Math.random() - 0.5) * 1.6, 0.5, 2.2 + heavy * 1.5 + Math.random() * 1.2, 0.8 + Math.random() * 0.7, 0.2 * heavy, 1, p.y);
        }
      } else if (this.lastMark.has(key)) {
        // One last stretch that fades away.
        const before = this.lastMark.get(key)!;
        this.mark(key, wx, p.y + 0.055, wz, car.speed > 2 ? Math.atan2(car.vx, car.vz) : p.heading, 0.13, 0);
        if (this.lastMark.get(key) !== before || before.alpha === 0 || car.speed < 1) this.lastMark.delete(key);
      }
      if (tick && this.style.rain && car.speed > 24 && !car.track.inTunnel(car.road.s)) {
        this.puff(wx - sin * 1.1, p.y + 0.18, wz - cos * 1.1, car.vx * 0.5, 1.1, car.vz * 0.5, 0.35, 1.9, 0.42, 0.13 * clamp(car.speed / 55, 0, 1), 1.05, p.y);
      }
    }
    if (tick && wreck) {
      this.puff(p.x + sin * 1.4, p.y + 0.9, p.z + cos * 1.4, car.vx * 0.2, 2.2, car.vz * 0.2, 0.7, 3.2, 1.6, 0.3, 0.3, p.y);
    }
    const hurt = a.entity.damage;
    if (hurt && tick && hurt.smoke > 0 && !wreck && Math.random() < 0.35 + hurt.smoke * 0.65) {
      // White steam first, grey smoke once it is bad. Never black: it hides the car.
      const nose = car.spec.length * 0.32;
      this.puff(p.x + sin * nose, p.y + 0.85, p.z + cos * nose, car.vx * 0.45, 1.6, car.vz * 0.45, 0.4, 2 + hurt.smoke * 1.4, 0.9 + hurt.smoke * 0.5, 0.12 + hurt.smoke * 0.12, 1 - hurt.smoke * 0.62, p.y);
    }
    if (hurt && car.speed > 16) {
      for (const end of [1, -1]) {
        if (hurt.bumpers[end > 0 ? "front" : "rear"] !== "loose" || Math.random() > 0.05) continue;
        const reach = end * car.spec.length * 0.47;
        this.burst(p.x + sin * reach, p.y + 0.08, p.z + cos * reach, 0, car.vx, car.vz);
      }
    }
    if (car.scraping > 14 && Math.random() < 0.4) {
      const s = Math.sign(car.road.lateral);
      const h = car.road.heading;
      this.burst(p.x - Math.cos(h) * s * 0.95, p.y + 0.35, p.z + Math.sin(h) * s * 0.95, 0.3, car.vx, car.vz);
    }
  }

  update(world: World, actors: CarActor[], cam: THREE.PerspectiveCamera, camVel: THREE.Vector3, dt: number, time: number, height: number) {
    this.emit += dt;
    const tick = this.emit > 1 / 45;
    if (tick) this.emit = 0;
    let flame = 0;
    for (const a of actors) {
      if (!a.entity.active) continue;
      if (Math.hypot(a.pose.x - cam.position.x, a.pose.z - cam.position.z) > 130) continue;
      if (a.entity.kind !== "traffic") this.wheelWork(a, tick);
      if (a.entity.vehicle.nitroOn) {
        for (const ex of a.view.exhausts) {
          if (flame >= FLAMES) break;
          const sin = Math.sin(a.pose.heading);
          const cos = Math.cos(a.pose.heading);
          this.v.set(a.pose.x + cos * ex[0] + sin * ex[2], a.pose.y + ex[1] + 0.03, a.pose.z - sin * ex[0] + cos * ex[2]);
          const f = 0.8 + 0.35 * Math.sin(time * 90 + flame * 2) + Math.random() * 0.25;
          this.q.setFromEuler(this.e.set(0, a.pose.heading, 0));
          this.m.compose(this.v, this.q, this.s.set(1.1, 1.1, 0.95 * f));
          this.flames.setMatrixAt(flame++, this.m);
        }
      }
    }
    this.flames.count = flame;
    if (flame) this.flames.instanceMatrix.needsUpdate = true;

    // Smoke.
    for (let i = 0; i < SMOKE; i++) {
      const t = (this.smokeAge[i] += dt) / this.smokeLife[i];
      if (t >= 1) {
        this.smokeLook[i * 4 + 1] = 0;
        continue;
      }
      const k = Math.exp(-1.6 * dt);
      for (let c = 0; c < 3; c++) {
        this.smokePos[i * 3 + c] += this.smokeVel[i * 3 + c] * dt;
        this.smokeVel[i * 3 + c] *= k;
      }
      this.smokeLook[i * 4] = this.smokeSize[i * 2] + (this.smokeSize[i * 2 + 1] - this.smokeSize[i * 2]) * Math.sqrt(t);
      this.smokeLook[i * 4 + 1] = this.smokeAlpha[i] * (1 - t) * Math.min(1, t * 8);
    }
    this.smoke.geometry.attributes.position.needsUpdate = true;
    this.smoke.geometry.attributes.look.needsUpdate = true;
    this.smoke.geometry.attributes.ground.needsUpdate = true;
    (this.smoke.material as THREE.ShaderMaterial).uniforms.uScale.value = (height * 0.5) / Math.tan((cam.fov * Math.PI) / 360);

    // Sparks.
    const st = this.sparkState;
    for (let i = 0; i < SPARKS; i++) {
      const o = i * 7;
      if (st[o + 6] <= 0) {
        this.sparkCol.fill(0, i * 6, i * 6 + 6);
        continue;
      }
      st[o + 6] -= dt;
      st[o + 4] -= 14 * dt;
      st[o] += st[o + 3] * dt;
      st[o + 1] = Math.max(st[o + 1] + st[o + 4] * dt, 0.05);
      st[o + 2] += st[o + 5] * dt;
      const f = clamp(st[o + 6] * 3, 0, 1) * 2.4;
      this.sparkPos.set([st[o], st[o + 1], st[o + 2], st[o] - st[o + 3] * 0.022, st[o + 1] - st[o + 4] * 0.022, st[o + 2] - st[o + 5] * 0.022], i * 6);
      this.sparkCol.set([f, f * 0.66, f * 0.25, f * 0.6, f * 0.2, 0], i * 6);
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.geometry.attributes.color.needsUpdate = true;

    if (this.rainMat) {
      const u = this.rainMat.uniforms;
      u.uCam.value.copy(cam.position);
      u.uVel.value.copy(camVel);
      u.uTime.value = time % 1000;
      const p = world.player ?? world.entities[0];
      const dry = p && world.track.inTunnel(p.vehicle.road.s) ? 1 : 0;
      u.uDry.value += (dry - u.uDry.value) * Math.min(1, dt * 8);
    }
  }

  /** Sparks for a hit, if it is near enough to see. */
  hit(x: number, y: number, z: number, force: number, car: Vehicle, cam: THREE.Camera) {
    if (Math.hypot(x - cam.position.x, z - cam.position.z) > 90) return;
    this.burst(x, y, z, force, car.vx, car.vz);
  }

  clear() {
    this.lastMark.clear();
    this.skidAlpha.fill(0);
    this.skids.geometry.attributes.alpha.needsUpdate = true;
    this.smokeAge.fill(9);
  }
}
