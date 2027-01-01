import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Live, this is planner.leftfootlabs.com/network/. Sharing an address with the
// Rack Planner lets the two read each other's saved work later.
export default defineConfig(({ command, isPreview }) => ({
  base: command === "build" || isPreview ? "/network/" : "/",
  plugins: [react()],
}));
