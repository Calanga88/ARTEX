"use client";

import { useEffect } from "react";

// Registers the PWA service worker (public/sw.js) once on the client. Kept out of
// any render path — it only wires the worker up. Dev (localhost over HTTP) still
// registers because service workers are allowed on localhost; on the LAN/tailnet
// the console is served over the secure origin the deploy provides.
export function PwaRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onLoad = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration is best-effort; the app works without the worker.
      });
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  return null;
}
