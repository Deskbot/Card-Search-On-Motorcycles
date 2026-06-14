#! /usr/bin/env -S deno -A

import { build, emptyDir } from "@deno/dnt"

await emptyDir("./npm")

const denoConfig = JSON.parse(await Deno.readTextFile("deno.json")) as {
  version: string
}

await build({
  entryPoints: [
    { name: ".", path: "./src/search/mod.ts" },
    { name: "./data", path: "./src/data/mod.ts" },
    { name: "./ydk", path: "./src/ydk/mod.ts" },
    { name: "./cli", path: "./src/cli.ts" },
  ],
  outDir: "./npm",
  package: {
    name: "card-search-on-motorcycles",
    version: denoConfig.version,
    type: "module",
    types: "./esm/search/mod.d.ts",
    exports: {
      ".": {
        import: "./esm/search/mod.js",
        types: "./esm/search/mod.d.ts",
      },
      "./data": {
        import: "./esm/data/mod.js",
        types: "./esm/data/mod.d.ts",
      },
      "./ydk": {
        import: "./esm/ydk/ydk.js",
        types: "./esm/ydk/ydk.d.ts",
      },
      "./cli": {
        import: "./esm/cli.js",
        types: "./esm/cli.d.ts",
      },
    },
  },

  // disable CommonJS output
  scriptModule: false,

  // Create compatibility for globals provided by Deno, including `console` and `performance`
  shims: {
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
