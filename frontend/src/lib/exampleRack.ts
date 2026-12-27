import type { SavedRack } from "./savedRack";
import { PANEL_SHELF_ID, trayShelfId } from "./trayFit";

// The rack "Load an example" shows on a first visit: a small real-world build
// with a bit of everything in it. Two mini PCs, a switch with a cable
// pass-through, a patch panel with room to grow, and three small boards.

const jacks = (xPositionMm: number) => ({ keystoneId: "keystone-stacked-pair", xPositionMm });
const verticalClips = (xPositionMm: number) => ({ keystoneId: "keystone-cable-clip-pair", xPositionMm });
const blank = (xPositionMm: number) => ({ keystoneId: "keystone-blank", xPositionMm });
const miniPc = (startU: number) => ({
  shelfId: trayShelfId(200),
  startU,
  placedKeystones: [jacks(1.3)],
  placedDevices: [{ deviceId: "lenovo-thinkcentre-m920q", xPositionMm: 26.5 }],
});

export const EXAMPLE_RACK: SavedRack = {
  rackSizeU: 5,
  name: "Example rack",
  printed: [],
  placedShelves: [
    miniPc(1),
    miniPc(2),
    {
      shelfId: trayShelfId(150),
      startU: 3,
      placedKeystones: [{ keystoneId: "cable-window-clip", xPositionMm: 1.3 }],
      placedDevices: [{ deviceId: "netgear-gs308e", xPositionMm: 42.3 }],
    },
    {
      shelfId: PANEL_SHELF_ID,
      startU: 4,
      placedKeystones: [
        verticalClips(1.3),
        jacks(25.5),
        jacks(49.7),
        jacks(73.9),
        blank(98.1),
        { keystoneId: "keystone-cable-clip", xPositionMm: 115.1 },
        blank(132.1),
        blank(149.1),
        blank(166.1),
        verticalClips(183.1),
      ],
      placedDevices: [],
    },
    {
      shelfId: trayShelfId(125),
      startU: 5,
      placedKeystones: [],
      placedDevices: [
        { deviceId: "raspberry-pi-5", xPositionMm: 2.5 },
        { deviceId: "orange-pi-zero-3", xPositionMm: 87.5 },
        { deviceId: "orange-pi-zero-3", xPositionMm: 146.5 },
      ],
    },
  ],
};
