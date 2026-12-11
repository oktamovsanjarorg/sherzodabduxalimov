import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { bootPlugin } from "../../packages/shared/src/brand";

export default defineConfig({
  base: "/admin/",
  plugins: [react(), bootPlugin],
  resolve: {
    alias: { "@onatili/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)) },
  },
  server: { port: 5181, host: "127.0.0.1", proxy: { "/api": "http://127.0.0.1:4100" } },
});
