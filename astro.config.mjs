import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://scamcheck-canada.vercel.app",
  output: "static",
  // Separate files only: the privacy policy in vercel.json blocks inline scripts and styles.
  build: { inlineStylesheets: "never" },
  vite: { build: { assetsInlineLimit: 0 } },
});
