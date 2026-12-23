// Deno doesn't pull in d.ts files automatically.
/// <reference path="./wordlist-english.d.ts" />

// Building a search index is backend only: it loads an English word list from disk to split compound words.
// Serve the built index to browsers (see serializeIndex and deserializeIndex in the main entry point).
export * from "./buildIndex.ts"
