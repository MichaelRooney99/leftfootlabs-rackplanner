import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative paths, so the built site works at any address, such as /network/.
export default defineConfig({ base: "./", plugins: [react()] });
