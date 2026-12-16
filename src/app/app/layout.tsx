"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "../providers";

export default function AppLayout({ children }: { children: ReactNode }) {
  const page = usePathname();
  const { aiOn, provider, restored } = useApp();
  useEffect(() => {
    if (!restored || !aiOn || provider !== "local" || (page !== "/app" && page !== "/app/edit")) return;
    const controller = new AbortController();
    let pending = false;
    const renew = async () => {
      if (pending) return;
      pending = true;
      try {
        await fetch("/api/ai/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ page }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
      } catch {
        // Preparation is optional. A real request can wake the same worker.
      } finally {
        pending = false;
      }
    };
    const resume = () => { if (!document.hidden) void renew(); };
    void renew();
    const timer = window.setInterval(renew, 60000);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [page, aiOn, provider, restored]);
  return children;
}
