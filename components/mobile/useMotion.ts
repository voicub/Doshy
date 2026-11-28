"use client";
import { useQuality } from "@/lib/quality";

/** Animation, glow and blur are for Balanced and up; Eco and Light draw the same picture still (and prefers-reduced-motion switches it off in the stylesheet). */
export function useMotion(): boolean {
  return useQuality((s) => s.tier === "medium" || s.tier === "high" || s.tier === "ultra");
}
