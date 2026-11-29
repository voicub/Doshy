'use client';
import { useMaintenanceBoard } from '@/features/maintenance/application/use-maintenance-board';

/** One slow clock for the board, chip, model dots and reminders; never writes to Home Assistant. */
export default function MaintenanceDriver() {
  useMaintenanceBoard();
  return null;
}
