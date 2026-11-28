"use client";
import { useEffect, useState } from "react";
import { fetchMobileList } from "@/lib/mobileApi";
import type { MobileSummary } from "@/lib/mobile";

// One list for the whole page (the header's switcher and every Shortcuts card): asked once, again after a minute, and never in two places at the same time.
const FRESH_MS = 60_000;
let cache: { at: number; list: MobileSummary[] } | null = null;
let inflight: Promise<void> | null = null;

async function load(): Promise<void> {
  try {
    cache = { at: Date.now(), list: await fetchMobileList() };
  } catch {
    cache ??= { at: Date.now() - FRESH_MS + 10_000, list: [] }; // the switcher is optional: try again in 10 s
  }
}

/** Every mobile dashboard (name and icon), or an empty list until the server answers. */
export function useMobileList(): MobileSummary[] {
  const [list, setList] = useState<MobileSummary[]>(cache?.list ?? []);
  useEffect(() => {
    let live = true;
    if (!cache || Date.now() - cache.at > FRESH_MS) {
      inflight ??= load().finally(() => { inflight = null; });
      void inflight.then(() => { if (live && cache) setList(cache.list); });
    }
    return () => { live = false; };
  }, []);
  return list;
}
