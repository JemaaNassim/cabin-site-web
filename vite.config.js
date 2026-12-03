import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import eslint from "vite-plugin-eslint";

export default defineConfig({
  plugins: [
    react(),
    eslint({
      cache: false, // Désactive le cache
      include: [
        "./src/**/*.js",
        "./src/**/*.jsx",
        "./src/**/*.json", // Ajoutez cette ligne
      ],
      exclude: ["**/node_modules/**"],
    }),
  ],
  esbuild: {
    loader: "jsx", // Force le traitement en JSX
  },
  optimizeDeps: {
    esbuildOptions: {
      target: "es2020", // Cible ES moderne
    },
  },
});
