import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { APP_NAME } from "./src/config.js";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "app-name",
      transformIndexHtml: (html) => html.replaceAll("%APP_NAME%", APP_NAME),
    },
  ],
  // Relative paths: the build works at any address, GitHub Pages included
  base: "./",
  build: {
    rollupOptions: {
      output: { manualChunks: { react: ["react", "react-dom"] } },
    },
  },
});
