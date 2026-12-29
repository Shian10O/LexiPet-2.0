import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1" },
  build: { outDir: "dist" },
  // Expose the isolated-verify flag to client bundles. Vite only auto-exposes
  // VITE_* vars in HTML but not always in TS modules, so define it explicitly.
  define: {
    __LEXIPET_VERIFY_PUBLIC__: JSON.stringify(process.env.VITE_VERIFY_PUBLIC === "1"),
  },
});
