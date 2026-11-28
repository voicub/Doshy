"use client";
import { useMotionLevel } from "./motion";

/** Blur, glow transitions and springs are for any level above "off" (Balanced and up, the dashboard allows it, no reduced-motion): see components/mobile/motion.ts. */
export function useMotion(): boolean {
  return useMotionLevel() !== "off";
}
