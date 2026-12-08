import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  server: {
    port: 14250,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
