// The Node test environment renders real server components. Resolve Next's
// server-only marker as Next does for the server, never for the client build.
import { defineConfig, mergeConfig } from "vitest/config";
import tailwindcss from "@tailwindcss/postcss";
import { createRequire } from "node:module";
import base from "../vitest.config.mts";
const resolve = createRequire(import.meta.url).resolve;
export default mergeConfig(base, defineConfig({
  resolve: { alias: { "server-only": resolve("next/dist/compiled/server-only/empty.js") } },
  css: {postcss:{plugins:[tailwindcss()]}},
}));
