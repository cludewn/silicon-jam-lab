import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import probe from "./probe.json" with { type: "json" };
export default defineConfig({
    base: probe.base,
    plugins: [reactRouter()],
    // Skip external PostCSS discovery even when TMPDIR is inside a workspace.
    css: { postcss: {} },
    publicDir: false,
    envDir: false,
});
