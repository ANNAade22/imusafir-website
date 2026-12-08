import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: path.join(root, "src/assets/js"),
    emptyOutDir: false,
    lib: {
      entry: path.join(root, "nav/mount.jsx"),
      name: "FloatingCapsuleNav",
      formats: ["iife"],
      fileName: () => "floating-capsule-nav.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: "floating-capsule-nav.js",
        assetFileNames: "floating-capsule-nav.[ext]",
      },
    },
    cssCodeSplit: false,
    sourcemap: false,
    minify: true,
  },
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});
