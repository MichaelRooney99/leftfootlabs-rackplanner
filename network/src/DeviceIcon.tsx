import type { DeviceKind } from "./diagram";

// Line drawings in a 24 by 24 box. Decoration only: the name beside one
// always says what it is.
const PATHS: Record<DeviceKind, string> = {
  router: "M3 13h18v7H3zM7 16.5h.01M11 16.500h.01M7 13V6M17 13V6M10 5l2-2 2 2M12 3v7",
  "managed-switch": "M2 12h20v8H2zM6 16v1M10 16v1M14 16v1M18 16v1M6 4h12M6 8h12M9 2.500v3M15 6.500v3",
  switch: "M2 8h20v8H2zM6 12v1M10 12v1M14 12v1M18 12v1",
  ap: "M4 20h16M12 20v-7M12 11h.01M8.500 13.500a5 5 0 0 1 0-6M15.500 13.500a5 5 0 0 0 0-6M5.500 16a9 9 0 0 1 0-11M18.500 16a9 9 0 0 0 0-11",
  server: "M3 4h18v7H3zM3 13h18v7H3zM7 7.500h.01M7 16.500h.01M11 7.500h6M11 16.500h6",
  guest: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9",
  computer: "M3 4h18v12H3zM8 20h8M12 16v4",
};

export function DeviceIcon({ kind, x, y, size = 24 }: { kind: DeviceKind; x?: number; y?: number; size?: number }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[kind]} />
    </svg>
  );
}
