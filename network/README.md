# Network Planner

A leftfootLabs tool for drawing a home network. Place your gear, plug it together port by port, and see the whole thing. In progress: next it learns VLANs and subnets, and points out what doesn't agree.

## Using it

- **Add** a device from the bar, then drag it into place.
- **Connect** two devices: select one, then drag its **+** onto the other, or press Connect and pick the other. The next free ports are already chosen.
- **Select** a device or cable to rename it, see what's plugged in, or remove it.
- **Move around:** drag the background, and scroll or pinch to zoom.
- **Keyboard:** Tab to a device, arrow keys to move it, Enter to select, Delete to remove, Escape to cancel. Ctrl+Z and Ctrl+Y undo and redo.

Drawings aren't saved yet. Refreshing the page starts over.

## How it's put together

The map is drawn with SVG and no diagram library, so what's on screen can be the file you download later.

| File | What it does |
|---|---|
| `diagram.ts` | Devices, ports and cables, and every change you can make to them |
| `geometry.ts` | Where things go: zooming, snapping, and where a cable meets a device |
| `history.ts` | Undo and redo |
| `NetworkMap.tsx` | The map: mouse, touch and keyboard |
| `Panel.tsx`, `ConnectDialog.tsx` | What's selected, and picking ports |
| `ports.ts`, `subnets.ts`, `cables.ts` | The rules, not on screen yet: ports that disagree, subnets that overlap, and cable colors |

Anything left blank is never an error. It acts the way the gear does out of the box.

## Running it

```
npm install
npm run dev
npm test
```
