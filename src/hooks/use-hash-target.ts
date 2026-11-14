"use client";

import { useEffect, useRef } from "react";

/**
 * Calls `onTarget` when the URL hash names `id`: on arrival, and when a link
 * on the page changes the hash. Next.js changes the hash with pushState,
 * which fires no hashchange event, so the check also runs after clicks.
 */
export function useHashTarget(id: string | undefined, onTarget: () => void) {
  const onTargetRef = useRef(onTarget);
  useEffect(() => {
    onTargetRef.current = onTarget;
  });

  useEffect(() => {
    if (!id) return;
    let lastHash = "";
    const check = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (hash === lastHash) return;
      lastHash = hash;
      if (hash === id) onTargetRef.current();
    };
    check();
    const checkSoon = () => setTimeout(check, 0);
    window.addEventListener("hashchange", check);
    window.addEventListener("popstate", check);
    document.addEventListener("click", checkSoon);
    return () => {
      window.removeEventListener("hashchange", check);
      window.removeEventListener("popstate", check);
      document.removeEventListener("click", checkSoon);
    };
  }, [id]);
}
