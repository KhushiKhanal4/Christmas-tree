"use client";

import { useId } from "react";
import { X } from "lucide-react";
import { MAX_TEXT_LENGTH } from "@/lib/geometry/sanitizeText";
import { useExperienceStore } from "@/store/experienceStore";

/**
 * The single control on the page. Every keystroke (or paste) goes straight to
 * the store; the scene picks it up without any submit step.
 */
export function TextInput() {
  const id = useId();
  const hintId = useId();
  const text = useExperienceStore((s) => s.text);
  const setText = useExperienceStore((s) => s.setText);
  const hasUnsupported = useExperienceStore((s) => s.hasUnsupported);

  return (
    <div className="w-full max-w-[30rem]">
      <label htmlFor={id} className="sr-only">
        Your message
      </label>
      <div className="group relative flex items-center border-b border-evergreen/20 transition-colors duration-300 focus-within:border-evergreen/70">
        <input
          id={id}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT_LENGTH))}
          maxLength={MAX_TEXT_LENGTH}
          placeholder="Type a word to grow a tree…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-describedby={hintId}
          className="w-full bg-transparent py-3 pr-16 text-center text-[1.35rem] tracking-[0.02em] text-evergreen caret-pine outline-none placeholder:text-muted/60 sm:text-2xl"
        />
        <div className="absolute right-0 flex items-center gap-2">
          <span className="text-[10px] tabular-nums tracking-[0.12em] text-muted" aria-hidden>
            {text.length}/{MAX_TEXT_LENGTH}
          </span>
          {text.length > 0 && (
            <button
              type="button"
              onClick={() => setText("")}
              className="rounded-full p-1 text-muted transition-colors hover:text-evergreen focus-visible:outline focus-visible:outline-1 focus-visible:outline-evergreen"
              aria-label="Clear message"
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
      <p id={hintId} className="mt-2 h-4 text-center text-[11px] text-muted" aria-live="polite">
        {hasUnsupported ? "Some characters can't be grown and were left out." : ""}
      </p>
    </div>
  );
}
