"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { startPreparation } from "../preparation";
import { useApp } from "../providers";

export default function AppLayout({ children }: { children: ReactNode }) {
  const page = usePathname();
  const { aiOn, provider, restored } = useApp();
  useEffect(() => {
    if (!restored || !aiOn || provider !== "local" || (page !== "/app" && page !== "/app/edit")) return;
    return startPreparation(page);
  }, [page, aiOn, provider, restored]);
  return children;
}
