"use client";

import type { PointerEvent, ReactNode } from "react";

const GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.8'/%3E%3C/svg%3E\")";

export function GlassEdge({
  direction = "diagonal",
}: {
  direction?: "top" | "diagonal";
}) {
  const angle = direction === "top" ? "to bottom" : "160deg";

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] p-px opacity-100 dark:opacity-35"
      style={{
        background: `linear-gradient(${angle}, rgb(255 255 255 / 0.85), rgb(255 255 255 / 0.16) 35%, rgb(255 255 255 / 0.06) 70%, rgb(255 255 255 / 0.2))`,
        WebkitMask:
          "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }}
    />
  );
}

export function GlassGrain() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-[0.06] mix-blend-overlay dark:opacity-[0.05]"
      style={{
        backgroundImage: GRAIN_DATA_URI,
        backgroundRepeat: "repeat",
        backgroundSize: "120px 120px",
      }}
    />
  );
}

interface GlassSurfaceProps {
  tier?: "chrome" | "hero-card";
  interactive?: boolean;
  className?: string;
  children: ReactNode;
}

export function GlassSurface({
  tier = "chrome",
  interactive = false,
  className = "",
  children,
}: GlassSurfaceProps) {
  const tierClass = tier === "hero-card" ? "glass-hero-card" : "glass-chrome";

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!interactive) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  }

  return (
    <div
      onPointerMove={interactive ? handlePointerMove : undefined}
      className={`relative isolate ${tierClass} ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <GlassEdge direction={tier === "chrome" ? "top" : "diagonal"} />
        {tier === "hero-card" ? <GlassGrain /> : null}
        {interactive ? (
          <span className="glass-specular pointer-events-none absolute inset-0 rounded-[inherit]" />
        ) : null}
      </span>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
