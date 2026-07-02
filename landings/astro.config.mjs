// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// https://astro.build/config
export default defineConfig({
  // Apex domain of the standalone SizeChart product. Used for canonical URLs,
  // Open Graph URLs, and the generated sitemap.
  // Custom domain: no repo-name base path needed.
  site: "https://sizechart.app",
  output: "static",
  outDir: "./dist",
  integrations: [sitemap()],
});
