import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import { bootPlugin } from "../../packages/shared/src/brand";

/** Xato hisobotida ko'rinadigan versiya: build paytidagi commit (yo'q bo'lsa "dev") */
function appVersion() {
  if (process.env.APP_VERSION) return process.env.APP_VERSION.slice(0, 12);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "dev";
  }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  base: "/admin/",
  plugins: [react(), bootPlugin],
  resolve: {
    alias: { "@onatili/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)) },
  },
  server: { port: 5181, host: "127.0.0.1", proxy: { "/api": "http://127.0.0.1:4100" } },
});
