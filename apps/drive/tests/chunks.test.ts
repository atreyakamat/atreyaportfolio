import * as THREE from "three";
import { describe, expect, it } from "vitest";
import "@/game/render/chunks";

/** These edits lean on three.js internals, so an upgrade should fail here first. */
describe("three.js shader edits", () => {
  it("replaces the plain shadow lookup and adds cascades", () => {
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain("kbSoft");
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain("vDirectionalShadowCoord[ 1 ]");
  });
  it("keeps every #if closed", () => {
    for (const name of ["shadowmap_pars_fragment", "lights_fragment_begin", "opaque_fragment"] as const) {
      const src = THREE.ShaderChunk[name];
      expect(src.match(/#if/g)?.length ?? 0).toBe(src.match(/#endif/g)?.length ?? 0);
    }
  });
});
