import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/apple-touch-icon.png", "icons/favicon.svg", "fonts/*.woff2"],
      manifest: {
        name: "Minhas Finanças",
        short_name: "Finanças",
        description: "Controle financeiro pessoal: transações, objetivos e dívidas.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#F5F8F6",
        theme_color: "#067A55",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"]
      }
    })
  ],
  build: {
    target: "es2020",
    sourcemap: false
  },
  server: {
    port: 5173,
    proxy: {
      "/api":
        (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
          ?.VITE_API_PROXY ?? "http://localhost:8080"
    }
  }
});
