"use client";
import { useEffect } from "react";
import { startOfflineWorker } from "@/lib/offlineWorker";
import OfflineChip from "./ui/OfflineChip";

/** Registers the offline worker (production builds only, see src/lib/offlineWorker.ts) and draws the offline chip. The new-version toast (UpdateToast) sits in the bottom HUD slot, see Dashboard. */
export default function OfflineClient() {
  useEffect(() => {
    void startOfflineWorker();
  }, []);
  return <OfflineChip />;
}
