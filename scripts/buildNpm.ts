#! /usr/bin/env -S deno -A

import { build, emptyDir } from "@deno/dnt";

await emptyDir("./npm")

const denoConfig = JSON.parse(await Deno.readTextFile("deno.json")) as { version: string }

await build({
  entryPoints: ["./src/exports.ts"],
  outDir: "./npm",
  package: {
    name: "card-search-on-motorcycles",
    version: denoConfig.version,
  },

  // Create compatibility for globals provided by Deno, including `console` and `performance`
  shims: {
    deno: true,
  },

  // Don't output test files
  test: false,
})
