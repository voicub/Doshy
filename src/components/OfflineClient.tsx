"use client";
import { useEffect } from "react";
import { useOfflineWorker } from "@/features/offline/application/offline-worker.store";
import OfflineChip from "@/features/offline/presentation/offline-chip";

/** Registers the offline worker (production builds only, see src/features/offline/data/offline-worker.service.ts) and draws the offline chip. The new-version toast (UpdateToast) sits in the bottom HUD slot, see Dashboard. */
export default function OfflineClient() {
  useEffect(() => {
    void useOfflineWorker.getState().actions.init();
  }, []);
  return <OfflineChip />;
}
