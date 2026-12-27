// Use the same plugin as the app in the format Vite expects for server-rendering tests.
// Next's PostCSS configuration and production assets are intentionally unchanged.
import { defineConfig, mergeConfig } from "vitest/config";
import tailwindcss from "@tailwindcss/postcss";
import base from "../vitest.config.mts";
export default mergeConfig(base,defineConfig({css:{postcss:{plugins:[tailwindcss()]}}}));
