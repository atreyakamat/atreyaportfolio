"use client";

import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { type BloomEffect, ToneMappingMode } from "postprocessing";
import type { ShaderMaterial } from "three";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { FogPass } from "@/game/render/fog";
import { RetroEffect, RushEffect } from "@/game/render/post";
import type { Tier } from "@/game/render/quality";
import type { StyleDef } from "@/game/render/styles";
import { useGame } from "@/game/state/store";

export default function Post({ style, tier }: { style: StyleDef; tier: Tier }) {
  const rush = useMemo(() => new RushEffect(), []);
  const retro = useMemo(() => new RetroEffect(), []);
  const inCity = useGame((s) => s.screen !== "garage");
  const wantFog = tier.fog && inCity && !style.flat;
  const fog = useMemo(() => (wantFog ? new FogPass(style) : null), [wantFog, style]);
  useEffect(() => () => fog?.dispose(), [fog]);
  useEffect(
    () => () => {
      rush.dispose();
      retro.dispose();
    },
    [rush, retro],
  );

  if (style.flat) {
    return (
      <EffectComposer multisampling={0}>
        <ToneMapping mode={ToneMappingMode.LINEAR} />
        <primitive object={retro} dispose={null} />
      </EffectComposer>
    );
  }
  // The library cannot drop its depth copy from a live chain: it fails every frame after. A new key builds a new chain.
  return (
    <EffectComposer key={tier.ao || fog ? "depth" : "plain"} multisampling={tier.samples}>
      <>{tier.ao && <Occlusion />}</>
      <>{fog && <primitive object={fog} dispose={null} />}</>
      <primitive object={rush} dispose={null} />
      <>{tier.bloom && <Glow style={style} />}</>
      <Vignette offset={0.28} darkness={style.vignette} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

/** Half-resolution occlusion with a short reach, so cars get no dark halo against far things. */
function Occlusion() {
  const pass = useRef<N8AOPostPass>(null);
  useLayoutEffect(() => {
    // Smoke and glow are see-through; drawing them twice more for this is not worth it.
    const p = pass.current;
    if (!p) return;
    p.autoDetectTransparency = false;
    // The library forgets its helper for shrinking depth. Waiting a tick lets it finish its own clean-up first.
    return () => void setTimeout(() => p.depthMipAtlas.dispose());
  }, []);
  return <N8AO ref={pass as never} halfRes depthAwareUpsampling aoRadius={1.5} distanceFalloff={0.35} intensity={2.4} aoSamples={12} denoiseSamples={6} denoiseRadius={10} color="#07070c" />;
}

interface N8AOPostPass {
  autoDetectTransparency: boolean;
  depthMipAtlas: { dispose: () => void };
}

/** Bloom from light sources only. Judged by the strongest channel, so red signs count as bright. */
function Glow({ style }: { style: StyleDef }) {
  const bloom = useRef<BloomEffect>(null);
  useLayoutEffect(() => {
    const m = bloom.current?.luminancePass.fullscreenMaterial as ShaderMaterial | undefined;
    if (!m) return;
    m.fragmentShader = m.fragmentShader.replaceAll("luminance(texel.rgb)", "max(texel.r,max(texel.g,texel.b))");
    m.needsUpdate = true;
  }, []);
  return <Bloom ref={bloom} mipmapBlur intensity={style.bloom} luminanceThreshold={style.bloomThreshold} luminanceSmoothing={0.2} radius={0.72} levels={6} />;
}
