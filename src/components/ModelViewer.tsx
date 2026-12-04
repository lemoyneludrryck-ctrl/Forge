"use client";

import { useEffect, useRef, useState } from "react";

export default function ModelViewer({ src, alt }: { src: string; alt: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void import("@google/model-viewer").then(() => {
      if (!cancelled) setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !ready) return;

    const viewer = document.createElement("model-viewer");
    viewer.setAttribute("src", src);
    viewer.setAttribute("alt", alt);
    viewer.setAttribute("camera-controls", "");
    viewer.setAttribute("auto-rotate", "");
    viewer.setAttribute("rotation-per-second", "15deg");
    viewer.setAttribute("shadow-intensity", "1.2");
    viewer.setAttribute("camera-orbit", "35deg 75deg auto");
    viewer.setAttribute("touch-action", "pan-y");
    viewer.style.width = "100%";
    viewer.style.height = "100%";
    viewer.style.setProperty("--poster-color", "transparent");
    viewer.style.setProperty("--progress-bar-color", "#a78bfa");
    viewer.style.background = "transparent";
    host.replaceChildren(viewer);

    return () => {
      viewer.remove();
    };
  }, [src, alt, ready]);

  return <div ref={hostRef} className="h-full w-full" />;
}
