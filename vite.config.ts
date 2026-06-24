import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
    customViteReactPlugin: true,
  },
  // TanStack Start ships its own internal Nitro build (configured via
  // nitro.config.ts at the project root). Disable the Lovable wrapper's
  // separate Nitro pass so the two don't fight over the same SSR bundle.
  nitro: false,
  vite: {
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    optimizeDeps: {
      include: [
        "vite-plugin-node-polyfills/shims/buffer",
        "buffer",
        "clsx",
        "class-variance-authority",
        "tailwind-merge",
        "lucide-react",
        "sonner",
        "@solana/wallet-adapter-react",
        "@solana/wallet-adapter-react-ui",
        "@solana/wallet-adapter-phantom",
        "@solana/wallet-adapter-solflare",
        "@solana/wallet-adapter-base",
        "@solana/web3.js",
        "react",
        "react-dom",
      ],
    },
    plugins: [
      // Solana web3.js + rpc-websockets need Node's Buffer in the browser bundle.
      nodePolyfills({
        include: ["buffer"],
        // Only polyfill Buffer for Solana browser code. Polyfilling `process`
        // also affects SSR/server-function bundles and hides real env vars.
        globals: { Buffer: true, global: false, process: false },
      }),
    ],
  },
});
