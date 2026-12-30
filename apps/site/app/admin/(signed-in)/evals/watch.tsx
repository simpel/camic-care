"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Fetches the page again every three seconds, while it's there. */
export function Watch() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
