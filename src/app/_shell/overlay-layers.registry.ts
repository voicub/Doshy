// The overlay layers of the Live view: one import per layer feature (each file calls `registerOverlayLayer` when it loads).
// Imported once by dashboard.tsx so every layer is registered before the Layers panel and the 3D levels ask for them. Add a line here when a feature ships a layer.
import '@/features/thermal/presentation/climate-layer';
import '@/features/thermal/presentation/leaks-layer';
import '@/features/thermal/presentation/overheat-layer';
import '@/features/occupancy/presentation/presence-sensors-layer';
import '@/features/utilities-layers/presentation/infra-layers';
export {};
