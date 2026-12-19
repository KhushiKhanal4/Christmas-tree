"use client";

import { Canvas } from "@react-three/fiber";
import { NeutralToneMapping, PCFShadowMap } from "three";
import { useExperienceStore } from "@/store/experienceStore";
import { useResponsiveScene } from "@/hooks/useResponsiveScene";
import { useTextGeometry } from "@/hooks/useTextGeometry";
import { CameraController } from "./CameraController";
import { Lighting } from "./Lighting";
import { EvergreenText } from "./EvergreenText";
import { ShadowGround } from "./ShadowGround";
import { TreeStar } from "./TreeStar";
import { TreeTrunk } from "./TreeTrunk";
import { PointerField } from "./PointerField";

/** The WebGL stage. Loaded lazily, client-only. */
export default function Scene() {
  const text = useExperienceStore((s) => s.text);
  const responsive = useResponsiveScene();

  const { frame, library } = useTextGeometry(text, responsive.reducedMotion);

  return (
    <div className="scene-mask absolute inset-0">
      <Canvas
        shadows={{ type: PCFShadowMap }}
        dpr={responsive.dpr}
        camera={{ fov: 30, position: [0, 1.5, 10], near: 0.1, far: 100 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.setClearColor(0x000000, 0);
        }}
        aria-hidden
      >
        <Lighting bounds={frame?.bounds ?? null} quality={responsive.quality} />
        <CameraController bounds={frame?.bounds ?? null} fill={responsive.fill} reducedMotion={responsive.reducedMotion} />
        <EvergreenText
          frame={frame}
          library={library}
          budget={responsive.budget}
          reducedMotion={responsive.reducedMotion}
        />
        <TreeStar frame={frame} reducedMotion={responsive.reducedMotion} />
        <TreeTrunk frame={frame} reducedMotion={responsive.reducedMotion} />
        <PointerField enabled={!responsive.reducedMotion} />
        <ShadowGround />
      </Canvas>
    </div>
  );
}
