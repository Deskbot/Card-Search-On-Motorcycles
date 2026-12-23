#! /usr/bin/env -S deno -A

import { build, emptyDir } from "@deno/dnt"

await emptyDir("./npm")

const denoConfig = JSON.parse(await Deno.readTextFile("deno.json")) as {
  name: string
  version: string
}

await build({

  compilerOptions: {
    lib: [
      "ESNext",
      "DOM",
    ]
  },

  entryPoints: [
    { name: ".", path: "./src/search/mod.ts" },
    { name: "./cache", path: "./src/cache/mod.ts" },
    { name: "./indexer", path: "./src/indexer/mod.ts" },
    { name: "./ygopro", path: "./src/ygopro/mod.ts" },
  ],

  outDir: "./npm",

  package: {
    name: "card-search-on-motorcycles",
    version: denoConfig.version,
    license: "./LICENSE.md",
    type: "module",
    types: "./esm/search/mod.d.ts",
    publishConfig: {
      access: "public",
    },
  },

  // disable CommonJS output
  scriptModule: false,

  shims: {
    // The cache entry point uses Deno file APIs.
    deno: true,
  },

  // Don't output test files
  test: false,

  // steps to run after building and before running the tests
  async postBuild() {
    Deno.copyFileSync("LICENSE.md", "npm/LICENSE.md")
    Deno.copyFileSync("README.md", "npm/README.md")
  },
})
