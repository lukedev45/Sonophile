"use client";

import { useEffect } from "react";

/**
 * Registers the offline-audio/shell service worker after hydration without
 * blocking first paint or failing in browsers that restrict service workers.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // Ignore registration errors (e.g. private browsing restrictions).
      });
  }, []);

  return null;
}
