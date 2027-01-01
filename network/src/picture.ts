// Turns the map on screen into a picture that stands on its own.

import type { Device } from "./diagram";
import type { Box } from "./geometry";

const MARGIN = 40;
const BACKGROUND = "#1a1d1f";
const LONGEST_SIDE = 8000; // browsers refuse to draw pictures much bigger

// Everything a shape's look depends on. The page's stylesheet doesn't travel
// with the file, so each one is written onto the shape itself.
const STYLES = [
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin",
  "paint-order", "font-family", "font-size", "font-weight",
];

// The part of the map that has something on it, plus a margin.
export function pictureBox(devices: Device[]): Box {
  const left = Math.min(...devices.map((d) => d.x)) - MARGIN;
  const top = Math.min(...devices.map((d) => d.y)) - MARGIN;
  return {
    x: left,
    y: top,
    width: Math.max(...devices.map((d) => d.x + d.width)) + MARGIN - left,
    height: Math.max(...devices.map((d) => d.y + d.height)) + MARGIN - top,
  };
}

// Twice the size, for sharp text, unless that's too big to draw.
export const pictureScale = (box: Box): number => Math.min(2, LONGEST_SIDE / Math.max(box.width, box.height));

// `drawing` is the group that holds the map, without its grid.
export function toSvg(drawing: SVGGElement, box: Box): string {
  const copy = drawing.cloneNode(true) as SVGGElement;
  const [before, after] = [drawing, copy].map((el) => [...el.querySelectorAll<SVGElement>("*")]);
  after.forEach((el, i) => {
    const look = getComputedStyle(before[i]);
    for (const name of STYLES) el.style.setProperty(name, look.getPropertyValue(name));
    for (const { name } of [...el.attributes]) {
      if (/^(aria-|data-|role$|tabindex$|class$)/.test(name)) el.removeAttribute(name);
    }
  });
  // The invisible wide lines that make a cable easy to press on.
  before.forEach((el, i) => el.matches(".cable-grab, .handle, .handle *, .edge") && after[i].remove());
  copy.removeAttribute("transform");

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.width} ${box.height}`);
  svg.setAttribute("width", String(box.width));
  svg.setAttribute("height", String(box.height));
  const back = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  for (const [name, value] of Object.entries({ ...box, fill: BACKGROUND })) back.setAttribute(name, String(value));
  svg.append(back, copy);
  return new XMLSerializer().serializeToString(svg);
}

export async function toPng(svg: string, box: Box): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = pictureScale(box);
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(content: Blob, name: string): void {
  const url = URL.createObjectURL(content);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  // Some browsers start the download a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
