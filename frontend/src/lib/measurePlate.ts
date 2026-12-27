import { measurements } from "@jscad/modeling";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { generateFaceplateGeometry } from "./faceplateGeneration";
import { estimatePlate, withWindowExtras, type PrintEstimate } from "./filament";
import { generatePanelGeometry } from "./panelGeneration";
import { isPanel } from "./trayFit";

// Builds a shelf's real faceplate or panel, the same one the download gives,
// and estimates it from its volume and surface. In a file of its own so the
// geometry library only loads once there's a plate to measure.
export function measurePlate(shelf: Shelf, placement: PlacedShelf, keystonesById: Map<string, Keystone>, devicesById: Map<string, Device>): PrintEstimate {
  const geometry = isPanel(shelf.id)
    ? generatePanelGeometry(placement, keystonesById)
    : generateFaceplateGeometry(shelf, placement, keystonesById, devicesById);
  const plate = estimatePlate(measurements.measureVolume(geometry) / 1000, measurements.measureArea(geometry) / 100);
  return withWindowExtras(plate, placement);
}
