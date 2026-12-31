import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";

export default defineConfig({
  // Marks this build as the internal admin tool: lib/cookies.ts skips the
  // storefront consent gate for functional preference cookies here.
  define: {
    "import.meta.env.VITE_APP_ROLE": JSON.stringify("admin"),
  },
  server: {
    host: "0.0.0.0",
    port: 5174,
    allowedHosts: true,
    hmr: { overlay: false },
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  build: {
    chunkSizeWarningLimit: 1000,
  },
});
