import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

function pobVersion(): string {
  try {
    const manifest = readFileSync(new URL("../../vendor/PathOfBuilding-PoE2/manifest.xml", import.meta.url), "utf8");
    return manifest.match(/<Version number="([^"]+)"/)?.[1] ?? "unknown";
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  // Relative base so the same build works on GitHub Pages, any static host, and inside Tauri.
  base: "./",
  plugins: [react(), tailwindcss()],
  define: { __POB_VERSION__: JSON.stringify(pobVersion()) },
  worker: { format: "es" },
  // The Emscripten module is plain JS; don't let the dep optimizer rewrite it.
  optimizeDeps: { exclude: ["@voe/engine"] },
  assetsInclude: ["**/*.data", "**/*.wasm"],
});
