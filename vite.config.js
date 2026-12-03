import { defineConfig } from "vite";
import { readPublicConfig } from "./scripts/public_frontend_config.mjs";
export default defineConfig({
  root: "frontend",
  // Only the two public settings are exposed; no environment files are loaded.
  envDir: false,
  envPrefix: [],
  define: { __EMS_CONFIG__: JSON.stringify(readPublicConfig(process.env)) },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  build: { outDir: "../dist/frontend", emptyOutDir: true, sourcemap: false },
});
