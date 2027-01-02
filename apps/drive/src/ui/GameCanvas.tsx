"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { debugStage } from "@/game/debug";
import { GarageStage } from "@/game/render/garageStage";
import { rush, tuneRenderer } from "@/game/render/post";
import { Governor, startTier, TIERS, tierFor, withSwitches, type Tier } from "@/game/render/quality";
import { Stage } from "@/game/render/stage";
import { styleFor } from "@/game/render/places";
import { STYLES } from "@/game/render/styles";
import { runtime } from "@/game/runtime";
import { getTrack } from "@/game/sim/track";
import { activeTrack, shownBuild, useGame } from "@/game/state/store";
import { garageView } from "./garageFocus";
import Post from "./Post";
import Trouble from "./Trouble";

/** The chosen style, in the weather of the place on screen. */
const usePlaceStyle = () => useGame((s) => (s.screen === "garage" ? STYLES[s.settings.style] : styleFor(s.settings.style, activeTrack(s).track)));

function City({ active, tier }: { active: boolean; tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  // Stays put while the garage is open, so the city is not built again on the way back.
  const style = useGame((s) => styleFor(s.settings.style, activeTrack(s).track));
  const track = useGame((s) => getTrack(activeTrack(s).track, activeTrack(s).reverse));
  const stage = useMemo(() => new Stage(gl, style, track), [gl, style, track]);
  useLayoutEffect(() => stage.setTier(tier), [stage, tier]);

  useLayoutEffect(() => {
    stage.setWorld(runtime.world);
    debugStage.current = stage;
    const off = runtime.worlds((w) => stage.setWorld(w));
    const offEvents = runtime.events((e) => stage.onEvent(e, get().camera));
    return () => {
      off();
      offEvents();
      stage.dispose();
    };
  }, [stage, get]);

  // Build every shader up front so the first crash or boost does not stutter.
  useEffect(() => {
    if (!active) return;
    // Everything is drawn into the effects buffer, and shaders for a buffer differ from shaders for the screen.
    const into = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const was = gl.getRenderTarget();
    gl.setRenderTarget(into);
    gl.compile(get().scene, get().camera);
    gl.setRenderTarget(was);
    into.dispose();
  }, [gl, get, stage, active]);

  useFrame(({ camera }, dt) => {
    runtime.frame(dt);
    if (!active) return;
    if (runtime.input.take("camera")) stage.rig.next();
    const { shake } = useGame.getState().settings;
    stage.update(
      camera as THREE.PerspectiveCamera,
      runtime.paused ? 0 : Math.min(dt, 0.1),
      runtime.alpha,
      runtime.time,
      runtime.input.lookBack,
      shake,
    );
    const car = runtime.world?.player?.vehicle;
    const fast = car ? Math.max(0, car.speed / car.spec.topSpeed - 0.86) * 1.6 : 0;
    rush.value += ((car?.nitroOn ? 1 : Math.min(0.35, fast)) - rush.value) * Math.min(1, dt * 5);
  });

  if (!active) return null;
  return (
    <>
      <fog attach="fog" args={[style.fog, style.fogNear, style.place ? Math.min(style.fogFar, tier.view * 0.95) : style.fogFar]} />
      {stage.env && <primitive object={stage.env} attach="environment" />}
      <primitive object={stage.root} />
    </>
  );
}

function Garage({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const styleId = useGame((s) => s.settings.style);
  const build = useGame(shownBuild);
  const stage = useMemo(() => new GarageStage(gl, STYLES[styleId]), [gl, styleId]);

  useEffect(() => () => stage.dispose(), [stage]);
  useLayoutEffect(() => stage.setTier(tier), [stage, tier]);
  useLayoutEffect(() => stage.setBuild(build), [stage, build]);
  useEffect(() => {
    stage.setFocus(garageView.focus);
    garageView.listener = (f) => stage.setFocus(f);
    const el = gl.domElement;
    let held = false;
    const down = () => (held = true);
    const up = () => (held = false);
    const move = (e: PointerEvent) => held && stage.drag(e.movementX);
    const wheel = (e: WheelEvent) => stage.wheel(e.deltaY);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointermove", move);
    el.addEventListener("wheel", wheel, { passive: true });
    return () => {
      garageView.listener = null;
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointermove", move);
      el.removeEventListener("wheel", wheel);
      (get().camera as THREE.PerspectiveCamera).clearViewOffset();
    };
  }, [stage, gl, get]);

  useFrame(({ camera, size }, dt) => {
    const tall = size.height > size.width && size.width <= 900;
    const shiftX = size.width >= 640 && size.width > size.height ? 0.235 : 0;
    stage.update(camera as THREE.PerspectiveCamera, Math.min(dt, 0.1), shiftX, tall ? 0.27 : 0);
  });
  return (
    <>
      <color attach="background" args={["#0d0f12"]} />
      {stage.env && <primitive object={stage.env} attach="environment" />}
      <primitive object={stage.root} />
    </>
  );
}

interface Sizing {
  onTier: (tier: number) => void;
  onDpr: (dpr: number) => void;
}

/** What can be learned about this computer or phone. */
function machine(gl: THREE.WebGLRenderer) {
  const context = gl.getContext();
  const names = context.getExtension("WEBGL_debug_renderer_info");
  return {
    renderer: String(context.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : context.RENDERER)),
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    cores: navigator.hardwareConcurrency,
    touch: window.matchMedia("(pointer: coarse)").matches,
  };
}

/** Sets the drawing resolution and lets "auto" quality adapt to the PC. */
function Quality({ onTier, onDpr }: Sizing) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const quality = useGame((s) => s.settings.quality);
  const styleId = useGame((s) => s.settings.style);
  const governor = useRef<Governor | null>(null);
  const [step, setStep] = useState(() => ({ scale: 1, tier: quality === "auto" ? startTier(machine(gl)) : tierFor(quality) }));

  useEffect(() => {
    governor.current = quality === "auto" ? new Governor(startTier(machine(gl))) : null;
  }, [quality, gl]);

  useEffect(() => {
    onTier(step.tier);
    onDpr(tuneRenderer(gl, STYLES[styleId], size.width, size.height, step.scale, TIERS[step.tier].dpr));
  }, [gl, onDpr, size, styleId, step, onTier]);

  useFrame((_, dt) => {
    const g = governor.current;
    if (g && !document.hidden && g.feed(dt)) setStep({ scale: g.scale, tier: g.tier });
  });
  return null;
}

export default function GameCanvas({ manual }: { manual: boolean }) {
  const garage = useGame((s) => s.screen === "garage");
  const style = usePlaceStyle();
  const quality = useGame((s) => s.settings.quality);
  const [tierId, setTier] = useState(3);
  // Passed to the canvas as a prop: it resets the resolution to its prop on every redraw of this component.
  const [dpr, setDpr] = useState(1);
  // Phones can take the graphics card away, for instance after a long time in the background.
  const [lost, setLost] = useState(false);
  const { reflections, fog, occlusion, shadows } = useGame((s) => s.settings);
  const tier = useMemo(
    () => withSwitches(TIERS[tierId], { reflections, fog, occlusion, shadows }),
    [tierId, reflections, fog, occlusion, shadows],
  );
  return (
    <>
    <Canvas
      className="!absolute inset-0"
      frameloop={manual ? "never" : "always"}
      shadows="basic"
      dpr={dpr}
      camera={{ fov: 60, near: 0.2, far: 1600, position: [0, 4, 10] }}
      gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }}
      tabIndex={-1}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setLost(true))}
    >
      {/* A new key starts measuring afresh for each style. */}
      {!manual && <Quality key={`${quality}/${style.id}`} onTier={setTier} onDpr={setDpr} />}
      {manual && <Fixed onTier={setTier} onDpr={setDpr} />}
      <City active={!garage} tier={tier} />
      {garage && <Garage tier={tier} />}
      <Post style={style} tier={tier} />
    </Canvas>
    {lost && <Trouble title="The graphics stopped" text="Your device took the graphics card back. Reload to carry on. Cars, cash and records are saved." />}
    </>
  );
}

/** Steady resolution for screenshots. */
function Fixed({ onTier, onDpr }: Sizing) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const styleId = useGame((s) => s.settings.style);
  const quality = useGame((s) => s.settings.quality);
  useEffect(() => {
    const t = tierFor(quality);
    onTier(t);
    onDpr(tuneRenderer(gl, STYLES[styleId], size.width, size.height, 1, Math.min(1, TIERS[t].dpr)));
  }, [gl, onDpr, size, styleId, quality, onTier]);
  return null;
}
