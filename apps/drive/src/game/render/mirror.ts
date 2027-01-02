import * as THREE from "three";
import { shared } from "./shaders";

/**
 * Draws the scene upside down into a half-size texture for one flat, level
 * surface. Only one surface mirrors at a time: the street, the harbour or the
 * garage floor. The matrix it was drawn with is kept with it, so skipping
 * every second frame does not make the picture swim.
 */
export class Mirror {
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly cam = new THREE.PerspectiveCamera();
  private readonly size = new THREE.Vector2();
  private skip = 0;
  private lastY = NaN;

  constructor(private readonly gl: THREE.WebGLRenderer) {}

  /** @param every Draw one frame in this many. */
  render(scene: THREE.Object3D, from: THREE.PerspectiveCamera, y: number, hide: THREE.Object3D[], every = 1, far = 320) {
    if (y === this.lastY && this.skip++ % every !== 0) return;
    if (y !== this.lastY) this.skip = 1;
    this.lastY = y;
    const { gl, cam } = this;
    gl.getDrawingBufferSize(this.size);
    const w = Math.max(16, this.size.x >> 1);
    const h = Math.max(16, this.size.y >> 1);
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
    } else this.target.setSize(w, h);

    from.updateMatrixWorld();
    const e = from.matrixWorld.elements;
    cam.position.set(e[12], 2 * y - e[13], e[14]);
    // The camera's own up and backward axes, flipped.
    cam.up.set(e[4], -e[5], e[6]);
    look.set(cam.position.x - e[8], cam.position.y + e[9], cam.position.z - e[10]);
    cam.lookAt(look);
    cam.far = far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(from.projectionMatrix);
    const m = shared.uMirrorMat.value;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    m.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // Tilt the near plane onto the mirror so nothing below it is drawn.
    plane.set(up, -y - 0.01).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const seen = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const wasTarget = gl.getRenderTarget();
    const wasShadow = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    // Surfaces that show the mirror must not read it while it is being drawn.
    shared.uMirror.value = null;
    shared.uMirrorY.value = -1000;
    gl.setRenderTarget(this.target);
    gl.clear();
    gl.render(scene, cam);
    gl.setRenderTarget(wasTarget);
    gl.shadowMap.autoUpdate = wasShadow;
    hide.forEach((o, i) => (o.visible = seen[i]));
    shared.uMirror.value = this.target.texture;
    shared.uMirrorY.value = y;
  }

  /** Nothing to mirror right now. Keeps the texture for later. */
  idle() {
    this.lastY = NaN;
    shared.uMirrorY.value = -1000;
  }

  /** Stop mirroring and free the texture. */
  off() {
    this.target?.dispose();
    this.target = null;
    this.lastY = NaN;
    shared.uMirror.value = null;
    shared.uMirrorY.value = -1000;
  }
}

const look = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const plane = new THREE.Plane();
const clip = new THREE.Vector4();
const q = new THREE.Vector4();
