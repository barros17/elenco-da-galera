import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Publicação em subpasta (ex.: GitHub Pages em /elenco-da-galera/). Padrão: raiz.
const base = process.env["BASE_PATH"] ?? "/";

export default defineConfig({
  base,
  plugins: [
    tanstackStart({
      spa: { enabled: true },
      server: { entry: "server" },
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    tsconfigPaths: true,
    dedupe: ["react", "react-dom"],
  },
});
