/** Shown while the 3D scene's code and font load. */
export function LoadingFallback({ label = "Growing branches…" }: { label?: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <span className="evergreen-pulse block h-px w-16 bg-pine/40" />
        <span className="text-[11px] uppercase tracking-[0.24em] text-muted">{label}</span>
      </div>
    </div>
  );
}

/** Shown when WebGL is unavailable: the message still gets a typographic home. */
export function WebGLFallback({ text }: { text: string }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="font-display text-[clamp(3rem,12vw,9rem)] leading-none text-evergreen break-words max-w-full">
        {text || "Evergreen"}
      </p>
      <p className="max-w-sm text-sm text-muted">
        Your browser doesn&apos;t support WebGL, so the branches can&apos;t grow here. Try a recent version of
        Chrome, Safari, Firefox or Edge.
      </p>
    </div>
  );
}
