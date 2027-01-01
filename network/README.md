# Network Planner

A leftfootLabs tool for drawing a home network. Place your gear, plug it together port by port, and set the VLANs if you use them. When two things you set don't agree, it says so and explains why it matters.

Anything left blank is never an error. It acts the way the gear does out of the box.

## Using it

- **Add** a device from the bar, type its name, and drag it into place. Drag its edges to resize it.
- **Connect** two devices: select one, then drag its **+** onto the other, or press Connect and pick the other. The next free ports are already chosen.
- **VMs and containers** go inside a server or computer: drag one onto it, or pick where it runs. Routers can go inside one too.
- **Ports** have a number and a description. On a router, managed switch or server, open a port's settings to choose its VLANs.
- **VLANs** lists every VLAN with its color, subnet and gateway. Cables take their color from the ports at their ends, with a band for each tagged VLAN.
- **Wi-Fi:** an access point has Wi-Fi networks, each on a VLAN. Anything that joins one is drawn with a dotted line.
- **Checks** lists what doesn't agree. Each one takes you to where it is. If a change you make breaks something, it says so right away.
- **The subnet calculator** is beside every subnet.
- **Not sure what a setting does?** Rest on its title, or press the **?** beside it.
- **Keyboard:** Tab to a device, arrow keys to move it, Shift and arrow keys to resize, Enter to select, Delete or the **X** to remove, Escape to cancel. Ctrl+Z and Ctrl+Y undo and redo.

Your drawing is kept in this browser and isn't sent anywhere. **Save** downloads it as a picture (PNG or SVG) or as a file, and **Open** brings a file back. **Tables** lists the devices, connections, VLANs and addresses, and each one downloads as a CSV.

## What it checks

- The two ends of a cable put untagged traffic in different VLANs.
- A VLAN is tagged on one end of a cable and not the other.
- A Wi-Fi network's VLAN isn't on the switch port behind the access point, even with an unmanaged switch in between.
- A port is still in VLAN 1 after being moved to another VLAN.
- Two networks use overlapping addresses, including both sides of your router.

## How it's put together

The map is drawn with SVG and no diagram library, so what's on screen is the picture you download.

| File | What it does |
|---|---|
| `diagram.ts` | Devices, ports, cables and VLANs, and every change you can make to them |
| `ports.ts`, `subnets.ts` | The rules for two ports, and for addresses |
| `checks.ts`, `effects.ts` | Runs the rules over a whole drawing, and works out what one change just did |
| `cables.ts`, `geometry.ts`, `layout.ts` | How a cable looks, where everything goes, and how a server makes room for what runs on it |
| `NetworkMap.tsx` | The map: mouse, touch and keyboard |
| `Panel.tsx`, `PortRow.tsx`, `Details.tsx`, `NetworksPanel.tsx` | The settings beside the map |
| `Callout.tsx`, `SubnetCalculator.tsx` | The bubbles that point at a setting |
| `helpText.ts` | The explanation for every setting |
| `tables.ts`, `picture.ts` | What you can take with you: tables and pictures |
| `storage.ts`, `history.ts` | Saving and opening, undo and redo |

## Running it

```
npm install
npm run dev
npm test
```

## Where it runs

`planner.leftfootlabs.com/network/`, as static pages on Cloudflare Workers. `wrangler.jsonc` claims only that path, so the rest of the address still goes to the Rack Planner, and the two deploy separately.

A push to `main` that changes anything in `network/` builds and deploys it. The build settings are in Cloudflare, on the `network-planner` Worker.

The bar at the top is in both planners. Change one and the other needs it too.
