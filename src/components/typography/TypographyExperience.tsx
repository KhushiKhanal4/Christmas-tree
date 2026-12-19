"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useExperienceStore } from "@/store/experienceStore";
import { LoadingFallback, WebGLFallback } from "@/components/scene/LoadingFallback";
import { TextInput } from "./TextInput";

const Scene = dynamic(() => import("@/components/scene/Scene"), {
  ssr: false,
  loading: () => <LoadingFallback />,
});

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function TypographyExperience() {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const status = useExperienceStore((s) => s.status);
  const text = useExperienceStore((s) => s.text);

  // Feature detection has to run in the browser.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setWebgl(detectWebGL()), []);

  return (
    <section className="relative flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-[16rem] flex-1">
        {webgl === false ? (
          <WebGLFallback text={text} />
        ) : webgl ? (
          <>
            <Scene />
            {status === "loading" && <LoadingFallback />}
            {status === "error" && <LoadingFallback label="The branches couldn't load — please refresh." />}
            {status === "ready" && text.trim().length === 0 && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-2xl italic text-muted/70">
                Your words will grow here.
              </p>
            )}
          </>
        ) : (
          <LoadingFallback />
        )}
      </div>

      <div className="relative z-10 flex justify-center px-5 pb-6 pt-3 sm:pb-8">
        <TextInput />
      </div>
    </section>
  );
}
