// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { olderBrowserColors } from "./build/older-browser-colors";

export default defineConfig({
  vite: { plugins: [olderBrowserColors()] },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  // Build for Cloudflare Workers (free plan) outside Lovable too.
  // `npm run build` writes the Worker to dist/server and the static files to dist/client,
  // with a generated wrangler config, so `npm run deploy` can publish it.
  nitro: {
    preset: "cloudflare-module",
    // Pinned so every build gets the same Workers runtime behaviour (otherwise it
    // follows the build day and can be newer than local tooling). Nitro reads this
    // option, but the Lovable wrapper's type does not list it yet.
    ...({ compatibilityDate: "2026-11-01" } as object),
    output: { dir: "dist", serverDir: "dist/server", publicDir: "dist/client" },
    cloudflare: {
      nodeCompat: true,
      deployConfig: true,
      // Worker name: the site is www.auditnova.workers.dev. `AI` gives the Worker the
      // models Cloudflare runs, used to read a picture of an invoice. Nitro reads this
      // option, but the Lovable wrapper's type does not list it yet.
      ...({ wrangler: { name: "www", ai: { binding: "AI" } } } as object),
    },
  },
});
