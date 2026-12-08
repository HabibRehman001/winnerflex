import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

const pkg = (name: string) =>
  fileURLToPath(new URL(`../${name}/src/index.ts`, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@studiocad/shared": pkg("shared"),
      "@studiocad/drawing": pkg("drawing"),
      "@studiocad/catalog": pkg("catalog"),
      "@studiocad/project": pkg("project"),
      "@studiocad/pricing": pkg("pricing"),
      "@studiocad/model-io": pkg("model-io"),
      "@studiocad/render-bridge": pkg("render-bridge"),
    },
  },
  server: {
    port: 5173,
  },
});
