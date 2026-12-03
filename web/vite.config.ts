import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

// 開發模式:npm run dev,API 與 WebSocket 轉給 VITE_BACKEND(預設本機 Channel 8080)。
// 正式:npm run build → web/dist,由 Channel / Alice / Bob 的 Python 伺服器直接提供。
const backend = process.env.VITE_BACKEND ?? "http://127.0.0.1:8080";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": backend,
      "/ws": { target: backend.replace(/^http/, "ws"), ws: true },
    },
  },
  // 不清空 dist:伺服器還開著時 Windows 會鎖住檔案,清空會讓 node 直接結束(exit 127)。
  // 檔名有 hash,舊檔留著無害。
  build: { outDir: "dist", emptyOutDir: false, sourcemap: false },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
