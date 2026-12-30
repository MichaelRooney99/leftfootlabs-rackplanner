# Network Planner

A leftfootLabs tool that draws a home network and points out what doesn't agree. In progress: this is the set of rules it checks. There's no screen yet.

- **`ports.ts`** compares the two ports at the ends of a cable.
- **`subnets.ts`** finds networks that share addresses.
- **`cables.ts`** works out how a cable should look from its ports.

Anything left blank is never an error. It acts the way the gear does out of the box.

```
npm install
npm run check
npm test
```
